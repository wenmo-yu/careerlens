"""Allow a user to override the estimated hours of a learning stage."""

import sqlalchemy as sa
from alembic import context, op

revision = "c8d9e0f1a2b3"
down_revision = "a6b5f4c9d321"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        columns = sa.inspect(op.get_bind()).get_columns("learning_progress")
        if any(column["name"] == "estimated_hours_override" for column in columns):
            return
    op.add_column(
        "learning_progress",
        sa.Column("estimated_hours_override", sa.Integer(), nullable=True),
    )


def downgrade() -> None:
    with op.batch_alter_table("learning_progress") as table:
        table.drop_column("estimated_hours_override")
