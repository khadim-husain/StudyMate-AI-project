import os
import uuid
import mimetypes
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.config import settings
from app.core.dependencies import get_current_user
from app.services.storage_service import storage_service
from app.core.security import verify_password, hash_password
from app.models.user import User
from app.models.preferences import UserPreference
from app.schemas.user import (
    UserResponse,
    UserUpdate,
    PasswordChangeRequest,
    UserPreferenceResponse,
    UserPreferenceUpdate
)

router = APIRouter(prefix="/users", tags=["Users"])

ALLOWED_AVATAR_TYPES = {"image/jpeg", "image/png", "image/webp", "image/jpg", "image/gif"}
ALLOWED_AVATAR_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


def _cleanup_avatar(avatar_url: str | None) -> None:
    """Safely remove an older locally-stored or S3/R2-stored avatar file."""
    if not avatar_url:
        return
    if not (avatar_url.startswith("/uploads/avatars/") or avatar_url.startswith("/api/v1/users/avatars/")):
        return
    filename = os.path.basename(avatar_url)
    if not filename:
        return
    avatars_dir = os.path.realpath(os.path.join(settings.UPLOAD_DIR, "avatars"))
    candidate = os.path.realpath(os.path.join(avatars_dir, filename))
    if candidate.startswith(avatars_dir + os.sep) and os.path.isfile(candidate):
        try:
            os.remove(candidate)
        except OSError:
            pass
    s3_uri = storage_service.build_s3_uri("avatars", filename)
    if s3_uri:
        storage_service.delete_file(s3_uri)
        try:
            os.remove(candidate)
        except OSError:
            pass


@router.get("/me", response_model=UserResponse)
def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get authenticated user's profile information."""
    return current_user

@router.patch("/me", response_model=UserResponse)
def update_profile(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Update current user's profile details with duplicate email validation."""
    if payload.email is not None:
        new_email = payload.email.lower().strip()
        if new_email != current_user.email:
            existing = db.query(User).filter(User.email == new_email, User.id != current_user.id).first()
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This email address is already in use by another account."
                )
            current_user.email = new_email

    if payload.full_name is not None:
        trimmed = payload.full_name.strip()
        if len(trimmed) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Full name must be at least 2 characters long."
            )
        current_user.full_name = trimmed

    if payload.bio is not None:
        current_user.bio = payload.bio.strip() or None

    if payload.institution is not None:
        current_user.institution = payload.institution.strip() or None

    if payload.study_field is not None:
        current_user.study_field = payload.study_field.strip() or None

    if payload.academic_level is not None:
        trimmed_level = payload.academic_level.strip()
        if not trimmed_level:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Academic level cannot be empty."
            )
        current_user.academic_level = trimmed_level

    if "avatar_url" in payload.model_fields_set:
        if not payload.avatar_url:
            _cleanup_avatar(current_user.avatar_url)
            current_user.avatar_url = None
        else:
            current_user.avatar_url = payload.avatar_url

    db.commit()
    db.refresh(current_user)
    return current_user

@router.post("/avatar", response_model=UserResponse)
async def upload_user_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Upload and set authenticated user profile avatar image."""
    content_type = (file.content_type or "").lower()
    ext = os.path.splitext(file.filename or "")[1].lower()
    has_valid_type = any(t in content_type for t in ALLOWED_AVATAR_TYPES)
    has_valid_ext = ext in ALLOWED_AVATAR_EXTS
    if not has_valid_type and not has_valid_ext:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid image format. Allowed formats: PNG, JPEG, WEBP."
        )

    content = await file.read()
    if len(content) > 5 * 1024 * 1024:  # 5MB max
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Avatar image size cannot exceed 5MB."
        )

    # Save via StorageService (S3/R2 cloud storage when configured, or local uploads/avatars)
    safe_ext = ext if has_valid_ext else ".png"
    safe_filename = f"{current_user.id}_{uuid.uuid4().hex[:8]}{safe_ext}"
    stored_path = storage_service.save_file(
        content,
        safe_filename,
        content_type=content_type or "image/jpeg",
        folder="avatars",
    )

    previous_avatar = current_user.avatar_url
    avatar_url = (
        f"/api/v1/users/avatars/{safe_filename}"
        if stored_path.startswith("s3://")
        else f"/uploads/avatars/{safe_filename}"
    )
    current_user.avatar_url = avatar_url
    db.commit()
    db.refresh(current_user)
    _cleanup_avatar(previous_avatar)
    return current_user


@router.post("/me/profile-picture", response_model=UserResponse)
async def upload_profile_picture_alias(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Alias route for uploading authenticated user's profile picture."""
    return await upload_user_avatar(file=file, db=db, current_user=current_user)


@router.get("/avatars/{filename}")
def get_user_avatar(filename: str):
    """Serve stored user avatar from Cloud Object Storage (S3/R2) or local uploads."""
    safe_name = os.path.basename(filename)
    if not safe_name or safe_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename.")

    file_bytes = None
    s3_uri = storage_service.build_s3_uri("avatars", safe_name)
    if s3_uri:
        file_bytes = storage_service.get_file_bytes(s3_uri)

    if file_bytes is None:
        local_path = os.path.join(settings.UPLOAD_DIR, "avatars", safe_name)
        file_bytes = storage_service.get_file_bytes(local_path)

    if file_bytes is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Avatar image not found.")

    mime_type, _ = mimetypes.guess_type(safe_name)
    return Response(
        content=file_bytes,
        media_type=mime_type or "image/jpeg",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.delete("/avatar", response_model=UserResponse)
def remove_user_avatar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Remove the authenticated user's custom avatar and revert to default initials."""
    _cleanup_avatar(current_user.avatar_url)
    current_user.avatar_url = None
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Securely change or set the authenticated user's password."""
    if len(payload.new_password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be at least 6 characters long."
        )

    if current_user.password_hash:
        if not payload.current_password or not verify_password(payload.current_password, current_user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect."
            )
        if payload.current_password == payload.new_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="New password must be different from current password."
            )

    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}

@router.get("/preferences", response_model=UserPreferenceResponse)
def get_user_preferences(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get authenticated user settings and preferences (auto-created if missing)."""
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(
            user_id=current_user.id,
            notifications_enabled=True,
            study_reminders=True,
            task_deadline_reminders=True,
            quiz_reminders=True,
            daily_study_goals=True,
            doc_processing_notifications=True,
            theme="system",
            language="en",
            daily_goal_hours=2,
            study_reminder_time="18:00"
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref

@router.put("/preferences", response_model=UserPreferenceResponse)
def update_user_preferences(
    payload: UserPreferenceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Update notification, theme, and language preferences in database."""
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)

    for field, val in payload.model_dump(exclude_unset=True).items():
        if val is not None:
            setattr(pref, field, val)

    db.commit()
    db.refresh(pref)
    return pref
