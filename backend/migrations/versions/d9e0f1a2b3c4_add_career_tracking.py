"""Add long-term career goals and job application tracking."""

import sqlalchemy as sa
from alembic import context, op

revision = "d9e0f1a2b3c4"
down_revision = "c8d9e0f1a2b3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    if not context.is_offline_mode():
        existing = set(sa.inspect(op.get_bind()).get_table_names())
        if "career_goals" in existing and "job_applications" in existing:
            return
    op.create_table(
        "career_goals",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(128), nullable=False),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("target_role", sa.String(255), nullable=False, server_default=""),
        sa.Column("target_date", sa.String(7), nullable=False, server_default=""),
        sa.Column("weekly_hours", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="active"),
        sa.Column("saved_job_ids", sa.JSON(), nullable=False),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("user_id", "title", name="uq_career_goal_user_title"),
    )
    op.create_index("ix_career_goals_user_id", "career_goals", ["user_id"])
    op.create_index("ix_career_goal_user_status", "career_goals", ["user_id", "status"])
    op.create_index("ix_career_goals_created_at", "career_goals", ["created_at"])

    op.create_table(
        "job_applications",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(128), nullable=False),
        sa.Column("company", sa.String(255), nullable=False),
        sa.Column("role_title", sa.String(255), nullable=False),
        sa.Column("stage", sa.String(30), nullable=False, server_default="待评估"),
        sa.Column("saved_job_id", sa.String(36), nullable=True),
        sa.Column("analysis_id", sa.String(36), nullable=True),
        sa.Column("resume_document_id", sa.String(36), nullable=True),
        sa.Column("applied_at", sa.String(10), nullable=False, server_default=""),
        sa.Column("next_follow_up_at", sa.String(10), nullable=False, server_default=""),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("history", sa.JSON(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint(
            "user_id", "company", "role_title", name="uq_application_user_company_role"
        ),
    )
    op.create_index("ix_job_applications_user_id", "job_applications", ["user_id"])
    op.create_index("ix_application_user_stage", "job_applications", ["user_id", "stage"])
    op.create_index("ix_job_applications_created_at", "job_applications", ["created_at"])


def downgrade() -> None:
    op.drop_table("job_applications")
    op.drop_table("career_goals")
