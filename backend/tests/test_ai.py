"""Tests for Gemini client handling, output validation, fallback and privacy."""

from __future__ import annotations

import json

import httpx
import pytest

from app import ai_service
from app.gemini import GeminiClient, GeminiError, parse_json_object
from app.models import QuizQuestion, QuizResult
from tests.conftest import create_user

# --------------------------------------------------------------------------- helpers
VALID_QUIZ = {
    "questions": [
        {
            "question": "Which technique involves retrieving information from memory instead of rereading it?",
            "options": ["Highlighting", "Active recall", "Skimming", "Summarising"],
            "correct_index": 1,
            "explanation": "Active recall means pulling information out of memory, which strengthens retention more than rereading.",
        },
        {
            "question": "What does spacing your study sessions over time tend to improve?",
            "options": ["Long-term retention", "Typing speed", "Reading speed only", "Sleep duration"],
            "correct_index": 0,
            "explanation": "Spreading practice across days produces more durable long-term retention than massed cramming.",
        },
        {
            "question": "Which of these is an example of elaboration?",
            "options": ["Copying notes", "Connecting a new idea to what you already know", "Reading the same page twice", "Skipping feedback"],
            "correct_index": 1,
            "explanation": "Elaboration links new information to existing knowledge, creating richer retrieval cues.",
        },
    ]
}

VALID_RECS = {
    "recommendations": [
        {"category": "revision", "title": "Clear due reviews first", "body": "Start with the questions that are already due before adding new ones.", "rationale": "Built from the learner's due-review count.", "priority": 1},
        {"category": "memory", "title": "Try a short word-memory round", "body": "One short session can add a fresh practice record.", "rationale": "No memory data yet.", "priority": 2},
        {"category": "general", "title": "Explain a concept aloud", "body": "Teach one idea from memory and check what you missed.", "rationale": "General study-science suggestion.", "priority": 3},
    ]
}

VALID_PLAN = {
    "plan": [
        {"day": "Day 1", "focus": "Due reviews", "activity": "Review due questions and read feedback.", "minutes": 10, "reason": "Clear the current queue."},
        {"day": "Day 2", "focus": "Memory practice", "activity": "Complete one word-memory set.", "minutes": 8, "reason": "No memory data yet."},
        {"day": "Day 3", "focus": "Mixed quiz", "activity": "Take a short quiz on weak topics.", "minutes": 10, "reason": "Practice retrieval."},
    ]
}

VALID_ANALYSIS = {
    "headline": "A steady start",
    "summary": "Your practice record shows early activity; this is a descriptive summary, not a measure of ability.",
    "strengths": ["You have started answering quiz questions."],
    "growth_areas": ["More practice data will make patterns clearer."],
    "suggested_next_steps": ["Take a short quiz today.", "Review any due questions."],
}

VALID_EXPLANATION = {
    "explanation": "Active recall is correct because retrieving information strengthens memory more than recognising it during rereading.",
    "misconception": "Highlighting feels productive but mainly builds familiarity.",
    "tip": "Close the book and write what you remember.",
}


def gemini_envelope(payload: object) -> dict:
    return {
        "candidates": [
            {"content": {"parts": [{"text": json.dumps(payload)}]}, "finishReason": "STOP"}
        ]
    }


def make_client(handler, api_key: str = "test-key") -> GeminiClient:
    return GeminiClient(api_key=api_key, model="gemini-2.5-flash", timeout=5, transport=httpx.MockTransport(handler))


def patch_gemini(monkeypatch, handler, api_key: str = "test-key") -> None:
    monkeypatch.setattr(ai_service, "get_gemini_client", lambda: make_client(handler, api_key))


# --------------------------------------------------------------------- GeminiClient
def test_client_parses_json_and_sends_key_in_header():
    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["headers"] = request.headers
        captured["body"] = json.loads(request.content)
        return httpx.Response(200, json=gemini_envelope({"ok": True}))

    client = make_client(handler, "secret-key-123")
    result = client.generate_json("system rules", "user prompt")
    assert result == {"ok": True}
    assert captured["url"].endswith("/models/gemini-2.5-flash:generateContent")
    assert "secret-key-123" not in captured["url"]
    assert captured["headers"]["x-goog-api-key"] == "secret-key-123"
    assert captured["body"]["generationConfig"]["responseMimeType"] == "application/json"
    assert captured["body"]["systemInstruction"]["parts"][0]["text"] == "system rules"


def test_client_handles_fenced_json_and_strips_thought_parts():
    payload = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": "internal reasoning", "thought": True},
                        {"text": '```json\n{"answer": 42}\n```'},
                    ]
                }
            }
        ]
    }

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=payload)

    assert make_client(handler).generate_json("s", "u") == {"answer": 42}


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(500, json={"error": {"message": "boom"}}),
        httpx.Response(429, json={"error": {"message": "quota"}}),
        httpx.Response(200, json={"promptFeedback": {"blockReason": "SAFETY"}}),
        httpx.Response(200, json={"candidates": []}),
        httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "not json at all"}]}}]}),
        httpx.Response(200, json=gemini_envelope(["a", "list", "not", "object"])),
    ],
)
def test_client_raises_gemini_error_for_bad_responses(response):
    def handler(_request: httpx.Request) -> httpx.Response:
        return response

    with pytest.raises(GeminiError):
        make_client(handler).generate_json("s", "u")


def test_client_raises_on_network_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("no route", request=request)

    with pytest.raises(GeminiError):
        make_client(handler).generate_json("s", "u")


def test_unconfigured_client_never_calls_network():
    def handler(_request: httpx.Request) -> httpx.Response:  # pragma: no cover - must not run
        raise AssertionError("network should not be called without an API key")

    client = GeminiClient(api_key="", model="gemini-2.5-flash", transport=httpx.MockTransport(handler))
    assert client.configured is False
    with pytest.raises(GeminiError):
        client.generate_json("s", "u")


def test_parse_json_object_rejects_non_objects():
    with pytest.raises(GeminiError):
        parse_json_object('["a", "b"]')


# ------------------------------------------------------------------- output validation
def test_quiz_validation_drops_invalid_items_and_keeps_correct_answers():
    data = {
        "questions": [
            {"question": "short", "options": ["a", "b", "c", "d"], "correct_index": 0, "explanation": "too short"},
            {"question": "A valid question with duplicated options?", "options": ["A", "A", "C", "D"], "correct_index": 0, "explanation": "Duplicate options should invalidate this question."},
            {"question": "A valid question with an out-of-range correct index?", "options": ["A", "B", "C", "D"], "correct_index": 7, "explanation": "Out of range index should invalidate this question."},
            {"question": "A question about a disorder diagnosis that makes a medical claim?", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "This app can diagnose ADHD from your score."},
            {"question": "Which study method strengthens memory most reliably?", "options": ["Rereading", "Retrieval practice", "Highlighting", "Cramming"], "correct_index": 1, "explanation": "Retrieval practice produces stronger long-term retention than passive review."},
            {"question": "Which study method strengthens memory most reliably?", "options": ["Rereading", "Retrieval practice", "Highlighting", "Cramming"], "correct_index": 1, "explanation": "Duplicate question should be dropped."},
        ]
    }
    valid = ai_service.validate_generated_questions(data, 3, topic="Study Strategies")
    assert len(valid) == 1
    item = valid[0]
    assert sorted(item["options"]) == ["Cramming", "Highlighting", "Rereading", "Retrieval practice"]
    assert item["options"][item["correct_index"]] == "Retrieval practice"


def test_quiz_validation_assigns_allowed_topic_for_mixed_review():
    data = {"questions": [{**VALID_QUIZ["questions"][0], "topic": "spaced repetition"}]}
    valid = ai_service.validate_generated_questions(data, 1, topic="Mixed", allowed_topics=["Memory & Learning", "Spaced Repetition"])
    assert valid[0]["topic"] == "Spaced Repetition"


def test_quiz_validation_requires_at_least_one_valid_question():
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_generated_questions({"questions": []}, 3, topic="Study Strategies")


def test_recommendation_validation_enforces_categories_and_safety():
    data = {
        "recommendations": VALID_RECS["recommendations"]
        + [
            {"category": "hack", "title": "Unsafe advice", "body": "This programme can diagnose ADHD in five minutes.", "rationale": "bad", "priority": 1},
            {"category": "unknown-category", "title": "Take a short walk", "body": "A brief walk between sessions can help you return with fresher attention.", "rationale": "General suggestion.", "priority": 9},
        ]
    }
    valid = ai_service.validate_recommendations(data)
    assert [r["title"] for r in valid] == [
        "Clear due reviews first",
        "Try a short word-memory round",
        "Take a short walk",
        "Explain a concept aloud",
    ]
    assert len(valid) == 4  # limit applied, unsafe item dropped
    # unknown category is coerced to general and an invalid priority is coerced to 2
    walk = next(r for r in valid if r["title"] == "Take a short walk")
    assert walk["category"] == "general" and walk["priority"] == 2
    assert all("diagnose" not in r["body"].lower() for r in valid)


def test_recommendation_validation_needs_three_valid_items():
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_recommendations({"recommendations": VALID_RECS["recommendations"][:2]})


def test_study_plan_and_analysis_validation():
    # Only 3 sessions -> valid
    assert len(ai_service.validate_study_plan(VALID_PLAN)) == 3
    bad_plan = {"plan": VALID_PLAN["plan"][:2] + [{"day": "Day 3", "focus": "Rest", "activity": "Diagnose ADHD with this plan", "minutes": 10, "reason": "unsafe"}]}
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_study_plan(bad_plan)
    bad_minutes = {"plan": [dict(VALID_PLAN["plan"][0], minutes=500)] * 3}
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_study_plan(bad_minutes)

    analysis = ai_service.validate_analysis(VALID_ANALYSIS)
    assert analysis["headline"] == "A steady start"
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_analysis({**VALID_ANALYSIS, "summary": "This analysis can diagnose a learning disorder."})
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_analysis({**VALID_ANALYSIS, "suggested_next_steps": ["Only one step"]})


def test_word_set_validation():
    ok = ai_service.validate_word_set(
        {"theme": "Weather", "words": ["rain", "snow", "hail", "mist", "gale"], "distractors": ["cloud", "storm", "fog", "sleet", "sun"]},
        5,
        "easy",
    )
    assert ok["words"][0] == "rain"
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_word_set({"theme": "Weather", "words": ["rain", "snow"], "distractors": ["cloud", "storm", "fog", "sleet", "sun"]}, 5, "easy")
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_word_set({"theme": "Weather", "words": ["rain", "cloud", "hail", "mist", "gale"], "distractors": ["cloud", "storm", "fog", "sleet", "sun"]}, 5, "easy")
    with pytest.raises(ai_service.AIValidationError):
        ai_service.validate_word_set({"theme": "Weather", "words": ["rain", "snow2", "hail", "mist", "gale"], "distractors": ["cloud", "storm", "fog", "sleet", "sun"]}, 5, "easy")


# ------------------------------------------------------------- mocked AI feature routes
def test_ai_status_reports_fallback_without_key(client):
    body = client.get("/api/ai/status").json()
    assert body["configured"] is False
    assert body["mode"] == "fallback"
    assert body["provider"] == "gemini"


def test_quiz_generation_with_gemini_and_privacy(client, monkeypatch):
    user = create_user(client, name="Zelda Secretname", email="zelda.secret@example.com")
    captured: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["body"] = request.content.decode("utf-8")
        captured["url"] = str(request.url)
        return httpx.Response(200, json=gemini_envelope(VALID_QUIZ))

    patch_gemini(monkeypatch, handler)
    response = client.post(
        "/api/quiz/generate",
        json={"user_id": user["id"], "topic": "Study Strategies", "difficulty": "easy", "num_questions": 3},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "gemini"
    assert body["notice"] is None
    assert len(body["questions"]) == 3
    assert all(q["source"] == "gemini" for q in body["questions"])
    # Correct answers are never sent to the client before answering.
    assert "correct_index" not in json.dumps(body)
    assert "explanation" not in body["questions"][0]
    # Privacy: no name, email or local part leaves the backend.
    assert "Zelda" not in captured["body"]
    assert "zelda.secret" not in captured["body"]
    assert "example.com" not in captured["body"]
    assert "test-key" not in captured["url"]


def test_quiz_generation_falls_back_when_gemini_returns_junk(client, monkeypatch):
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=gemini_envelope({"questions": [{"question": "broken"}]}))

    patch_gemini(monkeypatch, handler)
    response = client.post(
        "/api/quiz/generate",
        json={"topic": "Memory & Learning", "difficulty": "medium", "num_questions": 4},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "fallback"
    assert "validation" in (body["notice"] or "").lower()
    assert len(body["questions"]) == 4
    assert all(q["source"] == "fallback" and q["topic"] == "Memory & Learning" for q in body["questions"])
    assert "correct_index" not in json.dumps(body)


def test_quiz_generation_falls_back_when_gemini_is_unreachable(client, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("timeout", request=request)

    patch_gemini(monkeypatch, handler)
    response = client.post(
        "/api/quiz/generate",
        json={"topic": "Mixed review (your weak areas)", "difficulty": "easy", "num_questions": 5},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "fallback"
    assert "unavailable" in (body["notice"] or "").lower()
    assert len(body["questions"]) == 5


def test_partial_gemini_quiz_is_padded_from_bank(client, monkeypatch):
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=gemini_envelope({"questions": VALID_QUIZ["questions"][:1]}))

    patch_gemini(monkeypatch, handler)
    response = client.post(
        "/api/quiz/generate",
        json={"topic": "Study Strategies", "difficulty": "medium", "num_questions": 4},
    )
    body = response.json()
    assert body["source"] == "gemini"
    assert len(body["questions"]) == 4
    assert "built-in bank" in (body["notice"] or "")


def test_custom_topic_fallback_uses_keyword_match_or_general_bank(client):
    response = client.post(
        "/api/quiz/generate",
        json={"topic": "How does sleep affect memory?", "difficulty": "easy", "num_questions": 3},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "fallback"
    assert len(body["questions"]) == 3  # bank had a sleep question + general fill


def test_mock_recommendations_study_plan_analysis_and_explanation(client, monkeypatch):
    user = create_user(client, "AI Tester")

    def handler(request: httpx.Request) -> httpx.Response:
        text = request.content.decode("utf-8")
        if "recommendations" in text and "learning recommendations" in text:
            payload = VALID_RECS
        elif "5-day study plan" in text:
            payload = VALID_PLAN
        elif "practice data and return supportive" in text:
            payload = VALID_ANALYSIS
        elif "answered the following multiple-choice question incorrectly" in text:
            payload = VALID_EXPLANATION
        elif "short-term memory exercise" in text:
            payload = {"theme": "Orchard", "words": ["apple", "pear", "plum", "peach", "cherry", "apricot", "quince"], "distractors": ["ladder", "basket", "pruner", "crate", "bucket", "gloves", "spade"]}
        else:  # pragma: no cover - defensive
            return httpx.Response(400, json={"error": "unexpected prompt"})
        return httpx.Response(200, json=gemini_envelope(payload))

    patch_gemini(monkeypatch, handler)

    recs = client.post("/api/ai/recommendations/generate", json={"user_id": user["id"]}).json()
    assert recs["source"] == "gemini"
    assert [r["title"] for r in recs["recommendations"]][0] == "Clear due reviews first"
    assert all(r["source"] == "gemini" for r in recs["recommendations"])
    listed = client.get("/api/ai/recommendations", params={"user_id": user["id"]}).json()
    assert listed["source"] == "gemini" and len(listed["recommendations"]) == 3

    plan = client.post("/api/ai/study-plan", json={"user_id": user["id"]}).json()
    assert plan["source"] == "gemini"
    assert len(plan["plan"]) == 3

    analysis = client.post("/api/ai/analyze", json={"user_id": user["id"]}).json()
    assert analysis["source"] == "gemini"
    assert analysis["headline"] == "A steady start"
    assert "not a measure of ability" in analysis["disclaimer"].lower() or analysis["disclaimer"]

    sets = client.get("/api/memory/word-sets", params={"user_id": user["id"], "difficulty": "medium", "count": 2}).json()
    assert sets["source"] == "gemini"
    assert sets["sets"][0]["source"] == "gemini"
    assert sets["sets"][0]["theme"] == "Orchard"
    assert len(sets["sets"]) == 2 and len(sets["sets"][0]["words"]) == 7


def test_bad_ai_outputs_trigger_rule_based_fallback(client, monkeypatch):
    user = create_user(client, "Fallback Tester")

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=gemini_envelope({"unexpected": "shape"}))

    patch_gemini(monkeypatch, handler)

    recs = client.post("/api/ai/recommendations/generate", json={"user_id": user["id"]}).json()
    assert recs["source"] == "rule_based"
    assert "validation" in (recs["notice"] or "").lower()
    assert len(recs["recommendations"]) >= 3
    assert all(r["source"] == "rule_based" for r in recs["recommendations"])

    plan = client.post("/api/ai/study-plan", json={"user_id": user["id"]}).json()
    assert plan["source"] == "rule_based" and len(plan["plan"]) == 5

    analysis = client.post("/api/ai/analyze", json={"user_id": user["id"]}).json()
    assert analysis["source"] == "rule_based"
    assert "not enough" in analysis["headline"].lower()

    sets = client.get("/api/memory/word-sets", params={"user_id": user["id"], "difficulty": "easy", "count": 2}).json()
    assert sets["source"] == "builtin"
    assert "unavailable" in (sets["notice"] or "").lower()
    assert len(sets["sets"]) == 2 and len(sets["sets"][0]["words"]) == 5


def test_wrong_answer_explanation_uses_gemini_and_is_persisted(client, monkeypatch, db_session):
    user = create_user(client, "Explain Tester")
    gen = client.post(
        "/api/quiz/generate",
        json={"user_id": user["id"], "topic": "Study Strategies", "difficulty": "easy", "num_questions": 3},
    ).json()
    question_id = gen["questions"][0]["id"]
    question = db_session.get(QuizQuestion, question_id)
    wrong = next(i for i in range(len(question.options)) if i != question.correct_index)

    def handler(request: httpx.Request) -> httpx.Response:
        assert "answered the following multiple-choice question incorrectly" in request.content.decode("utf-8")
        return httpx.Response(200, json=gemini_envelope(VALID_EXPLANATION))

    patch_gemini(monkeypatch, handler)
    answer = client.post(
        "/api/quiz/answer",
        json={
            "user_id": user["id"],
            "question_id": question_id,
            "selected_index": wrong,
            "response_time_ms": 4200,
            "quiz_session_id": gen["session_id"],
        },
    )
    assert answer.status_code == 200, answer.text
    body = answer.json()
    assert body["is_correct"] is False
    assert body["explanation"]["source"] == "gemini"
    assert body["explanation"]["misconception"] == VALID_EXPLANATION["misconception"]
    db_session.expire_all()
    result = db_session.get(QuizResult, body["result_id"])
    assert result is not None and result.explanation_source == "gemini" and result.ai_explanation


def test_explain_endpoint_falls_back_without_key(client, db_session):
    user = create_user(client, "Explain Fallback")
    gen = client.post(
        "/api/quiz/generate",
        json={"user_id": user["id"], "topic": "Spaced Repetition", "difficulty": "easy", "num_questions": 3},
    ).json()
    question = db_session.get(QuizQuestion, gen["questions"][0]["id"])
    wrong = next(i for i in range(4) if i != question.correct_index)
    response = client.post(
        "/api/ai/explain",
        json={"user_id": user["id"], "question_id": question.id, "selected_index": wrong, "response_time_ms": 5000},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "fallback"
    assert body["explanation"] == question.explanation
    assert question.options[question.correct_index] in body["tip"]

    # Correct answers return the built-in explanation instantly.
    correct = client.post(
        "/api/ai/explain",
        json={"user_id": user["id"], "question_id": question.id, "selected_index": question.correct_index},
    ).json()
    assert correct["source"] == "fallback"
    assert correct["tip"] is None
