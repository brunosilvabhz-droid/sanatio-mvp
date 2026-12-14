from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


InfectionClassification = Literal["IRAS", "COMUNITARIA", "EM_INVESTIGACAO"]
InfectionTopography = Literal[
    "IPCSL", "PAV", "ITU_ASSOCIADA_CVD", "ISC", "ITU", "PNEUMONIA",
    "TRATO_RESPIRATORIO", "CORRENTE_SANGUINEA", "PELE_PARTES_MOLES",
    "TRATO_GASTROINTESTINAL", "OUTRA",
]
InfectionStatus = Literal["SUSPEITA", "CONFIRMADA", "DESCARTADA", "ENCERRADA"]
DeviceType = Literal["CVC", "VM", "CVD", "OUTRO"]

DEVICE_BY_TOPOGRAPHY = {"IPCSL": "CVC", "PAV": "VM", "ITU_ASSOCIADA_CVD": "CVD"}


class InfectionWrite(BaseModel):
    surgery_item_id: int | None = None
    classificacao: InfectionClassification
    topografia: InfectionTopography
    situacao: InfectionStatus
    data_diagnostico: datetime
    tipo_dispositivo: DeviceType | None = None
    procedimento_invasivo_id: int | None = None
    microorganismo: str | None = Field(default=None, max_length=255)
    observacao: str | None = Field(default=None, max_length=4000)

    @model_validator(mode="after")
    def validate_device(self):
        expected = DEVICE_BY_TOPOGRAPHY.get(self.topografia)
        if expected and self.tipo_dispositivo != expected:
            raise ValueError(f"A topografia {self.topografia} exige dispositivo {expected}")
        return self


class InfectionRead(InfectionWrite):
    surgery_procedure: str | None = None
    surgery_notice: str | None = None
    surgery_linked_at: datetime | None = None
    surgery_linked_by: str | None = None
    id: int
    cd_atendimento: str
    procedimento: str | None = None
    procedimento_inicio: datetime | None = None
    registrado_por: str
    criado_em: datetime
    atualizado_em: datetime

    model_config = {"from_attributes": True}
