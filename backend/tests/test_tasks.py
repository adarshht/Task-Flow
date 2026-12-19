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
    login = client.post(
        "/auth/login",
        json={"email": email, "password": "Password123"},
    )
    assert login.status_code == 200
    data = login.json()
    return data["user"], {"Authorization": f"Bearer {data['access_token']}"}


def test_task_crud_search_filter_and_permissions():
    client = _setup_client()
    try:
        admin_user, admin_headers = _register_and_login(
            client, "Admin Owner", "admin@taskflow.dev"
        )
        member_user, member_headers = _register_and_login(
            client, "Team Member", "dev@taskflow.dev"
        )

        # Create category
        cat_res = client.post(
            "/categories",
            json={"name": "Backend", "color": "#4f46e5"},
            headers=admin_headers,
        )
        assert cat_res.status_code == 201
        cat_id = cat_res.json()["id"]

        # Create task assigned to member_user
        create_res = client.post(
            "/tasks",
            json={
                "title": "Build Task API",
                "description": "Implement FastAPI endpoints",
                "priority": "High",
                "status": "To Do",
                "labels": "fastapi, postgres",
                "start_date": "2026-12-10",
                "due_date": "2026-12-20",
                "assignee_id": member_user["id"],
                "category_id": cat_id,
            },
            headers=admin_headers,
        )
        assert create_res.status_code == 201
        task = create_res.json()
        task_id = task["id"]
        assert task["assignee"]["id"] == member_user["id"]
        assert task["creator"]["id"] == admin_user["id"]

        # Search and filter
        search_res = client.get(
            "/tasks",
            params={"search": "FastAPI", "priority": "High", "status": "To Do"},
            headers=admin_headers,
        )
        assert search_res.status_code == 200
        assert len(search_res.json()) == 1

        # Assigned Team Member can update status via PATCH
        status_res = client.patch(
            f"/tasks/{task_id}/status",
            json={"status": "In Progress"},
            headers=member_headers,
        )
        assert status_res.status_code == 200
        assert status_res.json()["status"] == "In Progress"

        # Assigned Team Member (non-creator/non-manager) cannot delete admin's task
        del_forbidden = client.delete(f"/tasks/{task_id}", headers=member_headers)
        assert del_forbidden.status_code == 403

        # Admin updates task to Completed and checks completed_at + activity log
        upd_res = client.put(
            f"/tasks/{task_id}",
            json={"status": "Completed", "priority": "Urgent"},
            headers=admin_headers,
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["completed_at"] is not None

        detail_res = client.get(f"/tasks/{task_id}", headers=admin_headers)
        assert detail_res.status_code == 200
        assert len(detail_res.json()["activity_logs"]) >= 3

        # Admin deletes task
        del_res = client.delete(f"/tasks/{task_id}", headers=admin_headers)
        assert del_res.status_code == 200
        assert client.get(f"/tasks/{task_id}", headers=admin_headers).status_code == 404
    finally:
        fastapi_app.dependency_overrides.clear()
