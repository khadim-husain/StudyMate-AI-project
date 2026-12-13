import uuid
from unittest.mock import patch
from app.core.config import settings

def test_health_check(client):
    """Test health endpoint returns 200 with database status connected."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["database"] == "connected"

def test_register_success(client):
    """Test registering a new student account."""
    email = f"alex_{uuid.uuid4().hex[:8]}@university.edu"
    response = client.post("/api/v1/auth/register", json={
        "full_name": "Alex Morgan",
        "email": email,
        "password": "password123"
    })
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == email
    assert data["full_name"] == "Alex Morgan"
    assert "password_hash" not in data
    assert "id" in data

def test_register_duplicate_email(client, test_user):
    """Test registering with an already existing email returns 409 Conflict."""
    response = client.post("/api/v1/auth/register", json={
        "full_name": "Another User",
        "email": test_user.email,
        "password": "password123"
    })
    assert response.status_code == 409
    assert "already exists" in response.json()["detail"]

def test_login_success(client, test_user):
    """Test logging in with valid credentials returns access token."""
    response = client.post("/api/v1/auth/login", json={
        "email": test_user.email,
        "password": "password123"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["expires_in_minutes"] > 0

def test_login_invalid_password(client, test_user):
    """Test logging in with incorrect password returns 401."""
    response = client.post("/api/v1/auth/login", json={
        "email": test_user.email,
        "password": "wrong_password_99"
    })
    assert response.status_code == 401
    assert "Invalid email or password" in response.json()["detail"]

def test_get_current_user_profile(client, test_user, auth_headers):
    """Test getting current user profile with valid JWT."""
    response = client.get("/api/v1/auth/me", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == test_user.id
    assert data["email"] == test_user.email

def test_protected_endpoint_without_token(client):
    """Test accessing protected route without token returns 401."""
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401

def test_change_password_success_and_validation(client, auth_headers):
    """Test updating user password with verification of old password."""
    # 1. Wrong old password
    bad_res = client.post(
        "/api/v1/users/change-password",
        json={"current_password": "wrongpassword", "new_password": "newpassword123"},
        headers=auth_headers
    )
    assert bad_res.status_code == 400

    # 2. Correct old password
    ok_res = client.post(
        "/api/v1/users/change-password",
        json={"current_password": "password123", "new_password": "newpassword123"},
        headers=auth_headers
    )
    assert ok_res.status_code == 200
    assert "successfully" in ok_res.json()["message"]

def test_google_auth_new_and_existing_user(client):
    """Test Google OAuth authentication verifies ID token and creates or signs in user."""
    google_email = f"googlestudent_{uuid.uuid4().hex[:6]}@gmail.com"
    google_sub = f"google-sub-{uuid.uuid4().hex[:10]}"
    test_client_id = "test-web-client.apps.googleusercontent.com"

    mock_claims = {
        "iss": "https://accounts.google.com",
        "aud": test_client_id,
        "sub": google_sub,
        "email": google_email,
        "email_verified": True,
        "name": "Google Test Student",
        "picture": "https://lh3.googleusercontent.com/a/test_avatar",
    }

    with patch.object(settings, "GOOGLE_CLIENT_ID_WEB", test_client_id), patch(
        "app.api.auth.id_token.verify_oauth2_token", return_value=mock_claims
    ):
        # 1. New user registration via verified Google ID token
        res1 = client.post("/api/v1/auth/google", json={
            "id_token": "mock.valid.google.id.token.1",
        })
        assert res1.status_code == 200
        data1 = res1.json()
        assert "access_token" in data1
        assert "refresh_token" in data1
        assert data1["token_type"] == "bearer"

        # 2. Existing user login via verified Google ID token
        res2 = client.post("/api/v1/auth/google", json={
            "id_token": "mock.valid.google.id.token.2",
        })
        assert res2.status_code == 200
        data2 = res2.json()
        assert "access_token" in data2


def test_google_auth_rejects_unverified_or_invalid_tokens(client):
    """Ensure unverified email payloads, bad audiences, or invalid tokens are rejected."""
    # Missing id_token must fail validation (422)
    missing_res = client.post("/api/v1/auth/google", json={
        "email": "spoofed@gmail.com",
        "name": "Attacker"
    })
    assert missing_res.status_code == 422

    # Unverified email or audience mismatch must be rejected with 401
    test_client_id = "test-web-client.apps.googleusercontent.com"
    bad_claims = {
        "iss": "https://accounts.google.com",
        "aud": "wrong-client-id.apps.googleusercontent.com",
        "sub": "sub-123",
        "email": "wrong@gmail.com",
        "email_verified": True,
    }
    with patch.object(settings, "GOOGLE_CLIENT_ID_WEB", test_client_id), patch(
        "app.api.auth.id_token.verify_oauth2_token", return_value=bad_claims
    ):
        bad_aud_res = client.post("/api/v1/auth/google", json={
            "id_token": "mock.invalid.audience.token"
        })
        assert bad_aud_res.status_code == 401


def test_refresh_token_lifecycle(client, test_user):
    """Ensure valid refresh tokens rotate into new access/refresh pairs and invalid ones fail."""
    login_res = client.post("/api/v1/auth/login", json={
        "email": test_user.email,
        "password": "password123"
    })
    assert login_res.status_code == 200
    refresh_token = login_res.json()["refresh_token"]
    assert refresh_token

    refresh_res = client.post("/api/v1/auth/refresh", json={
        "refresh_token": refresh_token
    })
    assert refresh_res.status_code == 200
    data = refresh_res.json()
    assert "access_token" in data
    assert "refresh_token" in data

    # Using an access token or forged string as refresh token must fail with 401
    bad_refresh = client.post("/api/v1/auth/refresh", json={
        "refresh_token": data["access_token"]
    })
    assert bad_refresh.status_code == 401

