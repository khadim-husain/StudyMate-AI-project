from pydantic import BaseModel, EmailStr, ConfigDict, Field
from datetime import datetime

class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    full_name: str
    email: EmailStr
    avatar_url: str | None = None
    bio: str | None = None
    institution: str | None = None
    study_field: str | None = None
    academic_level: str = "Undergraduate"
    auth_provider: str = "local"
    email_verified: bool = False
    has_password: bool = True
    created_at: datetime
    updated_at: datetime

class UserUpdate(BaseModel):
    full_name: str | None = None
    email: EmailStr | None = None
    avatar_url: str | None = None
    bio: str | None = Field(default=None, max_length=500)
    institution: str | None = Field(default=None, max_length=150)
    study_field: str | None = Field(default=None, max_length=120)
    academic_level: str | None = Field(default=None, max_length=60)

class PasswordChangeRequest(BaseModel):
    current_password: str | None = None
    new_password: str = Field(..., min_length=6)

class UserPreferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    notifications_enabled: bool
    study_reminders: bool
    task_deadline_reminders: bool
    quiz_reminders: bool
    daily_study_goals: bool
    doc_processing_notifications: bool
    theme: str
    language: str
    daily_goal_hours: int = 2
    study_reminder_time: str = "18:00"

class UserPreferenceUpdate(BaseModel):
    notifications_enabled: bool | None = None
    study_reminders: bool | None = None
    task_deadline_reminders: bool | None = None
    quiz_reminders: bool | None = None
    daily_study_goals: bool | None = None
    doc_processing_notifications: bool | None = None
    theme: str | None = None
    language: str | None = None
    daily_goal_hours: int | None = Field(default=None, ge=1, le=16)
    study_reminder_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
