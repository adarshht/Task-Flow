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


def test_project_crud_members_progress_and_rbac():
    client = _setup_client()
    try:
        admin, admin_headers = _register_and_login(client, "Admin User", "admin@taskflow.dev")
        member, member_headers = _register_and_login(client, "Member User", "member@taskflow.dev")
        outsider, outsider_headers = _register_and_login(client, "Outsider", "other@taskflow.dev")

        # Team Member cannot create projects
        forbidden = client.post(
            "/projects",
            json={"name": "Unauthorized Project"},
            headers=member_headers,
        )
        assert forbidden.status_code == 403

        # Admin creates project with member
        create_res = client.post(
            "/projects",
            json={
                "name": "Mobile Redesign",
                "description": "Revamp mobile navigation",
                "status": "Active",
                "start_date": "2026-12-01",
                "deadline": "2026-12-30",
                "manager_id": admin["id"],
                "member_ids": [member["id"]],
            },
            headers=admin_headers,
        )
        assert create_res.status_code == 201
        project_id = create_res.json()["id"]

        # Create 2 tasks inside project (1 completed, 1 todo -> 50% progress)
        t1 = client.post(
            "/tasks",
            json={"title": "Design tokens", "project_id": project_id, "status": "Completed"},
            headers=admin_headers,
        )
        t2 = client.post(
            "/tasks",
            json={"title": "Navigation drawer", "project_id": project_id, "status": "To Do"},
            headers=admin_headers,
        )
        assert t1.status_code == 201 and t2.status_code == 201

        # Member can view project detail and see 50% progress + 2 tasks
        detail_res = client.get(f"/projects/{project_id}", headers=member_headers)
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert detail["total_tasks"] == 2
        assert detail["completed_tasks"] == 1
        assert detail["progress_percentage"] == 50.0
        assert len(detail["tasks"]) == 2

        # Outsider cannot view project
        assert client.get(f"/projects/{project_id}", headers=outsider_headers).status_code == 403

        # Add & remove outsider as member
        add_res = client.post(
            f"/projects/{project_id}/members",
            json={"user_id": outsider["id"], "member_role": "QA"},
            headers=admin_headers,
        )
        assert add_res.status_code == 200
        assert client.get(f"/projects/{project_id}", headers=outsider_headers).status_code == 200

        rem_res = client.delete(
            f"/projects/{project_id}/members/{outsider['id']}",
            headers=admin_headers,
        )
        assert rem_res.status_code == 200
        assert client.get(f"/projects/{project_id}", headers=outsider_headers).status_code == 403

        # Update & delete project
        upd_res = client.put(
            f"/projects/{project_id}",
            json={"status": "Completed"},
            headers=admin_headers,
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["status"] == "Completed"

        del_res = client.delete(f"/projects/{project_id}", headers=admin_headers)
        assert del_res.status_code == 200
        assert client.get(f"/projects/{project_id}", headers=admin_headers).status_code == 404
    finally:
        fastapi_app.dependency_overrides.clear()
