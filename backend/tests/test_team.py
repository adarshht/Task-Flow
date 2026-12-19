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


def test_team_invite_productivity_and_assignments():
    client = _setup_client()
    try:
        admin, admin_headers = _register_and_login(client, "Admin Lead", "admin@taskflow.dev")
        member, member_headers = _register_and_login(client, "Dev One", "dev1@taskflow.dev")

        # Team Member cannot invite
        assert (
            client.post(
                "/team/invite",
                json={
                    "full_name": "Blocked",
                    "email": "blocked@taskflow.dev",
                    "password": "Password123",
                },
                headers=member_headers,
            ).status_code
            == 403
        )

        # Admin creates a project
        proj = client.post(
            "/projects",
            json={"name": "API Platform", "status": "Active"},
            headers=admin_headers,
        ).json()

        # Admin invites a Project Manager into the project
        inv = client.post(
            "/team/invite",
            json={
                "full_name": "Manager Two",
                "email": "pm@taskflow.dev",
                "password": "Password123",
                "role": "Project Manager",
                "project_id": proj["id"],
            },
            headers=admin_headers,
        )
        assert inv.status_code == 201
        pm_user = inv.json()
        assert pm_user["role"] == "Project Manager"
        assert len(pm_user["projects"]) == 1

        # PM logs in and cannot invite an Admin
        pm_login = client.post(
            "/auth/login", json={"email": "pm@taskflow.dev", "password": "Password123"}
        )
        pm_headers = {"Authorization": f"Bearer {pm_login.json()['access_token']}"}
        assert (
            client.post(
                "/team/invite",
                json={
                    "full_name": "Fake Admin",
                    "email": "fakeadmin@taskflow.dev",
                    "password": "Password123",
                    "role": "Admin",
                },
                headers=pm_headers,
            ).status_code
            == 403
        )

        # Assign 2 tasks to member: 1 completed, 1 overdue
        yesterday = (date.today() - timedelta(days=1)).isoformat()
        client.post(
            "/tasks",
            json={
                "title": "Done task",
                "project_id": proj["id"],
                "assignee_id": member["id"],
                "status": "Completed",
            },
            headers=admin_headers,
        )
        client.post(
            "/tasks",
            json={
                "title": "Overdue task",
                "project_id": proj["id"],
                "assignee_id": member["id"],
                "status": "In Progress",
                "due_date": yesterday,
            },
            headers=admin_headers,
        )

        # Check productivity metrics
        team_res = client.get("/team/members", headers=admin_headers)
        assert team_res.status_code == 200
        dev_stats = next(u for u in team_res.json() if u["id"] == member["id"])
        assert dev_stats["assigned_tasks"] == 2
        assert dev_stats["completed_tasks"] == 1
        assert dev_stats["in_progress_tasks"] == 1
        assert dev_stats["overdue_tasks"] == 1
        assert dev_stats["completion_rate"] == 50.0

        # Check assigned tasks endpoint
        tasks_res = client.get(f"/team/members/{member['id']}/tasks", headers=admin_headers)
        assert tasks_res.status_code == 200
        assert len(tasks_res.json()) == 2
    finally:
        fastapi_app.dependency_overrides.clear()
