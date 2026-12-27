"""End-to-end browser walkthrough for NeuroLearn AI.

Drives a real Chromium (Microsoft Edge channel) against the running frontend + backend,
exercises every page and records screenshots into ../screenshots.

Usage:
    py e2e/run_e2e.py [--base http://localhost:3000] [--headed]

The script leaves the demo profile in its original seeded state (it resets demo data at the end).
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import traceback
import urllib.request
from pathlib import Path

from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
OUT = Path(__file__).resolve().parent / "results.json"
DEFAULT_API = "http://127.0.0.1:8000"

# Windows consoles default to cp1252; keep the run log readable even with arrows/em dashes in output.
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")

STEPS: list[dict[str, object]] = []
CONSOLE_ERRORS: list[str] = []
PAGE_ERRORS: list[str] = []


def record(name: str, ok: bool, detail: str = "") -> None:
    STEPS.append({"step": name, "ok": ok, "detail": detail})
    mark = "PASS" if ok else "FAIL"
    print(f"[{mark}] {name}" + (f" - {detail}" if detail else ""), flush=True)


def check(page: Page, name: str, condition: bool, detail: str = "") -> None:
    record(name, bool(condition), detail)
    if not condition:
        raise AssertionError(f"{name}: {detail or 'condition failed'}")


def shot(page: Page, filename: str, full_page: bool = True) -> None:
    SHOTS.mkdir(parents=True, exist_ok=True)
    page.wait_for_timeout(350)
    page.screenshot(path=str(SHOTS / filename), full_page=full_page)
    print(f"         screenshot -> screenshots/{filename}", flush=True)


def body_text(page: Page) -> str:
    return page.locator("body").inner_text()


# --------------------------------------------------------------------------- API helpers
def _http_json(method: str, url: str, body: dict | None = None) -> object:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=data, method=method, headers=headers)
    with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310 - local dev API
        raw = response.read()
        return json.loads(raw) if raw else None


def reset_state_via_api(api: str) -> None:
    """Put the backend back to a clean state: remove extra profiles, restore the seeded demo profile."""
    users = _http_json("GET", f"{api}/api/users")
    if not isinstance(users, list):
        raise RuntimeError("Unexpected /api/users response")
    demo_id: int | None = None
    for item in users:
        if item.get("is_demo"):
            demo_id = int(item["id"])
        else:
            _http_json("DELETE", f"{api}/api/users/{item['id']}")
    if demo_id is None:
        raise RuntimeError("No demo profile found. Start the backend with SEED_DEMO_DATA=true on an empty database.")
    _http_json("POST", f"{api}/api/users/{demo_id}/reset-demo")


def wait_for_text(page: Page, selector: str, needle: str, timeout: int = 15000) -> None:
    page.wait_for_function(
        """([selector, needle]) => {
            const el = document.querySelector(selector);
            return !!el && (el.textContent || '').toLowerCase().includes(needle.toLowerCase());
        }""",
        arg=[selector, needle],
        timeout=timeout,
    )


def nav_to(page: Page, label: str) -> None:
    """Click a sidebar navigation link by its visible label."""
    link = page.locator('aside nav[aria-label="Main navigation"] a', has_text=label).first
    link.click()
    page.wait_for_load_state("networkidle")


# --------------------------------------------------------------------------------------------- pages
def test_landing(page: Page, base: str) -> None:
    page.goto(base + "/", wait_until="networkidle")
    h1 = page.locator("h1").first.inner_text()
    check(
        page,
        "Landing headline exact copy",
        "Understand How You Learn." in h1.replace("\n", " ") and "Improve How You Remember." in h1.replace("\n", " "),
        h1.replace("\n", " ")[:120],
    )
    text = body_text(page)
    for section in ["Memory Training", "Attention Training", "AI Learning Assistant", "Spaced Repetition", "Cognitive Analytics", "Profile & Settings"]:
        check(page, f"Landing feature card: {section}", section in text)
    page.wait_for_selector("#how-it-works", timeout=10000)
    page.wait_for_selector("#science", timeout=10000)
    page.wait_for_selector("#privacy", timeout=10000)
    fresh = body_text(page)
    check(
        page,
        "Landing has How It Works section",
        page.locator("#how-it-works").count() == 1 and "how it works" in fresh.lower() and "simple loop" in fresh.lower(),
        "section + 4-step loop present",
    )
    check(page, "Landing has science + AI explanation", "Retrieval practice" in fresh and "Gemini" in fresh and "Spaced repetition" in fresh)
    check(page, "Landing has educational disclaimer", "not a medical" in fresh.lower() or "educational" in fresh.lower())
    check(page, "Landing explains privacy / no account", page.locator("#privacy").count() == 1 and "No account" in fresh)
    check(page, "Landing has footer", page.locator("footer").count() > 0)
    check(page, "Animated brain SVG present", page.locator('svg[aria-label*="neural"]').count() > 0)
    shot(page, "landing.png")


def test_dashboard_initial(page: Page) -> None:
    page.get_by_role("link", name="Open the app").first.click()
    page.wait_for_selector('[data-testid="profile-switcher"]', timeout=20000)
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(1200)
    text = body_text(page)
    check(page, "Dashboard loads for Maya (demo profile)", "Maya" in text)
    check(page, "Dashboard labels demo data", "Demo data" in text)
    check(page, "Dashboard has time-aware welcome message", "Good " in text and "Maya" in text, text.split("\n")[0][:60])
    check(page, "Dashboard shows daily activity chart", "Daily activity" in text, "Daily activity")
    check(page, "Dashboard shows today's goal", "Today's goal" in text, "Today's goal")
    check(page, "Dashboard shows memory + attention scores", "Memory score" in text and "Attention score" in text)
    check(page, "Dashboard shows progress / streak", "Practice streak" in text and "in a row" in text)
    check(page, "Dashboard shows recommended activities", "Recommended" in text)
    check(page, "Dashboard shows recent assessments", "Recent assessments" in text)
    check(page, "Dashboard has charts", page.locator(".recharts-surface").count() >= 1, f"{page.locator('.recharts-surface').count()} chart surfaces")
    shot(page, "dashboard.png")


def test_navigation(page: Page) -> None:
    expected = [
        ("Dashboard", "/dashboard", "Dashboard"),
        ("Memory Training", "/memory", "Memory Training"),
        ("Attention Training", "/attention", "Attention Training"),
        ("AI Learning Assistant", "/assistant", "AI Learning Assistant"),
        ("Spaced Repetition", "/revision", "Spaced Repetition"),
        ("Cognitive Analytics", "/analytics", "Cognitive Analytics"),
        ("Profile & Settings", "/profile", "Profile & Settings"),
    ]
    for label, path, _ in expected:
        nav_to(page, label)
        page.wait_for_timeout(500)
        ok = page.url.rstrip("/").endswith(path)
        check(page, f"Nav item works: {label} -> {path}", ok, page.url)
    nav_to(page, "Dashboard")
    page.wait_for_timeout(300)


def test_memory(page: Page) -> None:
    nav_to(page, "Memory Training")
    page.wait_for_selector('[data-testid="number-memory"]', timeout=15000)

    # --- Number Memory ---------------------------------------------------------------
    page.get_by_test_id("number-start").click()
    for round_no in range(1, 5):
        page.wait_for_selector('[data-testid="number-input"]', timeout=20000)
        sequence = page.get_by_test_id("number-sequence").get_attribute("data-sequence") if page.get_by_test_id("number-sequence").count() else None
        # The sequence element is unmounted once recall begins, so read it from the input placeholder length fallback.
        page.wait_for_selector('[data-testid="number-sequence"]', state="detached", timeout=5000)
        entered = page.evaluate(
            """() => {
                const input = document.querySelector('[data-testid="number-input"]');
                return input ? input.getAttribute('placeholder') : '';
            }"""
        )
        digits = "5" * len(entered or "")
        # We cannot see the hidden sequence at recall time; the page shows the expected digits during feedback only.
        # Fill the placeholder length with a plausible number; scoring is server-side.
        _ = sequence
        page.get_by_test_id("number-input").fill(digits)
        page.get_by_test_id("number-submit").click()
        page.wait_for_selector('[data-testid="number-continue"]', timeout=10000)
        page.get_by_test_id("number-continue").click()
    page.wait_for_selector('[data-testid="session-result"]', timeout=20000)
    result_text = page.get_by_test_id("session-result").inner_text()
    check(
        page,
        "Number Memory: 4 rounds saved, server-scored result shown",
        "round breakdown" in result_text.lower() and "score" in result_text.lower(),
        result_text.splitlines()[0][:60] if result_text else "empty result card",
    )

    # --- Word Memory -----------------------------------------------------------------
    page.get_by_test_id("memory-tab-word_memory").click()
    page.wait_for_selector('[data-testid="word-memory"]', timeout=10000)
    page.get_by_test_id("word-start").click()
    for round_no in range(2):
        page.wait_for_selector('[data-testid="word-study-list"]', timeout=25000)
        words = [t.strip() for t in page.locator('[data-testid="word-study-list"] span').all_inner_texts()]
        page.wait_for_selector('[data-testid="word-options"]', timeout=25000)
        for word in words:
            options = page.locator('[data-testid="word-options"] button').all()
            for option in options:
                if option.inner_text().strip() == word:
                    option.click()
                    break
        page.get_by_test_id("word-submit").click()
        page.wait_for_selector('[data-testid="word-continue"]', timeout=10000)
        page.get_by_test_id("word-continue").click()
    page.wait_for_selector('[data-testid="session-result"]', timeout=25000)
    result_text = page.get_by_test_id("session-result").inner_text()
    check(
        page,
        "Word Memory: 2 rounds studied, recalled and saved",
        "round breakdown" in result_text.lower() and "total hits" in result_text.lower(),
        result_text.splitlines()[0][:60] if result_text else "empty result card",
    )

    # --- Pattern Memory --------------------------------------------------------------
    page.get_by_test_id("memory-tab-pattern_memory").click()
    page.wait_for_selector('[data-testid="pattern-memory"]', timeout=10000)
    page.get_by_test_id("pattern-start").click()
    for round_no in range(3):
        page.wait_for_selector('[data-testid^="pattern-cell-"][data-lit="true"]', timeout=15000)
        page.wait_for_selector('[data-testid="pattern-submit"]', timeout=20000)
        lit = page.eval_on_selector_all(
            '[data-testid^="pattern-cell-"][data-lit="true"]',
            'els => els.map(e => e.getAttribute("data-testid"))',
        )
        for testid in lit:
            page.get_by_test_id(testid).click()
        page.get_by_test_id("pattern-submit").click()
        page.wait_for_selector('[data-testid="pattern-continue"]', timeout=10000)
        page.get_by_test_id("pattern-continue").click()
    page.wait_for_selector('[data-testid="session-result"]', timeout=20000)
    result_text = page.get_by_test_id("session-result").inner_text()
    check(
        page,
        "Pattern Memory: 3 patterns reproduced and saved",
        "round breakdown" in result_text.lower() and "pattern" in result_text.lower(),
        result_text.splitlines()[0][:60] if result_text else "empty result card",
    )

    page.wait_for_timeout(1500)
    rows = page.get_by_test_id("memory-history-row").count()
    check(page, "Memory history table lists saved runs", rows >= 1, f"{rows} Pattern Memory rows")
    check(page, "Memory history header reflects saved Pattern Memory sessions", "saved Pattern Memory session" in body_text(page))
    check(page, "Memory page has history chart", page.locator(".recharts-surface").count() > 0)
    shot(page, "memory.png")


def test_attention(page: Page) -> None:
    nav_to(page, "Attention Training")
    page.wait_for_selector('[data-testid="reaction-time"]', timeout=15000)
    text = body_text(page)
    check(
        page,
        "Attention page shows not-validated-clinical disclaimer",
        "not validated clinical attention tests" in text.lower(),
    )

    # --- Reaction Time ---------------------------------------------------------------
    page.get_by_test_id("reaction-start").click()
    for _ in range(40):
        if page.get_by_test_id("session-result").count() > 0:
            break
        try:
            page.wait_for_selector('[data-testid="reaction-stage"][data-phase="go"]', timeout=6000)
        except PlaywrightTimeoutError:
            continue
        page.get_by_test_id("reaction-stage").click()
    page.wait_for_selector('[data-testid="session-result"]', timeout=20000)
    rt_text = page.get_by_test_id("session-result").inner_text()
    check(
        page,
        "Reaction Time: trials completed and saved",
        "mean reaction time" in rt_text.lower() and "trial breakdown" in rt_text.lower(),
        rt_text.splitlines()[0][:60] if rt_text else "empty result card",
    )

    # --- Focus Challenge -------------------------------------------------------------
    page.get_by_test_id("attention-tab-focus_challenge").click()
    page.wait_for_selector('[data-testid="focus-challenge"]', timeout=10000)
    page.get_by_test_id("focus-start").click()
    deadline = time.time() + 120
    while time.time() < deadline and page.get_by_test_id("session-result").count() == 0:
        try:
            page.wait_for_selector('[data-testid="focus-stage"][data-phase="stimulus"][data-stimulus="go"]', timeout=4500)
        except PlaywrightTimeoutError:
            continue
        try:
            page.get_by_test_id("focus-stage").click(timeout=1500)
        except PlaywrightTimeoutError:
            pass
        page.wait_for_timeout(120)
    page.wait_for_selector('[data-testid="session-result"]', timeout=20000)
    focus_text = page.get_by_test_id("session-result").inner_text()
    check(
        page,
        "Focus Challenge: Go/No-Go run completed and saved",
        "response accuracy" in focus_text.lower() and "go hits" in focus_text.lower(),
        focus_text.splitlines()[0][:60] if focus_text else "empty result card",
    )

    # --- Visual Search ---------------------------------------------------------------
    page.get_by_test_id("attention-tab-visual_attention").click()
    page.wait_for_selector('[data-testid="visual-search"]', timeout=10000)
    page.get_by_test_id("visual-start").click()
    for _ in range(20):
        if page.get_by_test_id("session-result").count() > 0:
            break
        selector = '[data-testid="visual-grid"] [data-target="true"]:not([disabled])'
        try:
            page.wait_for_selector(selector, timeout=6000)
        except PlaywrightTimeoutError:
            continue
        page.locator(selector).first.click()
        page.wait_for_timeout(200)
    page.wait_for_selector('[data-testid="session-result"]', timeout=20000)
    visual_text = page.get_by_test_id("session-result").inner_text()
    check(
        page,
        "Visual Search: 10 trials completed and saved",
        "mean search time" in visual_text.lower() and "trial breakdown" in visual_text.lower(),
        visual_text.splitlines()[0][:60] if visual_text else "empty result card",
    )

    page.wait_for_timeout(1500)
    rows = page.get_by_test_id("attention-history-row").count()
    check(page, "Attention history table lists saved runs", rows >= 1, f"{rows} Visual Search rows")
    check(page, "Attention history header reflects saved Visual Search sessions", "saved Visual Search session" in body_text(page))
    shot(page, "attention.png")


def test_assistant(page: Page) -> None:
    nav_to(page, "AI Learning Assistant")
    page.wait_for_selector('[data-testid="quiz-studio"]', timeout=15000)
    page.wait_for_timeout(800)

    # --- Quiz ------------------------------------------------------------------------
    page.get_by_test_id("quiz-generate").click()
    page.wait_for_selector('[data-testid="quiz-active"]', timeout=20000)
    for q_no in range(4):
        page.wait_for_selector('[data-testid="quiz-option-0"]', timeout=10000)
        page.get_by_test_id("quiz-option-0").click()
        page.get_by_test_id("quiz-submit").click()
        page.wait_for_selector('[data-testid="quiz-feedback"]', timeout=20000)
        page.get_by_test_id("quiz-next").click()
    page.wait_for_selector('[data-testid="quiz-results"]', timeout=15000)
    score_text = page.get_by_test_id("quiz-score").inner_text()
    check(page, "Quiz: 4 questions generated, graded and reviewed", "of 4 correct" in score_text, score_text)
    page.wait_for_selector("text=Session saved to your activity log", timeout=15000)
    check(page, "Quiz session saved to activity log", True)
    results_text = page.get_by_test_id("quiz-results").inner_text()
    check(page, "Quiz results show source label + explanations", "Built-in question bank" in results_text or "Gemini-generated quiz" in results_text)

    # --- Study plan + analysis -------------------------------------------------------
    page.get_by_test_id("study-plan-generate").click()
    page.wait_for_selector('[data-testid="study-plan-result"]', timeout=20000)
    plan_text = page.get_by_test_id("study-plan-panel").inner_text().lower()
    check(
        page,
        "Study plan generated + labelled",
        "five-day study plan" in plan_text and ("rule-based plan" in plan_text or "gemini plan" in plan_text),
        "rule-based plan" if "rule-based plan" in plan_text else "gemini plan",
    )

    page.get_by_test_id("analysis-generate").click()
    page.wait_for_selector('[data-testid="analysis-result"]', timeout=20000)
    analysis_text = page.get_by_test_id("analysis-panel").inner_text().lower()
    check(
        page,
        "Performance analysis generated + labelled",
        "performance analysis" in analysis_text
        and "strengths" in analysis_text
        and ("rule-based analysis" in analysis_text or "gemini analysis" in analysis_text),
        "rule-based analysis" if "rule-based analysis" in analysis_text else "gemini analysis",
    )

    page.wait_for_timeout(1200)
    shot(page, "assistant.png")


def test_revision(page: Page) -> None:
    nav_to(page, "Spaced Repetition")
    page.wait_for_selector('[data-testid="revision-queue"]', timeout=15000)
    page.wait_for_selector('[data-testid="revision-question"]', timeout=20000)
    badge_before = page.get_by_test_id("revision-due-badge").inner_text()
    check(page, "Revision queue shows due badge", "due" in badge_before.lower(), badge_before.replace("\n", " "))

    # First question: answer and screenshot feedback (schedule delta + explanation)
    page.get_by_test_id("revision-option-0").click()
    page.get_by_test_id("revision-submit").click()
    page.wait_for_selector('[data-testid="revision-feedback"]', timeout=20000)
    feedback_text = page.get_by_test_id("revision-feedback").inner_text()
    check(page, "Revision feedback explains schedule change", "interval" in feedback_text.lower() or "review" in feedback_text.lower())
    shot(page, "revision.png")
    page.get_by_test_id("revision-next").click()
    page.wait_for_selector('[data-testid="revision-active"]', timeout=15000)

    # Second question: answer then end session & save
    page.get_by_test_id("revision-option-1").click()
    page.get_by_test_id("revision-submit").click()
    page.wait_for_selector('[data-testid="revision-feedback"]', timeout=20000)
    page.get_by_test_id("revision-next").click()
    page.wait_for_timeout(500)
    with page.expect_response(lambda r: r.url.endswith("/api/sessions") and r.request.method == "POST", timeout=15000) as resp_info:
        page.get_by_test_id("revision-end-session").click()
    check(page, "Revision session saved via End session & save", resp_info.value.status == 201, f"HTTP {resp_info.value.status}")
    page.wait_for_selector('[data-testid="revision-question"]', timeout=15000)

    # Toggle upcoming
    page.get_by_test_id("revision-toggle-upcoming").click()
    page.wait_for_timeout(900)
    check(page, "Revision upcoming toggle works", page.get_by_test_id("revision-toggle-upcoming").get_attribute("aria-pressed") == "true")
    page.wait_for_timeout(600)


def test_analytics(page: Page) -> None:
    nav_to(page, "Cognitive Analytics")
    page.wait_for_selector('[data-testid="analytics-range-30"]', timeout=15000)
    page.wait_for_timeout(1800)
    text = body_text(page)
    check(page, "Analytics explains scores are not IQ/clinical", "not IQ scores" in text or "not IQ" in text)
    chart_count = page.locator(".recharts-surface").count()
    check(page, "Analytics renders charts from stored activity", chart_count >= 5, f"{chart_count} chart surfaces")
    for needle in ["Memory practice over time", "Attention practice over time", "Quiz accuracy over time", "Quiz accuracy by topic", "Practice activity", "Revision forecast", "Revision mastery", "Revision accuracy"]:
        check(page, f"Analytics card present: {needle}", needle in text)

    for value in (7, 90, 30):
        with page.expect_response(lambda r: "/api/analytics/overview" in r.url and f"days={value}" in r.url, timeout=15000) as resp_info:
            page.get_by_test_id(f"analytics-range-{value}").click()
        check(page, f"Analytics range {value} days reloads from API", resp_info.value.status == 200, f"HTTP {resp_info.value.status}")
        page.wait_for_timeout(1000)

    page.wait_for_timeout(800)
    shot(page, "analytics.png")


def test_profile(page: Page) -> None:
    nav_to(page, "Profile & Settings")
    page.wait_for_selector('[data-testid="profile-details"]', timeout=15000)
    page.wait_for_timeout(700)

    # Edit + save profile details
    page.get_by_test_id("profile-name").fill("Maya Chen QA")
    page.get_by_test_id("profile-daily-goal").fill("25")
    with page.expect_response(lambda r: "/api/users/" in r.url and r.request.method == "PATCH", timeout=15000) as save1:
        page.get_by_test_id("profile-save").click()
    check(page, "Profile edit PATCH succeeds", save1.value.status == 200, f"HTTP {save1.value.status}")
    page.wait_for_selector('[data-testid="profile-saved"]', timeout=10000)
    page.wait_for_timeout(300)
    check(
        page,
        "Profile edit saves name + daily goal",
        "Maya Chen QA" in page.get_by_test_id("profile-switcher").inner_text()
        and page.get_by_test_id("profile-daily-goal").input_value() == "25",
        page.get_by_test_id("profile-switcher").inner_text().replace("\n", " "),
    )
    page.get_by_test_id("profile-name").fill("Maya Chen")
    page.get_by_test_id("profile-daily-goal").fill("20")
    with page.expect_response(lambda r: "/api/users/" in r.url and r.request.method == "PATCH", timeout=15000) as save2:
        page.get_by_test_id("profile-save").click()
    check(page, "Profile restore PATCH succeeds", save2.value.status == 200, f"HTTP {save2.value.status}")
    page.wait_for_function(
        """() => {
            const el = document.querySelector('[data-testid="profile-switcher"]');
            return !!el && el.textContent.includes('Maya Chen') && !el.textContent.includes('QA');
        }""",
        timeout=10000,
    )
    check(
        page,
        "Profile edit restored demo name",
        page.get_by_test_id("profile-name").input_value() == "Maya Chen",
        page.get_by_test_id("profile-name").input_value(),
    )

    # Create new profile
    page.get_by_test_id("new-profile-name").fill("Test Learner")
    page.get_by_test_id("new-profile-email").fill("test.learner@example.com")
    page.get_by_test_id("new-profile-daily").fill("20")
    page.get_by_test_id("new-profile-session").fill("10")
    page.get_by_test_id("new-profile-submit").click()
    wait_for_text(page, '[data-testid="profile-switcher"]', "Test Learner", timeout=20000)
    page.wait_for_timeout(1000)
    check(
        page,
        "Create profile switches to the new learner",
        "Test Learner" in page.get_by_test_id("profile-switcher").inner_text(),
        page.get_by_test_id("profile-switcher").inner_text().replace("\n", " "),
    )
    check(page, "Two learner profiles listed", page.locator('[data-testid^="profile-row-"]').count() == 2)
    page.wait_for_timeout(700)
    shot(page, "profile.png")

    # New profile has empty dashboard (real empty state, not demo data)
    nav_to(page, "Dashboard")
    page.wait_for_timeout(1200)
    empty_text = body_text(page)
    check(
        page,
        "New profile starts with empty activity state",
        "No assessments recorded yet" in empty_text and "No recommendations yet" in empty_text,
        "empty-state cards visible",
    )

    # Back to profile, clear activity on the test profile, then delete it
    nav_to(page, "Profile & Settings")
    page.wait_for_selector('[data-testid="data-controls"]', timeout=15000)
    page.wait_for_timeout(600)
    page.get_by_test_id("clear-activity").click()
    page.wait_for_selector('[data-testid="confirm-clear-activity"]', timeout=5000)
    page.get_by_test_id("confirm-clear-activity").click()
    wait_for_text(page, '[data-testid="data-controls-message"]', "deleted", timeout=15000)
    check(page, "Clear activity shows confirmation", "deleted" in page.get_by_test_id("data-controls-message").inner_text().lower())

    page.get_by_test_id("delete-profile").click()
    page.wait_for_selector('[data-testid="confirm-delete-profile"]', timeout=5000)
    page.wait_for_timeout(300)
    page.get_by_test_id("confirm-delete-profile").click()
    wait_for_text(page, '[data-testid="profile-switcher"]', "Maya Chen", timeout=15000)
    page.wait_for_selector('[data-testid="data-controls"]', timeout=15000)
    page.wait_for_timeout(800)
    check(
        page,
        "Delete test profile switches back to demo learner",
        "Maya Chen" in page.get_by_test_id("profile-switcher").inner_text(),
        page.get_by_test_id("profile-switcher").inner_text().replace("\n", " "),
    )
    check(page, "Test profile removed from list", page.locator('[data-testid^="profile-row-"]').count() == 1)
    check(page, "Demo profile cannot be deleted (button disabled)", page.get_by_test_id("delete-profile").is_disabled())

    # Reset demo data back to the deterministic seeded state
    page.get_by_test_id("reset-demo").click()
    page.wait_for_selector('[data-testid="confirm-reset-demo"]', timeout=5000)
    page.get_by_test_id("confirm-reset-demo").click()
    wait_for_text(page, '[data-testid="data-controls-message"]', "restored", timeout=30000)
    page.wait_for_timeout(1000)
    check(
        page,
        "Reset demo data restores the seeded demo profile",
        "restored" in page.get_by_test_id("data-controls-message").inner_text().lower(),
        page.get_by_test_id("data-controls-message").inner_text().replace("\n", " ")[:90],
    )


def test_dashboard_after(page: Page) -> None:
    nav_to(page, "Dashboard")
    page.wait_for_timeout(1800)
    text = body_text(page)
    check(page, "Dashboard still shows seeded demo state after reset", "Maya" in text and "Demo data" in text)
    shot(page, "dashboard-final.png")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:3000")
    parser.add_argument("--api", default=DEFAULT_API, help="Backend base URL used to prepare a clean demo state")
    parser.add_argument("--headed", action="store_true")
    parser.add_argument("--no-reset", action="store_true", help="Skip resetting demo data through the API before starting")
    args = parser.parse_args()

    SHOTS.mkdir(parents=True, exist_ok=True)

    if not args.no_reset:
        reset_state_via_api(args.api)
        print("[INFO] backend reset: demo profile restored, extra profiles removed", flush=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=not args.headed)
        context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("console", lambda msg: CONSOLE_ERRORS.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: PAGE_ERRORS.append(str(err)))

        phases = [
            ("Landing page", lambda: test_landing(page, args.base)),
            ("Dashboard (initial)", lambda: test_dashboard_initial(page)),
            ("Navigation — all 7 app pages", lambda: test_navigation(page)),
            ("Memory Training", lambda: test_memory(page)),
            ("Attention Training", lambda: test_attention(page)),
            ("AI Learning Assistant", lambda: test_assistant(page)),
            ("Spaced Repetition", lambda: test_revision(page)),
            ("Cognitive Analytics", lambda: test_analytics(page)),
            ("Profile & Settings", lambda: test_profile(page)),
            ("Dashboard (final)", lambda: test_dashboard_after(page)),
        ]

        failed = False
        for name, fn in phases:
            print(f"\n=== {name} ===", flush=True)
            try:
                fn()
            except Exception as exc:  # noqa: BLE001
                failed = True
                record(name, False, f"{type(exc).__name__}: {exc}")
                traceback.print_exc()
                try:
                    shot(page, f"error-{name.split()[0].lower()}.png", full_page=False)
                except Exception:  # noqa: BLE001
                    pass
                break
        browser.close()

    summary = {
        "base": args.base,
        "passed": sum(1 for s in STEPS if s["ok"]),
        "failed": sum(1 for s in STEPS if not s["ok"]),
        "steps": STEPS,
        "console_errors": CONSOLE_ERRORS,
        "page_errors": PAGE_ERRORS,
    }
    OUT.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("\n=== SUMMARY ===", flush=True)
    print(f"checks passed: {summary['passed']}  failed: {summary['failed']}", flush=True)
    print(f"console errors: {len(CONSOLE_ERRORS)}  page errors: {len(PAGE_ERRORS)}", flush=True)
    for err in CONSOLE_ERRORS[:10]:
        print("  console:", err[:300], flush=True)
    for err in PAGE_ERRORS[:10]:
        print("  pageerror:", err[:300], flush=True)
    print(f"results written to {OUT}", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
