"""Unit tests for the SM-2 style spaced-repetition scheduler."""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest

from app.srs import MIN_EASE, interval_label, next_schedule, quality_from_attempt

NOW = datetime(2026, 1, 10, 12, 0, 0)


def _run(sequence):
    ease, interval, reps, lapses = 2.5, 0.0, 0, 0
    results = []
    for quality in sequence:
        res = next_schedule(quality=quality, ease_factor=ease, interval_days=interval, repetitions=reps, lapses=lapses, now=NOW)
        results.append(res)
        ease, interval, reps, lapses = res.ease_factor, res.interval_days, res.repetitions, res.lapses
    return results


def test_successful_reviews_expand_intervals():
    results = _run([4, 4, 4, 4])
    assert [r.interval_days for r in results] == [1.0, 3.0, 8.0, 20.0]  # 3*2.5=7.5 -> 8, 8*2.5=20
    assert [r.repetitions for r in results] == [1, 2, 3, 4]
    assert all(r.due_at == NOW + timedelta(days=r.interval_days) for r in results)
    assert all(r.lapses == 0 for r in results)


def test_incorrect_review_resets_interval_and_reduces_ease():
    results = _run([4, 4, 4, 1])
    final = results[-1]
    assert final.interval_days == 1.0
    assert final.repetitions == 0
    assert final.lapses == 1
    assert final.ease_factor == pytest.approx(2.3)  # quality 4 keeps ease at 2.5; a lapse subtracts 0.2
    assert final.due_at == NOW + timedelta(days=1)


def test_ease_factor_moves_with_quality_and_has_floor():
    fast = _run([5])[0]
    assert fast.ease_factor == pytest.approx(2.6)
    hard = _run([3])[0]
    assert hard.ease_factor == pytest.approx(2.36)  # 2.5 - 0.14
    floored = _run([0] * 12)[-1]
    assert floored.ease_factor == MIN_EASE


def test_quality_mapping():
    assert quality_from_attempt(True, 3000) == 5
    assert quality_from_attempt(True, 9000) == 4
    assert quality_from_attempt(True, None) == 4
    assert quality_from_attempt(False, 4000) == 2
    assert quality_from_attempt(False, 30000) == 1
    assert quality_from_attempt(False, None) == 1


def test_interval_labels():
    assert interval_label(1) == "tomorrow"
    assert interval_label(3) == "in 3 days"
    assert interval_label(8) == "in 8 days"
    assert interval_label(60) == "in 2 months"
    assert interval_label(400) == "in 1.1 years"
