"""OPTIONAL: load sample teams, users and tasks for local exploration.

Usage (Docker):  docker compose exec backend python -m app.seed_demo
Usage (local):   python -m app.seed_demo

Creates two teams, a lead and two members per team, and a handful of tasks.
All demo users share the password from DEMO_PASSWORD (default: Demo@12345).
Skips anything that already exists. Do not run this against a production database.
"""
import os
from datetime import date, timedelta

from sqlalchemy import func, select

from app.core.security import hash_password
from app.database import SessionLocal
from app.models import Role, Task, TaskStatus, Team, User

PASSWORD = os.getenv("DEMO_PASSWORD", "Demo@12345")

TEAMS = {
    "Engineering": {
        "lead": ("Priya Sharma", "priya@itask.com"),
        "members": [("Rahul Verma", "rahul@itask.com"), ("Sara Khan", "sara@itask.com")],
        "tasks": [
            ("Set up CI pipeline", 0, -6, 2, TaskStatus.IN_PROGRESS, "GitHub Actions draft ready"),
            ("Fix login redirect bug", 1, -4, -1, TaskStatus.NOT_STARTED, "Reported by QA"),
            ("Write API integration tests", 0, -10, -2, TaskStatus.COMPLETED, "Merged"),
            ("Upgrade PostgreSQL to 16", 1, -2, 12, TaskStatus.ON_HOLD, "Waiting for maintenance window"),
        ],
    },
    "Marketing": {
        "lead": ("Daniel Brooks", "daniel@itask.com"),
        "members": [("Aisha Patel", "aisha@itask.com"), ("Tom Lee", "tom@itask.com")],
        "tasks": [
            ("Plan Q1 campaign", 0, -3, 7, TaskStatus.IN_PROGRESS, None),
            ("Update website copy", 1, -1, 5, TaskStatus.NOT_STARTED, "Use new brand voice"),
            ("Newsletter December issue", 0, -12, -5, TaskStatus.COMPLETED, "Sent to 4,200 subscribers"),
        ],
    },
}


def get_or_create_user(db, name, email, role, team_id):
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None:
        user = User(name=name, email=email, role=role, team_id=team_id,
                    hashed_password=hash_password(PASSWORD), is_active=True)
        db.add(user)
        db.flush()
    return user


def main():
    today = date.today()
    with SessionLocal() as db:
        for team_name, spec in TEAMS.items():
            team = db.scalar(select(Team).where(Team.name == team_name))
            if team is None:
                team = Team(name=team_name)
                db.add(team)
                db.flush()
            lead = get_or_create_user(db, *spec["lead"], Role.LEAD, team.id)
            members = [get_or_create_user(db, n, e, Role.MEMBER, team.id) for n, e in spec["members"]]
            if db.scalar(select(func.count(Task.id)).where(Task.team_id == team.id)):
                continue  # team already has tasks
            for title, who, start, due, status, remarks in spec["tasks"]:
                db.add(Task(title=title, assigned_to=members[who].id, assigned_by=lead.id, team_id=team.id,
                            assigned_date=today + timedelta(days=start), due_date=today + timedelta(days=due),
                            status=status, remarks=remarks))
        db.commit()
    print(f"[demo] Demo data ready. All demo users use the password: {PASSWORD}")
    for team_name, spec in TEAMS.items():
        print(f"  {team_name}: lead {spec['lead'][1]}, members " + ", ".join(e for _, e in spec["members"]))


if __name__ == "__main__":
    main()
