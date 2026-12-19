from datetime import date, timedelta
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.dependencies.db import get_db
from app.main import app as fastapi_app


def _setup_client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    fastapi_app.dependency_overrides[get_db] = override_get_db
    return TestClient(fastapi_app)


def _register_and_login(client: TestClient, full_name: str, email: str):
    reg = client.post(
        "/auth/register",
        json={"full_name": full_name, "email": email, "password": "Password123"},
    )
    assert reg.status_code == 201
    login = client.post("/auth/login", json={"email": email, "password": "Password123"})
    assert login.status_code == 200
    data = login.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def test_health_and_root_endpoints():
    client = _setup_client()
    try:
        r_root = client.get("/")
        assert r_root.status_code == 200
        assert "TaskFlow" in r_root.json()["message"]

        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json()["status"] == "ok"
    finally:
        fastapi_app.dependency_overrides.clear()


def test_security_deactivation_and_invalid_tokens():
    client = _setup_client()
    try:
        admin, admin_headers = _register_and_login(client, "Admin User", "admin@taskflow.dev")
        member, member_headers = _register_and_login(client, "Member User", "member@taskflow.dev")

        # Invalid Bearer token returns 401
        assert (
            client.get("/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"}).status_code
            == 401
        )

        # GET /users/{id} works cleanly
        u_res = client.get(f"/users/{member['id']}", headers=admin_headers)
        assert u_res.status_code == 200
        assert u_res.json()["email"] == "member@taskflow.dev"

        # Admin cannot deactivate themselves (400)
        self_deact = client.put(
            f"/users/{admin['id']}",
            json={"is_active": False},
            headers=admin_headers,
        )
        assert self_deact.status_code == 400

        # Admin deactivates member -> member token & login rejected (403)
        deact = client.put(
            f"/users/{member['id']}",
            json={"is_active": False},
            headers=admin_headers,
        )
        assert deact.status_code == 200
        assert client.get("/auth/me", headers=member_headers).status_code == 403
        assert (
            client.post(
                "/auth/login",
                json={"email": "member@taskflow.dev", "password": "Password123"},
            ).status_code
            == 403
        )
    finally:
        fastapi_app.dependency_overrides.clear()


def test_validation_not_found_and_overdue_filter():
    client = _setup_client()
    try:
        admin, admin_headers = _register_and_login(client, "Admin User", "admin@taskflow.dev")

        # Invalid project dates (deadline < start_date) -> 422
        bad_proj = client.post(
            "/projects",
            json={
                "name": "Bad Dates",
                "start_date": "2026-12-20",
                "deadline": "2026-12-10",
            },
            headers=admin_headers,
        )
        assert bad_proj.status_code == 422

        # Create valid project and attempt removing manager -> 400
        proj = client.post(
            "/projects",
            json={"name": "Core API", "manager_id": admin["id"]},
            headers=admin_headers,
        ).json()
        rem_mgr = client.delete(
            f"/projects/{proj['id']}/members/{admin['id']}",
            headers=admin_headers,
        )
        assert rem_mgr.status_code == 400

        # Invalid task dates -> 422
        bad_task = client.post(
            "/tasks",
            json={
                "title": "Invalid range",
                "project_id": proj["id"],
                "start_date": "2026-12-20",
                "due_date": "2026-12-10",
            },
            headers=admin_headers,
        )
        assert bad_task.status_code == 422

        # Non-existent IDs -> 404
        assert client.get("/tasks/99999", headers=admin_headers).status_code == 404
        assert client.get("/projects/99999", headers=admin_headers).status_code == 404
        assert client.get("/users/99999", headers=admin_headers).status_code == 404
        assert client.patch("/notifications/99999/read", headers=admin_headers).status_code == 404

        # Overdue filter & priority sorting
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        tomorrow = (date.today() + timedelta(days=1)).isoformat()

        client.post(
            "/tasks",
            json={
                "title": "Low Future",
                "project_id": proj["id"],
                "priority": "Low",
                "due_date": tomorrow,
            },
            headers=admin_headers,
        )
        client.post(
            "/tasks",
            json={
                "title": "Urgent Overdue",
                "project_id": proj["id"],
                "priority": "Urgent",
                "due_date": yesterday,
            },
            headers=admin_headers,
        )

        overdue_list = client.get(
            "/tasks", params={"overdue": True}, headers=admin_headers
        )
        assert overdue_list.status_code == 200
        assert len(overdue_list.json()) == 1
        assert overdue_list.json()[0]["title"] == "Urgent Overdue"

        sorted_list = client.get(
            "/tasks",
            params={"sort_by": "priority", "sort_order": "desc"},
            headers=admin_headers,
        )
        assert sorted_list.status_code == 200
        assert sorted_list.json()[0]["priority"] == "Urgent"
    finally:
        fastapi_app.dependency_overrides.clear()
