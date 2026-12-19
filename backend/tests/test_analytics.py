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


def test_dashboard_project_productivity_and_admin_analytics():
    client = _setup_client()
    try:
        admin, admin_headers = _register_and_login(client, "Admin Lead", "admin@taskflow.dev")
        member, member_headers = _register_and_login(client, "Member User", "dev@taskflow.dev")

        proj = client.post(
            "/projects",
            json={"name": "Analytics Project", "member_ids": [member["id"]]},
            headers=admin_headers,
        ).json()

        yesterday = (date.today() - timedelta(days=1)).isoformat()
        next_week = (date.today() + timedelta(days=5)).isoformat()

        # 4 tasks: 1 Completed, 1 In Progress (overdue), 1 To Do (upcoming), 1 In Review
        client.post(
            "/tasks",
            json={"title": "T1 Done", "project_id": proj["id"], "status": "Completed"},
            headers=admin_headers,
        )
        client.post(
            "/tasks",
            json={
                "title": "T2 Overdue",
                "project_id": proj["id"],
                "status": "In Progress",
                "due_date": yesterday,
            },
            headers=admin_headers,
        )
        client.post(
            "/tasks",
            json={
                "title": "T3 Upcoming",
                "project_id": proj["id"],
                "status": "To Do",
                "due_date": next_week,
            },
            headers=admin_headers,
        )
        client.post(
            "/tasks",
            json={"title": "T4 Review", "project_id": proj["id"], "status": "In Review"},
            headers=admin_headers,
        )

        # Dashboard metrics
        dash = client.get("/analytics/dashboard", headers=member_headers)
        assert dash.status_code == 200
        d = dash.json()
        assert d["total_projects"] == 1
        assert d["total_tasks"] == 4
        assert d["completed_tasks"] == 1
        assert d["in_progress_tasks"] == 1
        assert d["pending_tasks"] == 2
        assert d["overdue_tasks"] == 1
        assert d["completion_percentage"] == 25.0
        assert len(d["upcoming_deadlines"]) == 1
        assert len(d["recent_activities"]) >= 4

        # Project progress analytics
        proj_stats = client.get("/analytics/projects", headers=admin_headers)
        assert proj_stats.status_code == 200
        assert proj_stats.json()[0]["progress_percentage"] == 25.0

        # Productivity analytics
        prod = client.get("/analytics/productivity", headers=admin_headers)
        assert prod.status_code == 200
        assert len(prod.json()["weekly_productivity"]) == 7

        # Admin analytics RBAC
        assert client.get("/analytics/admin", headers=member_headers).status_code == 403
        admin_res = client.get("/analytics/admin", headers=admin_headers)
        assert admin_res.status_code == 200
        assert admin_res.json()["total_users"] == 2
        assert admin_res.json()["total_tasks"] == 4
    finally:
        fastapi_app.dependency_overrides.clear()
