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


def test_comments_and_notifications_lifecycle():
    client = _setup_client()
    try:
        admin, admin_headers = _register_and_login(client, "Admin Lead", "admin@taskflow.dev")
        member, member_headers = _register_and_login(client, "Member Dev", "dev@taskflow.dev")

        tomorrow = (date.today() + timedelta(days=1)).isoformat()

        # Assign task due tomorrow to member -> generates task_assigned notification
        task_res = client.post(
            "/tasks",
            json={
                "title": "Finalize API docs",
                "assignee_id": member["id"],
                "due_date": tomorrow,
                "status": "In Progress",
            },
            headers=admin_headers,
        )
        assert task_res.status_code == 201
        task_id = task_res.json()["id"]

        # Admin comments on task -> generates task_comment notification for member
        comment_res = client.post(
            f"/tasks/{task_id}/comments",
            json={"content": "Please include Postman examples."},
            headers=admin_headers,
        )
        assert comment_res.status_code == 201
        assert comment_res.json()["author"]["id"] == admin["id"]

        # List comments
        list_comments = client.get(f"/tasks/{task_id}/comments", headers=member_headers)
        assert list_comments.status_code == 200
        assert len(list_comments.json()) == 1

        # Fetch member notifications -> should have assigned + comment + approaching deadline = 3 unread
        notif_res = client.get("/notifications", headers=member_headers)
        assert notif_res.status_code == 200
        notif_data = notif_res.json()
        assert notif_data["unread_count"] == 3
        notif_types = {n["type"] for n in notif_data["notifications"]}
        assert {"task_assigned", "task_comment", "deadline_approaching"}.issubset(notif_types)

        first_notif_id = notif_data["notifications"][0]["id"]

        # Admin cannot mark member's notification as read
        assert (
            client.patch(
                f"/notifications/{first_notif_id}/read", headers=admin_headers
            ).status_code
            == 403
        )

        # Member marks one notification as read
        read_res = client.patch(
            f"/notifications/{first_notif_id}/read", headers=member_headers
        )
        assert read_res.status_code == 200
        assert read_res.json()["is_read"] is True

        # Unread count drops to 2
        assert client.get("/notifications", headers=member_headers).json()["unread_count"] == 2

        # Mark all read drops unread count to 0
        assert client.patch("/notifications/read-all", headers=member_headers).status_code == 200
        assert client.get("/notifications", headers=member_headers).json()["unread_count"] == 0
    finally:
        fastapi_app.dependency_overrides.clear()
