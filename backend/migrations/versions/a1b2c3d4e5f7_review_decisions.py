"""Requirement-review decision records (W0/C2.2)."""

import sqlalchemy as sa
from alembic import context, op

revision = "a1b2c3d4e5f7"
down_revision = "f2b3c4d5e6f7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        if "requirement_review_decisions" in sa.inspect(op.get_bind()).get_table_names():
            return
    op.create_table(
        "requirement_review_decisions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(128), nullable=False),
        sa.Column("analysis_id", sa.String(36), nullable=False),
        sa.Column("requirement_id", sa.String(80), nullable=False),
        sa.Column("evidence_id", sa.String(36), nullable=False),
        sa.Column("decision", sa.String(24), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="draft"),
        sa.Column("note", sa.Text, nullable=False, server_default=""),
        sa.Column("revision", sa.Integer, nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.func.now()),
        sa.UniqueConstraint(
            "user_id", "analysis_id", "requirement_id", "evidence_id",
            name="uq_review_decision_candidate",
        ),
    )
    op.create_index("ix_review_decision_user_analysis", "requirement_review_decisions",
                    ["user_id", "analysis_id"])
    op.create_index("ix_requirement_review_decisions_user_id",
                    "requirement_review_decisions", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_requirement_review_decisions_user_id",
                  table_name="requirement_review_decisions")
    op.drop_index("ix_review_decision_user_analysis", table_name="requirement_review_decisions")
    op.drop_table("requirement_review_decisions")
