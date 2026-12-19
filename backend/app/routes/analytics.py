from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.dependencies.auth import get_current_user, require_admin
from app.dependencies.db import get_db
from app.models.user import User
from app.schemas.analytics import (
    AdminOverviewResponse,
    DashboardAnalyticsResponse,
    ProductivityAnalyticsResponse,
    ProjectProgressItem,
)
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get(
    "/dashboard",
    response_model=DashboardAnalyticsResponse,
    summary="Get main dashboard KPIs, upcoming deadlines, and recent activities",
)
def dashboard_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return analytics_service.get_dashboard_analytics(db, current_user)


@router.get(
    "/projects",
    response_model=List[ProjectProgressItem],
    summary="Get project progress metrics across accessible projects",
)
def project_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return analytics_service.get_project_analytics(db, current_user)


@router.get(
    "/productivity",
    response_model=ProductivityAnalyticsResponse,
    summary="Get weekly productivity and task status/priority distributions",
)
def productivity_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return analytics_service.get_productivity_analytics(db, current_user)


@router.get(
    "/admin",
    response_model=AdminOverviewResponse,
    summary="Get system-wide administrator metrics (Admin only)",
)
def admin_analytics(
    db: Session = Depends(get_db),
    _admin_user: User = Depends(require_admin),
):
    return analytics_service.get_admin_overview(db)
