import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.database import init_db
from app.routes.analytics import router as analytics_router
from app.routes.auth import router as auth_router
from app.routes.categories import router as categories_router
from app.routes.comments import router as comments_router
from app.routes.health import router as health_router
from app.routes.notifications import router as notifications_router
from app.routes.projects import router as projects_router
from app.routes.tasks import router as tasks_router
from app.routes.team import router as team_router
from app.routes.users import router as users_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        init_db()
        logger.info("Database schema verified successfully.")
    except Exception as exc:
        logger.warning("Database initialization skipped (connection unavailable): %s", exc)
    yield


def create_application() -> FastAPI:
    """Create and configure the TaskFlow FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description="TaskFlow — Professional Full Stack Task Management System API",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    application.include_router(health_router)
    application.include_router(auth_router)
    application.include_router(users_router)
    application.include_router(projects_router)
    application.include_router(tasks_router)
    application.include_router(comments_router)
    application.include_router(notifications_router)
    application.include_router(team_router)
    application.include_router(categories_router)
    application.include_router(analytics_router)

    @application.get("/", tags=["Root"], summary="API root")
    def read_root() -> dict:
        return {
            "message": f"Welcome to {settings.APP_NAME}",
            "version": settings.APP_VERSION,
            "docs": "/docs",
        }

    return application


app = create_application()
