from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.dependencies.db import get_db
from app.main import app as fastapi_app


def _create_test_client():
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


def test_register_login_me_and_rbac():
    client = _create_test_client()
    try:
        # 1. First user becomes Admin
        r1 = client.post(
            "/auth/register",
            json={
                "full_name": "Admin User",
                "email": "admin@taskflow.dev",
                "password": "StrongPassword123",
            },
        )
        assert r1.status_code == 201
        assert r1.json()["role"] == "Admin"

        # 2. Second user becomes Team Member
        r2 = client.post(
            "/auth/register",
            json={
                "full_name": "Member User",
                "email": "member@taskflow.dev",
                "password": "StrongPassword123",
            },
        )
        assert r2.status_code == 201
        member_id = r2.json()["id"]
        assert r2.json()["role"] == "Team Member"

        # 3. Duplicate email rejected
        r_dup = client.post(
            "/auth/register",
            json={
                "full_name": "Dup User",
                "email": "member@taskflow.dev",
                "password": "StrongPassword123",
            },
        )
        assert r_dup.status_code == 409

        # 4. Login as member
        login_member = client.post(
            "/auth/login",
            json={"email": "member@taskflow.dev", "password": "StrongPassword123"},
        )
        assert login_member.status_code == 200
        member_token = login_member.json()["access_token"]

        # 5. /auth/me works with Bearer token, fails without
        assert client.get("/auth/me").status_code == 401
        me_res = client.get(
            "/auth/me", headers={"Authorization": f"Bearer {member_token}"}
        )
        assert me_res.status_code == 200
        assert me_res.json()["email"] == "member@taskflow.dev"

        # 6. Member cannot escalate own role (403)
        esc_res = client.put(
            f"/users/{member_id}",
            json={"role": "Admin"},
            headers={"Authorization": f"Bearer {member_token}"},
        )
        assert esc_res.status_code == 403

        # 7. Member can update own full_name
        upd_self = client.put(
            f"/users/{member_id}",
            json={"full_name": "Updated Member"},
            headers={"Authorization": f"Bearer {member_token}"},
        )
        assert upd_self.status_code == 200
        assert upd_self.json()["full_name"] == "Updated Member"

        # 8. Admin can promote member to Project Manager
        login_admin = client.post(
            "/auth/login",
            json={"email": "admin@taskflow.dev", "password": "StrongPassword123"},
        )
        admin_token = login_admin.json()["access_token"]
        promote_res = client.put(
            f"/users/{member_id}",
            json={"role": "Project Manager"},
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert promote_res.status_code == 200
        assert promote_res.json()["role"] == "Project Manager"
    finally:
        fastapi_app.dependency_overrides.clear()
