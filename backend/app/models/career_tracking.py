"""User-owned long-term goals and job application tracking.

These records never create capability facts. A goal references the user's own
saved jobs; an application references a saved job / analysis / resume version
by id and keeps a lightweight stage history. All records are user-scoped.
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    JSON,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CareerGoal(Base):
    __tablename__ = "career_goals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    target_role: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    # YYYY-MM or empty. Kept as text to avoid timezone drift; validated at the API.
    target_date: Mapped[str] = mapped_column(String(7), nullable=False, default="")
    weekly_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    saved_job_ids: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint("user_id", "title", name="uq_career_goal_user_title"),
        Index("ix_career_goal_user_status", "user_id", "status"),
    )


class JobApplication(Base):
    __tablename__ = "job_applications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    company: Mapped[str] = mapped_column(String(255), nullable=False)
    role_title: Mapped[str] = mapped_column(String(255), nullable=False)
    stage: Mapped[str] = mapped_column(String(30), nullable=False, default="待评估")
    # Optional references to existing user-owned records. When the source is
    # deleted the application keeps its snapshot and marks the link as deleted.
    saved_job_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    analysis_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    resume_document_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    applied_at: Mapped[str] = mapped_column(String(10), nullable=False, default="")
    next_follow_up_at: Mapped[str] = mapped_column(String(10), nullable=False, default="")
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # Append-only stage transitions: [{stage, at, note}]. Not a capability fact.
    history: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id", "company", "role_title",
            name="uq_application_user_company_role",
        ),
        Index("ix_application_user_stage", "user_id", "stage"),
    )


class CareerGoalPlan(Base):
    """Confirmed goal-level plan snapshot (W06 G2, storage behind a flag).

    Deliberately separate from LearningProgress: its `plan_id` still points at
    a JobAnalysis. One goal may have several versions; the request key makes
    repeated confirmation idempotent. Snapshot holds the read-only budget
    preview and source IDs, never a claim of mastered capability.
    """

    __tablename__ = "career_goal_plans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    goal_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("career_goals.id", ondelete="CASCADE"), nullable=False,
    )
    request_key: Mapped[str] = mapped_column(String(80), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="confirmed")
    weekly_hours: Mapped[int] = mapped_column(Integer, nullable=False)
    source_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    source_goal_revision: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), index=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now(),
    )

    __table_args__ = (
        UniqueConstraint("user_id", "goal_id", "request_key", name="uq_goal_plan_request"),
        UniqueConstraint("user_id", "goal_id", "version", name="uq_career_goal_plan_version"),
        Index("ix_career_goal_plan_user_goal", "user_id", "goal_id"),
    )
