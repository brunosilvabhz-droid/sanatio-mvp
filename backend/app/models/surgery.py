from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class SurgeryItem(Base):
    __tablename__ = "surgery_items"
    __table_args__ = (UniqueConstraint("hospital_id", "source_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    hospital_id: Mapped[int] = mapped_column(ForeignKey("hospital_integrations.id"))
    source_id: Mapped[str] = mapped_column(String(60))
    notice: Mapped[str] = mapped_column(String(60))
    patient: Mapped[str] = mapped_column(String(60), index=True)
    attendance: Mapped[str | None] = mapped_column(String(60))
    procedure: Mapped[str | None] = mapped_column(String(255))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    principal: Mapped[bool] = mapped_column(Boolean)
    unit: Mapped[str | None] = mapped_column(String(120))
    contamination: Mapped[str | None] = mapped_column(String(40))
