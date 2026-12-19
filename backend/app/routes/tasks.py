from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user
from app.dependencies.db import get_db
from app.models.enums import TaskPriority, TaskStatus
from app.models.user import User
from app.schemas.task import (
    TaskCreate,
    TaskDetailResponse,
    TaskResponse,
    TaskStatusUpdate,
    TaskUpdate,
)
from app.services import task_service

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.post(
    "",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new task",
)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return task_service.create_task(db, payload, current_user)


@router.get(
    "",
    response_model=List[TaskResponse],
    summary="List tasks with search, filter, and sorting",
)
def list_tasks(
    search: Optional[str] = Query(default=None, description="Search title, description, or labels"),
    status_filter: Optional[TaskStatus] = Query(default=None, alias="status"),
    priority: Optional[TaskPriority] = Query(default=None),
    project_id: Optional[int] = Query(default=None),
    assignee_id: Optional[int] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    overdue: Optional[bool] = Query(default=None),
    sort_by: str = Query(default="created_at", pattern="^(created_at|due_date|priority|title|status)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return task_service.list_tasks(
        db=db,
        current_user=current_user,
        search=search,
        status_filter=status_filter,
        priority_filter=priority,
        project_id=project_id,
        assignee_id=assignee_id,
        category_id=category_id,
        overdue=overdue,
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.get(
    "/{task_id}",
    response_model=TaskDetailResponse,
    summary="Get full details of a task including activity history",
)
def get_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return task_service.get_task_detail(db, task_id, current_user)


@router.put(
    "/{task_id}",
    response_model=TaskResponse,
    summary="Update a task",
)
def update_task(
    task_id: int,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return task_service.update_task(db, task_id, payload, current_user)


@router.patch(
    "/{task_id}/status",
    response_model=TaskResponse,
    summary="Update task status (and optional Kanban position)",
)
def update_task_status(
    task_id: int,
    payload: TaskStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return task_service.update_task_status(db, task_id, payload, current_user)


@router.delete(
    "/{task_id}",
    summary="Delete a task",
)
def delete_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return task_service.delete_task(db, task_id, current_user)
