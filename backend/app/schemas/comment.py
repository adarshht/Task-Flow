from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.task import TaskUserSummary


class CommentCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class CommentResponse(BaseModel):
    id: int
    content: str
    task_id: int
    user_id: int
    created_at: datetime
    updated_at: datetime
    author: TaskUserSummary

    model_config = ConfigDict(from_attributes=True)
