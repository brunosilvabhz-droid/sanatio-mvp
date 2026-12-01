"""structured infections and isolation cleanup

Revision ID: 0028
Revises: 0027
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0028"
down_revision: str | None = "0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "infections_atendimento",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("atendimento_id", sa.Integer(), sa.ForeignKey("atendimentos.id", ondelete="CASCADE"), nullable=False),
        sa.Column("classificacao", sa.String(30), nullable=False),
        sa.Column("topografia", sa.String(40), nullable=False),
        sa.Column("situacao", sa.String(30), nullable=False),
        sa.Column("data_diagnostico", sa.DateTime(timezone=True), nullable=False),
        sa.Column("tipo_dispositivo", sa.String(20), nullable=True),
        sa.Column("procedimento_invasivo_id", sa.Integer(), sa.ForeignKey("procedimentos_invasivos_atendimento.id", ondelete="SET NULL"), nullable=True),
        sa.Column("microorganismo", sa.String(255), nullable=True),
        sa.Column("observacao", sa.Text(), nullable=True),
        sa.Column("registrado_por_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("criado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    for column in ("atendimento_id", "classificacao", "topografia", "situacao", "data_diagnostico", "procedimento_invasivo_id"):
        op.create_index(f"ix_infections_atendimento_{column}", "infections_atendimento", [column])

    connection = op.get_bind()
    connection.execute(sa.text("""
        UPDATE isolamentos_atendimento AS i
        SET ativo = false,
            data_hora_fim = COALESCE(i.data_hora_fim, GREATEST(i.data_hora_inicio, a.data_hora_saida))
        FROM atendimentos AS a
        WHERE a.id = i.atendimento_id
          AND i.ativo = true
          AND (a.ativo = false OR a.data_hora_saida IS NOT NULL)
    """))
    connection.execute(sa.text("""
        UPDATE isolamentos_atendimento AS i
        SET ativo = false,
            data_hora_fim = COALESCE(i.data_hora_fim, a.data_hora_entrada)
        FROM atendimentos AS a
        WHERE a.id = i.atendimento_id
          AND i.ativo = true
          AND a.data_hora_entrada IS NOT NULL
          AND i.data_hora_inicio < a.data_hora_entrada - INTERVAL '1 day'
    """))
    connection.execute(sa.text("""
        WITH ranked AS (
            SELECT id,
                   LEAD(data_hora_inicio) OVER (
                       PARTITION BY atendimento_id, id_origem_isolamento
                       ORDER BY data_hora_inicio
                   ) AS proximo_inicio,
                   ROW_NUMBER() OVER (
                       PARTITION BY atendimento_id, id_origem_isolamento
                       ORDER BY data_hora_inicio DESC, id DESC
                   ) AS ordem_recente
            FROM isolamentos_atendimento
            WHERE ativo = true
        )
        UPDATE isolamentos_atendimento AS i
        SET ativo = false,
            data_hora_fim = COALESCE(i.data_hora_fim, ranked.proximo_inicio)
        FROM ranked
        WHERE ranked.id = i.id AND ranked.ordem_recente > 1
    """))


def downgrade() -> None:
    op.drop_table("infections_atendimento")
