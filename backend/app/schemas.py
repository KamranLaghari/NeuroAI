"""Pydantic request/response schemas with validation and UTC serialization."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    field_validator,
)


def _serialize_dt(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


UTCDateTime = Annotated[
    datetime, PlainSerializer(_serialize_dt, return_type=str, when_used="json")
]

Difficulty = Literal["easy", "medium", "hard"]
MemoryType = Literal["number_memory", "word_memory", "pattern_memory"]
AttentionType = Literal["reaction_time", "focus_challenge", "visual_attention"]
RecommendationCategory = Literal[
    "revision", "memory", "attention", "schedule", "break", "general"
]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --------------------------------------------------------------------------- Users
class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: EmailStr | None = None
    learning_goal: str = Field(default="", max_length=280)
    daily_goal_minutes: int = Field(default=15, ge=5, le=180)
    preferred_session_minutes: int = Field(default=10, ge=5, le=60)

    @field_validator("name", "learning_goal", mode="before")
    @classmethod
    def _clean_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            cleaned = " ".join(value.replace("\x00", "").split())
            return cleaned
        return value

    @field_validator("email", mode="before")
    @classmethod
    def _empty_email(cls, value: Any) -> Any:
        if isinstance(value, str) and not value.strip():
            return None
        return value


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=60)
    email: EmailStr | None = None
    learning_goal: str | None = Field(default=None, max_length=280)
    daily_goal_minutes: int | None = Field(default=None, ge=5, le=180)
    preferred_session_minutes: int | None = Field(default=None, ge=5, le=60)

    @field_validator("name", "learning_goal", mode="before")
    @classmethod
    def _clean_text(cls, value: Any) -> Any:
        if isinstance(value, str):
            return " ".join(value.replace("\x00", "").split())
        return value

    @field_validator("email", mode="before")
    @classmethod
    def _empty_email(cls, value: Any) -> Any:
        if isinstance(value, str) and not value.strip():
            return None
        return value


class UserOut(ORMModel):
    id: int
    name: str
    email: str | None
    learning_goal: str
    daily_goal_minutes: int
    preferred_session_minutes: int
    is_demo: bool
    created_at: UTCDateTime


class AuthRegister(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name", mode="before")
    @classmethod
    def _clean_name(cls, value: Any) -> Any:
        return " ".join(value.replace("\x00", "").split()) if isinstance(value, str) else value


class AuthLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AuthOut(ORMModel):
    token: str
    user: UserOut


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


# ---------------------------------------------------------------------- Assessments
class MemorySubmission(BaseModel):
    user_id: int = Field(default=1, ge=1)
    assessment_type: MemoryType
    difficulty: Difficulty
    duration_ms: int = Field(ge=0, le=3_600_000)
    details: dict[str, Any] = Field(default_factory=dict)


class AttentionSubmission(BaseModel):
    user_id: int = Field(default=1, ge=1)
    assessment_type: AttentionType
    difficulty: Difficulty | None = None
    duration_ms: int = Field(ge=0, le=3_600_000)
    details: dict[str, Any] = Field(default_factory=dict)


class AssessmentOut(ORMModel):
    id: int
    domain: str
    assessment_type: str
    difficulty: str | None
    score: float
    accuracy: float
    avg_response_ms: float | None
    raw_score: float | None
    duration_ms: int
    details: dict[str, Any]
    is_demo: bool
    created_at: UTCDateTime


class TypeSummary(BaseModel):
    assessment_type: str
    attempts: int
    avg_score: float | None
    best_score: float | None
    latest_score: float | None
    avg_response_ms: float | None


class HistoryOut(BaseModel):
    assessments: list[AssessmentOut]
    by_type: list[TypeSummary]


class WordSetOut(ORMModel):
    id: int
    difficulty: str
    theme: str
    words: list[str]
    distractors: list[str]
    source: str


class WordSetsOut(BaseModel):
    sets: list[WordSetOut]
    source: str
    notice: str | None = None


# ----------------------------------------------------------------------------- Quiz
class QuizGenerateRequest(BaseModel):
    user_id: int = Field(default=1, ge=1)
    topic: str = Field(min_length=2, max_length=80)
    difficulty: Difficulty = "medium"
    num_questions: int = Field(default=5, ge=3, le=6)

    @field_validator("topic", mode="before")
    @classmethod
    def _clean_topic(cls, value: Any) -> Any:
        if isinstance(value, str):
            return " ".join(value.replace("\x00", "").split())
        return value


class QuizQuestionOut(ORMModel):
    id: int
    topic: str
    question: str
    options: list[str]
    difficulty: str
    source: str


class QuizGenerateResponse(BaseModel):
    session_id: str
    topic: str
    difficulty: str
    source: str
    notice: str | None = None
    questions: list[QuizQuestionOut]


class QuizAnswerRequest(BaseModel):
    user_id: int = Field(default=1, ge=1)
    question_id: int = Field(ge=1)
    selected_index: int = Field(ge=0, le=9)
    response_time_ms: int = Field(default=0, ge=0, le=600_000)
    quiz_session_id: str | None = Field(default=None, max_length=40)
    mode: Literal["quiz", "revision"] = "quiz"


class ExplanationOut(BaseModel):
    explanation: str
    tip: str | None = None
    misconception: str | None = None
    source: Literal["gemini", "fallback"]
    notice: str | None = None


class RevisionStateOut(BaseModel):
    question_id: int
    ease_factor: float
    interval_days: float
    repetitions: int
    lapses: int
    due_at: UTCDateTime
    last_quality: int | None
    next_review_label: str


class QuizAnswerResponse(BaseModel):
    result_id: int
    question_id: int
    topic: str
    selected_index: int
    correct_index: int
    selected_option: str
    correct_option: str
    is_correct: bool
    explanation: ExplanationOut
    revision: RevisionStateOut


class QuizHistoryItem(BaseModel):
    id: int
    question_id: int
    question: str
    topic: str
    selected_index: int
    correct_index: int
    is_correct: bool
    response_time_ms: int | None
    mode: str
    explanation_source: str | None
    created_at: UTCDateTime


class SessionCreate(BaseModel):
    user_id: int = Field(default=1, ge=1)
    session_type: Literal["quiz", "revision"]
    activity: str = Field(min_length=2, max_length=32)
    duration_seconds: int = Field(default=0, ge=0, le=7200)
    items_completed: int = Field(default=0, ge=0, le=200)
    score: float | None = Field(default=None, ge=0, le=100)


class SessionOut(ORMModel):
    id: int
    session_type: str
    activity: str
    started_at: UTCDateTime
    ended_at: UTCDateTime
    duration_seconds: int
    items_completed: int
    score: float | None
    is_demo: bool
    created_at: UTCDateTime


# ------------------------------------------------------------------------- Revision
class RevisionItemOut(BaseModel):
    id: int
    question_id: int
    topic: str
    question: str
    options: list[str]
    difficulty: str
    ease_factor: float
    interval_days: float
    repetitions: int
    lapses: int
    due_at: UTCDateTime
    last_reviewed_at: UTCDateTime | None
    last_quality: int | None
    status: str


class ForecastPoint(BaseModel):
    date: str
    count: int


class ReviewDay(BaseModel):
    date: str
    reviews: int
    accuracy: float | None


class MasteryBucket(BaseModel):
    name: str
    value: int


class RevisionSummaryOut(BaseModel):
    tracked: int
    due_now: int
    due_next_24h: int
    upcoming_7d: int
    avg_ease: float | None
    avg_interval_days: float | None
    mature_count: int
    forecast: list[ForecastPoint]
    reviews_7d: list[ReviewDay]
    mastery: list[MasteryBucket]
    next_due_at: UTCDateTime | None


class RevisionDueOut(BaseModel):
    items: list[RevisionItemOut]
    due_now: int


class RevisionReviewResponse(QuizAnswerResponse):
    remaining_due: int


# ------------------------------------------------------------------------------- AI
class RecommendationOut(ORMModel):
    id: int
    category: str
    title: str
    body: str
    rationale: str | None
    source: str
    priority: int
    is_demo: bool
    created_at: UTCDateTime


class RecommendationsOut(BaseModel):
    recommendations: list[RecommendationOut]
    source: str | None = None
    notice: str | None = None


class StudyPlanRequest(BaseModel):
    user_id: int = Field(default=1, ge=1)
    tz_offset: int = Field(default=0, ge=-720, le=840)


class StudyPlanItem(BaseModel):
    day: str = Field(min_length=1, max_length=40)
    focus: str = Field(min_length=2, max_length=120)
    activity: str = Field(min_length=2, max_length=280)
    minutes: int = Field(ge=5, le=120)
    reason: str = Field(min_length=2, max_length=280)


class StudyPlanResponse(BaseModel):
    source: Literal["gemini", "rule_based"]
    notice: str | None = None
    plan: list[StudyPlanItem]


class AnalyzeResponse(BaseModel):
    source: Literal["gemini", "rule_based"]
    notice: str | None = None
    headline: str
    summary: str
    strengths: list[str]
    growth_areas: list[str]
    suggested_next_steps: list[str]
    disclaimer: str


class ExplainRequest(BaseModel):
    user_id: int = Field(default=1, ge=1)
    question_id: int = Field(ge=1)
    selected_index: int = Field(ge=0, le=9)
    response_time_ms: int = Field(default=0, ge=0, le=600_000)


class AIStatusOut(BaseModel):
    provider: str
    model: str
    configured: bool
    mode: Literal["gemini", "fallback"]
    message: str


# ------------------------------------------------------------------------ Dashboard
class ActivityDay(BaseModel):
    date: str
    label: str
    minutes: float
    sessions: int
    memory: int
    attention: int
    quiz: int
    revision: int


class DashboardStats(BaseModel):
    memory_index: float | None
    memory_delta: float | None
    attention_index: float | None
    attention_delta: float | None
    streak_days: int
    longest_streak: int
    today_minutes: float
    today_sessions: int
    daily_goal_minutes: int
    today_goal_pct: int
    total_minutes_14d: float
    total_sessions_14d: int


class ProgressStats(BaseModel):
    questions_practiced: int
    questions_tracked: int
    questions_mastered: int
    quiz_accuracy: float | None
    quizzes_taken: int
    due_revisions: int
    reviews_completed_7d: int


class UpcomingRevision(BaseModel):
    question_id: int
    topic: str
    question: str
    due_at: UTCDateTime
    interval_days: float
    is_due: bool


class DashboardOut(BaseModel):
    user: UserOut
    stats: DashboardStats
    progress: ProgressStats
    activity: list[ActivityDay]
    recommendations: list[RecommendationOut]
    recommendations_source: str | None = None
    recent_assessments: list[AssessmentOut]
    upcoming_revisions: list[UpcomingRevision]
    has_activity: bool
    generated_at: UTCDateTime


# ------------------------------------------------------------------------ Analytics
class AnalyticsOverview(BaseModel):
    days: int
    has_activity: bool
    memory_trend: list[dict[str, Any]]
    memory_by_type: list[dict[str, Any]]
    attention_trend: list[dict[str, Any]]
    attention_by_type: list[dict[str, Any]]
    quiz_trend: list[dict[str, Any]]
    quiz_by_topic: list[dict[str, Any]]
    activity: list[dict[str, Any]]
    activity_by_type: list[dict[str, Any]]
    revision_forecast: list[dict[str, Any]]
    revision_reviews: list[dict[str, Any]]
    revision_mastery: list[dict[str, Any]]
    summary: dict[str, Any]


class AssessmentSubmissionOut(BaseModel):
    assessment: AssessmentOut
    session: SessionOut


class GenerateAIRequest(BaseModel):
    user_id: int = Field(default=1, ge=1)
    tz_offset: int = Field(default=0, ge=-720, le=840)


class HealthOut(BaseModel):
    status: str
    version: str
    database: str
    ai_mode: str
    demo_profile_present: bool
