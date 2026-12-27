"""Analytics, dashboard aggregation and transparent rule-based guidance.

Every number here is derived from rows stored in the database for the given
user. No statistics are invented. Activity days are computed in the learner's
local timezone using the ``tz`` offset (minutes east of UTC) supplied by the
client.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from . import models
from .content import DISCLAIMER_TEXT, TOPICS
from .models import AIRecommendation, CognitiveAssessment

ASSESSMENT_LABELS: dict[str, str] = {
    "number_memory": "Number Memory",
    "word_memory": "Word Memory",
    "pattern_memory": "Pattern Memory",
    "reaction_time": "Reaction Time",
    "focus_challenge": "Focus Challenge",
    "visual_attention": "Visual Search",
}
MEMORY_LABELS = {k: v for k, v in ASSESSMENT_LABELS.items() if k.endswith("_memory")}
ATTENTION_LABELS = {k: v for k, v in ASSESSMENT_LABELS.items() if k in ("reaction_time", "focus_challenge", "visual_attention")}

MASTERED_INTERVAL_DAYS = 21.0
MATURE_YOUNG_THRESHOLD_DAYS = 3.0

GENERAL_DISCLAIMER = DISCLAIMER_TEXT


# ------------------------------------------------------------------ time helpers
def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def local_today(tz_offset_minutes: int, now_utc: datetime | None = None) -> date:
    now = now_utc or utcnow()
    return (now + timedelta(minutes=tz_offset_minutes)).date()


def local_date(dt: datetime, tz_offset_minutes: int) -> date:
    return (dt + timedelta(minutes=tz_offset_minutes)).date()


def local_day_start_utc(day: date, tz_offset_minutes: int) -> datetime:
    return datetime.combine(day, time.min) - timedelta(minutes=tz_offset_minutes)


def tz_now(tz_offset_minutes: int) -> datetime:
    """Current local wall-clock time as a naive datetime."""
    return utcnow() + timedelta(minutes=tz_offset_minutes)


def clamp_tz(tz: int) -> int:
    return max(-720, min(840, int(tz)))


def _avg(values: list[float]) -> float | None:
    return round(sum(values) / len(values), 1) if values else None


def _round1(value: float) -> float:
    return round(float(value), 1)


def _minutes(sessions: list[models.LearningSession]) -> float:
    return round(sum(s.duration_seconds for s in sessions) / 60.0, 1)


# ------------------------------------------------------------------ data loading
def _load_assessments(db: Session, user_id: int, since: datetime | None = None) -> list[CognitiveAssessment]:
    stmt = select(CognitiveAssessment).where(CognitiveAssessment.user_id == user_id)
    if since is not None:
        stmt = stmt.where(CognitiveAssessment.created_at >= since)
    stmt = stmt.order_by(CognitiveAssessment.created_at.asc(), CognitiveAssessment.id.asc())
    return list(db.scalars(stmt).all())


def _load_sessions(db: Session, user_id: int, since: datetime | None = None) -> list[models.LearningSession]:
    stmt = select(models.LearningSession).where(models.LearningSession.user_id == user_id)
    if since is not None:
        stmt = stmt.where(models.LearningSession.created_at >= since)
    stmt = stmt.order_by(models.LearningSession.created_at.asc(), models.LearningSession.id.asc())
    return list(db.scalars(stmt).all())


def _load_quiz_results(db: Session, user_id: int, since: datetime | None = None) -> list[models.QuizResult]:
    stmt = (
        select(models.QuizResult)
        .options(joinedload(models.QuizResult.question))
        .where(models.QuizResult.user_id == user_id)
    )
    if since is not None:
        stmt = stmt.where(models.QuizResult.created_at >= since)
    stmt = stmt.order_by(models.QuizResult.created_at.asc(), models.QuizResult.id.asc())
    return list(db.scalars(stmt).all())


def _load_revisions(db: Session, user_id: int) -> list[models.RevisionSchedule]:
    stmt = (
        select(models.RevisionSchedule)
        .options(joinedload(models.RevisionSchedule.question))
        .where(models.RevisionSchedule.user_id == user_id, models.RevisionSchedule.status == "active")
        .order_by(models.RevisionSchedule.due_at.asc())
    )
    return list(db.scalars(stmt).all())


# ------------------------------------------------------------------ index helpers
def _index_from_assessments(assessments: list[CognitiveAssessment], domain: str, window: int = 7) -> tuple[float | None, float | None]:
    scores = [a.score for a in assessments if a.domain == domain]
    if not scores:
        return None, None
    recent = scores[-window:]
    previous = scores[-2 * window : -window]
    index = _avg(recent)
    delta = round(index - _avg(previous), 1) if previous and index is not None else None
    return index, delta


def memory_attention_indices(assessments: list[CognitiveAssessment]) -> tuple[float | None, float | None, float | None, float | None]:
    mem, mem_delta = _index_from_assessments(assessments, "memory")
    att, att_delta = _index_from_assessments(assessments, "attention")
    return mem, mem_delta, att, att_delta


def _type_averages(assessments: list[CognitiveAssessment], types: tuple[str, ...] | list[str], window: int = 5) -> dict[str, dict[str, Any]]:
    result: dict[str, dict[str, Any]] = {}
    for assessment_type in types:
        rows = [a for a in assessments if a.assessment_type == assessment_type]
        recent = rows[-window:]
        result[assessment_type] = {
            "attempts": len(rows),
            "avg_score": _avg([r.score for r in recent]),
            "best_score": round(max(r.score for r in rows), 1) if rows else None,
            "latest_score": round(rows[-1].score, 1) if rows else None,
        }
    return result


def _revision_overview(revisions: list[models.RevisionSchedule], now_utc: datetime, tz: int) -> dict[str, Any]:
    today = local_today(tz, now_utc)
    due_now = sum(1 for r in revisions if r.due_at <= now_utc)
    due_next_24h = sum(1 for r in revisions if now_utc < r.due_at <= now_utc + timedelta(hours=24))
    upcoming_7d = sum(1 for r in revisions if r.due_at <= now_utc + timedelta(days=7))
    overdue_or_due = [r for r in revisions if r.due_at <= now_utc]
    next_due = None
    future = [r for r in revisions if r.due_at > now_utc]
    if future:
        next_due = future[0].due_at
    forecast: list[dict[str, Any]] = []
    for offset in range(7):
        day = today + timedelta(days=offset)
        if offset == 0:
            count = sum(1 for r in revisions if local_date(r.due_at, tz) <= day)
        else:
            count = sum(1 for r in revisions if local_date(r.due_at, tz) == day)
        forecast.append({"date": day.isoformat(), "count": count})
    return {
        "tracked": len(revisions),
        "due_now": due_now,
        "overdue_or_due": len(overdue_or_due),
        "due_next_24h": due_next_24h,
        "upcoming_7d": upcoming_7d,
        "avg_ease": _avg([r.ease_factor for r in revisions]),
        "avg_interval_days": _avg([r.interval_days for r in revisions]),
        "mature_count": sum(1 for r in revisions if r.interval_days >= MASTERED_INTERVAL_DAYS),
        "forecast": forecast,
        "next_due_at": next_due,
        "next_due_any_at": revisions[0].due_at if revisions else None,
    }


def _quiz_topic_stats(results: list[models.QuizResult]) -> list[dict[str, Any]]:
    by_topic: dict[str, dict[str, int]] = {}
    for r in results:
        topic = r.question.topic if r.question else "General"
        bucket = by_topic.setdefault(topic, {"attempts": 0, "correct": 0})
        bucket["attempts"] += 1
        bucket["correct"] += 1 if r.is_correct else 0
    stats = []
    for topic, bucket in by_topic.items():
        stats.append(
            {
                "topic": topic,
                "attempts": bucket["attempts"],
                "correct": bucket["correct"],
                "accuracy": round(100.0 * bucket["correct"] / bucket["attempts"], 1) if bucket["attempts"] else 0.0,
            }
        )
    stats.sort(key=lambda item: (-item["attempts"], item["topic"]))
    return stats


def _longest_streak(days: set[date]) -> int:
    longest = 0
    run = 0
    previous: date | None = None
    for day in sorted(days):
        if previous is not None and day - previous == timedelta(days=1):
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        previous = day
    return longest


def _current_streak(days: set[date], today: date) -> int:
    if today in days:
        cursor = today
    elif (today - timedelta(days=1)) in days:
        cursor = today - timedelta(days=1)
    else:
        return 0
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


# ------------------------------------------------------------------ learner context
def build_learner_context(db: Session, user: models.User, tz: int = 0, now_utc: datetime | None = None) -> dict[str, Any]:
    """Anonymized learning summary — the ONLY learner data sent to Gemini.

    Deliberately excludes name, email, user id, and any account metadata.
    """
    now = now_utc or utcnow()
    tz = clamp_tz(tz)
    today = local_today(tz, now)
    assessments = _load_assessments(db, user.id)
    sessions = _load_sessions(db, user.id, since=local_day_start_utc(today - timedelta(days=13), tz))
    quiz_results = _load_quiz_results(db, user.id)
    quiz_only = [r for r in quiz_results if r.mode == "quiz"]
    revision_results = [r for r in quiz_results if r.mode == "revision"]
    revisions = _load_revisions(db, user.id)

    memory_index, memory_delta, attention_index, attention_delta = memory_attention_indices(assessments)
    topic_stats = _quiz_topic_stats(quiz_only)
    weak_topics = [
        {"topic": t["topic"], "accuracy": t["accuracy"], "attempts": t["attempts"]}
        for t in sorted(topic_stats, key=lambda x: x["accuracy"])
        if t["attempts"] >= 2 and t["accuracy"] < 80
    ][:3]
    strong_topics = [
        {"topic": t["topic"], "accuracy": t["accuracy"], "attempts": t["attempts"]}
        for t in sorted(topic_stats, key=lambda x: -x["accuracy"])
        if t["attempts"] >= 2 and t["accuracy"] >= 80
    ][:3]

    revision_info = _revision_overview(revisions, now, tz)
    activity_days = {local_date(s.created_at, tz) for s in sessions}
    today_sessions = [s for s in sessions if local_date(s.created_at, tz) == today]
    quiz_accuracy = round(100.0 * sum(1 for r in quiz_only if r.is_correct) / len(quiz_only), 1) if quiz_only else None
    revision_accuracy = (
        round(100.0 * sum(1 for r in revision_results if r.is_correct) / len(revision_results), 1) if revision_results else None
    )
    recent_rt = [a.avg_response_ms for a in assessments if a.domain == "attention" and a.avg_response_ms is not None][-5:]

    return {
        "learner_stated_goal": (user.learning_goal or "")[:200] or None,
        "daily_goal_minutes": user.daily_goal_minutes,
        "preferred_session_minutes": user.preferred_session_minutes,
        "memory_index": memory_index,
        "memory_index_change": memory_delta,
        "attention_index": attention_index,
        "attention_index_change": attention_delta,
        "memory_by_type": _type_averages(assessments, list(MEMORY_LABELS.keys())),
        "attention_by_type": _type_averages(assessments, list(ATTENTION_LABELS.keys())),
        "avg_attention_response_ms": _avg([float(v) for v in recent_rt]),
        "quiz": {
            "questions_answered": len(quiz_only),
            "accuracy_pct": quiz_accuracy,
            "weak_topics": weak_topics,
            "strong_topics": strong_topics,
            "topics": topic_stats,
        },
        "revision": {
            "tracked_questions": revision_info["tracked"],
            "due_now": revision_info["due_now"],
            "mature_questions": revision_info["mature_count"],
            "avg_ease_factor": revision_info["avg_ease"],
            "reviews_completed": len(revision_results),
            "revision_accuracy_pct": revision_accuracy,
        },
        "activity_last_14_days": {
            "active_days": len(activity_days),
            "sessions": len(sessions),
            "minutes": _minutes(sessions),
            "today_minutes": _minutes(today_sessions),
            "today_sessions": len(today_sessions),
            "avg_session_minutes": round(_minutes(sessions) / len(sessions), 1) if sessions else 0.0,
        },
        "recent_memory_scores": [round(a.score, 1) for a in assessments if a.domain == "memory"][-8:],
        "recent_attention_scores": [round(a.score, 1) for a in assessments if a.domain == "attention"][-8:],
        "recent_quiz_results": ["correct" if r.is_correct else "incorrect" for r in quiz_only][-12:],
        "streak_days": _current_streak(activity_days, today),
    }


# ------------------------------------------------------------------ dashboard
def compute_dashboard(db: Session, user: models.User, tz: int = 0) -> dict[str, Any]:
    tz = clamp_tz(tz)
    now = utcnow()
    today = local_today(tz, now)
    window_start_local = today - timedelta(days=13)
    window_start_utc = local_day_start_utc(window_start_local, tz)

    sessions = _load_sessions(db, user.id, since=window_start_utc)
    assessments = _load_assessments(db, user.id)
    quiz_results = _load_quiz_results(db, user.id)
    quiz_only = [r for r in quiz_results if r.mode == "quiz"]
    revision_results = [r for r in quiz_results if r.mode == "revision"]
    revisions = _load_revisions(db, user.id)
    revision_info = _revision_overview(revisions, now, tz)

    memory_index, memory_delta, attention_index, attention_delta = memory_attention_indices(assessments)

    # Activity series (14 local days, zero-filled)
    activity: list[dict[str, Any]] = []
    sessions_by_day: dict[date, list[models.LearningSession]] = {}
    for s in sessions:
        sessions_by_day.setdefault(local_date(s.created_at, tz), []).append(s)
    for offset in range(13, -1, -1):
        day = today - timedelta(days=offset)
        day_sessions = sessions_by_day.get(day, [])
        activity.append(
            {
                "date": day.isoformat(),
                "label": day.strftime("%a"),
                "minutes": _minutes(day_sessions),
                "sessions": len(day_sessions),
                "memory": sum(1 for s in day_sessions if s.session_type == "memory"),
                "attention": sum(1 for s in day_sessions if s.session_type == "attention"),
                "quiz": sum(1 for s in day_sessions if s.session_type == "quiz"),
                "revision": sum(1 for s in day_sessions if s.session_type == "revision"),
            }
        )

    # Streak uses all recorded session days (not only the 14-day window)
    all_session_days = {
        local_date(created, tz)
        for created in db.scalars(
            select(models.LearningSession.created_at).where(models.LearningSession.user_id == user.id)
        ).all()
    }
    streak = _current_streak(all_session_days, today)
    longest = _longest_streak(all_session_days)

    today_bucket = activity[-1]
    goal = max(1, user.daily_goal_minutes)
    goal_pct = int(min(100, round(100 * today_bucket["minutes"] / goal)))
    total_minutes_14d = _round1(sum(day["minutes"] for day in activity))
    total_sessions_14d = sum(day["sessions"] for day in activity)

    tracked = len(revisions)
    matured = sum(1 for r in revisions if r.interval_days >= MASTERED_INTERVAL_DAYS)
    practiced_questions = len({r.question_id for r in quiz_results})
    quiz_accuracy = round(100.0 * sum(1 for r in quiz_only if r.is_correct) / len(quiz_only), 1) if quiz_only else None
    quiz_sessions = {r.quiz_session_id or f"result-{r.id}" for r in quiz_only}
    week_ago = now - timedelta(days=7)
    reviews_7d = sum(1 for r in revision_results if r.created_at >= week_ago)

    recent_assessments = sorted(assessments, key=lambda a: (a.created_at, a.id), reverse=True)[:6]
    upcoming = [
        {
            "question_id": r.question_id,
            "topic": r.question.topic if r.question else "General",
            "question": r.question.question if r.question else "",
            "due_at": r.due_at,
            "interval_days": r.interval_days,
            "is_due": r.due_at <= now,
        }
        for r in sorted(revisions, key=lambda r: r.due_at)[:6]
    ]

    recommendations = list(
        db.scalars(
            select(AIRecommendation)
            .where(AIRecommendation.user_id == user.id)
            .order_by(AIRecommendation.priority.asc(), AIRecommendation.created_at.desc(), AIRecommendation.id.asc())
            .limit(6)
        ).all()
    )
    rec_source = recommendations[0].source if recommendations else None

    has_activity = bool(sessions or assessments or quiz_results or revisions)
    return {
        "user": user,
        "stats": {
            "memory_index": memory_index,
            "memory_delta": memory_delta,
            "attention_index": attention_index,
            "attention_delta": attention_delta,
            "streak_days": streak,
            "longest_streak": longest,
            "today_minutes": today_bucket["minutes"],
            "today_sessions": today_bucket["sessions"],
            "daily_goal_minutes": user.daily_goal_minutes,
            "today_goal_pct": goal_pct,
            "total_minutes_14d": total_minutes_14d,
            "total_sessions_14d": total_sessions_14d,
        },
        "progress": {
            "questions_practiced": practiced_questions,
            "questions_tracked": tracked,
            "questions_mastered": matured,
            "quiz_accuracy": quiz_accuracy,
            "quizzes_taken": len(quiz_sessions),
            "due_revisions": revision_info["due_now"],
            "reviews_completed_7d": reviews_7d,
        },
        "activity": activity,
        "recommendations": recommendations,
        "recommendations_source": rec_source,
        "recent_assessments": recent_assessments,
        "upcoming_revisions": upcoming,
        "has_activity": has_activity,
        "generated_at": now,
    }


# ------------------------------------------------------------------ analytics
def compute_analytics(db: Session, user: models.User, days: int = 30, tz: int = 0) -> dict[str, Any]:
    days = max(7, min(90, days))
    tz = clamp_tz(tz)
    now = utcnow()
    today = local_today(tz, now)
    first_day = today - timedelta(days=days - 1)
    window_start_utc = local_day_start_utc(first_day, tz)

    assessments = _load_assessments(db, user.id, since=window_start_utc)
    sessions = _load_sessions(db, user.id, since=window_start_utc)
    quiz_results = _load_quiz_results(db, user.id, since=window_start_utc)
    quiz_only = [r for r in quiz_results if r.mode == "quiz"]
    revision_results = [r for r in quiz_results if r.mode == "revision"]
    revisions = _load_revisions(db, user.id)
    revision_info = _revision_overview(revisions, now, tz)

    # ---- memory trend / by type
    mem_types = ["number_memory", "word_memory", "pattern_memory"]
    mem_by_day: dict[date, dict[str, list[float]]] = {}
    for a in assessments:
        if a.domain != "memory":
            continue
        bucket = mem_by_day.setdefault(local_date(a.created_at, tz), {t: [] for t in mem_types})
        bucket[a.assessment_type].append(a.score)
    memory_trend = []
    for day in sorted(mem_by_day):
        bucket = mem_by_day[day]
        all_scores = [s for t in mem_types for s in bucket[t]]
        memory_trend.append(
            {
                "date": day.isoformat(),
                "number_memory": _avg(bucket["number_memory"]),
                "word_memory": _avg(bucket["word_memory"]),
                "pattern_memory": _avg(bucket["pattern_memory"]),
                "overall": _avg(all_scores),
            }
        )
    memory_by_type = []
    for t in mem_types:
        rows = [a for a in assessments if a.assessment_type == t]
        memory_by_type.append(
            {
                "type": t,
                "label": MEMORY_LABELS[t],
                "attempts": len(rows),
                "avg_score": _avg([r.score for r in rows]),
                "best_score": round(max(r.score for r in rows), 1) if rows else None,
                "latest_score": round(rows[-1].score, 1) if rows else None,
                "avg_accuracy": _avg([r.accuracy for r in rows]),
            }
        )

    # ---- attention trend / by type
    att_types = ["reaction_time", "focus_challenge", "visual_attention"]
    att_by_day: dict[date, dict[str, list[float]]] = {}
    for a in assessments:
        if a.domain != "attention":
            continue
        bucket = att_by_day.setdefault(local_date(a.created_at, tz), {t: [] for t in att_types})
        bucket[a.assessment_type].append(a.score)
    attention_trend = []
    for day in sorted(att_by_day):
        bucket = att_by_day[day]
        all_scores = [s for t in att_types for s in bucket[t]]
        attention_trend.append(
            {
                "date": day.isoformat(),
                "reaction_time": _avg(bucket["reaction_time"]),
                "focus_challenge": _avg(bucket["focus_challenge"]),
                "visual_attention": _avg(bucket["visual_attention"]),
                "overall": _avg(all_scores),
            }
        )
    attention_by_type = []
    for t in att_types:
        rows = [a for a in assessments if a.assessment_type == t]
        rts = [a.avg_response_ms for a in rows if a.avg_response_ms is not None]
        attention_by_type.append(
            {
                "type": t,
                "label": ATTENTION_LABELS[t],
                "attempts": len(rows),
                "avg_score": _avg([r.score for r in rows]),
                "best_score": round(max(r.score for r in rows), 1) if rows else None,
                "avg_accuracy": _avg([r.accuracy for r in rows]),
                "avg_response_ms": _avg([float(v) for v in rts]),
            }
        )

    # ---- quiz trend / by topic
    quiz_by_day: dict[date, list[models.QuizResult]] = {}
    for r in quiz_only:
        quiz_by_day.setdefault(local_date(r.created_at, tz), []).append(r)
    quiz_trend = [
        {
            "date": day.isoformat(),
            "accuracy": round(100.0 * sum(1 for r in rows if r.is_correct) / len(rows), 1),
            "questions": len(rows),
        }
        for day, rows in sorted(quiz_by_day.items())
    ]
    quiz_by_topic = _quiz_topic_stats(quiz_only)
    for item in quiz_by_topic:
        item["label"] = item["topic"]

    # ---- activity
    sessions_by_day: dict[date, list[models.LearningSession]] = {}
    for s in sessions:
        sessions_by_day.setdefault(local_date(s.created_at, tz), []).append(s)
    activity = []
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        day_sessions = sessions_by_day.get(day, [])
        activity.append(
            {
                "date": day.isoformat(),
                "minutes": _minutes(day_sessions),
                "sessions": len(day_sessions),
                "memory": sum(1 for s in day_sessions if s.session_type == "memory"),
                "attention": sum(1 for s in day_sessions if s.session_type == "attention"),
                "quiz": sum(1 for s in day_sessions if s.session_type == "quiz"),
                "revision": sum(1 for s in day_sessions if s.session_type == "revision"),
            }
        )
    activity_by_type = []
    for session_type, label in (("memory", "Memory"), ("attention", "Attention"), ("quiz", "AI Quiz"), ("revision", "Revision")):
        rows = [s for s in sessions if s.session_type == session_type]
        activity_by_type.append({"type": session_type, "label": label, "minutes": _minutes(rows), "sessions": len(rows)})

    # ---- revision analytics
    rev_by_day: dict[date, list[models.QuizResult]] = {}
    for r in revision_results:
        rev_by_day.setdefault(local_date(r.created_at, tz), []).append(r)
    revision_reviews = [
        {
            "date": day.isoformat(),
            "reviews": len(rows),
            "accuracy": round(100.0 * sum(1 for r in rows if r.is_correct) / len(rows), 1),
        }
        for day, rows in sorted(rev_by_day.items())
    ]
    learning = sum(1 for r in revisions if r.interval_days < MATURE_YOUNG_THRESHOLD_DAYS)
    young = sum(1 for r in revisions if MATURE_YOUNG_THRESHOLD_DAYS <= r.interval_days < MASTERED_INTERVAL_DAYS)
    mature = sum(1 for r in revisions if r.interval_days >= MASTERED_INTERVAL_DAYS)
    revision_mastery = [
        {"name": "Learning (<3 days)", "value": learning},
        {"name": "Young (3–20 days)", "value": young},
        {"name": "Mature (21+ days)", "value": mature},
    ]

    memory_index, memory_delta, attention_index, attention_delta = memory_attention_indices(_load_assessments(db, user.id))
    quiz_accuracy = round(100.0 * sum(1 for r in quiz_only if r.is_correct) / len(quiz_only), 1) if quiz_only else None
    all_session_days = {
        local_date(created, tz)
        for created in db.scalars(
            select(models.LearningSession.created_at).where(models.LearningSession.user_id == user.id)
        ).all()
    }
    has_activity = bool(assessments or sessions or quiz_only or revision_results or revisions)
    return {
        "days": days,
        "has_activity": has_activity,
        "memory_trend": memory_trend,
        "memory_by_type": memory_by_type,
        "attention_trend": attention_trend,
        "attention_by_type": attention_by_type,
        "quiz_trend": quiz_trend,
        "quiz_by_topic": quiz_by_topic,
        "activity": activity,
        "activity_by_type": activity_by_type,
        "revision_forecast": revision_info["forecast"],
        "revision_reviews": revision_reviews,
        "revision_mastery": revision_mastery,
        "summary": {
            "memory_index": memory_index,
            "memory_delta": memory_delta,
            "attention_index": attention_index,
            "attention_delta": attention_delta,
            "quiz_accuracy": quiz_accuracy,
            "total_minutes": _round1(sum(day["minutes"] for day in activity)),
            "total_sessions": sum(day["sessions"] for day in activity),
            "active_days": len(all_session_days & {today - timedelta(days=i) for i in range(days)}),
            "tracked_questions": len(revisions),
            "due_now": revision_info["due_now"],
            "mature_questions": mature,
            "avg_ease": revision_info["avg_ease"],
            "avg_interval_days": revision_info["avg_interval_days"],
            "reviews_completed": len(revision_results),
            "revision_accuracy": (
                round(100.0 * sum(1 for r in revision_results if r.is_correct) / len(revision_results), 1)
                if revision_results
                else None
            ),
        },
    }


# ------------------------------------------------------------------ rule-based guidance
def _rec(category: str, title: str, body: str, rationale: str, priority: int) -> dict[str, Any]:
    return {"category": category, "title": title, "body": body, "rationale": rationale, "priority": priority}


def rule_based_recommendations(db: Session, user: models.User, tz: int = 0) -> list[dict[str, Any]]:
    """Transparent, rule-based study suggestions built only from the user's records."""
    context = build_learner_context(db, user, tz)
    recs: list[dict[str, Any]] = []

    quiz = context["quiz"]
    revision = context["revision"]
    activity = context["activity_last_14_days"]
    mem_types = context["memory_by_type"]
    att_types = context["attention_by_type"]
    has_any_data = bool(
        quiz["questions_answered"]
        or revision["reviews_completed"]
        or activity["sessions"]
        or any(v["attempts"] for v in mem_types.values())
        or any(v["attempts"] for v in att_types.values())
    )

    if revision["due_now"] > 0:
        n = revision["due_now"]
        recs.append(_rec(
            "revision",
            f"Clear {n} due review{'s' if n != 1 else ''}",
            "Open Spaced Repetition and answer your due questions first. Each correct recall lets the scheduler push the next review further out.",
            f"{n} tracked question{'s are' if n != 1 else ' is'} at or past the scheduled review time.",
            1,
        ))

    weak_topics = quiz["weak_topics"]
    if weak_topics:
        weakest = weak_topics[0]
        recs.append(_rec(
            "revision",
            f"Revisit {weakest['topic']}",
            f"Generate a short quiz on {weakest['topic']} and read the explanation for every question you miss. Your accuracy there is {weakest['accuracy']:.0f}%.",
            f"Accuracy on {weakest['topic']} is below 80% across {weakest['attempts']} answered questions.",
            1,
        ))

    mem_attempted = {k: v for k, v in mem_types.items() if v["attempts"] > 0}
    if not mem_attempted:
        recs.append(_rec(
            "memory",
            "Try a 2-minute memory exercise",
            "Start with Number Memory to get a baseline for this profile. It takes about two minutes and gives your dashboard its first memory score.",
            "No memory exercise has been recorded on this profile yet.",
            2,
        ))
    else:
        weakest_mem = min(mem_attempted.items(), key=lambda kv: kv[1]["avg_score"] or 0.0)
        if (weakest_mem[1]["avg_score"] or 0.0) < 75.0:
            label = MEMORY_LABELS.get(weakest_mem[0], weakest_mem[0])
            recs.append(_rec(
                "memory",
                f"Practice {label}",
                f"Your recent average in {label} is {weakest_mem[1]['avg_score']:.0f} / 100. Run one short session and focus on accuracy before speed.",
                f"{label} is currently your lowest memory-exercise average across {weakest_mem[1]['attempts']} recorded sessions.",
                2,
            ))

    att_attempted = {k: v for k, v in att_types.items() if v["attempts"] > 0}
    if not att_attempted:
        recs.append(_rec(
            "attention",
            "Take a 2-minute attention check",
            "Try the Reaction Time test in Attention Training. It records response speed and accuracy as practice metrics for this app.",
            "No attention exercise has been recorded on this profile yet.",
            2,
        ))
    else:
        weakest_att = min(att_attempted.items(), key=lambda kv: kv[1]["avg_score"] or 0.0)
        if (weakest_att[1]["avg_score"] or 0.0) < 70.0:
            label = ATTENTION_LABELS.get(weakest_att[0], weakest_att[0])
            recs.append(_rec(
                "attention",
                f"Short, focused {label} practice",
                "Try one short session in a quiet moment. These tasks are practice activities — treat the score as a personal benchmark, not a measure of ability.",
                f"Your recent average in {label} is {weakest_att[1]['avg_score']:.0f} / 100.",
                2,
            ))

    if has_any_data and activity["today_minutes"] == 0:
        recs.append(_rec(
            "schedule",
            "Fit in a 5-minute session today",
            "A single short quiz or memory exercise today keeps your practice routine going. Shorter, regular sessions are easier to sustain than long catch-up sessions.",
            f"Nothing has been recorded today yet; you practiced on {activity['active_days']} of the last 14 days.",
            2,
        ))
    elif has_any_data and activity["sessions"] > 0 and activity["active_days"] <= 4:
        recs.append(_rec(
            "schedule",
            "Spread practice across more days",
            "Try scheduling two or three short sessions earlier in the week instead of one long block. Spacing is one of the better-supported study techniques.",
            f"You recorded sessions on {activity['active_days']} of the last 14 days.",
            2,
        ))

    if has_any_data and (
        activity["avg_session_minutes"] >= 22
        or (activity["today_minutes"] >= user.daily_goal_minutes and activity["today_sessions"] >= 1)
    ):
        reason = (
            f"Today's practice ({activity['today_minutes']:.0f} min) has reached your {user.daily_goal_minutes}-minute goal."
            if activity["today_minutes"] >= user.daily_goal_minutes
            else f"Your average session over the last 14 days is {activity['avg_session_minutes']:.0f} minutes."
        )
        recs.append(_rec(
            "break",
            "Take a short break before the next session",
            "Step away from the screen for 5–10 minutes, stretch, or get some water. Breaking study into shorter blocks with rest is a simple way to limit mental fatigue.",
            reason,
            3,
        ))

    if quiz["questions_answered"] >= 4 and (quiz["accuracy_pct"] or 0.0) < 70.0:
        recs.append(_rec(
            "revision",
            "Review missed quiz questions first",
            "Open Spaced Repetition to see which questions are scheduled soon, and read each explanation before your next quiz.",
            f"Quiz accuracy on this profile is {quiz['accuracy_pct']:.0f}% across {quiz['questions_answered']} answered questions.",
            2,
        ))

    # De-duplicate and cap at four personalized suggestions.
    unique: list[dict[str, Any]] = []
    seen: set[str] = set()
    for rec in sorted(recs, key=lambda r: r["priority"]):
        if rec["title"] in seen:
            continue
        seen.add(rec["title"])
        unique.append(rec)
        if len(unique) == 4:
            break

    # Top up with clearly-labelled general suggestions (not based on user data).
    fillers = [
        _rec(
            "general",
            "Explain a concept from memory",
            "Close your notes and explain the main idea of your latest topic out loud, then check what you missed. Explaining in your own words exposes gaps that re-reading can hide.",
            "General study-science suggestion, not based on your activity data.",
            3,
        ),
        _rec(
            "break",
            "Pair study with a short break",
            "Try a 5-minute screen-free break after each focused session. Short rest periods can help you return with fresher attention.",
            "General study-science suggestion, not based on your activity data.",
            3,
        ),
    ]
    for filler in fillers:
        if len(unique) >= 3:
            break
        if filler["title"] not in seen:
            unique.append(filler)
            seen.add(filler["title"])
    return unique


def rule_based_study_plan(db: Session, user: models.User, tz: int = 0) -> list[dict[str, Any]]:
    context = build_learner_context(db, user, tz)
    session_len = max(5, min(user.preferred_session_minutes, user.daily_goal_minutes))
    quiz = context["quiz"]
    revision = context["revision"]
    mem_types = context["memory_by_type"]
    weak_topic = quiz["weak_topics"][0]["topic"] if quiz["weak_topics"] else (quiz["topics"][0]["topic"] if quiz["topics"] else TOPICS[0])
    attempted_mem = {k: v for k, v in mem_types.items() if v["attempts"] > 0}
    weakest_mem_key = (
        min(attempted_mem.items(), key=lambda kv: kv[1]["avg_score"] or 0.0)[0] if attempted_mem else "number_memory"
    )
    weakest_mem = MEMORY_LABELS[weakest_mem_key]
    has_data = bool(quiz["questions_answered"] or revision["reviews_completed"] or any(v["attempts"] for v in mem_types.values()) or any(
        v["attempts"] for v in context["attention_by_type"].values()
    ))

    due = revision["due_now"]
    plan = [
        {
            "day": "Day 1",
            "focus": "Clear due revisions" if due else f"Quiz: {weak_topic}",
            "activity": (
                f"Answer {due} due question{'s' if due != 1 else ''} in Spaced Repetition, reading each explanation."
                if due
                else f"Generate a {min(5, 3 + session_len // 5)}-question quiz on {weak_topic} and read every explanation."
            ),
            "minutes": session_len,
            "reason": (
                f"{due} tracked question{'s are' if due != 1 else ' is'} scheduled for review now."
                if due
                else "Start with retrieval practice on a topic you are currently studying."
            ),
        },
        {
            "day": "Day 2",
            "focus": f"{weakest_mem} practice",
            "activity": f"Complete one {weakest_mem} session at medium difficulty, then note which strategy helped you hold the items.",
            "minutes": min(session_len, 8),
            "reason": (
                f"{weakest_mem} is your lowest recent memory-exercise average."
                if weakest_mem_key in attempted_mem
                else "A short baseline session gives your dashboard a memory practice score."
            ),
        },
        {
            "day": "Day 3",
            "focus": "Attention and a real break",
            "activity": "Do one Reaction Time or Focus Challenge session, then take a 5-minute screen-free break.",
            "minutes": min(session_len, 8),
            "reason": "Short focused tasks plus rest keep sessions manageable and limit mental fatigue.",
        },
        {
            "day": "Day 4",
            "focus": f"Mixed quiz: {weak_topic} + review",
            "activity": f"Take a short quiz on {weak_topic} and one strong topic, then revisit anything you miss.",
            "minutes": session_len,
            "reason": (
                f"{weak_topic} is your lowest-accuracy quiz topic so far."
                if quiz["weak_topics"]
                else "Mixing topics within a session is a simple way to practise choosing the right approach."
            ),
        },
        {
            "day": "Day 5",
            "focus": "Review and reflect",
            "activity": "Clear any due revisions, retry one missed question, and check your Cognitive Analytics page for the week.",
            "minutes": min(session_len, 10),
            "reason": "Reflecting on what you missed helps you plan the next week." if has_data else "A light review closes the week and sets up your next plan.",
        },
    ]
    return plan


def rule_based_analysis(db: Session, user: models.User, tz: int = 0) -> dict[str, Any]:
    context = build_learner_context(db, user, tz)
    quiz = context["quiz"]
    revision = context["revision"]
    activity = context["activity_last_14_days"]
    mem_types = {k: v for k, v in context["memory_by_type"].items() if v["attempts"] > 0}
    att_types = {k: v for k, v in context["attention_by_type"].items() if v["attempts"] > 0}
    has_data = bool(quiz["questions_answered"] or revision["reviews_completed"] or mem_types or att_types)

    if not has_data:
        return {
            "source": "rule_based",
            "headline": "Not enough practice data yet",
            "summary": "Complete a memory exercise and a short quiz, and this analysis will describe patterns in your own recorded activity.",
            "strengths": [],
            "growth_areas": ["No quiz or memory data has been recorded on this profile yet."],
            "suggested_next_steps": [
                "Complete one Number Memory or Word Memory session.",
                f"Generate a 5-question quiz on {TOPICS[0]} and read the explanations.",
                "Try a Reaction Time test to add an attention practice record.",
            ],
            "disclaimer": GENERAL_DISCLAIMER,
        }

    strengths: list[str] = []
    growth: list[str] = []
    steps: list[str] = []

    if quiz["strong_topics"]:
        top = quiz["strong_topics"][0]
        strengths.append(f"{top['topic']}: {top['accuracy']:.0f}% accuracy across {top['attempts']} quiz questions.")
    if mem_types:
        best_mem_key, best_mem = max(mem_types.items(), key=lambda kv: kv[1]["avg_score"] or 0.0)
        if (best_mem["avg_score"] or 0.0) >= 60:
            strengths.append(f"{MEMORY_LABELS[best_mem_key]}: recent average of {best_mem['avg_score']:.0f} / 100 across {best_mem['attempts']} sessions.")
    if att_types:
        best_att_key, best_att = max(att_types.items(), key=lambda kv: kv[1]["avg_score"] or 0.0)
        if (best_att["avg_score"] or 0.0) >= 60:
            strengths.append(f"{ATTENTION_LABELS[best_att_key]}: recent practice average of {best_att['avg_score']:.0f} / 100.")
    if revision["mature_questions"] > 0:
        strengths.append(f"{revision['mature_questions']} question{'s' if revision['mature_questions'] != 1 else ''} reached a 21+ day review interval, which suggests they are sticking in memory.")
    if activity["active_days"] >= 5:
        strengths.append(f"Consistency: practice recorded on {activity['active_days']} of the last 14 days.")

    if quiz["weak_topics"]:
        for item in quiz["weak_topics"][:2]:
            growth.append(f"{item['topic']}: {item['accuracy']:.0f}% accuracy over {item['attempts']} questions — worth a short quiz and explanation review.")
    if mem_types:
        worst_mem_key, worst_mem = min(mem_types.items(), key=lambda kv: kv[1]["avg_score"] or 0.0)
        if (worst_mem["avg_score"] or 0.0) < 75 and len(mem_types) >= 1:
            growth.append(f"{MEMORY_LABELS[worst_mem_key]}: recent average of {worst_mem['avg_score']:.0f} / 100 is your lowest memory-exercise score.")
    if revision["due_now"] > 0:
        growth.append(f"{revision['due_now']} revision question{'s are' if revision['due_now'] != 1 else ' is'} due now, so some earlier material needs a refresher.")
    if activity["active_days"] < 4 and activity["sessions"] > 0:
        growth.append(f"Practice was recorded on {activity['active_days']} of the last 14 days; more frequent short sessions could help.")
    if not growth:
        growth.append("No clear weak area stands out yet. Keep collecting quiz and memory records so patterns can emerge.")

    if quiz["weak_topics"]:
        steps.append(f"Generate a 4-question quiz on {quiz['weak_topics'][0]['topic']} and read each explanation for missed answers.")
    elif not quiz["questions_answered"]:
        steps.append("Take a 5-question quiz so the assistant can describe your quiz patterns.")
    if revision["due_now"] > 0:
        steps.append(f"Clear your {revision['due_now']} due revision{'s' if revision['due_now'] != 1 else ''} in Spaced Repetition.")
    elif not mem_types:
        steps.append("Try a 2-minute memory exercise to establish a practice baseline.")
    steps.append("Schedule your next short session for a specific time and keep it under your daily goal.")

    if quiz["strong_topics"]:
        headline = f"Your practice is strongest in {quiz['strong_topics'][0]['topic']}."
    elif att_types or mem_types:
        headline = "Your practice records show a clear starting point — keep building on it."
    else:
        headline = "You have started building your practice record."
    summary_parts = []
    if quiz["questions_answered"]:
        summary_parts.append(
            f"You answered {quiz['questions_answered']} quiz questions with {quiz['accuracy_pct']:.0f}% accuracy"
        )
    if activity["minutes"]:
        summary_parts.append(f"logged {activity['minutes']:.0f} minutes of practice across {activity['sessions']} sessions in the last 14 days")
    if revision["tracked_questions"]:
        summary_parts.append(f"and have {revision['tracked_questions']} question{'s' if revision['tracked_questions'] != 1 else ''} in your spaced-review queue")
    summary = ("You " + ", ".join(summary_parts) + ".") if summary_parts else "Your practice record is just getting started."
    summary += " This is a descriptive summary of your practice in this app, not a measurement of ability."

    return {
        "source": "rule_based",
        "headline": headline,
        "summary": summary,
        "strengths": strengths[:4],
        "growth_areas": growth[:4],
        "suggested_next_steps": steps[:4],
        "disclaimer": GENERAL_DISCLAIMER,
    }
