from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_admin, require_roles
from app.models import Role, User
from app.schemas import AdminStats, UserCreate, UserOut, UserUpdate, UserWithAvatarOut
from app.services import user_service

router = APIRouter(prefix="/api/users", tags=["Users"])


@router.get("", response_model=list[UserOut])
def list_users(current: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Admins get every user. Leads and members get only the active users of their own team
    (used for the "Assigned To" picker and the member filter)."""
    if current.role == Role.ADMIN:
        return user_service.list_users(db)
    if current.team_id is None:
        return []
    return user_service.list_users(db, team_id=current.team_id, active_only=True)


@router.get("/team-members", response_model=list[UserWithAvatarOut])
def team_members(
    current: User = Depends(require_roles(Role.LEAD, Role.MEMBER)), db: Session = Depends(get_db)
):
    """Active users of your own team, with their profile photos (for the Team Members page)."""
    if current.team_id is None:
        return []
    return user_service.list_users(db, team_id=current.team_id, active_only=True, with_avatars=True)


@router.get("/stats", response_model=AdminStats)
def admin_stats(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return user_service.admin_stats(db)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return user_service.create_user(db, body, admin)


@router.put("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int, body: UserUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    return user_service.update_user(db, user_id, body, admin)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user_service.delete_user(db, user_id, admin)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
