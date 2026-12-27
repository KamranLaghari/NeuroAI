"""Account authentication tests."""


def test_register_login_me_and_logout(client):
    register = client.post(
        "/api/auth/register",
        json={"name": "Auth Test", "email": "auth_test@gmail.com", "password": "StrongPass123"},
    )
    assert register.status_code == 201, register.text
    token = register.json()["token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "auth_test@gmail.com"

    login = client.post(
        "/api/auth/login",
        json={"email": "auth_test@gmail.com", "password": "StrongPass123"},
    )
    assert login.status_code == 200

    logout = client.post(
        "/api/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert logout.status_code == 204
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_auth_rejects_invalid_credentials(client):
    assert client.post(
        "/api/auth/login",
        json={"email": "missing@gmail.com", "password": "not-the-password"},
    ).status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_register_requires_unique_email(client):
    payload = {"name": "Duplicate", "email": "duplicate_auth@gmail.com", "password": "StrongPass123"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409
