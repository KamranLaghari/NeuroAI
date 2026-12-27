"""Unit tests for server-side exercise scoring."""

from __future__ import annotations

import pytest

from app.scoring import ScoringError, score_submission


def test_number_memory_scores_positions_and_span():
    details = {
        "rounds": [
            {"expected": "12345", "entered": "12345", "response_ms": 3000},
            {"expected": "6789", "entered": "6780", "response_ms": 5000},
        ]
    }
    result = score_submission("number_memory", details)
    assert result.score == round(100 * 8 / 9, 1)  # 8 of 9 digit positions matched
    assert result.accuracy == 50.0  # 1 of 2 rounds exact
    assert result.raw_score == 5.0  # longest exact span
    assert result.avg_response_ms == 4000.0


def test_word_memory_penalises_false_alarms():
    details = {"rounds": [{"studied": ["apple", "Bridge", "candle"], "selected": ["apple", "bridge", "xenon"], "response_ms": 7000}]}
    result = score_submission("word_memory", details)
    # hits=2, false alarms=1, total=3 -> (2-1)/3
    assert result.score == 33.3
    assert result.accuracy == 50.0  # hits / (studied + false alarms)
    assert result.raw_score == 2.0


def test_word_memory_extra_false_alarms_cannot_go_negative():
    details = {"rounds": [{"studied": ["ant", "bee", "cat"], "selected": ["dog", "eel", "fox", "gnu"], "response_ms": 5000}]}
    result = score_submission("word_memory", details)
    assert result.score == 0.0
    assert result.accuracy == 0.0


def test_pattern_memory_uses_f1():
    details = {
        "rounds": [
            {"target": [1, 2, 3], "selected": [1, 2, 4], "response_ms": 2000},  # F1 = 4/6
            {"target": [5, 6], "selected": [5, 6], "response_ms": 1000},  # F1 = 1
        ]
    }
    result = score_submission("pattern_memory", details)
    assert result.score == round(100 * ((4 / 6) + 1) / 2, 1)
    assert result.accuracy == 50.0
    assert result.raw_score == 2.0


def test_reaction_time_maps_speed_and_accuracy():
    details = {"trials": [{"rt_ms": 300, "false_start": False} for _ in range(5)]}
    result = score_submission("reaction_time", details)
    assert result.accuracy == 100.0
    assert result.avg_response_ms == 300.0
    assert result.score == round(100 * (650 - 300) / (650 - 220), 1)  # 81.4

    with_false_start = {"trials": [{"rt_ms": 300, "false_start": False} for _ in range(4)] + [{"rt_ms": None, "false_start": True}]}
    penalised = score_submission("reaction_time", with_false_start)
    assert penalised.accuracy == 80.0
    assert penalised.score == round(81.4 * 0.8, 1)

    all_false = {"trials": [{"rt_ms": None, "false_start": True} for _ in range(4)]}
    zero = score_submission("reaction_time", all_false)
    assert zero.score == 0.0 and zero.avg_response_ms is None


def test_focus_challenge_go_no_go():
    details = {
        "trials": [
            {"stimulus": "go", "responded": True, "rt_ms": 350},
            {"stimulus": "go", "responded": True, "rt_ms": 450},
            {"stimulus": "go", "responded": False, "rt_ms": None},  # miss
            {"stimulus": "nogo", "responded": False, "rt_ms": None},  # correct rejection
            {"stimulus": "nogo", "responded": True, "rt_ms": 300},  # false alarm
            {"stimulus": "go", "responded": True, "rt_ms": 1400},  # too slow -> miss
        ]
    }
    result = score_submission("focus_challenge", details)
    # hits=2, correct rejections=1 of 6 -> accuracy 50
    assert result.accuracy == 50.0
    assert result.avg_response_ms == 400.0
    rt_factor = (700 - 400) / 450
    assert result.score == round(50.0 * (0.75 + 0.25 * rt_factor), 1)


def test_visual_attention_scores_accuracy_and_speed():
    details = {"trials": [{"correct": True, "rt_ms": 1500, "distractors": 8} for _ in range(3)] + [{"correct": False, "rt_ms": 3000, "distractors": 12}]}
    result = score_submission("visual_attention", details)
    assert result.accuracy == 75.0
    rt_factor = (4000 - 1500) / (4000 - 700)
    assert result.score == round(75.0 * (0.7 + 0.3 * rt_factor), 1)


@pytest.mark.parametrize(
    "assessment_type, details",
    [
        ("number_memory", {}),
        ("number_memory", {"rounds": [{"expected": "abc", "entered": "123", "response_ms": 100}]}),
        ("word_memory", {"rounds": [{"studied": ["a", "b"], "selected": [], "response_ms": 100}]}),
        ("pattern_memory", {"rounds": [{"target": [1, 99], "selected": [1], "response_ms": 100}]}),
        ("reaction_time", {"trials": []}),
        ("focus_challenge", {"trials": [{"stimulus": "maybe", "responded": True, "rt_ms": 100}] * 4}),
        ("visual_attention", {"trials": "nope"}),
        ("unknown_type", {"rounds": []}),
    ],
)
def test_invalid_details_raise_scoring_error(assessment_type, details):
    with pytest.raises(ScoringError):
        score_submission(assessment_type, details)
