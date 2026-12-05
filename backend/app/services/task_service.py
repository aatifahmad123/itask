"""Business logic for tasks, including team-level data isolation."""
from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models import Role, Task, TaskStatus, User
from app.schemas import TaskCreate, TaskProgressUpdate, TaskStats, TaskUpdate

SORTABLE = {"assigned_date": Task.assigned_date, "due_date": Task.due_date, "created_at": Task.created_at}


def _scope_team_id(user: User) -> int | None:
    """Admins see everything (None = no restriction); others see only their own team."""
    if user.role == Role.ADMIN:
        return None
    if user.team_id is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not assigned to a team")
    return user.team_id


def _base_query():
    return select(Task).options(
        joinedload(Task.assignee), joinedload(Task.assigner), joinedload(Task.team)
    )


def list_tasks(
    db: Session,
    user: User,
    search: str | None = None,
    status_filter: TaskStatus | None = None,
    assigned_to: int | None = None,
    team_id: int | None = None,
    sort_by: str = "created_at",
    order: str = "desc",
) -> list[Task]:
    stmt = _base_query()
    scope = _scope_team_id(user)
    if scope is not None:
        stmt = stmt.where(Task.team_id == scope)
    elif team_id is not None:  # admin-only optional filter
        stmt = stmt.where(Task.team_id == team_id)

    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.join(User, User.id == Task.assigned_to).where(
            or_(Task.title.ilike(like), Task.remarks.ilike(like), User.name.ilike(like))
        )
    if status_filter:
        stmt = stmt.where(Task.status == status_filter)
    if assigned_to:
        stmt = stmt.where(Task.assigned_to == assigned_to)

    col = SORTABLE.get(sort_by, Task.created_at)
    stmt = stmt.order_by(col.asc() if order == "asc" else col.desc(), Task.id.desc())
    return list(db.scalars(stmt).unique().all())


def get_task(db: Session, user: User, task_id: int) -> Task:
    task = db.scalar(_base_query().where(Task.id == task_id))
    scope = _scope_team_id(user)
    # Return 404 (not 403) for other teams' tasks so we don't leak their existence.
    if task is None or (scope is not None and task.team_id != scope):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    return task


def _validate_assignee(db: Session, lead: User, assignee_id: int) -> User:
    assignee = db.get(User, assignee_id)
    if (
        assignee is None
        or assignee.team_id != lead.team_id
        or assignee.role == Role.ADMIN
        or not assignee.is_active
    ):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Tasks can only be assigned to active members of your team"
        )
    return assignee


def create_task(db: Session, lead: User, data: TaskCreate) -> Task:
    team_id = _scope_team_id(lead)
    _validate_assignee(db, lead, data.assigned_to)
    task = Task(**data.model_dump(), assigned_by=lead.id, team_id=team_id)
    db.add(task)
    db.commit()
    return get_task(db, lead, task.id)


def update_task(db: Session, lead: User, task_id: int, data: TaskUpdate) -> Task:
    task = get_task(db, lead, task_id)
    if data.assigned_to != task.assigned_to:
        _validate_assignee(db, lead, data.assigned_to)
        task.assigned_by = lead.id  # reassigned by this lead
    for field, value in data.model_dump().items():
        setattr(task, field, value)
    db.commit()
    db.expire(task)
    return get_task(db, lead, task_id)


def update_progress(db: Session, user: User, task_id: int, data: TaskProgressUpdate) -> Task:
    """Status/remarks update. get_task() already limits the user to their own team's tasks."""
    task = get_task(db, user, task_id)
    task.status = data.status
    task.remarks = data.remarks.strip() if data.remarks and data.remarks.strip() else None
    db.commit()
    db.expire(task)
    return get_task(db, user, task_id)


def delete_task(db: Session, lead: User, task_id: int) -> None:
    task = get_task(db, lead, task_id)
    db.delete(task)
    db.commit()


def task_stats(db: Session, user: User) -> TaskStats:
    scope = _scope_team_id(user)
    stmt = select(
        func.count(Task.id),
        *(func.count(case((Task.status == s, 1))) for s in TaskStatus),
    )
    if scope is not None:
        stmt = stmt.where(Task.team_id == scope)
    total, *per_status = db.execute(stmt).one()
    return TaskStats(total=total, **{s.value: n for s, n in zip(TaskStatus, per_status)})
