from datetime import date
from typing import Dict, List
from fastapi import HTTPException, status
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.security import hash_password
from app.models.enums import TaskStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.task import TaskProjectSummary
from app.schemas.team import TeamInviteCreate, TeamMemberProductivity
from app.services.task_service import create_notification, log_activity


def list_team_members_with_productivity(
    db: Session, current_user: User
) -> List[TeamMemberProductivity]:
    user_query = db.query(User).options(
        joinedload(User.project_memberships).joinedload(ProjectMember.project)
    )
    if current_user.role != UserRole.ADMIN:
        user_query = user_query.filter(User.is_active.is_(True))

    users = user_query.order_by(User.full_name.asc()).all()
    if not users:
        return []

    today = date.today()
    stats_rows = (
        db.query(
            Task.assignee_id,
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == TaskStatus.COMPLETED, 1), else_=0)).label("completed"),
            func.sum(case((Task.status == TaskStatus.IN_PROGRESS, 1), else_=0)).label("in_progress"),
            func.sum(
                case(
                    (
                        (Task.due_date.is_not(None))
                        & (Task.due_date < today)
                        & (Task.status != TaskStatus.COMPLETED),
                        1,
                    ),
                    else_=0,
                )
            ).label("overdue"),
        )
        .filter(Task.assignee_id.is_not(None))
        .group_by(Task.assignee_id)
        .all()
    )

    stats_by_user: Dict[int, tuple[int, int, int, int]] = {}
    for assignee_id, total, completed, in_progress, overdue in stats_rows:
        stats_by_user[assignee_id] = (
            int(total or 0),
            int(completed or 0),
            int(in_progress or 0),
            int(overdue or 0),
        )

    results: List[TeamMemberProductivity] = []
    for u in users:
        total, completed, in_progress, overdue = stats_by_user.get(u.id, (0, 0, 0, 0))
        rate = round((completed / total) * 100, 1) if total > 0 else 0.0
        member_projects = [
            TaskProjectSummary.model_validate(m.project)
            for m in u.project_memberships
            if m.project is not None
        ]
        results.append(
            TeamMemberProductivity(
                id=u.id,
                full_name=u.full_name,
                email=u.email,
                role=u.role,
                avatar_url=u.avatar_url,
                is_active=u.is_active,
                created_at=u.created_at,
                assigned_tasks=total,
                completed_tasks=completed,
                in_progress_tasks=in_progress,
                overdue_tasks=overdue,
                completion_rate=rate,
                projects=member_projects,
            )
        )
    return results


def invite_team_member(
    db: Session, payload: TeamInviteCreate, current_user: User
) -> TeamMemberProductivity:
    if current_user.role not in {UserRole.ADMIN, UserRole.PROJECT_MANAGER}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Administrators and Project Managers can invite team members",
        )

    if payload.role == UserRole.ADMIN and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Administrators can invite users with the Admin role",
        )

    normalized_email = payload.email.strip().lower()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    project = None
    if payload.project_id is not None:
        project = db.query(Project).filter(Project.id == payload.project_id).first()
        if project is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected project not found",
            )
        if (
            current_user.role != UserRole.ADMIN
            and project.manager_id != current_user.id
            and project.created_by != current_user.id
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to add members to this project",
            )

    new_user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(new_user)
    db.flush()

    projects_list: List[TaskProjectSummary] = []
    if project is not None:
        db.add(
            ProjectMember(
                project_id=project.id,
                user_id=new_user.id,
                member_role="Manager" if payload.role == UserRole.PROJECT_MANAGER else "Member",
            )
        )
        create_notification(
            db=db,
            user_id=new_user.id,
            title="Welcome to TaskFlow",
            message=f"{current_user.full_name} invited you and added you to '{project.name}'.",
            notif_type="project_assigned",
            related_project_id=project.id,
        )
        log_activity(
            db=db,
            action="member_invited",
            user_id=current_user.id,
            project_id=project.id,
            details=f"Invited {new_user.full_name} ({new_user.email})",
        )
        projects_list.append(TaskProjectSummary.model_validate(project))
    else:
        create_notification(
            db=db,
            user_id=new_user.id,
            title="Welcome to TaskFlow",
            message=f"{current_user.full_name} invited you to join the workspace.",
            notif_type="info",
        )

    db.commit()
    db.refresh(new_user)

    return TeamMemberProductivity(
        id=new_user.id,
        full_name=new_user.full_name,
        email=new_user.email,
        role=new_user.role,
        avatar_url=new_user.avatar_url,
        is_active=new_user.is_active,
        created_at=new_user.created_at,
        assigned_tasks=0,
        completed_tasks=0,
        in_progress_tasks=0,
        overdue_tasks=0,
        completion_rate=0.0,
        projects=projects_list,
    )


def get_member_assigned_tasks(
    db: Session, target_user_id: int, current_user: User
) -> List[Task]:
    target = db.query(User).filter(User.id == target_user_id).first()
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")

    query = (
        db.query(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.creator),
            joinedload(Task.updater),
            joinedload(Task.category),
        )
        .filter(Task.assignee_id == target_user_id)
    )

    if current_user.role != UserRole.ADMIN and current_user.id != target_user_id:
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
                Task.created_by == current_user.id,
            )
        )

    return query.order_by(Task.due_date.is_(None), Task.due_date.asc()).all()
