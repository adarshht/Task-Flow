from typing import List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.comment import TaskComment
from app.models.task import Task
from app.models.user import User
from app.schemas.comment import CommentCreate
from app.services.task_service import (
    _ensure_task_view_access,
    create_notification,
    log_activity,
)


def list_task_comments(db: Session, task_id: int, current_user: User) -> List[TaskComment]:
    task = db.query(Task).filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    _ensure_task_view_access(db, task, current_user)

    return (
        db.query(TaskComment)
        .options(joinedload(TaskComment.author))
        .filter(TaskComment.task_id == task_id)
        .order_by(TaskComment.created_at.asc())
        .all()
    )


def add_task_comment(
    db: Session, task_id: int, payload: CommentCreate, current_user: User
) -> TaskComment:
    task = db.query(Task).filter(Task.id == task_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    _ensure_task_view_access(db, task, current_user)

    comment = TaskComment(
        content=payload.content.strip(),
        task_id=task.id,
        user_id=current_user.id,
    )
    db.add(comment)
    db.flush()

    log_activity(
        db=db,
        action="comment_added",
        user_id=current_user.id,
        project_id=task.project_id,
        task_id=task.id,
        details=f"Commented on '{task.title}'",
    )

    # Notify task assignee and creator (excluding commenter, deduplicated)
    recipient_ids = {
        uid for uid in (task.assignee_id, task.created_by) if uid and uid != current_user.id
    }
    for uid in recipient_ids:
        create_notification(
            db=db,
            user_id=uid,
            title="New Comment on Task",
            message=f"{current_user.full_name} commented on '{task.title}'.",
            notif_type="task_comment",
            related_task_id=task.id,
            related_project_id=task.project_id,
        )

    db.commit()
    return (
        db.query(TaskComment)
        .options(joinedload(TaskComment.author))
        .filter(TaskComment.id == comment.id)
        .first()
    )
