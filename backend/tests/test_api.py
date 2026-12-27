"""End-to-end API tests using FastAPI's TestClient against a real SQLite DB."""

from __future__ import annotations

from datetime import timedelta

from app.models import QuizQuestion, RevisionSchedule, utcnow
from tests.conftest import create_user

# --------------------------------------------------------------------------- meta
def test_health_and_root(client):
    root = client.get("/")
    assert root.status_code == 200 and root.json()["docs"] == "/docs"
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["database"] == "ok"
    assert health["ai_mode"] == "fallback"
    assert health["demo_profile_present"] is True


def test_openapi_schema_is_served(client):
    spec = client.get("/openapi.json").json()
    assert "/api/dashboard" in spec["paths"]
    assert "/api/ai/recommendations/generate" in spec["paths"]
    assert "/api/revision/review" in spec["paths"]


# --------------------------------------------------------------------------- users
def test_users_crud_and_validation(client):
    users = client.get("/api/users").json()
    demo = next(u for u in users if u["email"] == "maya.demo@neurolearn.local")
    assert demo["is_demo"] is True and demo["name"] == "Maya Chen"

    # Validation failures
    assert client.post("/api/users", json={"name": "A"}).status_code == 422
    assert client.post("/api/users", json={"name": "Valid Name", "email": "not-an-email"}).status_code == 422
    assert client.post("/api/users", json={"name": "Valid Name", "daily_goal_minutes": 500}).status_code == 422
    created = create_user(client, "  Ada   Lovelace  ", email="ada@example.com", daily_goal_minutes=25, learning_goal="Learn algorithms")
    assert created["name"] == "Ada Lovelace"
    assert created["is_demo"] is False and created["daily_goal_minutes"] == 25
    uid = created["id"]

    # Duplicate email -> conflict (case-insensitive)
    conflict = client.post("/api/users", json={"name": "Copy Cat", "email": "ADA@example.com"})
    assert conflict.status_code == 409

    fetched = client.get(f"/api/users/{uid}").json()
    assert fetched["email"] == "ada@example.com"

    updated = client.patch(f"/api/users/{uid}", json={"learning_goal": "Master spaced repetition", "daily_goal_minutes": 30})
    assert updated.status_code == 200
    assert updated.json()["learning_goal"] == "Master spaced repetition"
    assert updated.json()["preferred_session_minutes"] == 10
    other = create_user(client, "Grace Hopper", email="grace@example.com")
    assert client.patch(f"/api/users/{uid}", json={"email": "grace@example.com"}).status_code == 409
    assert client.delete(f"/api/users/{other['id']}").status_code == 204
    assert client.patch("/api/users/999999", json={"name": "Nobody"}).status_code == 404

    # Demo reset is restricted to the built-in demo profile.
    assert client.post(f"/api/users/{uid}/reset-demo").status_code == 400
    # Demo profile cannot be deleted, normal profiles can.
    assert client.delete(f"/api/users/{demo['id']}").status_code == 400
    assert client.delete(f"/api/users/{uid}").status_code == 204
    assert client.get(f"/api/users/{uid}").status_code == 404


def test_clear_activity_removes_everything_for_profile(client):
    user = create_user(client, "Clear Me")
    uid = user["id"]
    client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "number_memory", "difficulty": "easy", "duration_ms": 60000,
        "details": {"rounds": [{"expected": "12345", "entered": "12345", "response_ms": 3000}]},
    })
    assert client.get("/api/dashboard", params={"user_id": uid}).json()["has_activity"] is True
    cleared = client.delete(f"/api/users/{uid}/activity")
    assert cleared.status_code == 200 and cleared.json()["is_demo"] is False
    dash = client.get("/api/dashboard", params={"user_id": uid}).json()
    assert dash["has_activity"] is False
    assert dash["stats"]["memory_index"] is None
    assert dash["stats"]["streak_days"] == 0
    assert dash["recent_assessments"] == []


def test_reset_demo_restores_demo_history(client):
    before = client.get("/api/dashboard", params={"user_id": 1}).json()
    assert before["has_activity"] is True and before["user"]["is_demo"] is True
    restored = client.post("/api/users/1/reset-demo")
    assert restored.status_code == 200
    after = client.get("/api/dashboard", params={"user_id": 1}).json()
    assert after["has_activity"] is True
    assert after["stats"]["streak_days"] >= 1
    assert len(after["recommendations"]) >= 3
    assert after["stats"]["memory_index"] == before["stats"]["memory_index"]  # deterministic seed


# --------------------------------------------------------------------------- memory
def test_word_sets_builtin_bank(client, new_user):
    uid = new_user["id"]
    for difficulty, word_count in (("easy", 5), ("medium", 7), ("hard", 9)):
        body = client.get("/api/memory/word-sets", params={"user_id": uid, "difficulty": difficulty, "count": 3}).json()
        assert body["source"] == "builtin"
        assert len(body["sets"]) == 3
        for item in body["sets"]:
            assert len(item["words"]) == word_count
            assert len(item["distractors"]) == word_count
            assert not (set(item["words"]) & set(item["distractors"]))
            assert item["theme"]
    assert client.get("/api/memory/word-sets", params={"difficulty": "extreme"}).status_code == 422
    assert client.get("/api/memory/word-sets", params={"user_id": 999999}).status_code == 404


def test_memory_assessment_scoring_and_history(client, new_user):
    uid = new_user["id"]

    number = client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "number_memory", "difficulty": "medium", "duration_ms": 90000,
        "details": {"rounds": [
            {"expected": "12345", "entered": "12345", "response_ms": 3000},
            {"expected": "6789", "entered": "6780", "response_ms": 5000},
        ]},
    })
    assert number.status_code == 201, number.text
    a = number.json()["assessment"]
    assert a["domain"] == "memory" and a["score"] == 88.9 and a["accuracy"] == 50.0
    assert a["raw_score"] == 5.0 and a["avg_response_ms"] == 4000.0
    assert number.json()["session"]["session_type"] == "memory"
    assert number.json()["session"]["items_completed"] == 2

    word = client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "word_memory", "difficulty": "easy", "duration_ms": 120000,
        "details": {"rounds": [{"studied": ["spoon", "kettle", "apron"], "selected": ["spoon", "apron", "whisk"], "response_ms": 8000}]},
    })
    assert word.status_code == 201
    assert word.json()["assessment"]["score"] == 33.3

    pattern = client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "pattern_memory", "difficulty": "easy", "duration_ms": 60000,
        "details": {"rounds": [{"target": [0, 5, 10], "selected": [0, 5, 11], "response_ms": 2500}]},
    })
    assert pattern.status_code == 201
    assert pattern.json()["assessment"]["score"] == 66.7

    history = client.get("/api/memory/history", params={"user_id": uid}).json()
    assert len(history["assessments"]) == 3
    assert history["assessments"][0]["assessment_type"] == "pattern_memory"  # newest first
    types = {row["assessment_type"]: row for row in history["by_type"]}
    assert types["number_memory"]["best_score"] == 88.9
    assert types["word_memory"]["attempts"] == 1

    # Invalid payloads never reach the database.
    bad = client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "number_memory", "difficulty": "easy", "duration_ms": 1000, "details": {"rounds": []},
    })
    assert bad.status_code == 422
    bad2 = client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "number_memory", "difficulty": "easy", "duration_ms": -5, "details": {},
    })
    assert bad2.status_code == 422
    assert client.post("/api/memory/assessments", json={
        "user_id": 999999, "assessment_type": "number_memory", "difficulty": "easy", "duration_ms": 1000, "details": {},
    }).status_code == 404


# --------------------------------------------------------------------------- attention
def test_attention_assessment_scoring_and_history(client, new_user):
    uid = new_user["id"]
    rt = client.post("/api/attention/assessments", json={
        "user_id": uid, "assessment_type": "reaction_time", "duration_ms": 30000,
        "details": {"trials": [{"rt_ms": 300, "false_start": False} for _ in range(5)]},
    })
    assert rt.status_code == 201, rt.text
    assert rt.json()["assessment"]["score"] == 81.4
    assert rt.json()["assessment"]["domain"] == "attention"

    focus = client.post("/api/attention/assessments", json={
        "user_id": uid, "assessment_type": "focus_challenge", "duration_ms": 50000,
        "details": {"trials": [
            {"stimulus": "go", "responded": True, "rt_ms": 350},
            {"stimulus": "go", "responded": True, "rt_ms": 400},
            {"stimulus": "nogo", "responded": False, "rt_ms": None},
            {"stimulus": "nogo", "responded": False, "rt_ms": None},
        ]},
    })
    assert focus.status_code == 201
    assert focus.json()["assessment"]["accuracy"] == 100.0

    visual = client.post("/api/attention/assessments", json={
        "user_id": uid, "assessment_type": "visual_attention", "duration_ms": 40000,
        "details": {"trials": [{"correct": True, "rt_ms": 1500, "distractors": 8} for _ in range(4)]},
    })
    assert visual.status_code == 201
    assert visual.json()["assessment"]["score"] == 92.7  # 100 * (0.7 + 0.3 * (2500/3300))

    history = client.get("/api/attention/history", params={"user_id": uid}).json()
    assert len(history["assessments"]) == 3
    assert {row["assessment_type"] for row in history["by_type"]} == {"reaction_time", "focus_challenge", "visual_attention"}

    invalid = client.post("/api/attention/assessments", json={
        "user_id": uid, "assessment_type": "reaction_time", "duration_ms": 1000, "details": {"trials": []},
    })
    assert invalid.status_code == 422
    invalid_type = client.post("/api/attention/assessments", json={
        "user_id": uid, "assessment_type": "number_memory", "duration_ms": 1000, "details": {"trials": []},
    })
    assert invalid_type.status_code == 422


# --------------------------------------------------------------------------- quiz + revision
def _correct_index(db_session, question_id: int) -> int:
    db_session.expire_all()
    question = db_session.get(QuizQuestion, question_id)
    assert question is not None
    return question.correct_index


def test_topics_endpoint(client):
    body = client.get("/api/quiz/topics").json()
    assert len(body["topics"]) == 5
    assert body["mixed_topic"].startswith("Mixed review")


def test_quiz_fallback_answer_and_sm2_progression(client, new_user, db_session):
    uid = new_user["id"]
    gen = client.post("/api/quiz/generate", json={
        "user_id": uid, "topic": "Study Strategies", "difficulty": "easy", "num_questions": 3,
    })
    assert gen.status_code == 200, gen.text
    data = gen.json()
    assert data["source"] == "fallback"
    assert "not configured" in data["notice"].lower()
    assert len(data["questions"]) == 3
    assert all(q["topic"] == "Study Strategies" for q in data["questions"])
    qid = data["questions"][0]["id"]
    correct = _correct_index(db_session, qid)
    wrong = (correct + 1) % 4

    # 1) wrong answer -> lapse, 1 day, ease 2.3
    r1 = client.post("/api/quiz/answer", json={
        "user_id": uid, "question_id": qid, "selected_index": wrong, "response_time_ms": 5000, "quiz_session_id": data["session_id"],
    }).json()
    assert r1["is_correct"] is False and r1["correct_index"] == correct
    assert r1["explanation"]["source"] == "fallback" and r1["explanation"]["explanation"]
    assert r1["revision"]["repetitions"] == 0 and r1["revision"]["lapses"] == 1
    assert r1["revision"]["interval_days"] == 1.0 and r1["revision"]["ease_factor"] == 2.3
    assert r1["revision"]["next_review_label"] == "tomorrow"

    # 2) correct quickly -> quality 5, reps 1, 1 day, ease 2.4
    r2 = client.post("/api/quiz/answer", json={
        "user_id": uid, "question_id": qid, "selected_index": correct, "response_time_ms": 3000, "quiz_session_id": data["session_id"],
    }).json()
    assert r2["is_correct"] is True
    assert r2["explanation"]["tip"] is None  # correct answers use the built-in explanation
    assert r2["revision"]["repetitions"] == 1 and r2["revision"]["interval_days"] == 1.0
    assert r2["revision"]["ease_factor"] == 2.4 and r2["revision"]["lapses"] == 1

    # 3) correct slowly -> quality 4, reps 2, 3 days, ease unchanged
    r3 = client.post("/api/quiz/answer", json={
        "user_id": uid, "question_id": qid, "selected_index": correct, "response_time_ms": 12000, "quiz_session_id": data["session_id"],
    }).json()
    assert r3["revision"]["repetitions"] == 2 and r3["revision"]["interval_days"] == 3.0
    assert r3["revision"]["ease_factor"] == 2.4

    # 4) correct quickly -> reps 3, 3 * 2.5 = 8 days (round(3*2.5)=8)
    r4 = client.post("/api/quiz/answer", json={
        "user_id": uid, "question_id": qid, "selected_index": correct, "response_time_ms": 2500, "quiz_session_id": data["session_id"],
    }).json()
    assert r4["revision"]["repetitions"] == 3 and r4["revision"]["interval_days"] == 8.0
    assert r4["revision"]["ease_factor"] == 2.5

    # 5) wrong again -> interval collapses back to 1 day and ease drops
    r5 = client.post("/api/quiz/answer", json={
        "user_id": uid, "question_id": qid, "selected_index": wrong, "response_time_ms": 20000, "quiz_session_id": data["session_id"],
    }).json()
    assert r5["is_correct"] is False
    assert r5["revision"]["repetitions"] == 0 and r5["revision"]["interval_days"] == 1.0
    assert r5["revision"]["lapses"] == 2 and r5["revision"]["ease_factor"] == 2.3
    assert r5["revision"]["last_quality"] == 1

    # Out-of-range selection, unknown question and inactive handling
    assert client.post("/api/quiz/answer", json={"user_id": uid, "question_id": qid, "selected_index": 9}).status_code == 422
    assert client.post("/api/quiz/answer", json={"user_id": uid, "question_id": 999999, "selected_index": 0}).status_code == 404
    assert client.post("/api/quiz/answer", json={"user_id": uid, "question_id": qid, "selected_index": -1}).status_code == 422

    history = client.get("/api/quiz/history", params={"user_id": uid}).json()
    assert len(history) == 5
    assert history[0]["is_correct"] is False  # newest first
    assert history[0]["question_id"] == qid
    assert all("question" in row and "topic" in row for row in history)


def test_revision_summary_due_queue_and_review_flow(client, new_user, db_session):
    uid = new_user["id"]
    gen = client.post("/api/quiz/generate", json={"user_id": uid, "topic": "Spaced Repetition", "difficulty": "medium", "num_questions": 3}).json()
    qids = [q["id"] for q in gen["questions"]]
    for qid in qids:
        correct = _correct_index(db_session, qid)
        client.post("/api/quiz/answer", json={"user_id": uid, "question_id": qid, "selected_index": (correct + 1) % 4, "response_time_ms": 6000})

    summary = client.get("/api/revision/summary", params={"user_id": uid}).json()
    assert summary["tracked"] == 3 and summary["due_now"] == 0
    assert summary["upcoming_7d"] == 3 and summary["due_next_24h"] == 3
    assert len(summary["forecast"]) == 7 and summary["forecast"][1]["count"] == 3
    assert len(summary["reviews_7d"]) == 7
    assert sum(b["value"] for b in summary["mastery"]) == 3
    assert summary["next_due_at"] is not None

    due = client.get("/api/revision/due", params={"user_id": uid}).json()
    assert due["items"] == [] and due["due_now"] == 0
    upcoming = client.get("/api/revision/due", params={"user_id": uid, "include_upcoming": "true"}).json()
    assert len(upcoming["items"]) == 3

    # Simulate the clock passing for one item.
    db_session.expire_all()
    state = db_session.query(RevisionSchedule).filter_by(user_id=uid, question_id=qids[0]).one()
    state.due_at = utcnow() - timedelta(hours=2)
    db_session.commit()

    due = client.get("/api/revision/due", params={"user_id": uid}).json()
    assert due["due_now"] == 1 and len(due["items"]) == 1
    item = due["items"][0]
    assert item["question_id"] == qids[0] and len(item["options"]) == 4
    assert "correct_index" not in item

    correct = _correct_index(db_session, qids[0])
    review = client.post("/api/revision/review", json={
        "user_id": uid, "question_id": qids[0], "selected_index": correct, "response_time_ms": 3000,
    })
    assert review.status_code == 200, review.text
    body = review.json()
    assert body["is_correct"] is True
    assert body["remaining_due"] == 0
    assert body["revision"]["repetitions"] == 1 and body["revision"]["interval_days"] == 1.0
    assert body["revision"]["ease_factor"] == 2.4  # 2.3 after the lapse, +0.1 for quality 5

    assert client.get("/api/revision/due", params={"user_id": uid}).json()["due_now"] == 0
    summary = client.get("/api/revision/summary", params={"user_id": uid}).json()
    assert summary["reviews_7d"][-1]["reviews"] == 1 and summary["reviews_7d"][-1]["accuracy"] == 100.0
    assert summary["tracked"] == 3

    # Reviewing a question that is not in the revision schedule is rejected.
    other_gen = client.post("/api/quiz/generate", json={"user_id": uid, "topic": "Study Strategies", "difficulty": "easy", "num_questions": 3}).json()
    untracked_id = other_gen["questions"][0]["id"]
    assert untracked_id not in qids
    untracked = client.post("/api/revision/review", json={"user_id": uid, "question_id": untracked_id, "selected_index": 0})
    assert untracked.status_code == 404


def test_session_recording_and_dashboard_after_activity(client, new_user):
    uid = new_user["id"]
    empty = client.get("/api/dashboard", params={"user_id": uid}).json()
    assert empty["has_activity"] is False
    assert empty["stats"]["memory_index"] is None and empty["stats"]["attention_index"] is None
    assert empty["stats"]["streak_days"] == 0 and empty["progress"]["due_revisions"] == 0
    assert empty["recommendations"] == [] and empty["recent_assessments"] == []

    session = client.post("/api/sessions", json={
        "user_id": uid, "session_type": "quiz", "activity": "quiz", "duration_seconds": 120, "items_completed": 4, "score": 75,
    })
    assert session.status_code == 201, session.text
    assert session.json()["duration_seconds"] == 120

    memory = client.post("/api/memory/assessments", json={
        "user_id": uid, "assessment_type": "number_memory", "difficulty": "easy", "duration_ms": 60000,
        "details": {"rounds": [{"expected": "12345", "entered": "12345", "response_ms": 3000}]},
    }).json()

    dash = client.get("/api/dashboard", params={"user_id": uid}).json()
    assert dash["has_activity"] is True
    assert dash["stats"]["memory_index"] == 100.0
    assert dash["stats"]["attention_index"] is None
    assert dash["stats"]["streak_days"] == 1
    assert dash["stats"]["today_minutes"] == 3.0  # 120s + 60s
    assert dash["stats"]["today_sessions"] == 2
    assert dash["stats"]["today_goal_pct"] == 20  # 3 of 15 minutes
    assert len(dash["activity"]) == 14 and dash["activity"][-1]["sessions"] == 2
    assert dash["recent_assessments"][0]["id"] == memory["assessment"]["id"]
    assert len(dash["upcoming_revisions"]) == 0

    dash_bad_user = client.get("/api/dashboard", params={"user_id": 999999})
    assert dash_bad_user.status_code == 404
    assert client.post("/api/sessions", json={"user_id": uid, "session_type": "invalid", "activity": "x"}).status_code == 422


# --------------------------------------------------------------------------- analytics + AI fallback
def test_demo_dashboard_and_analytics_use_stored_records(client):
    dash = client.get("/api/dashboard", params={"user_id": 1}).json()
    assert dash["user"]["is_demo"] is True
    assert dash["has_activity"] is True
    stats = dash["stats"]
    assert stats["memory_index"] is not None and stats["attention_index"] is not None
    assert stats["streak_days"] >= 1 and stats["total_sessions_14d"] > 0
    assert stats["longest_streak"] >= stats["streak_days"]
    assert len(dash["activity"]) == 14
    assert sum(day["sessions"] for day in dash["activity"]) == stats["total_sessions_14d"]
    assert len(dash["recent_assessments"]) > 0
    assert all(a["is_demo"] for a in dash["recent_assessments"])
    assert len(dash["recommendations"]) >= 3
    assert dash["recommendations_source"] == "rule_based"
    assert dash["progress"]["questions_practiced"] > 0
    assert dash["progress"]["due_revisions"] >= 0
    assert dash["progress"]["quizzes_taken"] > 0

    analytics = client.get("/api/analytics/overview", params={"user_id": 1, "days": 30}).json()
    assert analytics["has_activity"] is True
    assert len(analytics["activity"]) == 30
    assert len(analytics["memory_trend"]) > 0 and len(analytics["attention_trend"]) > 0
    assert len(analytics["quiz_trend"]) > 0 and len(analytics["quiz_by_topic"]) >= 4
    assert len(analytics["revision_forecast"]) == 7
    assert len(analytics["revision_mastery"]) == 3
    assert sum(b["value"] for b in analytics["revision_mastery"]) == analytics["summary"]["tracked_questions"]
    mem = {row["type"]: row for row in analytics["memory_by_type"]}
    assert set(mem) == {"number_memory", "word_memory", "pattern_memory"}
    assert all(row["attempts"] > 0 for row in mem.values())
    att = {row["type"]: row for row in analytics["attention_by_type"]}
    assert set(att) == {"reaction_time", "focus_challenge", "visual_attention"}
    assert all(row["attempts"] > 0 for row in att.values())
    assert analytics["summary"]["memory_index"] == dash["stats"]["memory_index"]
    assert analytics["summary"]["due_now"] == dash["progress"]["due_revisions"]
    assert client.get("/api/analytics/overview", params={"days": 3}).status_code == 422


def test_analytics_empty_state_for_new_user(client, new_user):
    body = client.get("/api/analytics/overview", params={"user_id": new_user["id"]}).json()
    assert body["has_activity"] is False
    assert body["memory_trend"] == [] and body["quiz_trend"] == [] and body["quiz_by_topic"] == []
    assert len(body["activity"]) == 30 and all(day["sessions"] == 0 for day in body["activity"])
    assert body["summary"]["memory_index"] is None


def test_rule_based_recommendations_plan_and_analysis_without_gemini(client):
    user = create_user(client, "Rules Only", daily_goal_minutes=20, preferred_session_minutes=10)
    uid = user["id"]

    # Empty profile: onboarding suggestions plus clearly-labelled general advice.
    recs = client.post("/api/ai/recommendations/generate", json={"user_id": uid}).json()
    assert recs["source"] == "rule_based"
    assert len(recs["recommendations"]) >= 3
    assert all(r["source"] == "rule_based" for r in recs["recommendations"])
    titles = " ".join(r["title"].lower() for r in recs["recommendations"])
    assert "memory" in titles or "quiz" in titles or "baseline" in titles
    listed = client.get("/api/ai/recommendations", params={"user_id": uid}).json()
    assert len(listed["recommendations"]) == len(recs["recommendations"])

    analysis = client.post("/api/ai/analyze", json={"user_id": uid}).json()
    assert analysis["source"] == "rule_based"
    assert "not enough" in analysis["headline"].lower()
    assert analysis["suggested_next_steps"] and analysis["disclaimer"]

    plan = client.post("/api/ai/study-plan", json={"user_id": uid}).json()
    assert plan["source"] == "rule_based" and len(plan["plan"]) == 5
    assert all(item["minutes"] <= 20 and item["day"].startswith("Day") for item in plan["plan"])
    assert all(item["focus"] and item["activity"] and item["reason"] for item in plan["plan"])


def test_recommendations_reflect_actual_activity(client, new_user, db_session):
    uid = new_user["id"]
    gen = client.post("/api/quiz/generate", json={"user_id": uid, "topic": "Neuroscience Basics", "difficulty": "easy", "num_questions": 3}).json()
    for q in gen["questions"]:
        correct = _correct_index(db_session, q["id"])
        client.post("/api/quiz/answer", json={"user_id": uid, "question_id": q["id"], "selected_index": (correct + 1) % 4, "response_time_ms": 4000})

    recs = client.post("/api/ai/recommendations/generate", json={"user_id": uid}).json()
    titles = " ".join(r["title"] for r in recs["recommendations"])
    assert "Neuroscience Basics" in titles  # derived from real quiz mistakes
    assert any(r["rationale"] and "Neuroscience Basics" in r["rationale"] for r in recs["recommendations"])
    first = recs["recommendations"][0]
    assert first["priority"] == 1

    analysis = client.post("/api/ai/analyze", json={"user_id": uid}).json()
    assert analysis["source"] == "rule_based"
    joined = " ".join(analysis["growth_areas"] + analysis["suggested_next_steps"] + [analysis["summary"]])
    assert "Neuroscience Basics" in joined
    assert "not a measurement of ability" in analysis["summary"].lower() or "not a clinical" in analysis["disclaimer"].lower()
