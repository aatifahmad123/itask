"""Pydantic schemas for request validation and response serialization."""
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models import Role, TaskStatus


# ---------- Teams ----------
class TeamBase(BaseModel):
    name: str = Field(min_length=2, max_length=100)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Team name must be at least 2 characters")
        return v


class TeamCreate(TeamBase):
    pass


class TeamUpdate(TeamBase):
    pass


class TeamOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    created_at: datetime
    member_count: int = 0


class TeamRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str


# ---------- Users ----------
class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: Role
    team_id: int | None
    team: TeamRef | None = None
    is_active: bool
    is_super_admin: bool = False
    created_at: datetime
    updated_at: datetime


class UserWithAvatarOut(UserOut):
    """A user plus their profile photo (built-in avatar path or uploaded data URL).
    Only sent where the photo is shown, so other user lists stay small."""
    avatar: str | None = None


class MeOut(UserWithAvatarOut):
    """The logged-in user (login, /auth/me and the /me endpoints)."""


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: Role


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Role
    # Provide either an existing team_id OR a new team_name (admins may have neither).
    team_id: int | None = None
    team_name: str | None = Field(default=None, max_length=100)

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        return v.strip()

    @model_validator(mode="after")
    def check_team(self):
        if self.team_name is not None:
            self.team_name = self.team_name.strip() or None
        if self.role != Role.ADMIN and self.team_id is None and not self.team_name:
            raise ValueError("Leads and members must be assigned to a team")
        return self


class UserUpdate(BaseModel):
    """All fields optional: only provided fields are updated."""
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    role: Role | None = None
    team_id: int | None = None
    team_name: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None


# ---------- Auth ----------
class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: MeOut


# ---------- Tasks ----------
class TaskBase(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    assigned_to: int
    assigned_date: date
    due_date: date
    status: TaskStatus = TaskStatus.NOT_STARTED
    remarks: str | None = Field(default=None, max_length=2000)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Task title must be at least 2 characters")
        return v

    @model_validator(mode="after")
    def check_dates(self):
        if self.due_date < self.assigned_date:
            raise ValueError("Due date cannot be before the assigned date")
        return self


class TaskCreate(TaskBase):
    pass


class TaskUpdate(TaskBase):
    pass


class TaskProgressUpdate(BaseModel):
    """What a team member may change on a task of their own team."""
    status: TaskStatus
    remarks: str | None = Field(default=None, max_length=2000)


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    assigned_to: int
    assigned_by: int | None
    team_id: int
    assigned_date: date
    due_date: date
    status: TaskStatus
    remarks: str | None
    created_at: datetime
    updated_at: datetime
    assignee: UserBrief
    assigner: UserBrief | None
    team: TeamRef


# ---------- Dashboard stats ----------
class AdminStats(BaseModel):
    total_users: int
    total_teams: int
    total_admins: int  # includes the Super Admin
    total_leads: int
    total_members: int
    total_tasks: int


class TaskStats(BaseModel):
    total: int
    not_started: int
    in_progress: int
    completed: int
    on_hold: int


# ---------- My Space notes ----------
NOTES_MAX_LENGTH = 20000


class NoteUpdate(BaseModel):
    content: str = Field(max_length=NOTES_MAX_LENGTH)


class NoteOut(BaseModel):
    content: str
    updated_at: datetime | None


# ---------- Profile ----------
AVATAR_MAX_BYTES = 200_000  # decoded image size; the browser sends ~20-40 KB


class AvatarUpdate(BaseModel):
    # A built-in avatar path ("/avatars/fox.png") or data:image/(png|jpeg|webp);base64,... - checked in profile_service
    avatar: str = Field(min_length=1, max_length=AVATAR_MAX_BYTES * 4 // 3 + 64)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
