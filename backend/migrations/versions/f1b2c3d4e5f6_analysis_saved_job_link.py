"""Optional goal-link source id on job analyses (W06 G1).

Nullable and additive: existing rows keep working as unlinked history and are
never auto-attributed to a goal. No backfill is attempted.
"""

import sqlalchemy as sa
from alembic import context, op

revision = "f1b2c3d4e5f6"
down_revision = "e8f9a0b1c2d3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        columns = sa.inspect(op.get_bind()).get_columns("job_analyses")
        if any(column["name"] == "saved_job_id" for column in columns):
            return
    op.add_column("job_analyses", sa.Column("saved_job_id", sa.String(36), nullable=True))
    op.create_index(
        "ix_job_analysis_user_saved_job", "job_analyses", ["user_id", "saved_job_id"],
    )


def downgrade() -> None:
    with op.batch_alter_table("job_analyses") as table:
        table.drop_index("ix_job_analysis_user_saved_job")
        table.drop_column("saved_job_id")
