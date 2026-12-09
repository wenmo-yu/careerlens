"""Versioned schedules without changing job-analysis or learning-progress records."""

import sqlalchemy as sa
from alembic import context, op

revision = "e8f9a0b1c2d3"
down_revision = "d9e0f1a2b3c4"
branch_labels = None
depends_on = None

def upgrade() -> None:
    # A legacy create_all database can already contain this table before stamping.
    if not context.is_offline_mode() and sa.inspect(op.get_bind()).has_table(
        "learning_schedule_versions"
    ):
        return
    op.create_table(
        "learning_schedule_versions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(128), nullable=False),
        sa.Column("plan_id", sa.String(36), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("weekly_hours", sa.Integer(), nullable=False),
        sa.Column("algorithm", sa.String(32), nullable=False),
        sa.Column("stages", sa.JSON(), nullable=False),
        sa.Column("request_key", sa.String(36), nullable=False),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False,
        ),
        sa.UniqueConstraint("user_id", "plan_id", "version", name="uq_learning_schedule_version"),
        sa.UniqueConstraint(
            "user_id", "plan_id", "request_key", name="uq_learning_schedule_request",
        ),
    )


def downgrade() -> None:
    op.drop_table("learning_schedule_versions")
