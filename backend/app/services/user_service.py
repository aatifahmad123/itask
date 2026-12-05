"""Business logic for users (admin-managed)."""
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, undefer

from app.core.security import hash_password, set_password
from app.models import Role, Task, Team, User
from app.schemas import AdminStats, UserCreate, UserUpdate
from app.services import team_service


def list_users(
    db: Session, team_id: int | None = None, active_only: bool = False, with_avatars: bool = False
) -> list[User]:
    stmt = select(User).options(joinedload(User.team)).order_by(User.created_at.desc())
    if with_avatars:
        stmt = stmt.options(undefer(User.avatar))  # load photos in the same query
    if team_id is not None:
        stmt = stmt.where(User.team_id == team_id)
    if active_only:
        stmt = stmt.where(User.is_active.is_(True))
    return list(db.scalars(stmt).all())


def get_user_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    return user


def _ensure_email_free(db: Session, email: str, exclude_id: int | None = None) -> None:
    existing = db.scalar(select(User).where(func.lower(User.email) == email.lower()))
    if existing and existing.id != exclude_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "A user with this email already exists")


def _resolve_team(db: Session, team_id: int | None, team_name: str | None) -> Team | None:
    if team_name:
        return team_service.get_or_create_by_name(db, team_name)
    if team_id is not None:
        return team_service.get_team_or_404(db, team_id)
    return None


# ---- Admin management rules ----
# - The Super Admin (users.is_super_admin) is the only one who can create, edit, deactivate or delete admins
#   (including any other admin's own account), or make someone an admin. Regular admins manage leads and
#   members only; like leads and members, they cannot edit their own account here.
# - The Super Admin's account cannot be edited or deleted through this endpoint. They change their own
#   password on the Profile page; name/email (or a lost password) via `python -m app.reset_super_admin`.
# - Everyone changes their own password on the Profile page (which checks the current password),
#   not through this endpoint.
ONLY_SUPER_ADMIN = "Only the Super Admin can manage admin accounts"
SUPER_ADMIN_LOCKED = (
    "The Super Admin's account cannot be edited here. They change their password on their Profile page"
)
OWN_PASSWORD_ON_PROFILE = "Change your own password on your Profile page"


def create_user(db: Session, data: UserCreate, acting_admin: User) -> User:
    if data.role == Role.ADMIN and not acting_admin.is_super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, ONLY_SUPER_ADMIN)
    _ensure_email_free(db, data.email)
    # Admins are not bound to a team.
    team = None if data.role == Role.ADMIN else _resolve_team(db, data.team_id, data.team_name)
    user = User(
        name=data.name,
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        role=data.role,
        team_id=team.id if team else None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user(db: Session, user_id: int, data: UserUpdate, acting_admin: User) -> User:
    user = get_user_or_404(db, user_id)
    fields = data.model_fields_set
    is_self = user.id == acting_admin.id

    # Admin accounts (including your own) and promotions to admin are the Super Admin's to manage.
    if not acting_admin.is_super_admin:
        if user.role == Role.ADMIN:
            raise HTTPException(status.HTTP_403_FORBIDDEN, ONLY_SUPER_ADMIN)
        if "role" in fields and data.role == Role.ADMIN and user.role != Role.ADMIN:
            raise HTTPException(status.HTTP_403_FORBIDDEN, ONLY_SUPER_ADMIN)

    if is_self and "password" in fields and data.password:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, OWN_PASSWORD_ON_PROFILE)

    if user.is_super_admin:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, SUPER_ADMIN_LOCKED)

    # Guard rails so an admin cannot lock themselves out.
    if user.id == acting_admin.id:
        if "role" in fields and data.role != Role.ADMIN:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot change your own role")
        if "is_active" in fields and data.is_active is False:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot deactivate yourself")

    if "name" in fields and data.name:
        user.name = data.name.strip()
    if "email" in fields and data.email:
        _ensure_email_free(db, data.email, exclude_id=user.id)
        user.email = data.email.lower()
    if "password" in fields and data.password:
        set_password(user, data.password)  # also logs out the user's existing sessions
    if "role" in fields and data.role:
        user.role = data.role
    if "is_active" in fields and data.is_active is not None:
        user.is_active = data.is_active
    if user.role == Role.ADMIN:
        user.team_id = None  # admins are not bound to a team (any team fields are ignored)
    else:
        if data.team_name and data.team_name.strip():
            user.team_id = team_service.get_or_create_by_name(db, data.team_name).id
        elif "team_id" in fields:
            user.team_id = team_service.get_team_or_404(db, data.team_id).id if data.team_id else None
        if user.team_id is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Leads and members must be assigned to a team")

    db.commit()
    db.refresh(user)
    return user


def delete_user(db: Session, user_id: int, acting_admin: User) -> None:
    user = get_user_or_404(db, user_id)
    if user.id == acting_admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot delete your own account")
    if user.is_super_admin:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The Super Admin cannot be deleted")
    if user.role == Role.ADMIN and not acting_admin.is_super_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, ONLY_SUPER_ADMIN)
    db.delete(user)
    db.commit()


def admin_stats(db: Session) -> AdminStats:
    def count_role(role: Role) -> int:
        return db.scalar(select(func.count(User.id)).where(User.role == role)) or 0

    return AdminStats(
        total_users=db.scalar(select(func.count(User.id))) or 0,
        total_teams=db.scalar(select(func.count(Team.id))) or 0,
        total_admins=count_role(Role.ADMIN),
        total_leads=count_role(Role.LEAD),
        total_members=count_role(Role.MEMBER),
        total_tasks=db.scalar(select(func.count(Task.id))) or 0,
    )
