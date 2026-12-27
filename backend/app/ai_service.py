"""AI features powered by Gemini, each with a validated offline fallback.

Design principles
-----------------
* Gemini only ever receives an *anonymized* learning summary (no name, email,
  or account identifiers). See ``insights.build_learner_context``.
* Every AI response is parsed as JSON and strictly validated (shape, ranges,
  allowed categories, duplicate filtering, content-safety screening). Invalid
  items are dropped; if nothing usable remains the feature falls back to the
  built-in question bank or transparent rule-based logic.
* Every feature returns a ``source`` so the UI can honestly show whether the
  content came from Gemini or from the local fallback.
"""

from __future__ import annotations

import json
import logging
import random
import uuid
from typing import Any

from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from . import insights
from .content import (
    FALLBACK_QUESTIONS,
    MIXED_TOPIC,
    TOPICS,
    WORD_COUNT_BY_DIFFICULTY,
)
from .gemini import GeminiError, get_gemini_client
from .models import AIRecommendation, MemoryExercise, QuizQuestion, User
from .schemas import StudyPlanItem

logger = logging.getLogger("neurolearn.ai")

ALLOWED_CATEGORIES = ("revision", "memory", "attention", "schedule", "break", "general")
UNSAFE_CLAIM_TERMS = (
    "diagnos",
    "disorder",
    "adhd",
    "autism",
    "dyslexia",
    "alzheimer",
    "dementia",
    "clinical",
    "eeg",
    " mri",
    "fmri",
    "brain scan",
    "neurological condition",
    "iq score",
    "intelligence quotient",
    "brain age",
    "treats depression",
    "cures",
)

SYSTEM_TUTOR = (
    "You are the AI study assistant inside NeuroLearn AI, an educational learning platform "
    "inspired by neuroscience ideas such as retrieval practice, spacing, elaboration and "
    "cognitive load. You are NOT a medical device. Never diagnose, never claim to detect or "
    "treat any disorder, never claim to measure brain activity, intelligence or clinical "
    "attention. Personalize only from the anonymized learning summary provided; never invent "
    "statistics about the learner. Be accurate, encouraging, specific and concise. "
    "Return ONLY a valid JSON object matching the requested shape, with no markdown."
)

NOTICE_NOT_CONFIGURED = "Gemini is not configured, so NeuroLearn used its built-in fallback."
NOTICE_UNAVAILABLE = "Gemini was unavailable, so NeuroLearn used its built-in fallback."
NOTICE_INVALID = "Gemini's response did not pass validation, so NeuroLearn used its built-in fallback."

DISCLAIMER = insights.GENERAL_DISCLAIMER


class AIValidationError(ValueError):
    """Raised when a Gemini response fails validation."""


# ----------------------------------------------------------------- validation utils
def has_unsafe_claim(text: str) -> bool:
    lowered = text.lower()
    return any(term in lowered for term in UNSAFE_CLAIM_TERMS)


def _clean_text(value: Any, *, name: str, min_len: int = 1, max_len: int = 500) -> str:
    if not isinstance(value, str):
        raise AIValidationError(f"{name} must be text")
    text = " ".join(value.replace("\x00", " ").split())
    if not (min_len <= len(text) <= max_len):
        raise AIValidationError(f"{name} must be {min_len}-{max_len} characters")
    return text


def _context_json(context: dict[str, Any]) -> str:
    return json.dumps(context, ensure_ascii=False, separators=(",", ":"))


def _shuffle_options(options: list[str], correct_index: int, rng: random.Random) -> tuple[list[str], int]:
    indexed = list(enumerate(options))
    rng.shuffle(indexed)
    new_options = [text for _, text in indexed]
    new_correct = next(i for i, (original, _) in enumerate(indexed) if original == correct_index)
    return new_options, new_correct


def validate_generated_questions(
    data: dict[str, Any],
    count: int,
    *,
    topic: str,
    allowed_topics: list[str] | None = None,
    rng: random.Random | None = None,
) -> list[dict[str, Any]]:
    """Strictly validate AI-generated multiple-choice questions."""
    items = data.get("questions")
    if not isinstance(items, list):
        raise AIValidationError("response must contain a 'questions' list")
    rng = rng or random.Random()
    valid: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in items[: count * 3]:
        if not isinstance(raw, dict):
            continue
        try:
            question = _clean_text(raw.get("question"), name="question", min_len=12, max_len=400)
            raw_options = raw.get("options")
            if not isinstance(raw_options, list) or len(raw_options) != 4:
                continue
            options = [_clean_text(option, name="option", min_len=1, max_len=160) for option in raw_options]
            if len({option.lower() for option in options}) != 4:
                continue
            correct_index = raw.get("correct_index")
            if isinstance(correct_index, bool) or not isinstance(correct_index, int) or not 0 <= correct_index <= 3:
                continue
            explanation = _clean_text(raw.get("explanation"), name="explanation", min_len=15, max_len=700)
        except AIValidationError:
            continue
        if not question.endswith("?") and not question.endswith(".") and not question.endswith(":"):
            question = question + "?"
        if has_unsafe_claim(" ".join([question, explanation, *options])):
            continue
        key = question.lower()
        if key in seen:
            continue
        item_topic = topic
        if allowed_topics:
            raw_topic = raw.get("topic")
            matched = None
            if isinstance(raw_topic, str):
                matched = next((t for t in allowed_topics if t.lower() == raw_topic.strip().lower()), None)
            item_topic = matched or allowed_topics[0]
        options, correct_index = _shuffle_options(options, correct_index, rng)
        seen.add(key)
        valid.append(
            {
                "topic": item_topic,
                "question": question,
                "options": options,
                "correct_index": correct_index,
                "explanation": explanation,
            }
        )
        if len(valid) >= count:
            break
    if not valid:
        raise AIValidationError("no valid questions in Gemini response")
    return valid


def validate_recommendations(data: dict[str, Any], limit: int = 4) -> list[dict[str, Any]]:
    items = data.get("recommendations")
    if not isinstance(items, list):
        raise AIValidationError("response must contain a 'recommendations' list")
    valid: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in items:
        if not isinstance(raw, dict):
            continue
        try:
            title = _clean_text(raw.get("title"), name="title", min_len=5, max_len=90)
            body = _clean_text(raw.get("body"), name="body", min_len=15, max_len=340)
            rationale = _clean_text(raw.get("rationale"), name="rationale", min_len=5, max_len=220)
        except AIValidationError:
            continue
        category = raw.get("category")
        if category not in ALLOWED_CATEGORIES:
            category = "general"
        priority = raw.get("priority")
        if isinstance(priority, bool) or not isinstance(priority, int) or priority not in (1, 2, 3):
            priority = 2
        if has_unsafe_claim(" ".join([title, body, rationale])):
            continue
        if title.lower() in seen:
            continue
        seen.add(title.lower())
        valid.append(
            {"category": category, "title": title, "body": body, "rationale": rationale, "priority": priority}
        )
    if len(valid) < 3:
        raise AIValidationError("fewer than 3 valid recommendations")
    valid.sort(key=lambda item: item["priority"])
    return valid[:limit]


def _string_list(value: Any, name: str, *, min_items: int, max_items: int, item_min: int = 5, item_max: int = 240) -> list[str]:
    if not isinstance(value, list) or not (min_items <= len(value) <= max_items):
        raise AIValidationError(f"{name} must contain {min_items}-{max_items} items")
    cleaned: list[str] = []
    for item in value:
        text = _clean_text(item, name=name, min_len=item_min, max_len=item_max)
        if has_unsafe_claim(text):
            raise AIValidationError(f"{name} contains an unsupported medical claim")
        cleaned.append(text)
    return cleaned


def validate_study_plan(data: dict[str, Any]) -> list[dict[str, Any]]:
    items = data.get("plan")
    if not isinstance(items, list) or not (3 <= len(items) <= 7):
        raise AIValidationError("response must contain a 'plan' list with 3-7 sessions")
    valid: list[dict[str, Any]] = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        try:
            parsed = StudyPlanItem.model_validate(raw)
        except ValidationError:
            continue
        payload = parsed.model_dump()
        if has_unsafe_claim(" ".join([payload["focus"], payload["activity"], payload["reason"]])):
            continue
        if payload["minutes"] not in range(5, 121):
            continue
        valid.append(payload)
    if len(valid) < 3:
        raise AIValidationError("fewer than 3 valid study-plan sessions")
    return valid


def validate_analysis(data: dict[str, Any]) -> dict[str, Any]:
    headline = _clean_text(data.get("headline"), name="headline", min_len=5, max_len=120)
    summary = _clean_text(data.get("summary"), name="summary", min_len=20, max_len=650)
    strengths = _string_list(data.get("strengths"), "strengths", min_items=1, max_items=5, item_max=200)
    growth = _string_list(data.get("growth_areas"), "growth_areas", min_items=1, max_items=5, item_max=200)
    steps = _string_list(data.get("suggested_next_steps"), "suggested_next_steps", min_items=2, max_items=5, item_max=200)
    if has_unsafe_claim(" ".join([headline, summary, *strengths, *growth, *steps])):
        raise AIValidationError("analysis contains an unsupported medical claim")
    return {
        "headline": headline,
        "summary": summary,
        "strengths": strengths[:4],
        "growth_areas": growth[:4],
        "suggested_next_steps": steps[:4],
    }


def validate_word_set(data: dict[str, Any], word_count: int, difficulty: str) -> dict[str, Any]:
    theme = _clean_text(data.get("theme"), name="theme", min_len=2, max_len=50)
    words = _clean_words_list(data.get("words"), "words", word_count)
    distractors = _clean_words_list(data.get("distractors"), "distractors", word_count)
    if {w.lower() for w in words} & {d.lower() for d in distractors}:
        raise AIValidationError("words and distractors overlap")
    return {"theme": theme, "words": words, "distractors": distractors, "difficulty": difficulty}


def _clean_words_list(value: Any, name: str, count: int) -> list[str]:
    if not isinstance(value, list) or len(value) != count:
        raise AIValidationError(f"{name} must contain exactly {count} items")
    cleaned: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise AIValidationError(f"{name} items must be text")
        word = " ".join(item.strip().split())
        if not (2 <= len(word) <= 24) or not any(ch.isalpha() for ch in word):
            raise AIValidationError(f"{name} items must be 2-24 characters")
        if any(ch.isdigit() for ch in word):
            raise AIValidationError(f"{name} items must not contain numbers")
        cleaned.append(word)
    lowered = [w.lower() for w in cleaned]
    if len(set(lowered)) != len(lowered):
        raise AIValidationError(f"{name} items must be unique")
    return cleaned


# ----------------------------------------------------------------- quiz generation
def _picker(rng: random.Random, items: list[QuizQuestion], take: int, exclude: set[int]) -> list[QuizQuestion]:
    pool = [q for q in items if q.id not in exclude]
    rng.shuffle(pool)
    return pool[:take]


def _fallback_bank_questions(
    db: Session, *, topic: str, difficulty: str, count: int, context: dict[str, Any]
) -> tuple[list[QuizQuestion], str | None, str]:
    """Pick bank questions; returns (questions, notice, stored_topic_mode)."""
    rng = random.Random()
    bank = list(db.scalars(select(QuizQuestion).where(QuizQuestion.is_active.is_(True))).all())
    if not bank:
        raise AIValidationError("question bank is empty; seed the database first")
    weak_topics = [w["topic"] for w in context["quiz"]["weak_topics"]]
    notice: str | None = None

    if topic == MIXED_TOPIC:
        preferred_topics = weak_topics or TOPICS[:3]
        chosen: list[QuizQuestion] = []
        used: set[int] = set()
        for t in preferred_topics:
            pool = [q for q in bank if q.topic == t]
            # Prefer the requested difficulty, then fill with any difficulty.
            same = [q for q in pool if q.difficulty == difficulty]
            other = [q for q in pool if q.difficulty != difficulty]
            picks = _picker(rng, same, count, used) + _picker(rng, other, count, used)
            for q in picks:
                if len(chosen) >= count:
                    break
                if q.id not in used:
                    chosen.append(q)
                    used.add(q.id)
        if len(chosen) < count:
            chosen.extend(_picker(rng, bank, count - len(chosen), used))
        return chosen[:count], None, "bank"

    if topic in TOPICS:
        pool = [q for q in bank if q.topic == topic]
        same = [q for q in pool if q.difficulty == difficulty]
        other = [q for q in pool if q.difficulty != difficulty]
        picks = _picker(rng, same, count, set()) + _picker(rng, other, count, {q.id for q in same})
        chosen, used = [], set()
        for q in picks:
            if q.id not in used and len(chosen) < count:
                chosen.append(q)
                used.add(q.id)
        return chosen, None, "bank"

    # Custom topic: try a keyword match against the bank first.
    keywords = [w for w in topic.lower().replace("/", " ").replace("-", " ").split() if len(w) > 3]
    if keywords:
        matched = [q for q in bank if any(k in (q.question + " " + q.explanation + " " + q.topic).lower() for k in keywords)]
        if matched:
            chosen = _picker(rng, matched, count, set())
            if len(chosen) >= 3:
                return chosen, None, "bank"
    notice = (
        f"No built-in questions matched “{topic}”, so this fallback quiz uses general learning-science questions. "
        "Add a Gemini API key for quizzes on any topic."
    )
    # Choose from a spread of topics
    chosen = []
    used: set[int] = set()
    for t in TOPICS:
        pool = [q for q in bank if q.topic == t]
        for q in _picker(rng, pool, 1 + count // len(TOPICS), used):
            if len(chosen) < count and q.id not in used:
                chosen.append(q)
                used.add(q.id)
    if len(chosen) < count:
        chosen.extend(_picker(rng, bank, count - len(chosen), used))
    return chosen[:count], notice, "bank"


def generate_quiz(
    db: Session,
    user: User,
    *,
    topic: str,
    difficulty: str,
    num_questions: int,
    tz: int = 0,
) -> dict[str, Any]:
    """Generate a personalized quiz via Gemini, falling back to the bank."""
    context = insights.build_learner_context(db, user, tz)
    is_mixed = topic == MIXED_TOPIC
    session_id = uuid.uuid4().hex[:16]
    client = get_gemini_client()
    notice: str | None = None
    persisted: list[QuizQuestion] = []
    source = "fallback"

    if is_mixed:
        targets = [w["topic"] for w in context["quiz"]["weak_topics"]] or TOPICS[:2]
        if context["quiz"]["weak_topics"] and len(targets) < 2:
            targets = targets + [t for t in TOPICS if t not in targets][:1]
    else:
        targets = [topic]
    allowed_topics = targets if is_mixed else None

    if client.configured:
        schema_hint = (
            '{"questions":[{"question":"...","options":["A","B","C","D"],"correct_index":0,'
            '"explanation":"..."' + (',"topic":"one of the allowed topics"' if is_mixed else "") + "}]}"
        )
        topic_instruction = (
            f"Create {num_questions} {difficulty}-difficulty multiple-choice questions for a mixed review. "
            f"Spread them across these focus topics: {json.dumps(targets)}. Each question must include a "
            "'topic' field set to exactly one of those focus topics."
            if is_mixed
            else f"Create {num_questions} {difficulty}-difficulty multiple-choice questions on the topic "
            f"“{topic}”. The content must be factually accurate and suitable for a university-ready learner."
        )
        user_prompt = (
            topic_instruction
            + " Each question needs exactly 4 plausible options with exactly one correct answer, "
            "a concise explanation (max 60 words) of why the correct answer is right, and varied correct-answer positions. "
            "Questions must be self-contained and must not repeat. "
            f"Use this anonymized learner summary only to calibrate difficulty and emphasis: {_context_json(context)}. "
            f"Return JSON shaped exactly like: {schema_hint}"
        )
        try:
            data = client.generate_json(SYSTEM_TUTOR, user_prompt, temperature=0.8, max_output_tokens=3000)
            valid = validate_generated_questions(
                data, num_questions, topic=targets[0] if not is_mixed else "", allowed_topics=allowed_topics
            )
            for item in valid:
                stored_topic = item["topic"] if is_mixed else topic
                row = QuizQuestion(
                    topic=stored_topic[:80],
                    question=item["question"],
                    options=item["options"],
                    correct_index=item["correct_index"],
                    explanation=item["explanation"],
                    difficulty=difficulty,
                    source="gemini",
                    is_active=True,
                )
                db.add(row)
                persisted.append(row)
            db.flush()
            source = "gemini"
            if len(persisted) < num_questions:
                notice = (
                    f"Gemini returned {len(persisted)} valid question{'s' if len(persisted) != 1 else ''}; "
                    "the rest of the quiz was filled from the built-in bank."
                )
        except GeminiError as exc:
            logger.warning("Gemini quiz generation failed: %s", exc)
            persisted = []
            notice = NOTICE_UNAVAILABLE
        except AIValidationError as exc:
            logger.warning("Gemini quiz output failed validation: %s", exc)
            persisted = []
            notice = NOTICE_INVALID

    if len(persisted) < num_questions:
        existing_ids = {q.id for q in persisted}
        existing_text = {q.question.lower() for q in persisted}
        bank_topic = targets[0] if is_mixed else topic
        # For mixed review, gather from each weak topic first then general bank.
        bank_questions: list[QuizQuestion] = []
        bank_notice: str | None = None
        if is_mixed:
            rng = random.Random()
            full_bank = list(db.scalars(select(QuizQuestion).where(QuizQuestion.is_active.is_(True))).all())
            used = set(existing_ids)
            for t in targets:
                pool = [q for q in full_bank if q.topic == t and q.id not in used and q.question.lower() not in existing_text]
                for q in _picker(rng, pool, max(1, (num_questions - len(persisted)) // len(targets) + 1), used):
                    if len(persisted) + len(bank_questions) < num_questions and q.id not in used:
                        bank_questions.append(q)
                        used.add(q.id)
            if len(persisted) + len(bank_questions) < num_questions:
                rest = [q for q in full_bank if q.id not in used and q.question.lower() not in existing_text]
                bank_questions.extend(rng.sample(rest, min(len(rest), num_questions - len(persisted) - len(bank_questions))))
        else:
            existing_rows = list(
                db.scalars(
                    select(QuizQuestion).where(QuizQuestion.is_active.is_(True), QuizQuestion.topic == bank_topic)
                ).all()
            )
            filtered_pool = [
                q for q in existing_rows if q.id not in existing_ids and q.question.lower() not in existing_text
            ]
            if len(filtered_pool) < num_questions - len(persisted):
                # Custom topic may not exist in the bank at all -> use general bank.
                picked, bank_notice, _ = _fallback_bank_questions(
                    db, topic=topic, difficulty=difficulty, count=num_questions - len(persisted), context=context
                )
                bank_questions = [q for q in picked if q.id not in existing_ids and q.question.lower() not in existing_text]
            else:
                rng = random.Random()
                same = [q for q in filtered_pool if q.difficulty == difficulty]
                other = [q for q in filtered_pool if q.difficulty != difficulty]
                rng.shuffle(same)
                rng.shuffle(other)
                bank_questions = (same + other)[: num_questions - len(persisted)]
        if bank_questions:
            persisted.extend(bank_questions)
            if source == "gemini" and notice is None:
                notice = "Part of this quiz was filled from the built-in question bank."
            if source != "gemini" and bank_notice and notice is None:
                notice = bank_notice
        if source != "gemini":
            source = "fallback"
            if notice is None:
                notice = NOTICE_NOT_CONFIGURED if not client.configured else NOTICE_UNAVAILABLE

    persisted = persisted[:num_questions]
    return {
        "session_id": session_id,
        "topic": topic,
        "difficulty": difficulty,
        "source": source,
        "notice": notice,
        "questions": persisted,
    }


# ----------------------------------------------------------------- quiz explanations
def explain_answer(
    db: Session,
    user: User,
    question: QuizQuestion,
    selected_index: int,
    response_time_ms: int | None = None,
    *,
    allow_ai: bool = True,
) -> dict[str, Any]:
    """Explain why an answer is right or wrong. AI is only used for mistakes."""
    options = list(question.options or [])
    if not (0 <= selected_index < len(options)) or not (0 <= question.correct_index < len(options)):
        raise AIValidationError("selected answer is out of range")
    is_correct = selected_index == question.correct_index
    if is_correct:
        return {"explanation": question.explanation, "tip": None, "misconception": None, "source": "fallback", "notice": None}

    correct_option = options[question.correct_index]
    selected_option = options[selected_index]
    client = get_gemini_client()
    if allow_ai and client.configured:
        context = insights.build_learner_context(db, user, 0)
        snippet = {
            "topic": question.topic,
            "weak_topics": [w["topic"] for w in context["quiz"]["weak_topics"]],
            "difficulty": question.difficulty,
        }
        prompt = (
            "A learner answered the following multiple-choice question incorrectly. "
            "Explain clearly and kindly why the correct answer is right and why the learner's choice is a common misconception. "
            "Do not shame the learner. Use 45-90 words for the explanation.\n"
            + json.dumps(
                {
                    "question": question.question,
                    "options": {chr(65 + i): opt for i, opt in enumerate(options)},
                    "correct_answer": f"{chr(65 + question.correct_index)}. {correct_option}",
                    "learner_answer": f"{chr(65 + selected_index)}. {selected_option}",
                    "stored_explanation": question.explanation,
                    "learner_context": snippet,
                },
                ensure_ascii=False,
            )
            + '\nReturn JSON: {"explanation":"...","misconception":"..." or null,"tip":"..." } '
            "where tip is one short actionable study tip (max 25 words)."
        )
        try:
            data = client.generate_json(SYSTEM_TUTOR, prompt, temperature=0.4, max_output_tokens=600)
            explanation = _clean_text(data.get("explanation"), name="explanation", min_len=20, max_len=900)
            tip = _clean_text(data["tip"], name="tip", min_len=3, max_len=240) if data.get("tip") else None
            misconception = (
                _clean_text(data["misconception"], name="misconception", min_len=3, max_len=320)
                if data.get("misconception")
                else None
            )
            combined = " ".join(filter(None, [explanation, misconception, tip]))
            if not has_unsafe_claim(combined):
                return {
                    "explanation": explanation,
                    "tip": tip,
                    "misconception": misconception,
                    "source": "gemini",
                    "notice": None,
                }
            logger.warning("Gemini explanation rejected by safety screen")
        except (GeminiError, AIValidationError) as exc:
            logger.warning("Gemini explanation failed: %s", exc)

    tip = f"The correct answer is “{correct_option}”. Compare it with your choice “{selected_option}” and note the key difference."
    notice = None
    if allow_ai and client.configured:
        notice = NOTICE_UNAVAILABLE
    return {"explanation": question.explanation, "tip": tip, "misconception": None, "source": "fallback", "notice": notice}


# ----------------------------------------------------------------- word memory sets
def generate_word_sets(db: Session, user: User, *, difficulty: str, count: int, prefer_ai: bool = True) -> dict[str, Any]:
    word_count = WORD_COUNT_BY_DIFFICULTY.get(difficulty, 7)
    rng = random.Random()
    builtin = list(
        db.scalars(
            select(MemoryExercise).where(
                MemoryExercise.exercise_type == "word_set",
                MemoryExercise.difficulty == difficulty,
                MemoryExercise.source == "builtin",
                MemoryExercise.is_active.is_(True),
            )
        ).all()
    )
    rng.shuffle(builtin)
    sets: list[MemoryExercise] = []
    source = "builtin"
    notice: str | None = None
    client = get_gemini_client()

    if prefer_ai and client.configured:
        prompt = (
            f"Create one set of {word_count} common, concrete, lowercase English words or two-word phrases "
            f"for a {difficulty}-difficulty short-term memory exercise, all belonging to one everyday theme. "
            f"Also create {word_count} distractor words from the SAME theme that are NOT in the first list. "
            f"Words must be 1-2 words, 2-22 characters, contain only letters and spaces, and be familiar to adults. "
            f'Return JSON: {{"theme":"...","words":[{word_count} items],"distractors":[{word_count} items]}}'
        )
        try:
            data = client.generate_json(SYSTEM_TUTOR, prompt, temperature=0.9, max_output_tokens=700)
            validated = validate_word_set(data, word_count, difficulty)
            row = MemoryExercise(
                exercise_type="word_set",
                difficulty=difficulty,
                theme=validated["theme"][:80],
                words=validated["words"],
                distractors=validated["distractors"],
                source="gemini",
                is_active=True,
            )
            db.add(row)
            db.flush()
            sets.append(row)
            source = "gemini"
        except (GeminiError, AIValidationError) as exc:
            logger.warning("Gemini word-set generation failed: %s", exc)
            notice = NOTICE_UNAVAILABLE

    remaining = count - len(sets)
    if remaining > 0:
        if len(builtin) < remaining:
            # Reuse sets when the built-in pool is exhausted.
            builtin = builtin + builtin[: max(0, remaining - len(builtin))]
        sets.extend(builtin[:remaining])
    if not sets:
        raise AIValidationError("no word sets are available; seed the database first")
    return {"sets": sets, "source": source, "notice": notice}


# ----------------------------------------------------------------- recommendations
def _persist_recommendations(
    db: Session, user: User, items: list[dict[str, Any]], source: str
) -> list[AIRecommendation]:
    db.execute(delete(AIRecommendation).where(AIRecommendation.user_id == user.id))
    rows = [
        AIRecommendation(
            user_id=user.id,
            category=item["category"],
            title=item["title"][:140],
            body=item["body"],
            rationale=item.get("rationale"),
            source=source,
            priority=int(item.get("priority", 2)),
            is_demo=user.is_demo,
        )
        for item in items
    ]
    db.add_all(rows)
    db.flush()
    return rows


def generate_recommendations(db: Session, user: User, tz: int = 0, use_ai: bool = True) -> dict[str, Any]:
    context = insights.build_learner_context(db, user, tz)
    client = get_gemini_client()
    source = "rule_based"
    notice: str | None = None
    items: list[dict[str, Any]] | None = None

    if use_ai and client.configured:
        prompt = (
            "Create exactly 4 personalized learning recommendations for this learner based ONLY on the anonymized "
            "summary below. At least one recommendation should be tied to the learner's specific numbers (due reviews, "
            "weak topics, memory averages, practice minutes). Categories must be one of: revision, memory, attention, "
            "schedule, break, general. Order by priority where 1 is most important. General study advice is allowed only "
            "when clearly relevant. Never give medical advice and never claim to diagnose anything. "
            "Each title <= 70 characters, body <= 220 characters, rationale <= 160 characters and must state the specific "
            "data point or rule behind the suggestion (if it is general advice, say so). No emojis.\n"
            f"Anonymized learner summary: {_context_json(context)}\n"
            'Return JSON: {"recommendations":[{"category":"...","title":"...","body":"...","rationale":"...","priority":1}]}'
        )
        try:
            data = client.generate_json(SYSTEM_TUTOR, prompt, temperature=0.5, max_output_tokens=1400)
            items = validate_recommendations(data)
            source = "gemini"
        except GeminiError as exc:
            logger.warning("Gemini recommendations failed: %s", exc)
            notice = NOTICE_UNAVAILABLE
        except AIValidationError as exc:
            logger.warning("Gemini recommendations invalid: %s", exc)
            notice = NOTICE_INVALID

    if items is None:
        items = insights.rule_based_recommendations(db, user, tz)
        if notice is None and not client.configured and use_ai:
            notice = None  # Built-in rules are the expected default without a key.

    rows = _persist_recommendations(db, user, items, source)
    return {"recommendations": rows, "source": source, "notice": notice}


# ----------------------------------------------------------------- study plan
def generate_study_plan(db: Session, user: User, tz: int = 0, use_ai: bool = True) -> dict[str, Any]:
    context = insights.build_learner_context(db, user, tz)
    client = get_gemini_client()
    source = "rule_based"
    notice: str | None = None
    plan: list[dict[str, Any]] | None = None

    if use_ai and client.configured:
        session_len = max(5, min(user.preferred_session_minutes, user.daily_goal_minutes))
        prompt = (
            "Create a realistic 5-day study plan for this learner using the anonymized summary below. "
            f"Each day is one session of about {session_len} minutes (between 5 and 20 minutes), mixing due revisions, "
            "memory practice, quizzes on weak topics, attention practice, and at least one lighter review/rest-oriented day. "
            "Do not schedule more than one heavy session per day. If the learner has no data yet, build a gentle "
            "onboarding plan. Reason must be short and reference the learner's data, or say it is a general suggestion. "
            'Return JSON: {"plan":[{"day":"Day 1","focus":"...","activity":"...","minutes":10,"reason":"..."}]} with exactly 5 items.'
        )
        prompt += f"\nAnonymized learner summary: {_context_json(context)}"
        try:
            data = client.generate_json(SYSTEM_TUTOR, prompt, temperature=0.5, max_output_tokens=1500)
            plan = validate_study_plan(data)
            source = "gemini"
        except GeminiError as exc:
            logger.warning("Gemini study plan failed: %s", exc)
            notice = NOTICE_UNAVAILABLE
        except AIValidationError as exc:
            logger.warning("Gemini study plan invalid: %s", exc)
            notice = NOTICE_INVALID

    if plan is None:
        plan = insights.rule_based_study_plan(db, user, tz)
    return {"source": source, "notice": notice, "plan": plan}


# ----------------------------------------------------------------- analysis
def analyze_learning(db: Session, user: User, tz: int = 0, use_ai: bool = True) -> dict[str, Any]:
    context = insights.build_learner_context(db, user, tz)
    client = get_gemini_client()
    if use_ai and client.configured:
        prompt = (
            "Analyze this learner's practice data and return supportive, specific feedback. Describe patterns in the "
            "data only; do not invent facts. Mention that this is a descriptive summary of in-app practice, not a "
            "measure of ability or a clinical assessment. If there is little or no data, say so plainly and suggest "
            "how to get started.\n"
            f"Anonymized learner summary: {_context_json(context)}\n"
            'Return JSON: {"headline":"...","summary":"...","strengths":["..."],"growth_areas":["..."],'
            '"suggested_next_steps":["..."]} with 1-4 items per list.'
        )
        try:
            data = client.generate_json(SYSTEM_TUTOR, prompt, temperature=0.4, max_output_tokens=1300)
            validated = validate_analysis(data)
            return {"source": "gemini", "notice": None, **validated, "disclaimer": DISCLAIMER}
        except GeminiError as exc:
            logger.warning("Gemini analysis failed: %s", exc)
            result = insights.rule_based_analysis(db, user, tz)
            result["notice"] = NOTICE_UNAVAILABLE
            return result
        except AIValidationError as exc:
            logger.warning("Gemini analysis invalid: %s", exc)
            result = insights.rule_based_analysis(db, user, tz)
            result["notice"] = NOTICE_INVALID
            return result

    return insights.rule_based_analysis(db, user, tz)


# ----------------------------------------------------------------- status
def ai_status() -> dict[str, Any]:
    client = get_gemini_client()
    if client.configured:
        message = f"Gemini is configured ({client.model}). AI features use Gemini with automatic fallback."
    else:
        message = (
            "Gemini is not configured, so AI features run in built-in fallback mode using the question bank "
            "and transparent rule-based logic. Add GEMINI_API_KEY to backend/.env to enable Gemini."
        )
    return {
        "provider": "gemini",
        "model": client.model,
        "configured": client.configured,
        "mode": "gemini" if client.configured else "fallback",
        "message": message,
    }


# Keep FALLBACK_QUESTIONS imported for seeding helpers that import from this module.
__all__ = [
    "FALLBACK_QUESTIONS",
    "AIValidationError",
    "ai_status",
    "analyze_learning",
    "explain_answer",
    "generate_quiz",
    "generate_recommendations",
    "generate_study_plan",
    "generate_word_sets",
    "has_unsafe_claim",
    "validate_analysis",
    "validate_generated_questions",
    "validate_recommendations",
    "validate_study_plan",
    "validate_word_set",
]
