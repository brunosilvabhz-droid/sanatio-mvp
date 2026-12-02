"""Allow lab results linked directly to a patient."""

import sqlalchemy as sa
from alembic import op

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("resultados_pdf_laboratorio", sa.Column("cd_paciente_urgencia", sa.String(80), nullable=True))
    op.create_index("ix_resultados_pdf_laboratorio_cd_paciente_urgencia", "resultados_pdf_laboratorio", ["cd_paciente_urgencia"])


def downgrade() -> None:
    op.drop_index("ix_resultados_pdf_laboratorio_cd_paciente_urgencia", table_name="resultados_pdf_laboratorio")
    op.drop_column("resultados_pdf_laboratorio", "cd_paciente_urgencia")
