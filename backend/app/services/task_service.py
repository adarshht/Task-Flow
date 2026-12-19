from datetime import date, datetime, timezone
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy import asc, case, desc, or_
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.category import Category
from app.models.enums import ProjectStatus, TaskPriority, TaskStatus, UserRole
from app.models.notification import Notification
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.task import TaskCreate, TaskStatusUpdate, TaskUpdate


def log_activity(
    db: Session,
    action: str,
    user_id: Optional[int],
    project_id: Optional[int] = None,
    task_id: Optional[int] = None,
    details: Optional[str] = None,
) -> ActivityLog:
    entry = ActivityLog(
        action=action,
        details=details,
        user_id=user_id,
        project_id=project_id,
        task_id=task_id,
    )
    db.add(entry)
    return entry


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notif_type: str = "info",
    related_task_id: Optional[int] = None,
    related_project_id: Optional[int] = None,
) -> Notification:
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        type=notif_type,
        related_task_id=related_task_id,
        related_project_id=related_project_id,
    )
    db.add(notification)
    return notification


def _is_project_member(db: Session, project: Project, user: User) -> bool:
    if user.role == UserRole.ADMIN:
        return True
    if project.manager_id == user.id or project.created_by == user.id:
        return True
    membership = (
        db.query(ProjectMember.id)
        .filter(
            ProjectMember.project_id == project.id,
            ProjectMember.user_id == user.id,
        )
        .first()
    )
    return membership is not None


def _resolve_project_for_task(
    db: Session, project_id: Optional[int], current_user: User
) -> Project:
    if project_id is not None:
        project = db.query(Project).filter(Project.id == project_id).first()
        if project is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Project not found",
            )
        if not _is_project_member(db, project, current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this project",
            )
        return project

    # Fallback default workspace project so tasks can be created smoothly in Phase 6
    default_project = db.query(Project).filter(Project.name == "General Workspace").first()
    if default_project is None:
        default_project = Project(
            name="General Workspace",
            description="Default workspace project for standalone tasks.",
            status=ProjectStatus.ACTIVE,
            manager_id=current_user.id,
            created_by=current_user.id,
        )
        db.add(default_project)
        db.flush()

    existing_member = (
        db.query(ProjectMember.id)
        .filter(
            ProjectMember.project_id == default_project.id,
            ProjectMember.user_id == current_user.id,
        )
        .first()
    )
    if existing_member is None:
        db.add(
            ProjectMember(
                project_id=default_project.id,
                user_id=current_user.id,
                member_role="Member",
            )
        )
        db.flush()

    return default_project


def _validate_assignee_and_category(
    db: Session, assignee_id: Optional[int], category_id: Optional[int]
) -> None:
    if assignee_id is not None:
        assignee = db.query(User).filter(User.id == assignee_id, User.is_active.is_(True)).first()
        if assignee is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned user not found or inactive",
            )
    if category_id is not None:
        category = db.query(Category).filter(Category.id == category_id).first()
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Category not found",
            )


def _ensure_task_view_access(db: Session, task: Task, current_user: User) -> None:
    if current_user.role == UserRole.ADMIN:
        return
    if task.assignee_id == current_user.id or task.created_by == current_user.id:
        return
    project = db.query(Project).filter(Project.id == task.project_id).first()
    if project and _is_project_member(db, project, current_user):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to view this task",
    )


def _ensure_task_modify_access(
    db: Session, task: Task, current_user: User, status_only: bool = False
) -> None:
    if current_user.role == UserRole.ADMIN:
        return

    project = db.query(Project).filter(Project.id == task.project_id).first()
    if project and (project.manager_id == current_user.id or project.created_by == current_user.id):
        return

    if task.created_by == current_user.id:
        return

    if status_only and task.assignee_id == current_user.id:
        return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You do not have permission to modify this task",
    )


def _load_task_with_relations(db: Session, task_id: int, include_logs: bool = False) -> Task:
    query = db.query(Task).options(
        joinedload(Task.project),
        joinedload(Task.assignee),
        joinedload(Task.creator),
        joinedload(Task.updater),
        joinedload(Task.category),
    )
    if include_logs:
        query = query.options(
            joinedload(Task.activity_logs).joinedload(ActivityLog.user),
        )
    task = query.filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found",
        )
    return task


def create_task(db: Session, payload: TaskCreate, current_user: User) -> Task:
    project = _resolve_project_for_task(db, payload.project_id, current_user)
    _validate_assignee_and_category(db, payload.assignee_id, payload.category_id)

    completed_at = datetime.now(timezone.utc) if payload.status == TaskStatus.COMPLETED else None

    task = Task(
        title=payload.title.strip(),
        description=payload.description,
        status=payload.status,
        priority=payload.priority,
        labels=payload.labels.strip() if payload.labels else None,
        start_date=payload.start_date,
        due_date=payload.due_date,
        completed_at=completed_at,
        project_id=project.id,
        assignee_id=payload.assignee_id,
        created_by=current_user.id,
        updated_by=current_user.id,
        category_id=payload.category_id,
    )
    db.add(task)
    db.flush()

    log_activity(
        db=db,
        action="task_created",
        user_id=current_user.id,
        project_id=project.id,
        task_id=task.id,
        details=f"Created task '{task.title}'",
    )

    if task.assignee_id and task.assignee_id != current_user.id:
        create_notification(
            db=db,
            user_id=task.assignee_id,
            title="New Task Assigned",
            message=f"{current_user.full_name} assigned you to '{task.title}'.",
            notif_type="task_assigned",
            related_task_id=task.id,
            related_project_id=project.id,
        )

    db.commit()
    return _load_task_with_relations(db, task.id)


def list_tasks(
    db: Session,
    current_user: User,
    search: Optional[str] = None,
    status_filter: Optional[TaskStatus] = None,
    priority_filter: Optional[TaskPriority] = None,
    project_id: Optional[int] = None,
    assignee_id: Optional[int] = None,
    category_id: Optional[int] = None,
    overdue: Optional[bool] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
) -> List[Task]:
    query = db.query(Task).options(
        joinedload(Task.project),
        joinedload(Task.assignee),
        joinedload(Task.creator),
        joinedload(Task.updater),
        joinedload(Task.category),
    )

    # Scope visibility for non-admins to authorized projects or owned/assigned tasks
    if current_user.role != UserRole.ADMIN:
        member_project_ids = db.query(ProjectMember.project_id).filter(
            ProjectMember.user_id == current_user.id
        )
        managed_project_ids = db.query(Project.id).filter(
            or_(Project.manager_id == current_user.id, Project.created_by == current_user.id)
        )
        query = query.filter(
            or_(
                Task.project_id.in_(member_project_ids),
                Task.project_id.in_(managed_project_ids),
                Task.assignee_id == current_user.id,
                Task.created_by == current_user.id,
            )
        )

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Task.title.ilike(pattern),
                Task.description.ilike(pattern),
                Task.labels.ilike(pattern),
            )
        )

    if status_filter is not None:
        query = query.filter(Task.status == status_filter)
    if priority_filter is not None:
        query = query.filter(Task.priority == priority_filter)
    if project_id is not None:
        query = query.filter(Task.project_id == project_id)
    if assignee_id is not None:
        query = query.filter(Task.assignee_id == assignee_id)
    if category_id is not None:
        query = query.filter(Task.category_id == category_id)
    if overdue:
        query = query.filter(
            Task.due_date.is_not(None),
            Task.due_date < date.today(),
            Task.status != TaskStatus.COMPLETED,
        )

    order_fn = asc if sort_order.lower() == "asc" else desc

    if sort_by == "priority":
        priority_rank = case(
            (Task.priority == TaskPriority.LOW, 1),
            (Task.priority == TaskPriority.MEDIUM, 2),
            (Task.priority == TaskPriority.HIGH, 3),
            (Task.priority == TaskPriority.URGENT, 4),
            else_=0,
        )
        query = query.order_by(order_fn(priority_rank), desc(Task.created_at))
    elif sort_by == "due_date":
        query = query.order_by(Task.due_date.is_(None), order_fn(Task.due_date))
    elif sort_by == "title":
        query = query.order_by(order_fn(Task.title))
    elif sort_by == "status":
        query = query.order_by(order_fn(Task.status))
    else:
        query = query.order_by(order_fn(Task.created_at))

    return query.all()


def get_task_detail(db: Session, task_id: int, current_user: User) -> Task:
    task = _load_task_with_relations(db, task_id, include_logs=True)
    _ensure_task_view_access(db, task, current_user)
    task.activity_logs.sort(key=lambda log: log.created_at, reverse=True)
    return task


def update_task(db: Session, task_id: int, payload: TaskUpdate, current_user: User) -> Task:
    task = db.query(Task).filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    _ensure_task_modify_access(db, task, current_user, status_only=False)

    if payload.project_id is not None and payload.project_id != task.project_id:
        _resolve_project_for_task(db, payload.project_id, current_user)

    _validate_assignee_and_category(db, payload.assignee_id, payload.category_id)

    old_status = task.status
    old_assignee_id = task.assignee_id

    effective_start = payload.start_date if payload.start_date is not None else task.start_date
    effective_due = payload.due_date if payload.due_date is not None else task.due_date
    if effective_start and effective_due and effective_due < effective_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="due_date cannot be earlier than start_date",
        )

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if isinstance(value, str) and field in {"title", "labels"}:
            value = value.strip() or None if field == "labels" else value.strip()
        setattr(task, field, value)

    if payload.status is not None:
        if payload.status == TaskStatus.COMPLETED and old_status != TaskStatus.COMPLETED:
            task.completed_at = datetime.now(timezone.utc)
        elif payload.status != TaskStatus.COMPLETED:
            task.completed_at = None

    task.updated_by = current_user.id

    if payload.status is not None and payload.status != old_status:
        log_activity(
            db=db,
            action="status_changed",
            user_id=current_user.id,
            project_id=task.project_id,
            task_id=task.id,
            details=f"Changed status from '{old_status.value}' to '{payload.status.value}'",
        )
    else:
        log_activity(
            db=db,
            action="task_updated",
            user_id=current_user.id,
            project_id=task.project_id,
            task_id=task.id,
            details=f"Updated task '{task.title}'",
        )

    if (
        payload.assignee_id is not None
        and payload.assignee_id != old_assignee_id
        and payload.assignee_id != current_user.id
    ):
        create_notification(
            db=db,
            user_id=payload.assignee_id,
            title="Task Assigned to You",
            message=f"{current_user.full_name} assigned you to '{task.title}'.",
            notif_type="task_assigned",
            related_task_id=task.id,
            related_project_id=task.project_id,
        )
    elif task.assignee_id and task.assignee_id != current_user.id:
        create_notification(
            db=db,
            user_id=task.assignee_id,
            title="Task Updated",
            message=f"{current_user.full_name} updated '{task.title}'.",
            notif_type="task_updated",
            related_task_id=task.id,
            related_project_id=task.project_id,
        )

    db.commit()
    return _load_task_with_relations(db, task.id)


def update_task_status(
    db: Session, task_id: int, payload: TaskStatusUpdate, current_user: User
) -> Task:
    task = db.query(Task).filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    _ensure_task_modify_access(db, task, current_user, status_only=True)

    old_status = task.status
    task.status = payload.status
    if payload.position is not None:
        task.position = payload.position

    if payload.status == TaskStatus.COMPLETED and old_status != TaskStatus.COMPLETED:
        task.completed_at = datetime.now(timezone.utc)
    elif payload.status != TaskStatus.COMPLETED:
        task.completed_at = None

    task.updated_by = current_user.id

    if old_status != payload.status:
        log_activity(
            db=db,
            action="status_changed",
            user_id=current_user.id,
            project_id=task.project_id,
            task_id=task.id,
            details=f"Changed status from '{old_status.value}' to '{payload.status.value}'",
        )

    db.commit()
    return _load_task_with_relations(db, task.id)


def delete_task(db: Session, task_id: int, current_user: User) -> dict:
    task = db.query(Task).filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    _ensure_task_modify_access(db, task, current_user, status_only=False)

    log_activity(
        db=db,
        action="task_deleted",
        user_id=current_user.id,
        project_id=task.project_id,
        task_id=None,
        details=f"Deleted task '{task.title}'",
    )
    db.delete(task)
    db.commit()
    return {"message": "Task deleted successfully", "id": task_id}
