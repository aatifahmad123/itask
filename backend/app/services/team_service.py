"""Business logic for teams."""
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Team, User
from app.schemas import TeamOut


def _to_out(team: Team, member_count: int) -> TeamOut:
    return TeamOut(id=team.id, name=team.name, created_at=team.created_at, member_count=member_count)


def list_teams(db: Session, only_team_id: int | None = None) -> list[TeamOut]:
    stmt = (
        select(Team, func.count(User.id))
        .outerjoin(User, User.team_id == Team.id)
        .group_by(Team.id)
        .order_by(Team.name)
    )
    if only_team_id is not None:
        stmt = stmt.where(Team.id == only_team_id)
    return [_to_out(t, c) for t, c in db.execute(stmt).all()]


def get_team_or_404(db: Session, team_id: int) -> Team:
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Team not found")
    return team


def find_by_name(db: Session, name: str) -> Team | None:
    return db.scalar(select(Team).where(func.lower(Team.name) == name.strip().lower()))


def get_or_create_by_name(db: Session, name: str) -> Team:
    """Used when an admin types a team name while creating a user."""
    team = find_by_name(db, name)
    if team is None:
        team = Team(name=name.strip())
        db.add(team)
        db.flush()
    return team


def create_team(db: Session, name: str) -> TeamOut:
    if find_by_name(db, name):
        raise HTTPException(status.HTTP_409_CONFLICT, "A team with this name already exists")
    team = Team(name=name)
    db.add(team)
    db.commit()
    db.refresh(team)
    return _to_out(team, 0)


def update_team(db: Session, team_id: int, name: str) -> TeamOut:
    team = get_team_or_404(db, team_id)
    existing = find_by_name(db, name)
    if existing and existing.id != team.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "A team with this name already exists")
    team.name = name
    db.commit()
    return list_teams(db, only_team_id=team.id)[0]


def delete_team(db: Session, team_id: int) -> None:
    team = get_team_or_404(db, team_id)
    user_count = db.scalar(select(func.count(User.id)).where(User.team_id == team.id))
    if user_count:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Cannot delete a team that still has users. Reassign or remove them first.",
        )
    db.delete(team)
    db.commit()
