from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.clinical import Atendimento, ProcedimentoInvasivoAtendimento
from app.models.infection import InfectionAtendimento
from app.models.hospital_integration import HospitalIntegration
from app.models.surgery import SurgeryItem
from app.models.user import User
from app.schemas.infection import InfectionRead, InfectionWrite

router = APIRouter(prefix="/patients", tags=["Infecções"])
surgery_ingest_router = APIRouter(tags=["Integracao hospitalar"])
EDITOR_ROLES = {"ADMIN", "SCIH", "INFECTO"}


class SurgeryImport(BaseModel):
    source_id: str = Field(min_length=1, max_length=60)
    notice: str = Field(min_length=1, max_length=60)
    patient: str = Field(min_length=1, max_length=60)
    attendance: str | None = Field(default=None, max_length=60)
    procedure: str | None = Field(default=None, max_length=255)
    started_at: AwareDatetime
    principal: bool
    unit: str | None = Field(default=None, max_length=120)
    contamination: str | None = Field(default=None, max_length=40)


@surgery_ingest_router.post("/ingest/surgery-items")
def ingest_surgery_items(
    items: list[SurgeryImport],
    token: str | None = Header(default=None, alias="X-Sanatio-Token"),
    db: Session = Depends(get_db),
) -> dict:
    hospital = db.scalar(select(HospitalIntegration).where(
        HospitalIntegration.token == token, HospitalIntegration.active.is_(True)
    )) if token else None
    if not hospital:
        raise HTTPException(status_code=401, detail="Token de integração inválido")
    if len(items) > 500:
        raise HTTPException(status_code=422, detail="Limite de 500 itens por lote")
    values = {item.source_id: dict(item.model_dump(), hospital_id=hospital.id) for item in items}
    if values:
        stmt = insert(SurgeryItem).values(list(values.values()))
        db.execute(stmt.on_conflict_do_update(
            index_elements=[SurgeryItem.hospital_id, SurgeryItem.source_id],
            set_={key: stmt.excluded[key] for key in next(iter(values.values())) if key not in {"hospital_id", "source_id"}},
        ))
        db.commit()
    return {"received": len(values)}


def _surgery_scope(attendance: Atendimento, user: User):
    stmt = select(SurgeryItem).where(SurgeryItem.patient == attendance.paciente.id_origem_paciente)
    if user.role.name != "ADMIN":
        stmt = stmt.where(SurgeryItem.hospital_id.in_([hospital.id for hospital in user.hospitals]))
    return stmt


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


@router.get("/{cd_atendimento}/surgery-suggestions")
def surgery_suggestions(
    cd_atendimento: str, diagnosis: AwareDatetime, db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    _validate_editor(user)
    attendance = _attendance(db, cd_atendimento)
    rows = db.scalars(_surgery_scope(attendance, user).where(
        SurgeryItem.started_at <= diagnosis,
        SurgeryItem.started_at >= diagnosis - timedelta(days=365),
    ).order_by(
        SurgeryItem.started_at.desc(), SurgeryItem.notice, SurgeryItem.principal.desc(), SurgeryItem.id,
    )).all()
    return [
        {key: getattr(row, key) for key in (
            "id", "notice", "attendance", "procedure", "started_at", "principal", "unit", "contamination",
        )}
        for row in rows
    ]


def _set_surgery(db: Session, infection: InfectionAtendimento, payload: InfectionWrite, attendance: Atendimento, user: User):
    selected = payload.surgery_item_id
    if selected is not None:
        row = db.scalar(_surgery_scope(attendance, user).where(SurgeryItem.id == selected))
        if payload.topografia != "ISC" or not row or _aware(row.started_at) > _aware(payload.data_diagnostico):
            raise HTTPException(status_code=422, detail="Selecione uma cirurgia anterior ao diagnóstico deste paciente para vincular à ISC")
    if infection.surgery_item_id != selected:
        infection.surgery_item_id = selected
        infection.surgery_linked_at = datetime.now(timezone.utc)
        infection.surgery_linked_by_id = user.id


def _attendance(db: Session, code: str) -> Atendimento:
    attendance = db.scalar(select(Atendimento).where(Atendimento.id_origem_atendimento == code))
    if not attendance:
        raise HTTPException(status_code=404, detail="Atendimento não encontrado")
    return attendance


def _validate_editor(user: User) -> None:
    if user.role.name not in EDITOR_ROLES:
        raise HTTPException(status_code=403, detail="Somente SCIH, infectologista ou administrador pode registrar infecções")


def _validate_procedure(db: Session, attendance: Atendimento, procedure_id: int | None) -> None:
    if procedure_id is None:
        return
    procedure = db.get(ProcedimentoInvasivoAtendimento, procedure_id)
    if not procedure or procedure.atendimento_id != attendance.id:
        raise HTTPException(status_code=422, detail="Procedimento invasivo não pertence ao atendimento")


def _read(item: InfectionAtendimento, attendance: Atendimento) -> dict:
    procedure = item.procedimento_invasivo
    return {
        "id": item.id,
        "surgery_item_id": item.surgery_item_id,
        "surgery_notice": item.surgery.notice if item.surgery else None,
        "surgery_procedure": item.surgery.procedure if item.surgery else None,
        "surgery_linked_at": item.surgery_linked_at,
        "surgery_linked_by": item.surgery_linked_by.full_name if item.surgery_linked_by else None,
        "cd_atendimento": attendance.id_origem_atendimento,
        "classificacao": item.classificacao,
        "topografia": item.topografia,
        "situacao": item.situacao,
        "data_diagnostico": item.data_diagnostico,
        "tipo_dispositivo": item.tipo_dispositivo,
        "procedimento_invasivo_id": item.procedimento_invasivo_id,
        "procedimento": procedure.procedimento if procedure else None,
        "procedimento_inicio": procedure.data_hora_inicio if procedure else None,
        "microorganismo": item.microorganismo,
        "observacao": item.observacao,
        "registrado_por": item.registrado_por.full_name,
        "criado_em": item.criado_em,
        "atualizado_em": item.atualizado_em,
    }


@router.get("/{cd_atendimento}/infections", response_model=list[InfectionRead])
def list_infections(cd_atendimento: str, db: Session = Depends(get_db), _: User = Depends(get_current_user)) -> list[dict]:
    attendance = _attendance(db, cd_atendimento)
    items = db.scalars(
        select(InfectionAtendimento)
        .options(selectinload(InfectionAtendimento.procedimento_invasivo), selectinload(InfectionAtendimento.registrado_por))
        .where(InfectionAtendimento.atendimento_id == attendance.id)
        .order_by(InfectionAtendimento.data_diagnostico.desc(), InfectionAtendimento.id.desc())
    ).all()
    return [_read(item, attendance) for item in items]


@router.post("/{cd_atendimento}/infections", response_model=InfectionRead)
def create_infection(
    cd_atendimento: str, payload: InfectionWrite, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    _validate_editor(user)
    attendance = _attendance(db, cd_atendimento)
    _validate_procedure(db, attendance, payload.procedimento_invasivo_id)
    item = InfectionAtendimento(atendimento_id=attendance.id, registrado_por_id=user.id, **payload.model_dump(exclude={"surgery_item_id"}))
    _set_surgery(db, item, payload, attendance, user)
    db.add(item)
    db.commit()
    item = db.scalar(
        select(InfectionAtendimento)
        .options(selectinload(InfectionAtendimento.procedimento_invasivo), selectinload(InfectionAtendimento.registrado_por))
        .where(InfectionAtendimento.id == item.id)
    )
    return _read(item, attendance)


@router.patch("/{cd_atendimento}/infections/{infection_id}", response_model=InfectionRead)
def update_infection(
    cd_atendimento: str, infection_id: int, payload: InfectionWrite,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    _validate_editor(user)
    attendance = _attendance(db, cd_atendimento)
    item = db.get(InfectionAtendimento, infection_id)
    if not item or item.atendimento_id != attendance.id:
        raise HTTPException(status_code=404, detail="Infecção não encontrada")
    _validate_procedure(db, attendance, payload.procedimento_invasivo_id)
    if "surgery_item_id" in payload.model_fields_set or payload.topografia != "ISC":
        _set_surgery(db, item, payload, attendance, user)
    elif item.surgery and _aware(item.surgery.started_at) > _aware(payload.data_diagnostico):
        raise HTTPException(status_code=422, detail="O diagnóstico não pode preceder a cirurgia vinculada")
    for field, value in payload.model_dump(exclude={"surgery_item_id"}).items():
        setattr(item, field, value)
    db.commit()
    item = db.scalar(
        select(InfectionAtendimento)
        .options(selectinload(InfectionAtendimento.procedimento_invasivo), selectinload(InfectionAtendimento.registrado_por))
        .where(InfectionAtendimento.id == item.id)
    )
    return _read(item, attendance)
