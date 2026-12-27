"""Server-side scoring for memory and attention exercises.

Scores are normalized to a 0-100 "practice index" for *this app's activities
only*. They are computed from the raw trial data submitted by the client so a
tampered client cannot simply post an arbitrary score. Formulas are documented
in README.md and are deliberately simple, transparent performance mappings —
they are not clinical measures.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


class ScoringError(ValueError):
    """Raised when submitted exercise details are malformed."""


@dataclass(frozen=True)
class ScoreResult:
    score: float
    accuracy: float
    avg_response_ms: float | None
    raw_score: float | None


def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def _round1(value: float) -> float:
    return round(float(value), 1)


def _get_rounds(details: dict[str, Any], *, min_rounds: int = 1, max_rounds: int = 12) -> list[dict[str, Any]]:
    rounds = details.get("rounds")
    if not isinstance(rounds, list) or not (min_rounds <= len(rounds) <= max_rounds):
        raise ScoringError(f"'rounds' must be a list with {min_rounds}-{max_rounds} entries")
    for item in rounds:
        if not isinstance(item, dict):
            raise ScoringError("each round must be an object")
    return rounds


def _num(value: Any, name: str, low: float, high: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ScoringError(f"'{name}' must be a number")
    if not (low <= value <= high):
        raise ScoringError(f"'{name}' must be between {low} and {high}")
    return float(value)


def _ms(value: Any, name: str = "response_ms", high: float = 600_000) -> float:
    return _num(value, name, 0, high)


def _clean_words(value: Any, name: str, *, min_items: int = 0, max_items: int = 40) -> list[str]:
    if not isinstance(value, list) or not (min_items <= len(value) <= max_items):
        raise ScoringError(f"'{name}' must contain {min_items}-{max_items} items")
    result: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise ScoringError(f"'{name}' entries must be strings")
        cleaned = " ".join(item.strip().lower().split())
        if not cleaned or len(cleaned) > 40:
            raise ScoringError(f"'{name}' entries must be 1-40 characters")
        result.append(cleaned)
    return result


def _clean_cells(value: Any, name: str, *, min_items: int, max_items: int) -> list[int]:
    if not isinstance(value, list) or not (min_items <= len(value) <= max_items):
        raise ScoringError(f"'{name}' must contain {min_items}-{max_items} cells")
    cells: list[int] = []
    for item in value:
        if isinstance(item, bool) or not isinstance(item, int) or not (0 <= item <= 63):
            raise ScoringError(f"'{name}' cells must be integers between 0 and 63")
        cells.append(item)
    return cells


def _score_number_memory(details: dict[str, Any]) -> ScoreResult:
    rounds = _get_rounds(details)
    total_digits = 0
    correct_digits = 0
    exact_rounds = 0
    max_span = 0
    rts: list[float] = []
    for index, item in enumerate(rounds):
        expected = item.get("expected")
        entered = item.get("entered")
        if not isinstance(expected, str) or not isinstance(entered, str):
            raise ScoringError(f"round {index}: 'expected' and 'entered' must be strings")
        expected, entered = expected.strip(), entered.strip()
        if not expected.isdigit() or len(expected) > 20:
            raise ScoringError(f"round {index}: 'expected' must be 1-20 digits")
        if not entered.isdigit() or len(entered) > 20:
            raise ScoringError(f"round {index}: 'entered' must be 1-20 digits")
        matches = sum(1 for a, b in zip(expected, entered) if a == b)
        total_digits += len(expected)
        correct_digits += matches
        if expected == entered:
            exact_rounds += 1
            max_span = max(max_span, len(expected))
        rts.append(_ms(item.get("response_ms")))
    score = 100.0 * correct_digits / total_digits if total_digits else 0.0
    accuracy = 100.0 * exact_rounds / len(rounds)
    return ScoreResult(
        score=_round1(_clamp(score, 0, 100)),
        accuracy=_round1(accuracy),
        avg_response_ms=_round1(sum(rts) / len(rts)),
        raw_score=float(max_span),
    )


def _score_word_memory(details: dict[str, Any]) -> ScoreResult:
    rounds = _get_rounds(details)
    total_words = 0
    total_hits = 0
    total_false_alarms = 0
    rts: list[float] = []
    for index, item in enumerate(rounds):
        studied = set(_clean_words(item.get("studied"), f"round {index} studied", min_items=3, max_items=20))
        selected = set(_clean_words(item.get("selected"), f"round {index} selected", max_items=20))
        total_words += len(studied)
        total_hits += len(studied & selected)
        total_false_alarms += len(selected - studied)
        rts.append(_ms(item.get("response_ms")))
    net = max(0.0, total_hits - total_false_alarms)
    score = 100.0 * _clamp(net / total_words if total_words else 0.0)
    denom = total_words + total_false_alarms
    accuracy = 100.0 * total_hits / denom if denom else 0.0
    return ScoreResult(
        score=_round1(score),
        accuracy=_round1(accuracy),
        avg_response_ms=_round1(sum(rts) / len(rts)),
        raw_score=float(total_hits),
    )


def _score_pattern_memory(details: dict[str, Any]) -> ScoreResult:
    rounds = _get_rounds(details)
    f1_scores: list[float] = []
    exact_rounds = 0
    max_cells = 0
    rts: list[float] = []
    for index, item in enumerate(rounds):
        target = set(_clean_cells(item.get("target"), f"round {index} target", min_items=1, max_items=20))
        selected = set(_clean_cells(item.get("selected"), f"round {index} selected", min_items=0, max_items=64))
        intersection = len(target & selected)
        denominator = len(target) + len(selected)
        f1_scores.append(2.0 * intersection / denominator if denominator else 0.0)
        if target == selected:
            exact_rounds += 1
            max_cells = max(max_cells, len(target))
        rts.append(_ms(item.get("response_ms")))
    score = 100.0 * (sum(f1_scores) / len(f1_scores)) if f1_scores else 0.0
    accuracy = 100.0 * exact_rounds / len(rounds)
    return ScoreResult(
        score=_round1(_clamp(score, 0, 100)),
        accuracy=_round1(accuracy),
        avg_response_ms=_round1(sum(rts) / len(rts)),
        raw_score=float(max_cells),
    )


def _score_reaction_time(details: dict[str, Any]) -> ScoreResult:
    trials = details.get("trials")
    if not isinstance(trials, list) or not (3 <= len(trials) <= 30):
        raise ScoringError("'trials' must be a list with 3-30 entries")
    valid_rts: list[float] = []
    for item in trials:
        if not isinstance(item, dict):
            raise ScoringError("each trial must be an object")
        false_start = bool(item.get("false_start", False))
        rt = item.get("rt_ms")
        if false_start or rt is None:
            continue
        rt_value = _num(rt, "rt_ms", 0, 10_000)
        if 80 <= rt_value <= 3000:
            valid_rts.append(rt_value)
    accuracy = 100.0 * len(valid_rts) / len(trials)
    if not valid_rts:
        return ScoreResult(score=0.0, accuracy=0.0, avg_response_ms=None, raw_score=None)
    mean_rt = sum(valid_rts) / len(valid_rts)
    rt_component = _clamp((650.0 - mean_rt) / (650.0 - 220.0))
    score = 100.0 * rt_component * (accuracy / 100.0)
    return ScoreResult(
        score=_round1(_clamp(score, 0, 100)),
        accuracy=_round1(accuracy),
        avg_response_ms=_round1(mean_rt),
        raw_score=_round1(mean_rt),
    )


def _score_focus_challenge(details: dict[str, Any]) -> ScoreResult:
    trials = details.get("trials")
    if not isinstance(trials, list) or not (4 <= len(trials) <= 80):
        raise ScoringError("'trials' must be a list with 4-80 entries")
    hits = correct_rejections = false_alarms = misses = 0
    hit_rts: list[float] = []
    for index, item in enumerate(trials):
        if not isinstance(item, dict):
            raise ScoringError("each trial must be an object")
        stimulus = item.get("stimulus")
        if stimulus not in {"go", "nogo"}:
            raise ScoringError(f"trial {index}: 'stimulus' must be 'go' or 'nogo'")
        responded = bool(item.get("responded", False))
        rt_value: float | None = None
        if responded:
            rt_value = _num(item.get("rt_ms"), "rt_ms", 0, 10_000)
        if stimulus == "go":
            if responded and rt_value is not None and rt_value <= 1200:
                hits += 1
                hit_rts.append(rt_value)
            else:
                misses += 1
        elif responded:
            false_alarms += 1
        else:
            correct_rejections += 1
    total = len(trials)
    accuracy = 100.0 * (hits + correct_rejections) / total
    mean_hit_rt = sum(hit_rts) / len(hit_rts) if hit_rts else None
    rt_factor = _clamp((700.0 - mean_hit_rt) / 450.0) if mean_hit_rt is not None else 0.0
    score = accuracy * (0.75 + 0.25 * rt_factor)
    return ScoreResult(
        score=_round1(_clamp(score, 0, 100)),
        accuracy=_round1(accuracy),
        avg_response_ms=_round1(mean_hit_rt) if mean_hit_rt is not None else None,
        raw_score=_round1(accuracy),
    )


def _score_visual_attention(details: dict[str, Any]) -> ScoreResult:
    trials = details.get("trials")
    if not isinstance(trials, list) or not (4 <= len(trials) <= 60):
        raise ScoringError("'trials' must be a list with 4-60 entries")
    rts: list[float] = []
    correct_rts: list[float] = []
    correct = 0
    for index, item in enumerate(trials):
        if not isinstance(item, dict):
            raise ScoringError("each trial must be an object")
        is_correct = bool(item.get("correct", False))
        rt_value = _num(item.get("rt_ms"), "rt_ms", 0, 60_000)
        rts.append(rt_value)
        if is_correct:
            correct += 1
            correct_rts.append(rt_value)
        if "distractors" in item:
            _num(item.get("distractors"), "distractors", 0, 200)
    total = len(trials)
    accuracy = 100.0 * correct / total
    used_rts = correct_rts or rts
    mean_rt = sum(used_rts) / len(used_rts) if used_rts else 0.0
    rt_factor = _clamp((4000.0 - mean_rt) / (4000.0 - 700.0)) if correct else 0.0
    score = accuracy * (0.7 + 0.3 * rt_factor)
    return ScoreResult(
        score=_round1(_clamp(score, 0, 100)),
        accuracy=_round1(accuracy),
        avg_response_ms=_round1(mean_rt) if rts else None,
        raw_score=_round1(mean_rt) if rts else None,
    )


_SCORERS = {
    "number_memory": _score_number_memory,
    "word_memory": _score_word_memory,
    "pattern_memory": _score_pattern_memory,
    "reaction_time": _score_reaction_time,
    "focus_challenge": _score_focus_challenge,
    "visual_attention": _score_visual_attention,
}


def score_submission(assessment_type: str, details: dict[str, Any]) -> ScoreResult:
    """Validate raw exercise details and compute normalized metrics."""
    scorer = _SCORERS.get(assessment_type)
    if scorer is None:
        raise ScoringError(f"Unsupported assessment type: {assessment_type}")
    if not isinstance(details, dict):
        raise ScoringError("'details' must be an object")
    return scorer(details)
