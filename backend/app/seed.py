"""Database seeding: built-in content bank plus a clearly-labelled demo profile.

The demo profile's history is deterministically simulated so the dashboard and
charts are populated for presentations. Every demo row has ``is_demo=True``
and the profile is labelled "Demo data" in the UI. Real profiles start empty.
"""

from __future__ import annotations

import logging
import random
from datetime import datetime, time, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from . import insights, srs
from .content import FALLBACK_QUESTIONS, TOPICS, WORD_SETS
from .database import get_sessionmaker
from .models import (
    AIRecommendation,
    CognitiveAssessment,
    LearningSession,
    MemoryExercise,
    QuizQuestion,
    QuizResult,
    RevisionSchedule,
    User,
    utcnow,
)

logger = logging.getLogger("neurolearn.seed")

DEMO_EMAIL = "maya.demo@neurolearn.local"
DEMO_NAME = "Maya Chen"
DEMO_GOAL = "Build durable study habits for my cognitive science coursework and exams."
DEMO_SEED = 20260


# --------------------------------------------------------------------- bank seeding
def seed_bank(db: Session) -> None:
    """Insert built-in questions and word sets if they are missing (idempotent)."""
    existing_questions = set(db.scalars(select(QuizQuestion.question)).all())
    for item in FALLBACK_QUESTIONS:
        if item["question"] in existing_questions:
            continue
        db.add(
            QuizQuestion(
                topic=item["topic"],
                question=item["question"],
                options=list(item["options"]),
                correct_index=int(item["correct_index"]),
                explanation=item["explanation"],
                difficulty=item["difficulty"],
                source="fallback",
                is_active=True,
            )
        )
    existing_sets = {
        (e.difficulty, e.theme)
        for e in db.scalars(
            select(MemoryExercise).where(MemoryExercise.source == "builtin", MemoryExercise.exercise_type == "word_set")
        ).all()
    }
    for item in WORD_SETS:
        key = (item["difficulty"], item["theme"])
        if key in existing_sets:
            continue
        db.add(
            MemoryExercise(
                exercise_type="word_set",
                difficulty=item["difficulty"],
                theme=item["theme"],
                words=list(item["words"]),
                distractors=list(item["distractors"]),
                source="builtin",
                is_active=True,
            )
        )
    db.commit()


def clear_user_activity(db: Session, user: User) -> None:
    """Remove every activity record for a user (keeps the profile itself)."""
    for model in (AIRecommendation, RevisionSchedule, QuizResult, LearningSession, CognitiveAssessment):
        db.execute(delete(model).where(model.user_id == user.id))
    db.flush()


# --------------------------------------------------------------------- demo helpers
def _demo_learning_session(
    user: User, *, session_type: str, activity: str, started: datetime, duration_seconds: int, items: int, score: float
) -> LearningSession:
    return LearningSession(
        user_id=user.id,
        session_type=session_type,
        activity=activity,
        started_at=started,
        ended_at=started + timedelta(seconds=duration_seconds),
        created_at=started + timedelta(seconds=duration_seconds),
        duration_seconds=duration_seconds,
        items_completed=items,
        score=round(score, 1),
        is_demo=True,
    )


def _clamp_score(value: float) -> float:
    return round(max(28.0, min(96.0, value)), 1)


def _demo_number_details(rng: random.Random, score: float, start_span: int = 5) -> tuple[dict, float, float, int]:
    rounds = []
    span = start_span
    exact_count = 0
    lengths = []
    for _ in range(5):
        expected = "".join(str(rng.randint(0, 9)) for _ in range(span))
        exact = rng.random() < (score / 100.0) * 1.05
        if exact:
            entered = expected
            exact_count += 1
            span = min(11, span + 1)
        else:
            digits = list(expected)
            wrong_positions = rng.sample(range(len(digits)), k=max(1, len(digits) // 3))
            for pos in wrong_positions:
                digits[pos] = str((int(digits[pos]) + rng.randint(1, 9)) % 10)
            entered = "".join(digits)
            span = max(4, span - 1)
        lengths.append(len(expected))
        rounds.append({"length": len(expected), "expected": expected, "entered": entered, "exact": exact, "response_ms": rng.randint(2800, 5200)})
    total = sum(lengths)
    acc = round(100.0 * exact_count / 5)
    avg_rt = round(sum(r["response_ms"] for r in rounds) / 5)
    raw = max((r["length"] for r in rounds if r["exact"]), default=0)
    return {"rounds": rounds}, acc, avg_rt, raw


def _demo_word_details(rng: random.Random, score: float) -> tuple[dict, float, float, int]:
    pooled = [w for s in WORD_SETS if s["difficulty"] == "medium" for w in s["words"] + s["distractors"]]
    rounds = []
    total_hits = total_fa = total_words = 0
    for _ in range(3):
        studied = rng.sample(pooled, 7)
        hit_count = max(1, min(7, round(rng.gauss(score / 100 * 7, 1.0))))
        fa_count = max(0, round(rng.gauss((100 - score) / 100 * 3, 0.7)))
        hits = rng.sample(studied, hit_count)
        others = [w for w in pooled if w not in studied]
        selected = hits + rng.sample(others, min(fa_count, len(others)))
        rounds.append({"studied": studied, "selected": selected, "response_ms": rng.randint(6500, 11000)})
        total_hits += hit_count
        total_fa += len(selected) - hit_count
        total_words += 7
    score_val = 100.0 * max(0.0, total_hits - total_fa) / total_words
    denom = total_words + total_fa
    acc = round(100.0 * total_hits / denom) if denom else 0.0
    avg_rt = round(sum(r["response_ms"] for r in rounds) / 3)
    return {"rounds": rounds}, acc, avg_rt, total_hits


def _demo_pattern_details(rng: random.Random, score: float) -> tuple[dict, float, float, int]:
    rounds = []
    exact_count = 0
    cells = 3
    for _ in range(5):
        target = sorted(rng.sample(range(16), cells))
        success = rng.random() < (score / 100.0) * 1.05
        if success:
            selected = list(target)
            exact_count += 1
        else:
            selected = target[:-1] + [c for c in rng.sample(range(16), 3) if c not in target][:1]
        exact = sorted(set(selected)) == target
        if exact:
            cells = min(9, cells + 1)
        else:
            cells = max(3, cells - 1)
        overlap = len(set(target) & set(selected))
        rounds.append({"cells": len(target), "target": target, "selected": selected, "intersection": overlap, "exact": exact, "response_ms": rng.randint(2600, 5000)})
    acc = round(100.0 * exact_count / 5)
    avg_rt = round(sum(r["response_ms"] for r in rounds) / 5)
    raw = max((r["cells"] for r in rounds if r["exact"]), default=0)
    return {"rounds": rounds}, acc, avg_rt, raw


def _demo_attention(user: User, rng: random.Random, when: datetime, kind: str, base: float, idx: int) -> tuple[CognitiveAssessment, LearningSession]:
    score = _clamp_score(base + rng.uniform(-6, 6))
    if kind == "reaction_time":
        mean_rt = round(max(250, 430 - idx * 2.5 + rng.uniform(-25, 25)), 1)
        trials = [{"rt_ms": int(max(180, rng.gauss(mean_rt, 25))), "false_start": False} for _ in range(5)]
        if rng.random() < 0.25:
            trials.append({"rt_ms": None, "false_start": True})
        details = {"trials": trials}
        acc = round(100.0 * sum(1 for t in trials if not t["false_start"]) / len(trials))
        duration = rng.randint(22000, 32000)
        label = "reaction_time"
    elif kind == "focus_challenge":
        hits = 0
        trials = []
        go_count = 0
        for i in range(24):
            is_go = i % 3 != 2
            if is_go:
                go_count += 1
                responded = rng.random() < (0.7 + base / 400)
                rt = int(max(260, rng.gauss(390 - idx * 2, 35))) if responded else None
                if responded:
                    hits += 1
                trials.append({"stimulus": "go", "responded": responded, "rt_ms": rt})
            else:
                responded = rng.random() < 0.12
                trials.append({"stimulus": "nogo", "responded": responded, "rt_ms": int(max(220, rng.gauss(330, 30))) if responded else None})
        correct = sum(1 for t in trials if (t["stimulus"] == "go" and t["responded"]) or (t["stimulus"] == "nogo" and not t["responded"]))
        acc = round(100.0 * correct / len(trials))
        hit_rts = [t["rt_ms"] for t in trials if t["stimulus"] == "go" and t["responded"] and t["rt_ms"]]
        mean_rt = round(sum(hit_rts) / len(hit_rts)) if hit_rts else None
        details = {"trials": trials}
        duration = rng.randint(48000, 62000)
        label = "focus_challenge"
    else:
        trials = []
        correct = 0
        rts = []
        for i in range(10):
            is_correct = rng.random() < (0.72 + base / 450)
            rt = int(max(650, rng.gauss(1650 - idx * 10, 220)))
            correct += 1 if is_correct else 0
            rts.append(rt)
            trials.append({"correct": is_correct, "rt_ms": rt, "distractors": 8 + (i % 4) * 4})
        acc = round(100.0 * correct / len(trials))
        mean_rt = round(sum(rts) / len(rts))
        details = {"trials": trials}
        duration = rng.randint(30000, 42000)
        label = "visual_attention"
    assessment = CognitiveAssessment(
        user_id=user.id,
        domain="attention",
        assessment_type=label,
        difficulty=None,
        score=score,
        accuracy=acc,
        avg_response_ms=mean_rt,
        raw_score=mean_rt,
        duration_ms=duration,
        details=details,
        is_demo=True,
        created_at=when,
    )
    session = _demo_learning_session(
        user, session_type="attention", activity=label, started=when - timedelta(milliseconds=duration),
        duration_seconds=round(duration / 1000), items=len(details["trials"]), score=score,
    )
    return assessment, session


def _demo_memory(user: User, rng: random.Random, when: datetime, kind: str, base: float, difficulty: str) -> tuple[CognitiveAssessment, LearningSession]:
    score = _clamp_score(base + rng.uniform(-7, 7))
    if kind == "number_memory":
        details, acc, avg_rt, raw = _demo_number_details(rng, score)
        duration = rng.randint(110000, 170000)
    elif kind == "word_memory":
        details, acc, avg_rt, raw = _demo_word_details(rng, score)
        duration = rng.randint(150000, 220000)
    else:
        details, acc, avg_rt, raw = _demo_pattern_details(rng, score)
        duration = rng.randint(120000, 180000)
    assessment = CognitiveAssessment(
        user_id=user.id,
        domain="memory",
        assessment_type=kind,
        difficulty=difficulty,
        score=score,
        accuracy=acc,
        avg_response_ms=avg_rt,
        raw_score=raw,
        duration_ms=duration,
        details=details,
        is_demo=True,
        created_at=when,
    )
    session = _demo_learning_session(
        user, session_type="memory", activity=kind, started=when - timedelta(milliseconds=duration),
        duration_seconds=round(duration / 1000), items=5 if kind != "word_memory" else 3, score=score,
    )
    return assessment, session


def _simulate_demo_history(db: Session, user: User) -> None:
    """Deterministically create ~3 weeks of realistic practice records."""
    rng = random.Random(DEMO_SEED)
    now = utcnow()
    today = now.date()
    active_offsets = [20, 17, 16, 14, 11, 10, 8, 7, 4, 3, 2, 1, 0]  # today..4 days ago = 5-day streak
    bank = list(db.scalars(select(QuizQuestion).where(QuizQuestion.is_active.is_(True))).all())
    bank_by_topic: dict[str, list[QuizQuestion]] = {}
    for q in bank:
        bank_by_topic.setdefault(q.topic, []).append(q)

    revision_state: dict[int, RevisionSchedule] = {}
    quiz_counter = 0
    session_counter = 0

    def get_state(question: QuizQuestion) -> RevisionSchedule:
        state = revision_state.get(question.id)
        if state is None:
            state = RevisionSchedule(
                user_id=user.id,
                question_id=question.id,
                ease_factor=2.5,
                interval_days=0.0,
                repetitions=0,
                lapses=0,
                due_at=now,
                status="active",
                is_demo=True,
                created_at=now,
                updated_at=now,
            )
            db.add(state)
            revision_state[question.id] = state
        return state

    def apply_review(question: QuizQuestion, *, when: datetime, correct: bool, rt_ms: int, mode: str, session_id: str | None) -> QuizResult:
        nonlocal session_counter
        selected = question.correct_index if correct else rng.choice([i for i in range(len(question.options)) if i != question.correct_index])
        quality = srs.quality_from_attempt(correct, rt_ms)
        state = get_state(question)
        result = srs.next_schedule(
            quality=quality,
            ease_factor=state.ease_factor,
            interval_days=state.interval_days,
            repetitions=state.repetitions,
            lapses=state.lapses,
            now=when,
        )
        state.ease_factor = result.ease_factor
        state.interval_days = result.interval_days
        state.repetitions = result.repetitions
        state.lapses = result.lapses
        state.due_at = result.due_at
        state.last_reviewed_at = when
        state.last_quality = result.quality
        state.updated_at = when
        return QuizResult(
            user_id=user.id,
            question_id=question.id,
            quiz_session_id=session_id,
            mode=mode,
            selected_index=selected,
            is_correct=correct,
            response_time_ms=rt_ms,
            quality=result.quality,
            explanation_source=None,
            is_demo=True,
            created_at=when,
        )

    for day_index, offset in enumerate(sorted(active_offsets, reverse=True)):
        day = today - timedelta(days=offset)
        day_start = datetime.combine(day, time.min)
        if offset == 0:
            span = max(1.0, (now - day_start).total_seconds())
            times = [day_start + timedelta(seconds=span * f) for f in (0.35, 0.5, 0.7, 0.88)]
            times = [min(t, now - timedelta(seconds=20)) for t in times]
        else:
            base = day_start + timedelta(hours=17, minutes=rng.randint(0, 35))
            times = [base + timedelta(minutes=m) for m in (0, 8, 17, 31)]

        progress = day_index / max(1, len(active_offsets) - 1)

        # ---- memory exercise (most active days)
        memory_times: list[datetime] = []
        if offset in (20, 17, 14, 11, 10, 8, 7, 4, 3, 1, 0):
            kind = ("number_memory", "word_memory", "pattern_memory")[day_index % 3]
            difficulty = "medium" if progress < 0.6 else "hard"
            if offset <= 4:
                difficulty = "medium"
            assessment, session = _demo_memory(user, rng, times[0], kind, 52 + progress * 24, difficulty)
            db.add_all([assessment, session])
            memory_times.append(times[0])

        # ---- attention exercise (every other active day)
        if offset in (20, 16, 14, 11, 8, 4, 2, 0):
            kind = ("reaction_time", "focus_challenge", "visual_attention")[day_index % 3]
            assessment, session = _demo_attention(user, rng, times[1], kind, 58 + progress * 22, day_index)
            db.add_all([assessment, session])

        # ---- quiz session (most active days)
        if offset in (20, 17, 16, 14, 11, 10, 8, 7, 4, 3, 2, 1, 0):
            topic = TOPICS[day_index % len(TOPICS)]
            pool = bank_by_topic.get(topic, bank)
            questions = rng.sample(pool, min(len(pool), 4 + (1 if day_index % 3 == 0 else 0)))
            quiz_counter += 1
            session_id = f"demo-quiz-{quiz_counter:02d}"
            start = times[2]
            duration = rng.randint(150, 260)
            correct_count = 0
            for q_index, question in enumerate(questions):
                when = start + timedelta(seconds=int(duration * (q_index + 1) / (len(questions) + 0.5)))
                p_correct = min(0.93, 0.6 + progress * 0.26 + rng.uniform(-0.04, 0.08))
                # Make one topic intentionally weaker so recommendations have something real to point at.
                if question.topic == "Spaced Repetition" and offset > 6:
                    p_correct -= 0.2
                correct = rng.random() < p_correct
                correct_count += 1 if correct else 0
                rt_ms = rng.randint(4200, 11000)
                result = apply_review(question, when=when, correct=correct, rt_ms=rt_ms, mode="quiz", session_id=session_id)
                db.add(result)
            session_counter += 1
            db.add(
                _demo_learning_session(
                    user, session_type="quiz", activity="quiz", started=start,
                    duration_seconds=duration, items=len(questions), score=100.0 * correct_count / len(questions),
                )
            )

        # ---- revision session (later days, when items are due)
        if offset in (11, 8, 7, 4, 2, 0):
            due = [s for s in revision_state.values() if s.due_at <= times[3] and s.repetitions >= 0]
            due.sort(key=lambda s: s.due_at)
            picked = due[: 3 + (day_index % 2)]
            if picked:
                start = times[3]
                duration = rng.randint(110, 190)
                correct_count = 0
                for q_index, state in enumerate(picked):
                    question = db.get(QuizQuestion, state.question_id)
                    if question is None:
                        continue
                    when = start + timedelta(seconds=int(duration * (q_index + 1) / (len(picked) + 0.5)))
                    # Spaced Repetition items stay harder for this demo learner.
                    p_correct = 0.62 if question.topic == "Spaced Repetition" else 0.86
                    correct = rng.random() < p_correct
                    correct_count += 1 if correct else 0
                    db.add(apply_review(question, when=when, correct=correct, rt_ms=rng.randint(5000, 12000), mode="revision", session_id=None))
                db.add(
                    _demo_learning_session(
                        user, session_type="revision", activity="revision", started=start,
                        duration_seconds=duration, items=len(picked), score=100.0 * correct_count / max(1, len(picked)),
                    )
                )

    db.flush()
    # Make sure a few items are due right now so the Spaced Repetition queue is demonstrable.
    future = sorted([s for s in revision_state.values() if s.due_at > now], key=lambda s: s.due_at)
    for state in future[:3]:
        state.due_at = now - timedelta(hours=rng.randint(2, 20))
        state.updated_at = now
    # ...and push a couple of items far out so the forecast shows the full range.
    far = sorted(revision_state.values(), key=lambda s: s.repetitions, reverse=True)
    for state in far[:2]:
        state.ease_factor = max(state.ease_factor, 2.5)
        state.interval_days = max(state.interval_days, 24.0)
        state.repetitions = max(state.repetitions, 4)
        state.due_at = now + timedelta(days=rng.randint(12, 24))


def seed_demo_user(db: Session, *, reset: bool = False) -> User | None:
    """Create (or reset) the labelled demo profile with simulated history."""
    user = db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if user is not None and not reset:
        return user
    if user is None:
        user = User(
            name=DEMO_NAME,
            email=DEMO_EMAIL,
            learning_goal=DEMO_GOAL,
            daily_goal_minutes=20,
            preferred_session_minutes=10,
            is_demo=True,
        )
        db.add(user)
        db.flush()
    else:
        clear_user_activity(db, user)
        user.is_demo = True
    _simulate_demo_history(db, user)
    db.commit()

    # Recommendations are produced by the transparent rule engine from the demo records.
    context_recs = insights.rule_based_recommendations(db, user, 0)
    now = utcnow()
    for item in context_recs:
        db.add(
            AIRecommendation(
                user_id=user.id,
                category=item["category"],
                title=item["title"][:140],
                body=item["body"],
                rationale=item["rationale"],
                source="rule_based",
                priority=item["priority"],
                is_demo=True,
                created_at=now,
            )
        )
    db.commit()
    db.refresh(user)
    return user


def seed_database(*, include_demo: bool = True) -> None:
    """Seed built-in content and (optionally) the demo profile if no users exist."""
    session_factory = get_sessionmaker()
    with session_factory() as db:
        seed_bank(db)
        if include_demo:
            any_user = db.scalar(select(User.id).limit(1))
            if any_user is None:
                seed_demo_user(db)
                logger.info("Seeded demo profile and built-in content bank")
            else:
                logger.info("Content bank ensured; existing users preserved")
