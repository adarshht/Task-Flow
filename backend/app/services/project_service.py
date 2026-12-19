from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.enums import ProjectStatus, TaskStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.project import (
    ProjectCreate,
    ProjectDetailResponse,
    ProjectMemberCreate,
    ProjectResponse,
    ProjectUpdate,
)
from app.services.task_service import create_notification, log_activity


def _ensure_project_view_access(db: Session, project: Project, user: User) -> None:
    if user.role == UserRole.ADMIN:
        return
    if project.manager_id == user.id or project.created_by == user.id:
        return
    is_member = (
        db.query(ProjectMember.id)
        .filter(ProjectMember.project_id == project.id, ProjectMember.user_id == user.id)
        .first()
    )
    if is_member is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this project",
        )


def _ensure_project_manage_access(project: Project, user: User) -> None:
    if user.role == UserRole.ADMIN:
        return
    if project.manager_id == user.id or project.created_by == user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only administrators or the project manager can modify this project",
    )


def _get_task_stats_by_project(
    db: Session, project_ids: List[int]
) -> Dict[int, Tuple[int, int, float]]:
    if not project_ids:
        return {}

    rows = (
        db.query(
            Task.project_id,
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == TaskStatus.COMPLETED, 1), else_=0)).label("completed"),
        )
        .filter(Task.project_id.in_(project_ids))
        .group_by(Task.project_id)
        .all()
    )

    stats: Dict[int, Tuple[int, int, float]] = {}
    for project_id, total, completed in rows:
        total_int = int(total or 0)
        completed_int = int(completed or 0)
        pct = round((completed_int / total_int) * 100, 1) if total_int > 0 else 0.0
        stats[project_id] = (total_int, completed_int, pct)
    return stats


def _serialize_project(
    project: Project, stats_map: Dict[int, Tuple[int, int, float]]
) -> ProjectResponse:
    total, completed, pct = stats_map.get(project.id, (0, 0, 0.0))
    resp = ProjectResponse.model_validate(project)
    resp.total_tasks = total
    resp.completed_tasks = completed
    resp.progress_percentage = pct
    return resp


def _sync_project_members(
    db: Session,
    project: Project,
    member_ids: List[int],
    actor: User,
    notify_new: bool = True,
) -> None:
    desired_ids = set(member_ids)
    if project.manager_id:
        desired_ids.add(project.manager_id)
    if project.created_by:
        desired_ids.add(project.created_by)

    if desired_ids:
        valid_users = (
            db.query(User.id)
            .filter(User.id.in_(desired_ids), User.is_active.is_(True))
            .all()
        )
        valid_id_set = {row[0] for row in valid_users}
        missing = desired_ids - valid_id_set
        if missing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"User(s) not found or inactive: {sorted(missing)}",
            )

    existing_members = (
        db.query(ProjectMember).filter(ProjectMember.project_id == project.id).all()
    )
    existing_by_user = {m.user_id: m for m in existing_members}

    for uid, member in existing_by_user.items():
        if uid not in desired_ids:
            db.delete(member)

    for uid in desired_ids:
        if uid not in existing_by_user:
            role_label = "Manager" if uid == project.manager_id else "Member"
            db.add(
                ProjectMember(
                    project_id=project.id,
                    user_id=uid,
                    member_role=role_label,
                )
            )
            if notify_new and uid != actor.id:
                create_notification(
                    db=db,
                    user_id=uid,
                    title="Assigned to Project",
                    message=f"{actor.full_name} added you to project '{project.name}'.",
                    notif_type="project_assigned",
                    related_project_id=project.id,
                )


def _load_project(db: Session, project_id: int) -> Project:
    project = (
        db.query(Project)
        .options(
            joinedload(Project.manager),
            joinedload(Project.members).joinedload(ProjectMember.user),
        )
        .filter(Project.id == project_id)
        .first()
    )
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def create_project(db: Session, payload: ProjectCreate, current_user: User) -> ProjectResponse:
    if current_user.role not in {UserRole.ADMIN, UserRole.PROJECT_MANAGER}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Administrators and Project Managers can create projects",
        )

    manager_id = payload.manager_id or current_user.id
    manager = db.query(User).filter(User.id == manager_id, User.is_active.is_(True)).first()
    if manager is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned project manager not found or inactive",
        )

    project = Project(
        name=payload.name.strip(),
        description=payload.description,
        status=payload.status,
        start_date=payload.start_date,
        deadline=payload.deadline,
        manager_id=manager_id,
        created_by=current_user.id,
    )
    db.add(project)
    db.flush()

    _sync_project_members(
        db=db,
        project=project,
        member_ids=payload.member_ids,
        actor=current_user,
        notify_new=True,
    )

    log_activity(
        db=db,
        action="project_created",
        user_id=current_user.id,
        project_id=project.id,
        details=f"Created project '{project.name}'",
    )

    db.commit()
    loaded = _load_project(db, project.id)
    return _serialize_project(loaded, {loaded.id: (0, 0, 0.0)})


def list_projects(
    db: Session,
    current_user: User,
    search: Optional[str] = None,
    status_filter: Optional[ProjectStatus] = None,
) -> List[ProjectResponse]:
    query = db.query(Project).options(
        joinedload(Project.manager),
        joinedload(Project.members).joinedload(ProjectMember.user),
    )

    if current_user.role != UserRole.ADMIN:
        member_project_ids = db.query(ProjectMember.project_id).filter(
            ProjectMember.user_id == current_user.id
        )
        query = query.filter(
            or_(
                Project.id.in_(member_project_ids),
                Project.manager_id == current_user.id,
                Project.created_by == current_user.id,
            )
        )

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(Project.name.ilike(pattern), Project.description.ilike(pattern))
        )
    if status_filter is not None:
        query = query.filter(Project.status == status_filter)

    projects = query.order_by(Project.created_at.desc()).all()
    stats_map = _get_task_stats_by_project(db, [p.id for p in projects])
    return [_serialize_project(p, stats_map) for p in projects]


def get_project_detail(
    db: Session, project_id: int, current_user: User
) -> ProjectDetailResponse:
    project = (
        db.query(Project)
        .options(
            joinedload(Project.manager),
            joinedload(Project.members).joinedload(ProjectMember.user),
            joinedload(Project.tasks).joinedload(Task.assignee),
            joinedload(Project.tasks).joinedload(Task.creator),
            joinedload(Project.tasks).joinedload(Task.updater),
            joinedload(Project.tasks).joinedload(Task.category),
            joinedload(Project.activity_logs).joinedload(ActivityLog.user),
        )
        .filter(Project.id == project_id)
        .first()
    )
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    _ensure_project_view_access(db, project, current_user)

    total = len(project.tasks)
    completed = sum(1 for t in project.tasks if t.status == TaskStatus.COMPLETED)
    pct = round((completed / total) * 100, 1) if total > 0 else 0.0

    project.tasks.sort(key=lambda t: t.created_at, reverse=True)
    project.activity_logs.sort(key=lambda a: a.created_at, reverse=True)

    detail = ProjectDetailResponse.model_validate(project)
    detail.total_tasks = total
    detail.completed_tasks = completed
    detail.progress_percentage = pct
    return detail


def update_project(
    db: Session, project_id: int, payload: ProjectUpdate, current_user: User
) -> ProjectResponse:
    project = db.query(Project).filter(Project.id == project_id).first()
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    _ensure_project_manage_access(project, current_user)

    effective_start = payload.start_date if payload.start_date is not None else project.start_date
    effective_deadline = payload.deadline if payload.deadline is not None else project.deadline
    if effective_start and effective_deadline and effective_deadline < effective_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="deadline cannot be earlier than start_date",
        )

    old_manager_id = project.manager_id

    if payload.manager_id is not None:
        manager = (
            db.query(User)
            .filter(User.id == payload.manager_id, User.is_active.is_(True))
            .first()
        )
        if manager is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned project manager not found or inactive",
            )

    update_data = payload.model_dump(exclude_unset=True, exclude={"member_ids"})
    for field, value in update_data.items():
        if field == "name" and isinstance(value, str):
            value = value.strip()
        setattr(project, field, value)

    if payload.member_ids is not None:
        _sync_project_members(
            db=db,
            project=project,
            member_ids=payload.member_ids,
            actor=current_user,
            notify_new=True,
        )

    if (
        payload.manager_id is not None
        and payload.manager_id != old_manager_id
        and payload.manager_id != current_user.id
    ):
        create_notification(
            db=db,
            user_id=payload.manager_id,
            title="Project Manager Assignment",
            message=f"{current_user.full_name} assigned you as manager of '{project.name}'.",
            notif_type="project_assigned",
            related_project_id=project.id,
        )

    log_activity(
        db=db,
        action="project_updated",
        user_id=current_user.id,
        project_id=project.id,
        details=f"Updated project '{project.name}'",
    )

    db.commit()
    loaded = _load_project(db, project.id)
    stats_map = _get_task_stats_by_project(db, [loaded.id])
    return _serialize_project(loaded, stats_map)


def delete_project(db: Session, project_id: int, current_user: User) -> dict:
    project = db.query(Project).filter(Project.id == project_id).first()
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    _ensure_project_manage_access(project, current_user)
    db.delete(project)
    db.commit()
    return {"message": "Project deleted successfully", "id": project_id}


def add_project_member(
    db: Session, project_id: int, payload: ProjectMemberCreate, current_user: User
) -> ProjectResponse:
    project = db.query(Project).filter(Project.id == project_id).first()
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    _ensure_project_manage_access(project, current_user)

    target_user = (
        db.query(User).filter(User.id == payload.user_id, User.is_active.is_(True)).first()
    )
    if target_user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    existing = (
        db.query(ProjectMember)
        .filter(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == payload.user_id,
        )
        .first()
    )
    if existing:
        existing.member_role = payload.member_role
    else:
        db.add(
            ProjectMember(
                project_id=project_id,
                user_id=payload.user_id,
                member_role=payload.member_role,
            )
        )
        if payload.user_id != current_user.id:
            create_notification(
                db=db,
                user_id=payload.user_id,
                title="Added to Project",
                message=f"{current_user.full_name} added you to '{project.name}'.",
                notif_type="project_assigned",
                related_project_id=project.id,
            )

    log_activity(
        db=db,
        action="member_added",
        user_id=current_user.id,
        project_id=project.id,
        details=f"Added {target_user.full_name} to '{project.name}'",
    )

    db.commit()
    loaded = _load_project(db, project_id)
    stats_map = _get_task_stats_by_project(db, [loaded.id])
    return _serialize_project(loaded, stats_map)


def remove_project_member(
    db: Session, project_id: int, user_id: int, current_user: User
) -> ProjectResponse:
    project = db.query(Project).filter(Project.id == project_id).first()
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    _ensure_project_manage_access(project, current_user)

    if project.manager_id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove the project manager from members; reassign manager first",
        )

    member = (
        db.query(ProjectMember)
        .filter(ProjectMember.project_id == project_id, ProjectMember.user_id == user_id)
        .first()
    )
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Project member not found"
        )

    db.delete(member)
    log_activity(
        db=db,
        action="member_removed",
        user_id=current_user.id,
        project_id=project.id,
        details=f"Removed user #{user_id} from '{project.name}'",
    )
    db.commit()

    loaded = _load_project(db, project_id)
    stats_map = _get_task_stats_by_project(db, [loaded.id])
    return _serialize_project(loaded, stats_map)
