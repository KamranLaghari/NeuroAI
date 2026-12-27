"""Spaced-repetition scheduler (SM-2 variant used by NeuroLearn AI).

The algorithm follows the classic SM-2 idea (Piotr Wozniak, SuperMemo 2):

* every review gets a quality score 0-5 derived from correctness + speed;
* quality < 3 is a lapse: repetitions reset and the interval returns to 1 day;
* quality >= 3 grows the interval: 1 day -> 3 days -> previous * ease factor;
* the ease factor moves with quality and never drops below 1.3.

The scheduling is a practical study-planning heuristic. It is inspired by
memory research on the spacing effect, but it is not a model of any
individual's brain.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

MIN_EASE = 1.3
MAX_INTERVAL_DAYS = 365.0
FAST_CORRECT_MS = 8_000
FAST_INCORRECT_MS = 15_000


@dataclass(frozen=True)
class ScheduleResult:
    ease_factor: float
    interval_days: float
    repetitions: int
    lapses: int
    due_at: datetime
    quality: int


def quality_from_attempt(is_correct: bool, response_time_ms: int | None) -> int:
    """Map a multiple-choice attempt to an SM-2 quality grade (0-5)."""
    if is_correct:
        if response_time_ms is not None and 0 < response_time_ms <= FAST_CORRECT_MS:
            return 5
        return 4
    if response_time_ms is not None and response_time_ms <= FAST_INCORRECT_MS:
        return 2
    return 1


def next_schedule(
    *,
    quality: int,
    ease_factor: float,
    interval_days: float,
    repetitions: int,
    lapses: int,
    now: datetime,
) -> ScheduleResult:
    q = max(0, min(5, int(quality)))
    ease = float(ease_factor)
    reps = int(repetitions)
    interval = float(interval_days)
    lapse_count = int(lapses)

    if q < 3:
        reps = 0
        interval = 1.0
        lapse_count += 1
        ease = max(MIN_EASE, ease - 0.2)
    else:
        ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
        ease = max(MIN_EASE, ease)
        if reps == 0:
            interval = 1.0
        elif reps == 1:
            interval = 3.0
        else:
            interval = max(interval + 1.0, round(interval * ease))
        reps += 1

    ease = round(ease, 3)
    interval = round(min(interval, MAX_INTERVAL_DAYS), 2)
    due_at = now + timedelta(days=interval)
    return ScheduleResult(
        ease_factor=ease,
        interval_days=interval,
        repetitions=reps,
        lapses=lapse_count,
        due_at=due_at,
        quality=q,
    )


def interval_label(interval_days: float) -> str:
    """Human-friendly label for the next review interval."""
    if interval_days < 0.5:
        return "in a few hours"
    days = max(1, int(round(interval_days)))
    if days == 1:
        return "tomorrow"
    if days < 30:
        return f"in {days} days"
    if days < 365:
        months = max(1, round(days / 30))
        return f"in {months} month{'s' if months > 1 else ''}"
    years = round(days / 365, 1)
    return f"in {years} year{'s' if years != 1 else ''}"
