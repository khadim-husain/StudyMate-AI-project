import io
import os
import uuid
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient
from app.core.config import settings

def get_auth_header(client: TestClient, email: str, password: str = "Password123!"):
    login_res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

def test_profile_update_and_duplicate_email(client: TestClient):
    uid1 = uuid.uuid4().hex[:8]
    email1 = f"user_{uid1}@example.com"
    r1 = client.post("/api/v1/auth/register", json={
        "full_name": "Original User",
        "email": email1,
        "password": "Password123!"
    })
    assert r1.status_code == 201
    headers1 = get_auth_header(client, email1)

    # Register user 2
    uid2 = uuid.uuid4().hex[:8]
    email2 = f"user_{uid2}@example.com"
    r2 = client.post("/api/v1/auth/register", json={
        "full_name": "Second User",
        "email": email2,
        "password": "Password123!"
    })
    assert r2.status_code == 201

    # Update profile fields for user 1
    update_res = client.patch("/api/v1/users/me", headers=headers1, json={
        "full_name": "Updated Name",
        "bio": "Preparing for Machine Learning finals",
        "institution": "State University",
        "study_field": "Computer Science",
        "academic_level": "Graduate",
    })
    assert update_res.status_code == 200
    updated_user = update_res.json()
    assert updated_user["full_name"] == "Updated Name"
    assert updated_user["bio"] == "Preparing for Machine Learning finals"
    assert updated_user["institution"] == "State University"
    assert updated_user["study_field"] == "Computer Science"
    assert updated_user["academic_level"] == "Graduate"
    assert updated_user["has_password"] is True

    # Attempt to change user 1's email to user 2's email (duplicate)
    dup_res = client.patch("/api/v1/users/me", headers=headers1, json={
        "email": email2
    })
    assert dup_res.status_code == 400
    assert "already in use" in dup_res.json()["detail"]

def test_avatar_upload_serve_and_remove(client: TestClient):
    uid = uuid.uuid4().hex[:8]
    email = f"avatar_{uid}@example.com"
    reg = client.post("/api/v1/auth/register", json={
        "full_name": "Avatar User",
        "email": email,
        "password": "Password123!"
    })
    assert reg.status_code == 201
    headers = get_auth_header(client, email)

    # Create dummy PNG image bytes
    fake_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4"
    files = {"file": ("avatar.png", io.BytesIO(fake_png), "image/png")}

    res = client.post("/api/v1/users/me/profile-picture", headers=headers, files=files)
    assert res.status_code == 200
    data = res.json()
    assert data["avatar_url"] is not None
    assert data["avatar_url"].startswith("/uploads/avatars/")

    # Confirm static route AND API avatar proxy serve the uploaded avatar
    img_res = client.get(data["avatar_url"])
    assert img_res.status_code == 200
    assert img_res.content == fake_png

    proxy_res = client.get(f"/api/v1/users/avatars/{os.path.basename(data['avatar_url'])}")
    assert proxy_res.status_code == 200
    assert proxy_res.content == fake_png

    # Remove avatar and verify avatar_url resets cleanly
    del_res = client.delete("/api/v1/users/avatar", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["avatar_url"] is None

def test_user_preferences_lifecycle(client: TestClient):
    uid = uuid.uuid4().hex[:8]
    email = f"prefs_{uid}@example.com"
    reg = client.post("/api/v1/auth/register", json={
        "full_name": "Prefs User",
        "email": email,
        "password": "Password123!"
    })
    assert reg.status_code == 201
    headers = get_auth_header(client, email)

    # GET default preferences
    get_res = client.get("/api/v1/users/preferences", headers=headers)
    assert get_res.status_code == 200
    prefs = get_res.json()
    assert prefs["theme"] == "system"
    assert prefs["notifications_enabled"] is True
    assert prefs["daily_goal_hours"] == 2
    assert prefs["study_reminder_time"] == "18:00"

    # PUT updated preferences
    put_res = client.put("/api/v1/users/preferences", headers=headers, json={
        "theme": "dark",
        "language": "es",
        "quiz_reminders": False,
        "daily_goal_hours": 4,
        "study_reminder_time": "20:30"
    })
    assert put_res.status_code == 200
    updated = put_res.json()
    assert updated["theme"] == "dark"
    assert updated["language"] == "es"
    assert updated["quiz_reminders"] is False
    assert updated["study_reminders"] is True
    assert updated["daily_goal_hours"] == 4
    assert updated["study_reminder_time"] == "20:30"


def test_google_user_can_set_initial_password(client: TestClient):
    uid = uuid.uuid4().hex[:8]
    email = f"google_pw_{uid}@gmail.com"
    test_client_id = "test-web-client.apps.googleusercontent.com"
    mock_claims = {
        "iss": "https://accounts.google.com",
        "aud": test_client_id,
        "sub": f"sub_{uid}",
        "email": email,
        "email_verified": True,
        "name": "Google User",
    }
    with patch.object(settings, "GOOGLE_CLIENT_ID_WEB", test_client_id), patch(
        "app.api.auth.id_token.verify_oauth2_token", return_value=mock_claims
    ):
        g_res = client.post("/api/v1/auth/google", json={
            "id_token": "mock.valid.google.token.pw"
        })
    assert g_res.status_code == 200
    token = g_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_res = client.get("/api/v1/users/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["has_password"] is False

    set_pw = client.post(
        "/api/v1/users/change-password",
        headers=headers,
        json={"new_password": "NewSecurePassword1!"}
    )
    assert set_pw.status_code == 200

    me_after = client.get("/api/v1/users/me", headers=headers)
    assert me_after.status_code == 200
    assert me_after.json()["has_password"] is True

def test_support_ticket_submission_and_retrieval(client: TestClient):
    uid = uuid.uuid4().hex[:8]
    email = f"support_{uid}@example.com"
    reg = client.post("/api/v1/auth/register", json={
        "full_name": "Support User",
        "email": email,
        "password": "Password123!"
    })
    assert reg.status_code == 201
    headers = get_auth_header(client, email)

    # Submit ticket
    ticket_res = client.post("/api/v1/support/tickets", headers=headers, json={
        "subject": "PDF Upload timeout inquiry",
        "category": "documents",
        "description": "How large can textbooks be before indexing takes more than a minute?"
    })
    assert ticket_res.status_code == 201
    ticket = ticket_res.json()
    assert ticket["id"] is not None
    assert ticket["status"] == "open"

    # Get tickets
    list_res = client.get("/api/v1/support/tickets", headers=headers)
    assert list_res.status_code == 200
    tickets = list_res.json()
    assert len(tickets) >= 1
    assert tickets[0]["subject"] == "PDF Upload timeout inquiry"
