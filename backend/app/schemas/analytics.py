from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict

from app.models.enums import ProjectStatus, TaskPriority, TaskStatus
from app.schemas.task import TaskActivitySummary, TaskUserSummary


class UpcomingDeadlineItem(BaseModel):
    id: int
    title: str
    status: TaskStatus
    priority: TaskPriority
    due_date: date
    project_name: Optional[str] = None
    assignee: Optional[TaskUserSummary] = None

    model_config = ConfigDict(from_attributes=True)


class DashboardAnalyticsResponse(BaseModel):
    total_projects: int
    total_tasks: int
    completed_tasks: int
    pending_tasks: int
    in_progress_tasks: int
    overdue_tasks: int
    completion_percentage: float
    upcoming_deadlines: List[UpcomingDeadlineItem]
    recent_activities: List[TaskActivitySummary]


class ProjectProgressItem(BaseModel):
    project_id: int
    name: str
    status: ProjectStatus
    total_tasks: int
    completed_tasks: int
    overdue_tasks: int
    progress_percentage: float


class DailyProductivityItem(BaseModel):
    date: str
    day: str
    completed: int
    created: int


class DistributionItem(BaseModel):
    name: str
    count: int


class ProductivityAnalyticsResponse(BaseModel):
    weekly_productivity: List[DailyProductivityItem]
    status_distribution: List[DistributionItem]
    priority_distribution: List[DistributionItem]


class AdminOverviewResponse(BaseModel):
    total_users: int
    active_users: int
    total_projects: int
    total_tasks: int
    completed_tasks: int
    pending_tasks: int
    in_progress_tasks: int
    overdue_tasks: int
    completion_percentage: float
