from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.surgery import SurgeryItem


class InfectionAtendimento(Base):
    __tablename__ = "infections_atendimento"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    atendimento_id: Mapped[int] = mapped_column(ForeignKey("atendimentos.id", ondelete="CASCADE"), nullable=False, index=True)
    classificacao: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    topografia: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    situacao: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    data_diagnostico: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    tipo_dispositivo: Mapped[str | None] = mapped_column(String(20), nullable=True)
    procedimento_invasivo_id: Mapped[int | None] = mapped_column(
        ForeignKey("procedimentos_invasivos_atendimento.id", ondelete="SET NULL"), nullable=True, index=True
    )
    microorganismo: Mapped[str | None] = mapped_column(String(255), nullable=True)
    observacao: Mapped[str | None] = mapped_column(Text, nullable=True)
    registrado_por_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    criado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    atualizado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    surgery_item_id: Mapped[int | None] = mapped_column(ForeignKey("surgery_items.id"))
    surgery_linked_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    surgery_linked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    atendimento = relationship("Atendimento")
    procedimento_invasivo = relationship("ProcedimentoInvasivoAtendimento")
    registrado_por = relationship("User", foreign_keys=[registrado_por_id])
    surgery = relationship(SurgeryItem)
    surgery_linked_by = relationship("User", foreign_keys=[surgery_linked_by_id])
