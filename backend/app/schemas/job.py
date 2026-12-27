from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field


class JobSelfAssessment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirmed_gaps: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(
        default_factory=list, max_length=30,
    )
    education: Literal["associate", "bachelor", "master", "doctorate"] | None = None


class JobAnalysisInput(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    jd_text: str = Field(min_length=10, max_length=40_000)
    weekly_hours: int = Field(default=10, ge=1, le=80)
    self_assessment: JobSelfAssessment | None = None
    # Optional: the saved job this JD was opened from. Recorded only
    # when the JD still matches that saved job; manual JD input leaves it empty.
    saved_job_id: str | None = Field(default=None, max_length=36)


class JobAnalyzeRequest(JobAnalysisInput):
    user_id: str = Field(min_length=1, max_length=128)


class JobAnalysisRead(BaseModel):
    id: str
    user_id: str
    # A1: authoritative saved-job link; null means historical/unlinked input.
    saved_job_id: str | None = None
    # A2: server-side availability projection; historical view never equals current use.
    availability: dict | None = None
    title: str
    jd_text: str
    score: float
    requirements: list[dict[str, Any]]
    matches: list[dict[str, Any]]
    gaps: list[dict[str, Any]]
    learning_path: list[dict[str, Any]]
    report: dict[str, Any]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @computed_field
    @property
    def score_applicable(self) -> bool | None:
        return self.report.get("score_applicable")

    @computed_field
    @property
    def skill_match_score(self) -> float | None:
        return self.report.get("skill_match_score")

    @computed_field
    @property
    def analysis_schema_version(self) -> int:
        return self.report.get("analysis_schema_version", 1)

    @computed_field
    @property
    def review_status(self) -> str:
        """`not_checked` for records written before requirement-level review."""
        diagnostics = self.report.get("review_diagnostics") or {}
        return str(diagnostics.get("status") or "not_checked")


class RequirementV2(BaseModel):
    id: str
    name: str
    category: Literal["skill", "qualification", "responsibility", "preference"]
    priority: Literal["required", "preferred"]
    raw_quote: str
    span_start: int
    span_end: int
    alternative_group: str | None = None


class MatchCoverage(BaseModel):
    method: Literal["requirement_coverage_v1"] = "requirement_coverage_v1"
    assessed_groups: int
    total_skill_groups: int
    coverage: float | None
    qualification_checks: list[dict[str, Any]]
