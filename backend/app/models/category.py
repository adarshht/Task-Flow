from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.mixins import TimestampMixin


class Category(TimestampMixin, Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    color: Mapped[str] = mapped_column(String(20), default="#6366f1", nullable=False)

    # Relationships
    tasks = relationship("Task", back_populates="category")
