from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import UserRole
from app.schemas.task import TaskProjectSummary


class TeamInviteCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole = UserRole.TEAM_MEMBER
    project_id: Optional[int] = None


class TeamMemberProductivity(BaseModel):
    id: int
    full_name: str
    email: str
    role: UserRole
    avatar_url: Optional[str] = None
    is_active: bool
    created_at: datetime

    assigned_tasks: int = 0
    completed_tasks: int = 0
    in_progress_tasks: int = 0
    overdue_tasks: int = 0
    completion_rate: float = 0.0
    projects: List[TaskProjectSummary] = []

    model_config = ConfigDict(from_attributes=True)
