from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from app.core.config import Settings, get_settings
from app.database import check_db_connection

router = APIRouter(tags=["Health"])


@router.get("/health", summary="API health check")
def health_check(settings: Settings = Depends(get_settings)) -> dict:
    """Return application liveness, environment metadata, and database status."""
    db_status = "connected"
    try:
        check_db_connection()
    except Exception:
        db_status = "disconnected"

    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.APP_ENV,
        "database": db_status,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
