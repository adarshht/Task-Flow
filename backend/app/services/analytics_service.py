from datetime import date, datetime, timedelta, timezone
from typing import Dict, List
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.enums import TaskPriority, TaskStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.analytics import (
    AdminOverviewResponse,
    DailyProductivityItem,
    DashboardAnalyticsResponse,
    DistributionItem,
    ProductivityAnalyticsResponse,
    ProjectProgressItem,
    UpcomingDeadlineItem,
)
from app.schemas.task import TaskActivitySummary, TaskUserSummary


def _scoped_projects_query(db: Session, current_user: User):
    query = db.query(Project)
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
    return query


def _scoped_tasks_query(db: Session, current_user: User):
    query = db.query(Task).options(
        joinedload(Task.project),
        joinedload(Task.assignee),
    )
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
    return query


def get_dashboard_analytics(db: Session, current_user: User) -> DashboardAnalyticsResponse:
    projects = _scoped_projects_query(db, current_user).all()
    tasks = _scoped_tasks_query(db, current_user).all()

    today = date.today()
    total_projects = len(projects)
    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.status == TaskStatus.COMPLETED)
    in_progress_tasks = sum(1 for t in tasks if t.status == TaskStatus.IN_PROGRESS)
    pending_tasks = sum(
        1 for t in tasks if t.status in {TaskStatus.TODO, TaskStatus.IN_REVIEW}
    )
    overdue_tasks = sum(
        1
        for t in tasks
        if t.due_date is not None and t.due_date < today and t.status != TaskStatus.COMPLETED
    )
    completion_percentage = (
        round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0
    )

    upcoming_raw = sorted(
        [
            t
            for t in tasks
            if t.due_date is not None
            and t.due_date >= today
            and t.status != TaskStatus.COMPLETED
        ],
        key=lambda t: t.due_date,
    )[:8]

    upcoming_deadlines = [
        UpcomingDeadlineItem(
            id=t.id,
            title=t.title,
            status=t.status,
            priority=t.priority,
            due_date=t.due_date,
            project_name=t.project.name if t.project else None,
            assignee=TaskUserSummary.model_validate(t.assignee) if t.assignee else None,
        )
        for t in upcoming_raw
    ]

    project_ids = [p.id for p in projects]
    activity_query = db.query(ActivityLog).options(joinedload(ActivityLog.user))
    if current_user.role != UserRole.ADMIN:
        if project_ids:
            activity_query = activity_query.filter(
                or_(
                    ActivityLog.project_id.in_(project_ids),
                    ActivityLog.user_id == current_user.id,
                )
            )
        else:
            activity_query = activity_query.filter(ActivityLog.user_id == current_user.id)

    recent_logs = (
        activity_query.order_by(ActivityLog.created_at.desc()).limit(10).all()
    )

    return DashboardAnalyticsResponse(
        total_projects=total_projects,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        pending_tasks=pending_tasks,
        in_progress_tasks=in_progress_tasks,
        overdue_tasks=overdue_tasks,
        completion_percentage=completion_percentage,
        upcoming_deadlines=upcoming_deadlines,
        recent_activities=[TaskActivitySummary.model_validate(log) for log in recent_logs],
    )


def get_project_analytics(db: Session, current_user: User) -> List[ProjectProgressItem]:
    projects = (
        _scoped_projects_query(db, current_user)
        .options(joinedload(Project.tasks))
        .order_by(Project.created_at.desc())
        .all()
    )
    today = date.today()
    items: List[ProjectProgressItem] = []

    for project in projects:
        total = len(project.tasks)
        completed = sum(1 for t in project.tasks if t.status == TaskStatus.COMPLETED)
        overdue = sum(
            1
            for t in project.tasks
            if t.due_date is not None and t.due_date < today and t.status != TaskStatus.COMPLETED
        )
        pct = round((completed / total) * 100, 1) if total > 0 else 0.0
        items.append(
            ProjectProgressItem(
                project_id=project.id,
                name=project.name,
                status=project.status,
                total_tasks=total,
                completed_tasks=completed,
                overdue_tasks=overdue,
                progress_percentage=pct,
            )
        )
    return items


def get_productivity_analytics(
    db: Session, current_user: User
) -> ProductivityAnalyticsResponse:
    tasks = _scoped_tasks_query(db, current_user).all()
    today = date.today()

    days_window = [today - timedelta(days=offset) for offset in range(6, -1, -1)]
    completed_by_day: Dict[date, int] = {d: 0 for d in days_window}
    created_by_day: Dict[date, int] = {d: 0 for d in days_window}

    for task in tasks:
        if task.created_at:
            created_day = task.created_at.date()
            if created_day in created_by_day:
                created_by_day[created_day] += 1
        if task.completed_at:
            comp_day = task.completed_at.date()
            if comp_day in completed_by_day:
                completed_by_day[comp_day] += 1

    weekly_productivity = [
        DailyProductivityItem(
            date=d.isoformat(),
            day=d.strftime("%a"),
            completed=completed_by_day[d],
            created=created_by_day[d],
        )
        for d in days_window
    ]

    status_counts = {s: 0 for s in TaskStatus}
    priority_counts = {p: 0 for p in TaskPriority}
    for task in tasks:
        if task.status in status_counts:
            status_counts[task.status] += 1
        if task.priority in priority_counts:
            priority_counts[task.priority] += 1

    return ProductivityAnalyticsResponse(
        weekly_productivity=weekly_productivity,
        status_distribution=[
            DistributionItem(name=s.value, count=status_counts[s]) for s in TaskStatus
        ],
        priority_distribution=[
            DistributionItem(name=p.value, count=priority_counts[p]) for p in TaskPriority
        ],
    )


def get_admin_overview(db: Session) -> AdminOverviewResponse:
    total_users = db.query(User).count()
    active_users = db.query(User).filter(User.is_active.is_(True)).count()
    total_projects = db.query(Project).count()
    tasks = db.query(Task).all()

    today = date.today()
    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.status == TaskStatus.COMPLETED)
    in_progress_tasks = sum(1 for t in tasks if t.status == TaskStatus.IN_PROGRESS)
    pending_tasks = sum(
        1 for t in tasks if t.status in {TaskStatus.TODO, TaskStatus.IN_REVIEW}
    )
    overdue_tasks = sum(
        1
        for t in tasks
        if t.due_date is not None and t.due_date < today and t.status != TaskStatus.COMPLETED
    )
    completion_percentage = (
        round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0
    )

    return AdminOverviewResponse(
        total_users=total_users,
        active_users=active_users,
        total_projects=total_projects,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        pending_tasks=pending_tasks,
        in_progress_tasks=in_progress_tasks,
        overdue_tasks=overdue_tasks,
        completion_percentage=completion_percentage,
    )
