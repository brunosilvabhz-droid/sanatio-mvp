from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.clinical import Atendimento, ProcedimentoInvasivoAtendimento
from app.models.infection import InfectionAtendimento
from app.models.user import User
from app.schemas.infection import InfectionRead, InfectionWrite

router = APIRouter(prefix="/patients", tags=["Infecções"])
EDITOR_ROLES = {"ADMIN", "SCIH", "INFECTO"}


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
    item = InfectionAtendimento(atendimento_id=attendance.id, registrado_por_id=user.id, **payload.model_dump())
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
    for field, value in payload.model_dump().items():
        setattr(item, field, value)
    db.commit()
    item = db.scalar(
        select(InfectionAtendimento)
        .options(selectinload(InfectionAtendimento.procedimento_invasivo), selectinload(InfectionAtendimento.registrado_por))
        .where(InfectionAtendimento.id == item.id)
    )
    return _read(item, attendance)
