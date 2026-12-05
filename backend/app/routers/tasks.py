from typing import Literal

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user, require_lead, require_roles
from app.models import Role, TaskStatus, User
from app.schemas import TaskCreate, TaskOut, TaskProgressUpdate, TaskStats, TaskUpdate
from app.services import task_service

router = APIRouter(prefix="/api/tasks", tags=["Tasks"])


@router.get("", response_model=list[TaskOut])
def list_tasks(
    search: str | None = Query(None, max_length=100),
    status_filter: TaskStatus | None = Query(None, alias="status"),
    assigned_to: int | None = None,
    team_id: int | None = Query(None, description="Admin only: filter by team"),
    sort_by: Literal["assigned_date", "due_date", "created_at"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    current: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """All roles may read. Leads and members only ever see their own team's tasks."""
    return task_service.list_tasks(
        db, current, search, status_filter, assigned_to, team_id, sort_by, order
    )


@router.get("/stats", response_model=TaskStats)
def stats(current: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return task_service.task_stats(db, current)


@router.get("/{task_id}", response_model=TaskOut)
def get_task(task_id: int, current: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return task_service.get_task(db, current, task_id)


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(body: TaskCreate, lead: User = Depends(require_lead), db: Session = Depends(get_db)):
    return task_service.create_task(db, lead, body)


@router.put("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: int, body: TaskUpdate, lead: User = Depends(require_lead), db: Session = Depends(get_db)
):
    return task_service.update_task(db, lead, task_id, body)


@router.patch("/{task_id}/progress", response_model=TaskOut)
def update_progress(
    task_id: int,
    body: TaskProgressUpdate,
    user: User = Depends(require_roles(Role.LEAD, Role.MEMBER)),
    db: Session = Depends(get_db),
):
    """Members (and leads) update status and remarks of a task in their own team."""
    return task_service.update_progress(db, user, task_id, body)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, lead: User = Depends(require_lead), db: Session = Depends(get_db)):
    task_service.delete_task(db, lead, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
