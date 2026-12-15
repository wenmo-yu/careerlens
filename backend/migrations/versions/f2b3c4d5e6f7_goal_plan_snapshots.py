"""Confirmed goal-level plan snapshots (W06 G2, default-off feature).

Additive only. Does not change LearningProgress.plan_id, analysis plans,
progress revisions or historical reports. Mirrors the ORM in
app/models/career_tracking.py and is safe on PostgreSQL and SQLite.
"""

import sqlalchemy as sa
from alembic import context, op

revision = "f2b3c4d5e6f7"
down_revision = "f1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        tables = sa.inspect(op.get_bind()).get_table_names()
        if "career_goal_plans" in tables:
            return
    op.create_table(
        "career_goal_plans",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(128), nullable=False),
        sa.Column("goal_id", sa.String(36), sa.ForeignKey(
            "career_goals.id", ondelete="CASCADE",
        ), nullable=False),
        sa.Column("request_key", sa.String(80), nullable=False),
        sa.Column("version", sa.Integer, nullable=False, server_default="1"),
        sa.Column("status", sa.String(20), nullable=False, server_default="confirmed"),
        sa.Column("weekly_hours", sa.Integer, nullable=False),
        sa.Column("source_digest", sa.String(64), nullable=False),
        sa.Column("source_goal_revision", sa.Integer, nullable=False),
        sa.Column("snapshot", sa.JSON, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "goal_id", "request_key", name="uq_goal_plan_request"),
        sa.UniqueConstraint("user_id", "goal_id", "version", name="uq_career_goal_plan_version"),
    )
    op.create_index("ix_career_goal_plan_user_goal", "career_goal_plans", ["user_id", "goal_id"])
    op.create_index("ix_career_goal_plans_user_id", "career_goal_plans", ["user_id"])
    op.create_index("ix_career_goal_plans_created_at", "career_goal_plans", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_career_goal_plans_created_at", table_name="career_goal_plans")
    op.drop_index("ix_career_goal_plans_user_id", table_name="career_goal_plans")
    op.drop_index("ix_career_goal_plan_user_goal", table_name="career_goal_plans")
    op.drop_table("career_goal_plans")
