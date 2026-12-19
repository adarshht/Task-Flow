from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import ProjectStatus, TaskPriority, TaskStatus, UserRole
from app.schemas.category import CategoryResponse


class TaskUserSummary(BaseModel):
    id: int
    full_name: str
    email: str
    role: UserRole
    avatar_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class TaskProjectSummary(BaseModel):
    id: int
    name: str
    status: ProjectStatus

    model_config = ConfigDict(from_attributes=True)


class TaskActivitySummary(BaseModel):
    id: int
    action: str
    details: Optional[str] = None
    created_at: datetime
    user: Optional[TaskUserSummary] = None

    model_config = ConfigDict(from_attributes=True)


class TaskCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = None
    status: TaskStatus = TaskStatus.TODO
    priority: TaskPriority = TaskPriority.MEDIUM
    labels: Optional[str] = Field(default=None, max_length=255)
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    project_id: Optional[int] = None
    assignee_id: Optional[int] = None
    category_id: Optional[int] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.due_date and self.due_date < self.start_date:
            raise ValueError("due_date cannot be earlier than start_date")
        return self


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    priority: Optional[TaskPriority] = None
    labels: Optional[str] = Field(default=None, max_length=255)
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    project_id: Optional[int] = None
    assignee_id: Optional[int] = None
    category_id: Optional[int] = None
    position: Optional[int] = Field(default=None, ge=0)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.due_date and self.due_date < self.start_date:
            raise ValueError("due_date cannot be earlier than start_date")
        return self


class TaskStatusUpdate(BaseModel):
    status: TaskStatus
    position: Optional[int] = Field(default=None, ge=0)


class TaskResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    status: TaskStatus
    priority: TaskPriority
    position: int
    labels: Optional[str] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None
    completed_at: Optional[datetime] = None
    project_id: int
    assignee_id: Optional[int] = None
    created_by: Optional[int] = None
    updated_by: Optional[int] = None
    category_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    project: Optional[TaskProjectSummary] = None
    assignee: Optional[TaskUserSummary] = None
    creator: Optional[TaskUserSummary] = None
    updater: Optional[TaskUserSummary] = None
    category: Optional[CategoryResponse] = None

    model_config = ConfigDict(from_attributes=True)


class TaskDetailResponse(TaskResponse):
    activity_logs: list[TaskActivitySummary] = []
