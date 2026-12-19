from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import ProjectStatus
from app.schemas.task import TaskActivitySummary, TaskResponse, TaskUserSummary


class ProjectMemberCreate(BaseModel):
    user_id: int
    member_role: str = Field(default="Member", min_length=2, max_length=50)


class ProjectMemberResponse(BaseModel):
    id: int
    user_id: int
    member_role: str
    joined_at: datetime
    user: TaskUserSummary

    model_config = ConfigDict(from_attributes=True)


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = None
    status: ProjectStatus = ProjectStatus.ACTIVE
    start_date: Optional[date] = None
    deadline: Optional[date] = None
    manager_id: Optional[int] = None
    member_ids: List[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.deadline and self.deadline < self.start_date:
            raise ValueError("deadline cannot be earlier than start_date")
        return self


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = None
    status: Optional[ProjectStatus] = None
    start_date: Optional[date] = None
    deadline: Optional[date] = None
    manager_id: Optional[int] = None
    member_ids: Optional[List[int]] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.deadline and self.deadline < self.start_date:
            raise ValueError("deadline cannot be earlier than start_date")
        return self


class ProjectResponse(BaseModel):
    id: int
    name: str
    description: Optional[str] = None
    status: ProjectStatus
    start_date: Optional[date] = None
    deadline: Optional[date] = None
    manager_id: Optional[int] = None
    created_by: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    manager: Optional[TaskUserSummary] = None
    members: List[ProjectMemberResponse] = []
    total_tasks: int = 0
    completed_tasks: int = 0
    progress_percentage: float = 0.0

    model_config = ConfigDict(from_attributes=True)


class ProjectDetailResponse(ProjectResponse):
    tasks: List[TaskResponse] = []
    activity_logs: List[TaskActivitySummary] = []
