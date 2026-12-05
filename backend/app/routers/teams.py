from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_admin
from app.models import Role, User
from app.schemas import TeamCreate, TeamOut, TeamUpdate
from app.services import team_service

router = APIRouter(prefix="/api/teams", tags=["Teams"])


@router.get("", response_model=list[TeamOut])
def list_teams(current: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Admins see all teams; everyone else sees only their own team."""
    if current.role == Role.ADMIN:
        return team_service.list_teams(db)
    if current.team_id is None:
        return []
    return team_service.list_teams(db, only_team_id=current.team_id)


@router.post("", response_model=TeamOut, status_code=status.HTTP_201_CREATED)
def create_team(body: TeamCreate, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    return team_service.create_team(db, body.name)


@router.put("/{team_id}", response_model=TeamOut)
def update_team(
    team_id: int, body: TeamUpdate, _: User = Depends(require_admin), db: Session = Depends(get_db)
):
    return team_service.update_team(db, team_id, body.name)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team(team_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    team_service.delete_team(db, team_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
