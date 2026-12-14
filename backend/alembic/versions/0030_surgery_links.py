"""Surgery items and infection associations."""

import sqlalchemy as sa
from alembic import op

revision = "0030"
down_revision = "0029"


def upgrade():
    op.create_table(
        "surgery_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("hospital_id", sa.Integer(), sa.ForeignKey("hospital_integrations.id"), nullable=False),
        sa.Column("source_id", sa.String(60), nullable=False),
        sa.Column("notice", sa.String(60), nullable=False),
        sa.Column("patient", sa.String(60), nullable=False),
        sa.Column("attendance", sa.String(60)),
        sa.Column("procedure", sa.String(255)),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("principal", sa.Boolean(), nullable=False),
        sa.Column("unit", sa.String(120)),
        sa.Column("contamination", sa.String(40)),
        sa.UniqueConstraint("hospital_id", "source_id"),
    )
    op.create_index("ix_surgery_items_patient", "surgery_items", ["patient"])
    op.add_column("infections_atendimento", sa.Column("surgery_item_id", sa.Integer()))
    op.add_column("infections_atendimento", sa.Column("surgery_linked_by_id", sa.Integer()))
    op.add_column("infections_atendimento", sa.Column("surgery_linked_at", sa.DateTime(timezone=True)))
    op.create_foreign_key("fk_infection_surgery_item", "infections_atendimento", "surgery_items", ["surgery_item_id"], ["id"])
    op.create_foreign_key("fk_infection_surgery_user", "infections_atendimento", "users", ["surgery_linked_by_id"], ["id"])


def downgrade():
    for constraint in ("fk_infection_surgery_item", "fk_infection_surgery_user"):
        op.drop_constraint(constraint, "infections_atendimento", type_="foreignkey")
    for column in ("surgery_linked_at", "surgery_linked_by_id", "surgery_item_id"):
        op.drop_column("infections_atendimento", column)
    op.drop_table("surgery_items")
