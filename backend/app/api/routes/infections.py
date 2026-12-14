from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.api.routes.reports import _pdf_bytes
from app.core.database import get_db
from app.models.clinical import Atendimento, ProcedimentoInvasivoAtendimento
from app.models.infection import InfectionAtendimento
from app.models.hospital_integration import HospitalIntegration
from app.models.surgery import SurgeryItem
from app.models.user import User
from app.schemas.infection import InfectionRead, InfectionWrite

router = APIRouter(prefix="/patients", tags=["Infecções"])
surgery_ingest_router = APIRouter(tags=["Integracao hospitalar"])
surgery_router = APIRouter(prefix="/surgery-items", tags=["Cirurgias"])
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
    return _visible_surgeries(user).where(SurgeryItem.patient == attendance.paciente.id_origem_paciente)


def _visible_surgeries(user: User):
    stmt = select(SurgeryItem)
    if user.role.name != "ADMIN":
        stmt = stmt.where(SurgeryItem.hospital_id.in_([hospital.id for hospital in user.hospitals]))
    return stmt


@surgery_router.get("/units")
def surgery_units(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[str]:
    _validate_editor(user)
    return list(db.scalars(
        _visible_surgeries(user).with_only_columns(SurgeryItem.unit)
        .where(SurgeryItem.unit.is_not(None), SurgeryItem.unit != "").distinct().order_by(SurgeryItem.unit)
    ))


def _surgery_report_query(inicio: date, fim: date, setor: str | None, potencial: str | None, user: User):
    _validate_editor(user)
    if fim < inicio or fim == date.max:
        raise HTTPException(status_code=422, detail="Período inválido")
    zone = ZoneInfo("America/Sao_Paulo")
    stmt = _visible_surgeries(user).where(
        SurgeryItem.started_at >= datetime.combine(inicio, time.min, zone).astimezone(timezone.utc),
        SurgeryItem.started_at < datetime.combine(fim + timedelta(days=1), time.min, zone).astimezone(timezone.utc),
    )
    if setor:
        stmt = stmt.where(SurgeryItem.unit == setor)
    if potencial == "SEM_REGISTRO":
        stmt = stmt.where(SurgeryItem.contamination.is_(None) | (SurgeryItem.contamination == ""))
    elif potencial:
        stmt = stmt.where(SurgeryItem.contamination == potencial)
    return stmt


def _surgery_rows(db: Session, stmt) -> list[dict]:
    items = db.scalars(stmt).all()
    links: dict[int, list[dict]] = {}
    if items:
        for surgery_id, infection_id, status, diagnosis, attendance in db.execute(
            select(InfectionAtendimento.surgery_item_id, InfectionAtendimento.id,
                   InfectionAtendimento.situacao, InfectionAtendimento.data_diagnostico, Atendimento.id_origem_atendimento)
            .join(Atendimento, Atendimento.id == InfectionAtendimento.atendimento_id)
            .where(InfectionAtendimento.surgery_item_id.in_([item.id for item in items]))
            .order_by(InfectionAtendimento.data_diagnostico.desc(), InfectionAtendimento.id.desc())
        ):
            links.setdefault(surgery_id, []).append({
                "id": infection_id, "status": status, "diagnosis": diagnosis, "attendance": attendance,
            })
    return [
        dict({key: getattr(item, key) for key in (
            "id", "notice", "patient", "attendance", "procedure", "started_at", "principal", "unit", "contamination",
        )}, infections=links.get(item.id, []))
        for item in items
    ]


def _surgery_order(stmt):
    return stmt.order_by(SurgeryItem.started_at.desc(), SurgeryItem.notice, SurgeryItem.principal.desc(), SurgeryItem.id)


@surgery_router.get("")
def list_surgery_items(
    inicio: date, fim: date, setor: str | None = None, potencial: str | None = None,
    offset: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    stmt = _surgery_report_query(inicio, fim, setor, potencial, user)
    total = db.scalar(stmt.with_only_columns(func.count(SurgeryItem.id))) or 0
    return {"total": total, "items": _surgery_rows(db, _surgery_order(stmt).offset(offset).limit(limit))}


@surgery_router.get("/report.pdf")
def surgery_report_pdf(
    inicio: date, fim: date, setor: str | None = None, potencial: str | None = None,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> Response:
    stmt = _surgery_report_query(inicio, fim, setor, potencial, user)
    items = _surgery_rows(db, _surgery_order(stmt).limit(5001))
    if len(items) > 5000:
        raise HTTPException(status_code=422, detail="Use um período menor ou filtre por setor para exportar até 5.000 itens.")
    zone = ZoneInfo("America/Sao_Paulo")
    rows = [{
        "Data e hora": _aware(item["started_at"]).astimezone(zone).strftime("%d/%m/%Y %H:%M"),
        "Aviso": item["notice"],
        "Paciente": item["patient"],
        "Atendimento": item["attendance"],
        "Procedimento": item["procedure"],
        "Principal": "Sim" if item["principal"] else "Não",
        "Setor": item["unit"],
        "Potencial": (item["contamination"] or "Sem registro").replace("_", " ").capitalize(),
        "ISC vinculada": "; ".join(
            f'{link["status"].capitalize()} ({_aware(link["diagnosis"]).astimezone(zone):%d/%m/%Y})'
            for link in item["infections"]
        ) or "Sem vínculo",
    } for item in items]
    potential_label = (potencial or "Todos os potenciais").replace("_", " ").capitalize()
    title = f"Cirurgias | {inicio:%d/%m/%Y} a {fim:%d/%m/%Y} | {setor or 'Todos os setores'} | {potential_label}"
    return Response(_pdf_bytes(title, rows), media_type="application/pdf", headers={
        "Content-Disposition": 'attachment; filename="sanatio-cirurgias.pdf"',
        "Cache-Control": "no-store",
    })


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
