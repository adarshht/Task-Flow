from datetime import date, timedelta
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.enums import TaskStatus
from app.models.notification import Notification
from app.models.task import Task
from app.models.user import User
from app.schemas.notification import NotificationListResponse, NotificationResponse


def _sync_approaching_deadline_notifications(db: Session, user: User) -> None:
    """Ensure tasks due today or tomorrow generate a deadline_approaching notification once."""
    today = date.today()
    tomorrow = today + timedelta(days=1)

    due_soon_tasks = (
        db.query(Task)
        .filter(
            Task.assignee_id == user.id,
            Task.status != TaskStatus.COMPLETED,
            Task.due_date.is_not(None),
            Task.due_date >= today,
            Task.due_date <= tomorrow,
        )
        .all()
    )
    if not due_soon_tasks:
        return

    task_ids = [t.id for t in due_soon_tasks]
    existing = (
        db.query(Notification.related_task_id)
        .filter(
            Notification.user_id == user.id,
            Notification.type == "deadline_approaching",
            Notification.related_task_id.in_(task_ids),
        )
        .all()
    )
    already_notified_ids = {row[0] for row in existing}

    created_any = False
    for task in due_soon_tasks:
        if task.id not in already_notified_ids:
            when_label = "today" if task.due_date == today else "tomorrow"
            db.add(
                Notification(
                    user_id=user.id,
                    title="Deadline Approaching",
                    message=f"Task '{task.title}' is due {when_label} ({task.due_date.isoformat()}).",
                    type="deadline_approaching",
                    related_task_id=task.id,
                    related_project_id=task.project_id,
                )
            )
            created_any = True

    if created_any:
        db.commit()


def list_user_notifications(db: Session, current_user: User) -> NotificationListResponse:
    _sync_approaching_deadline_notifications(db, current_user)

    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .count()
    )

    return NotificationListResponse(
        unread_count=unread_count,
        notifications=[NotificationResponse.model_validate(n) for n in items],
    )


def mark_notification_read(
    db: Session, notification_id: int, current_user: User
) -> Notification:
    notification = (
        db.query(Notification).filter(Notification.id == notification_id).first()
    )
    if notification is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )
    if notification.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this notification",
        )

    notification.is_read = True
    db.commit()
    db.refresh(notification)
    return notification


def mark_all_notifications_read(db: Session, current_user: User) -> dict:
    db.query(Notification).filter(
        Notification.user_id == current_user.id,
        Notification.is_read.is_(False),
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"message": "All notifications marked as read"}
