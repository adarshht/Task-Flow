from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user, require_manager_or_admin
from app.dependencies.db import get_db
from app.models.user import User
from app.schemas.task import TaskResponse
from app.schemas.team import TeamInviteCreate, TeamMemberProductivity
from app.services import team_service

router = APIRouter(prefix="/team", tags=["Team"])


@router.get(
    "/members",
    response_model=List[TeamMemberProductivity],
    summary="List team members with productivity metrics and project memberships",
)
def list_team_members(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return team_service.list_team_members_with_productivity(db, current_user)


@router.post(
    "/invite",
    response_model=TeamMemberProductivity,
    status_code=status.HTTP_201_CREATED,
    summary="Invite a new team member (Admin or Project Manager only)",
)
def invite_member(
    payload: TeamInviteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_admin),
):
    return team_service.invite_team_member(db, payload, current_user)


@router.get(
    "/members/{user_id}/tasks",
    response_model=List[TaskResponse],
    summary="View tasks assigned to a specific team member",
)
def get_member_tasks(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return team_service.get_member_assigned_tasks(db, user_id, current_user)
