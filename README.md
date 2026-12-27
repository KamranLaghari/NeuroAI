# NeuroLearn AI

**Understand How You Learn. Improve How You Remember.**

NeuroLearn AI is an educational cognitive-training web app built for the NeuroAI Hackathon. It combines six classic practice exercises (memory and attention) with an AI learning assistant, a real spaced-repetition scheduler and analytics that are computed only from what you have actually recorded.

> **Educational tool only.** NeuroLearn AI is not a medical device and is not a validated clinical assessment. Memory and attention scores are 0–100 practice indices for the specific exercises in this app — they are not IQ scores, diagnoses or measures of ability. The app does **not** use EEG, MRI or any brain scan, and no AI output should be treated as medical advice.

![Landing page](screenshots/landing.png)

---

## Table of contents

1. [What is in the app](#what-is-in-the-app)
2. [Screenshots](#screenshots)
3. [Architecture](#architecture)
4. [Quick start](#quick-start)
5. [Configuration](#configuration)
6. [How the AI works (and how it is kept honest)](#how-the-ai-works-and-how-it-is-kept-honest)
7. [How scoring works](#how-scoring-works)
8. [Spaced repetition (SM-2 variant)](#spaced-repetition-sm-2-variant)
9. [Data model](#data-model)
10. [API reference](#api-reference)
11. [Demo profile and learner profiles](#demo-profile-and-learner-profiles)
12. [Testing and verification](#testing-and-verification)
13. [Limitations and responsible use](#limitations-and-responsible-use)
14. [Project structure](#project-structure)

---

## What is in the app

| Page | Route | What it does |
| --- | --- | --- |
| **Landing** | `/` | Animated neural-network brain hero, feature cards, a 4-step *How it works* loop, neuroscience + AI explanation, privacy notes and disclaimers. |
| **Dashboard** | `/dashboard` | Time-aware greeting, demo-data labelling, memory & attention practice indices, today's practice vs. daily goal, practice streak, 14-day stacked activity chart, data-driven recommendations kept separate from general study advice, and recent assessments. |
| **Memory Training** | `/memory` | **Number Memory** (see digits → hidden → type from memory), **Word Memory** (study a word list → pick the studied words from distractors) and **Pattern Memory** (tiles light up on a 6×6 grid → reproduce the pattern). Easy/medium/hard. Server-scored, saved with raw details, history table and chart. |
| **Attention Training** | `/attention` | **Reaction Time** (wait for green, tap fast, false starts count against you), **Focus Challenge** (Go / No-Go with 1 s stimulus window) and **Visual Search** (find the gold star among blue dots in a 5×5 grid). Shows an explicit *"not validated clinical attention tests"* notice. |
| **AI Learning Assistant** | `/assistant` | **Quiz Studio** — generate 3–6 questions on a fixed topic, a custom topic or a mixed review of your weak areas; answers are graded server-side; wrong answers get an explanation. Plus **5-day study plan**, **performance analysis** and **data-driven revision recommendations**. Every AI card is labelled `Gemini` or built-in fallback. |
| **Spaced Repetition** | `/revision` | Due queue and upcoming queue built by an SM-2 variant, review flow with per-question schedule changes, session saving, forecast of upcoming reviews, mastery split, review accuracy chart and a neuroscience explainer. |
| **Cognitive Analytics** | `/analytics` | 7 / 30 / 90-day charts computed from stored rows: memory trend by exercise, attention trend by activity, quiz accuracy over time and by topic, stacked daily activity, revision forecast, mastery donut and review accuracy. No IQ or clinical claims. |
| **Profile & Settings** | `/profile` | Edit name, email, learning goal, daily goal and session length; create / switch / delete learner profiles; reset demo data; clear activity history; view AI engine status and exactly what is stored / sent to Gemini. |

Every sidebar navigation item works on desktop and in the mobile drawer.

---

## Screenshots

All screenshots were captured by the automated Playwright walkthrough in [`e2e/run_e2e.py`](e2e/run_e2e.py) against the running production build.

| | |
| --- | --- |
| ![Landing](screenshots/landing.png) **Landing page** | ![Dashboard](screenshots/dashboard.png) **Dashboard (demo profile)** |
| ![Memory Training](screenshots/memory.png) **Memory Training** | ![Attention Training](screenshots/attention.png) **Attention Training** |
| ![AI Learning Assistant](screenshots/assistant.png) **AI Learning Assistant** | ![Spaced Repetition](screenshots/revision.png) **Spaced Repetition** |
| ![Cognitive Analytics](screenshots/analytics.png) **Cognitive Analytics** | ![Profile & Settings](screenshots/profile.png) **Profile & Settings** |

---

## Architecture

```
┌────────────────────────────────────┐        ┌──────────────────────────────────────────┐
│  Next.js 16 / React 19 frontend    │  HTTP  │  FastAPI backend (Python)                │
│  TypeScript · Tailwind CSS v4      │ ─────▶ │                                          │
│  Recharts · Lucide icons           │  JSON  │  routers/  → validation, account auth    │
│                                    │        │  scoring.py → server-side exercise score │
│  app/(app)/…  pages                │        │  grading.py → quiz grading               │
│  components/… exercises & charts   │        │  srs.py     → SM-2 variant scheduler     │
│  lib/user-context  active learner  │        │  insights.py→ dashboard & analytics      │
└────────────────────────────────────┘        │  ai_service → Gemini + fallback engine   │
                                              │  seed.py    → bank + demo profile        │
                                              │        │                                 │
                                              │        ├──▶ SQLite (SQLAlchemy + Alembic)│
                                              │        └──▶ Google Gemini API (optional) │
                                              │             server-side key only         │
                                              └──────────────────────────────────────────┘
```

**Key design choices**

- **Scores are computed on the server.** Browsers submit raw trial/round details; `app/scoring.py` validates the payload and recomputes the 0–100 index. A client cannot post an arbitrary score.
- **Quiz answers are graded on the server.** `POST /api/quiz/generate` never sends `correct_index` or the explanation. Grading happens in `POST /api/quiz/answer` / `POST /api/revision/review` via `app/grading.py`, which also updates the spaced-repetition schedule in the same transaction.
- **Migrations run at startup.** The backend runs Alembic (`upgrade head`) and seeds the curated content bank (40 quiz questions, 12 word sets) on every start. The demo profile is seeded only when the database has no users and `SEED_DEMO_DATA=true`.
- **Naive UTC everywhere.** Timestamps are stored as UTC and serialized with `Z`; day grouping for dashboard/analytics/revision uses a `tz_offset` query parameter (minutes east of UTC) sent by the browser so "today" and streaks match the learner's local day.
- **Accounts and local profiles.** Learner profiles live in the local SQLite database; the active profile is remembered in `localStorage`. Registration and login create persistent bearer sessions, while profile switching remains available for the selected account.

**Tech stack**

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16.5 (App Router, Turbopack), React 19.3, TypeScript 5, Tailwind CSS v4 (`@tailwindcss/turbopack`), Recharts 3, Lucide React |
| Backend | Python 3.14, FastAPI, Uvicorn, SQLAlchemy 2, Alembic, Pydantic v2, httpx, python-dotenv |
| AI | Google Gemini REST API (`GEMINI_MODEL`, default `gemini-2.5-flash`) via `httpx`, JSON response mode, strict validation, deterministic fallback |
| Database | SQLite (`backend/data/neurolearn.db`) |
| Tests | pytest (backend, 64 tests), Playwright for Python (end-to-end browser walkthrough) |

---

## Quick start

**Prerequisites:** Node.js 20+ (developed on Node 24), npm, Python 3.11+ (developed on Python 3.14; `py` launcher on Windows). No Gemini key is required — the app runs fully in fallback mode without one.

### 1. Backend

```powershell
cd D:\DDD\NeuroAI\backend
py -m pip install -r requirements.txt
Copy-Item .env.example .env        # optional: add GEMINI_API_KEY here to enable live AI
py -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

On first start the backend creates `backend/data/neurolearn.db` via Alembic, seeds the content bank and creates the clearly-labelled demo profile. Check it with:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/health
# status=ok, database=ok, ai_mode=fallback|gemini, demo_profile_present=True
```

Interactive API docs: <http://127.0.0.1:8000/docs>

### 2. Frontend

In a second terminal:

```powershell
cd D:\DDD\NeuroAI\frontend
npm install
Copy-Item .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000 (default)
npm run dev                          # http://localhost:3000
```

For a production build:

```powershell
npm run build
npm run start -- -p 3000
```

### 3. Run the tests

```powershell
cd D:\DDD\NeuroAI\backend
py -m pytest -q                      # 64 passed

cd D:\DDD\NeuroAI\frontend
npm run lint                         # clean
npx tsc --noEmit                     # clean
npm run build                        # production build

# With backend (port 8000) and frontend (port 3000) running:
cd D:\DDD\NeuroAI
py e2e/run_e2e.py                    # Playwright walkthrough, writes screenshots/ + e2e/results.json
```

The E2E script uses Microsoft Edge (`channel="msedge"`); install it with `py -m playwright install msedge` if missing. It resets the demo profile to its original seeded state at the end.

---

## Configuration

### Backend (`backend/.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | *(empty)* | Server-side Gemini key. Empty ⇒ fallback mode. Alias `GOOGLE_API_KEY` is also accepted. Never exposed to the frontend. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model used for quiz generation, explanations, plans and analysis. Must support JSON response mode. |
| `GEMINI_TIMEOUT_SECONDS` | `20` | Timeout for each Gemini request before falling back. |
| `AI_EXPLAIN_ON_ANSWER` | `true` | When `true`, wrong quiz/review answers get a Gemini-written explanation (stored explanation is the fallback). |
| `NEUROLEARN_DATABASE_URL` | `sqlite:///backend/data/neurolearn.db` | SQLAlchemy URL (alias `DATABASE_URL`). |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated allowed frontend origins. |
| `SEED_DEMO_DATA` | `true` | Seed the demo profile on first start (only when no users exist). Set `false` for an empty deployment. |

### Frontend (`frontend/.env.local`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Base URL of the FastAPI backend (baked in at build time). |

A reference copy of both sets is in the root [`.env.example`](.env.example).

---

## How the AI works (and how it is kept honest)

All AI features go through `backend/app/gemini.py` (thin HTTP client for the Gemini `generateContent` endpoint with `responseMimeType: application/json`) and `backend/app/ai_service.py` (prompting, JSON extraction, Pydantic validation, safety screening and fallback).

| Feature | Endpoint | Gemini output (JSON) | Validated by | Fallback (`source`) |
| --- | --- | --- | --- | --- |
| Generate quiz | `POST /api/quiz/generate` | `{"questions":[{question, options[4], correct_index (0–3), explanation, topic?}]}` | `validate_generated_questions`: string lengths, exactly 4 unique options, valid `correct_index`, unsafe-claim screen, duplicate-question removal, server-side option shuffle. Invalid items are dropped; any shortfall is filled from the bank and flagged with a `notice`. | Curated 40-question bank across 5 topics (`fallback`) |
| Explain wrong answer | `POST /api/quiz/answer`, `POST /api/revision/review`, `POST /api/ai/explain` | `{explanation, misconception?, tip?}` | Length checks (20–900 / 3–320 / 3–240 chars) + unsafe-claim screen. Correct answers always use the stored explanation. | Stored question explanation + a generic comparison tip (`fallback`) |
| Recommend activities | `POST /api/ai/recommendations/generate` | `{"recommendations":[{category, title, body, rationale, priority}]}` (asks for exactly 4) | At least 3 valid items required; category whitelist (`revision`, `memory`, `attention`, `schedule`, `break`, `general`); `priority` 1–3 (1 = most important, invalid → 2); length checks; unsafe-claim screen | Deterministic rule engine in `insights.py` (`rule_based`) |
| Five-day study plan | `POST /api/ai/study-plan` | `{"plan":[{day, focus, activity, minutes, reason}]}` (asks for exactly 5) | 3–7 entries, each validated as a `StudyPlanItem` (length limits, `minutes` 5–120), unsafe-claim screen, at least 3 valid entries required | Rule-based plan from the learner's stats (`rule_based`) |
| Analyse performance | `POST /api/ai/analyze` | `{headline, summary, strengths[], growth_areas[], suggested_next_steps[]}` | `headline` 5–120 chars, `summary` 20–650 chars, `strengths`/`growth_areas` 1–5 items, `suggested_next_steps` 2–5 items (lists trimmed to 4); unsafe-claim screen | Rule-based analysis (`rule_based`) |
| Generate word sets | `GET /api/memory/word-sets?prefer_ai=true` | `{theme, words[], distractors[]}` (one set per call) | Exact word counts (5 / 7 / 9 per difficulty), 2–24 characters, letters only, unique words, no overlap between words and distractors. Gemini supplies the first set; remaining sets come from the bank. | Built-in 12 word sets (`builtin`) |

**Safeguards**

- **Output is never trusted blindly.** Gemini responses are parsed as JSON, validated against strict rules and Pydantic models (`StudyPlanItem`, `validate_*` functions), screened for disallowed medical/clinical claims (`has_unsafe_claim`, `UNSAFE_CLAIM_TERMS`), and only then stored/returned. There is a single attempt per request: a failed or invalid response is rejected and the built-in fallback is used (for quizzes, valid individual questions are kept and the shortfall is topped up from the bank). The UI always labels the source (`gemini` vs `fallback`/`rule_based`/`builtin`) and shows the response's `notice` when present.
- **Grading stays deterministic.** The LLM never grades answers or computes scores. Quiz `correct_index` and explanations are withheld from the generation response.
- **Privacy by minimisation.** Payloads sent to Gemini contain only anonymised learning context: topic names, accuracy/score summaries, counts of due reviews, preferred session length, plus the question/options/selected answer for explanations. **Names and email addresses are never sent.** Raw exercise payloads and recommendations for other profiles are never sent either.
- **Honest labelling.** Recommendations built from the learner's recorded data are marked *data-driven* and shown separately from a fixed piece of general study advice. AI status (`/api/ai/status`) tells the UI whether Gemini is configured or the app is in fallback mode.
- **No key in the browser.** `GEMINI_API_KEY` is read only by the backend from the environment / `backend/.env`.

**Fallback mode.** Without a key (the state used for all live testing here), every AI feature still works: quizzes come from the 40-question bank, explanations from stored notes, word sets from 12 built-in sets, and recommendations/plans/analyses from the rule-based engine in `insights.py`/`ai_service.py`. When no key is configured, quiz responses carry a notice that Gemini is not configured; recommendations, plans and analyses are labelled `rule_based` in the UI. When a key *is* configured but the call fails or the output fails validation, the response also carries a `notice` explaining that a built-in fallback was used.

**Live Gemini status in this repository's verification:** no `GEMINI_API_KEY` was available in the build environment, so live Gemini calls were **not** exercised against the real API. What *was* verified: (1) the full request/response/validation/fallback pipeline using `httpx.MockTransport` with realistic Gemini payloads (including malformed JSON, unsafe claims and HTTP failures) in `backend/tests/test_ai.py`; (2) the live backend in fallback mode. Adding a key to `backend/.env` and restarting the backend switches `/api/ai/status` to `gemini`.

---

## How scoring works

All exercises are scored by `backend/app/scoring.py` from the raw details; scores are clamped to **0–100**.

### Memory (`domain = memory`)

| Exercise | Submitted details | Score formula |
| --- | --- | --- |
| **Number Memory** (`number_memory`) | `rounds: [{expected, entered, response_ms}]` (digit strings) | `score = 100 × (digit positions where entered[i] == expected[i]) ÷ (total digits across rounds)`. `accuracy` = exact rounds ÷ rounds; `raw_score` = length of the longest exactly recalled number. |
| **Word Memory** (`word_memory`) | `rounds: [{studied[], selected[], response_ms}]` | Totals across all rounds: `hits = |studied ∩ selected|`, `false_alarms = |selected \ studied|`; `score = 100 × max(0, total hits − total false alarms) ÷ total studied words`. `accuracy = 100 × total hits ÷ (total studied + total false alarms)`; `raw_score` = total hits. |
| **Pattern Memory** (`pattern_memory`) | `rounds: [{target[], selected[], response_ms}]` (cells 0–63) | Per-round F1 of the selected vs. target tile sets (`2 × |target ∩ selected| ÷ (|target| + |selected|)`, exact set match = 1), `score = 100 × mean(F1)`. `accuracy` = exact rounds ÷ rounds; `raw_score` = cells in the largest exactly reproduced pattern. |

`avg_response_ms` is the mean of the per-round recall times. Words are normalised (trimmed, lower-cased, whitespace-collapsed) before comparison.

### Attention (`domain = attention`)

| Exercise | Submitted details | Score formula |
| --- | --- | --- |
| **Reaction Time** (`reaction_time`) | `trials: [{rt_ms, false_start}]` (3–30 trials; the app runs 4 / 5 / 6 on easy / medium / hard) | Valid trial = not a false start and `80 ≤ rt_ms ≤ 3000`. `valid_share = valid trials ÷ total trials`; `mean` = mean valid RT. `score = 100 × valid_share × clamp((650 − mean) ÷ (650 − 220))`. `accuracy = 100 × valid_share`; `raw_score` = mean valid RT. No valid trials → 0. |
| **Focus Challenge** (`focus_challenge`) | `trials: [{stimulus: "go"\|"nogo", responded, rt_ms}]` (4–80 trials; the app runs 16 / 20 / 24 on easy / medium / hard) | GO hit = responded with `rt_ms ≤ 1200`; GO miss = no response or slower; NO-GO false alarm = responded; correct rejection = no response. `accuracy = (hits + correct rejections) ÷ total`; `mean_hit_rt` over hits. `score = 100 × accuracy × (0.75 + 0.25 × clamp((700 − mean_hit_rt) ÷ 450))` (the RT term is 0 when there are no hits). `raw_score` = `accuracy` as a percentage. |
| **Visual Search** (`visual_attention`) | `trials: [{correct, rt_ms, distractors?}]` (4–60 trials; the app runs 10 trials with 7 / 11 / 15 distractors on easy / medium / hard) | `accuracy = correct ÷ total`; `mean_correct_rt` over correct trials. `score = 100 × accuracy × (0.7 + 0.3 × clamp((4000 − mean_correct_rt) ÷ (4000 − 700)))` (the RT term is 0 if nothing was correct). `raw_score` = mean RT over all trials. |

All memory and attention records store `details` (the raw rounds/trials) alongside the computed `score`, `accuracy`, `avg_response_ms` and `raw_score`. The constants are transparent performance mappings chosen so that a typical session lands mid-scale; they are not clinical norms. The same formulas are shown in the UI next to each result, and the attention page repeats that these are **not validated clinical attention tests**.

---

## Spaced repetition (SM-2 variant)

Every quiz or review answer updates a per-question `RevisionSchedule` row via `backend/app/srs.py` (inspired by Piotr Wozniak's SuperMemo SM-2).

**Quality from attempt**

| Attempt | Quality `q` |
| --- | --- |
| Correct, `0 < response_time_ms ≤ 8000` | 5 |
| Correct, slower or untimed | 4 |
| Incorrect in ≤ 15 s | 2 |
| Incorrect, slower | 1 |

**Update rule**

- If `q < 3` (lapse): `repetitions = 0`, `interval = 1 day`, `lapses += 1`, `ease = max(1.3, ease − 0.2)`.
- If `q ≥ 3`: `ease = max(1.3, ease + 0.1 − (5 − q) × (0.08 + 0.02 × (5 − q)))`; then
  - `repetitions == 0` → `interval = 1 day`
  - `repetitions == 1` → `interval = 3 days`
  - otherwise → `interval = max(interval + 1, round(interval × ease))`
  - `repetitions += 1`.
- Interval is capped at 365 days; `due_at = now + interval`. Questions with interval ≥ 21 days are counted as **mature** in the UI.

The revision page shows the before/after interval, ease, repetitions and lapses for every answer, so the rule is visible as you use it. The static explainer card on the page discusses the spacing effect and retrieval practice and is clear that this is a study-planning heuristic, not a model of any individual's brain.

---

## Data model

SQLAlchemy models in `backend/app/models.py`, created by Alembic migration `fc5281ece6f8_initial_schema.py` (run automatically on startup).

| Table | Key columns | Relationships |
| --- | --- | --- |
| `users` | `name`, `email` (unique, optional), `learning_goal`, `daily_goal_minutes` (5–180), `preferred_session_minutes` (5–60), `is_demo`, `created_at` | 1→N to all activity tables (cascade delete) |
| `cognitive_assessments` | `user_id`, `domain` (`memory`/`attention`), `assessment_type`, `difficulty`, `score` (0–100), `accuracy`, `avg_response_ms`, `raw_score`, `duration_ms`, `details` (JSON raw rounds/trials), `is_demo`, `created_at` | N→1 `users`; powers memory/attention history, dashboard, analytics |
| `memory_exercises` | `exercise_type` (`word_set`), `difficulty`, `theme`, `words` (JSON), `distractors` (JSON), `source` (`builtin`/`gemini`), `is_active` | Content bank for Word Memory (anything generated by Gemini is stored here too) |
| `quiz_questions` | `topic`, `question`, `options` (JSON), `correct_index`, `explanation`, `difficulty`, `source` (`fallback`/`gemini`), `is_active` | Referenced by `quiz_results` and `revision_schedules` |
| `quiz_results` | `user_id`, `question_id`, `quiz_session_id`, `mode` (`quiz`/`revision`), `selected_index`, `is_correct`, `response_time_ms`, `quality`, `ai_explanation`, `ai_tip`, `explanation_source`, `is_demo`, `created_at` | N→1 `users`, N→1 `quiz_questions` |
| `learning_sessions` | `user_id`, `session_type` (`memory`/`attention`/`quiz`/`revision`), `activity`, `started_at`, `ended_at`, `duration_seconds`, `items_completed`, `score`, `is_demo`, `created_at` | N→1 `users`; drives streaks, daily minutes, activity charts |
| `revision_schedules` | `user_id`, `question_id` (unique per user), `ease_factor` (≥ 1.3), `interval_days`, `repetitions`, `lapses`, `due_at`, `last_reviewed_at`, `last_quality`, `status`, `is_demo`, `created_at`, `updated_at` | N→1 `users`, N→1 `quiz_questions` |
| `ai_recommendations` | `user_id`, `category` (`revision`/`memory`/`attention`/`schedule`/`break`/`general`), `title`, `body`, `rationale`, `priority` (1–3), `source` (`gemini`/`rule_based`), `is_demo`, `created_at` | N→1 `users`; regenerated per profile |

All activity tables carry `is_demo` so simulated demo rows can be labelled and are removed/recreated together by the demo reset.

---

## API reference

Base URL: `http://127.0.0.1:8000`. All request/response bodies are JSON; FastAPI validates inputs and returns `422` with details on invalid payloads. Timestamps are ISO-8601 UTC with `Z`. `user_id` defaults to `1`; unknown users return `404`.

### Health

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | `{status, version, database, ai_mode, demo_profile_present}` |

### Learners / profiles

| Method | Path | Body / query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users` | — | List profiles |
| `POST` | `/api/users` | `{name (2–60), email?, learning_goal?, daily_goal_minutes? (5–180), preferred_session_minutes? (5–60)}` | Create profile (`201`); duplicate email → `409` (case-insensitive) |
| `GET` | `/api/users/{user_id}` | — | Fetch one profile |
| `PATCH` | `/api/users/{user_id}` | Any of the above fields | Update profile; duplicate email → `409`; empty name → `422` |
| `POST` | `/api/users/{user_id}/reset-demo` | — | Restore the original deterministic demo dataset; allowed only for the built-in demo profile email (`maya.demo@neurolearn.local`), otherwise `400` |
| `DELETE` | `/api/users/{user_id}/activity` | — | Delete all activity rows for the profile, keep settings, clear `is_demo`. Returns updated user |
| `DELETE` | `/api/users/{user_id}` | — | Delete a non-demo profile (`204`). Demo profile → `400`. The UI only offers deletion when another profile exists, and the app bootstraps a fresh profile if the list is ever empty |

### Memory

| Method | Path | Body / query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/memory/word-sets` | `user_id`, `difficulty=easy\|medium\|hard` (default medium), `count` (1–6, default 3), `prefer_ai=true\|false` (default true) | Word sets for Word Memory. Tries Gemini when `prefer_ai` and configured, else built-in sets. Returns `{sets[], source, notice?}` |
| `POST` | `/api/memory/assessments` | `{user_id, assessment_type, difficulty, duration_ms, details}` | Validate + score by recomputing from `details`, save an assessment and a learning session (`201`). Returns `{assessment, session}` |
| `GET` | `/api/memory/history` | `user_id`, `limit` (1–100, default 20) | `{assessments[], by_type[]}` newest first |

### Attention

| Method | Path | Body / query | Description |
| --- | --- | --- | --- |
| `POST` | `/api/attention/assessments` | `{user_id, assessment_type, difficulty?, duration_ms, details}` | Validate + score from `details`, save an attention assessment and a learning session (`201`). Returns `{assessment, session}` |
| `GET` | `/api/attention/history` | `user_id`, `limit` (1–100, default 20) | `{assessments[], by_type[]}` |

### Quiz, sessions and revision

| Method | Path | Body / query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/quiz/topics` | — | `{topics[], mixed_topic}` — the five fixed topics and the mixed-review label |
| `POST` | `/api/quiz/generate` | `{user_id, topic (2–80), difficulty, num_questions (3–6)}` | Generate questions (Gemini → validated, or bank → fallback). `topic = "Mixed review (your weak areas)"` picks the learner's weakest topics. Returns `{session_id, topic, difficulty, source, notice?, questions[{id, topic, question, options, difficulty, source}]}` — no answers |
| `POST` | `/api/quiz/answer` | `{user_id, question_id, selected_index, response_time_ms, quiz_session_id?, mode: "quiz"\|"revision"}` | Grade server-side, save `quiz_results`, update the revision schedule. Returns `{is_correct, correct_index, selected_index, explanation{explanation, tip, misconception, source, notice?}, revision{...}}` |
| `GET` | `/api/quiz/history` | `user_id`, `limit` (1–200, default 40) | Plain JSON array of recent answers (`QuizHistoryItem`) |
| `POST` | `/api/sessions` | `{user_id, session_type: "quiz"\|"revision", activity (2–32), duration_seconds (0–7200), items_completed (0–200), score?}` | Log a learning session (`201`) — used by Quiz Studio and Spaced Repetition for activity charts and streaks |
| `GET` | `/api/revision/summary` | `user_id`, `tz_offset` (−720..840, default 0) | Totals: `tracked, due_now, due_next_24h, upcoming_7d, avg_ease, avg_interval_days, mature_count, forecast[7 days], reviews_7d[], mastery[] (learning / young / mature buckets), next_due_at` |
| `GET` | `/api/revision/due` | `user_id`, `limit` (1–50, default 20), `include_upcoming=true\|false` | `{items[], due_now}` — queue of due items (optionally including upcoming) without answers |
| `POST` | `/api/revision/review` | `{user_id, question_id, selected_index, response_time_ms, mode: "revision"}` | Grade a review, apply SM-2, save result, return explanation + before/after revision state + `remaining_due` |

### AI assistant

| Method | Path | Body / query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/ai/status` | — | `{provider, model, configured, mode: "gemini"\|"fallback", message}` |
| `GET` | `/api/ai/recommendations` | `user_id` | Current stored recommendations `{recommendations[{id, category, title, body, rationale, priority, source, is_demo, created_at}], source, notice?}` |
| `POST` | `/api/ai/recommendations/generate` | `{user_id, tz_offset? (−720..840)}` | Regenerate data-driven recommendations (Gemini or rule-based), replace the stored ones, return the same shape as `GET` |
| `POST` | `/api/ai/study-plan` | `{user_id, tz_offset?}` | Study plan `{source, notice?, plan[{day, focus, activity, minutes, reason}]}` (5 days) |
| `POST` | `/api/ai/analyze` | `{user_id, tz_offset?}` | Performance analysis `{source, notice?, headline, summary, strengths[], growth_areas[], suggested_next_steps[], disclaimer}` |
| `POST` | `/api/ai/explain` | `{user_id, question_id, selected_index, response_time_ms?}` | Explanation `{explanation, tip, misconception, source, notice?}` for an answer without changing the schedule |

### Dashboard & analytics

| Method | Path | Query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard` | `user_id`, `tz_offset` (minutes east of UTC, −720..840) | Greeting data, daily stats/goal progress, streak, 14-day activity, recommendations, recent assessments, memory/attention summaries |
| `GET` | `/api/analytics/overview` | `user_id`, `days` (7–90, default 30), `tz_offset` (−720..840) | `has_activity`, `summary` (indices, deltas, quiz accuracy, minutes, sessions, active days, revision stats), `memory_trend`, `attention_trend`, `quiz_trend`, `quiz_by_topic`, `activity`, `activity_by_type`, `memory_by_type`, `attention_by_type`, `revision_forecast`, `revision_mastery`, `revision_reviews` |

---

## Demo profile and learner profiles

- **Maya Chen** (`maya.demo@neurolearn.local`) is created on first start when the database has no users. Her history is deterministic simulated data (`DEMO_SEED = 20260`, ~3 weeks of sessions) and every row has `is_demo = true`. The UI labels her as *Demo data* on the dashboard, analytics, sidebar/top bar and profile.
- Seeded demo state (after reset): quiz accuracy **66.7 %**, weakest topic **Spaced Repetition** at 55.6 %, **20 due** revisions, **5-day** streak, memory index **69.0**, attention index **69.5**, revision rows and 4 recommendations. These numbers are illustrative, not real measurements.
- **Reset demo data** (`POST /api/users/{id}/reset-demo`) wipes and deterministically re-creates the demo dataset and keeps the profile settings. It only works for the built-in demo email.
- **Clear activity** deletes all recorded rows for the active profile, keeps settings, and marks the profile as no longer demo.
- You can create additional local profiles, switch between them from the top bar or Profile page, and delete non-demo profiles as long as at least one remains. Each profile's activity is isolated; the active profile ID is remembered in `localStorage` (`neurolearn.activeLearnerId`).

---

## Testing and verification

### Automated backend tests — `py -m pytest -q` → **64 passed**

| File | Focus |
| --- | --- |
| `tests/test_scoring.py` | Memory & attention scoring formulas, malformed payload rejection, clamping, raw scores |
| `tests/test_srs.py` | Quality mapping from correctness/speed; SM-2 step growth 1 → 3 → ×ease; lapse reset; ease floor 1.3; interval cap 365 |
| `tests/test_ai.py` | Gemini generation via `httpx.MockTransport`: valid quiz/explanation/plan/analysis/recommendations/word sets; malformed JSON, schema violations, unsafe claims and HTTP errors trigger fallback with notices; privacy check that name/email are not in prompts |
| `tests/test_api.py` | End-to-end API flows with FastAPI TestClient: health, users CRUD + demo reset restrictions, memory & attention submission/scoring/history, quiz generate → answer → history → revision schedule → due → review, sessions, dashboard, analytics, AI endpoints, validation errors |

### Frontend checks

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | pass (0 errors) |
| `npm run lint` | pass (0 errors, 0 warnings) |
| `npm run build` | pass — 9 routes built (`/`, `/dashboard`, `/memory`, `/attention`, `/assistant`, `/revision`, `/analytics`, `/profile`, `/_not-found`) |

### Live end-to-end walkthrough — `py e2e/run_e2e.py`

Status: **__E2E_STATUS__**

The script drives Microsoft Edge via Playwright against the production frontend on `http://localhost:3000` and the live FastAPI backend on `http://127.0.0.1:8000`, and covers:

- Landing page copy, sections, animated brain SVG and footer.
- Dashboard greeting, demo labelling, scores, goal, streak, charts, recommendations, recent assessments.
- Clicking all seven sidebar navigation items and checking the URL.
- Playing **Number Memory**, **Word Memory** and **Pattern Memory** end-to-end (including timing-based show/hide phases), confirming server-scored results and history rows.
- Playing **Reaction Time**, **Focus Challenge (Go/No-Go)** and **Visual Search**, checking the clinical disclaimer and history rows.
- Generating and answering a 4-question quiz, confirming grading, explanation, session save, plus generating the study plan and performance analysis.
- Answering two spaced-repetition reviews, checking schedule feedback, ending the session and observing the `POST /api/sessions` response, and toggling the upcoming queue.
- Analytics chart rendering and 7 / 30 / 90-day range reloads.
- Profile edit + save, creating a profile, observing the new profile's empty dashboard, clearing activity, deleting the test profile, confirming the demo profile cannot be deleted and restoring demo data.

Results are stored in [`e2e/results.json`](e2e/results.json) and the console transcript in [`e2e/run.log`](e2e/run.log); screenshots are in `screenshots/`.

### What could not be verified here

- **Live Gemini calls with a real API key.** No key was available in the build environment. The Gemini request/response/validation/fallback code was verified with mocked HTTP transport (`tests/test_ai.py`) and the live app was verified in fallback mode. To exercise live Gemini, put a key in `backend/.env` (`GEMINI_API_KEY=…`) and restart the backend; `/api/ai/status` should report `configured: true` and `mode: "gemini"`.
- Automated tests were run on Windows 11 with Node 24, Python 3.14, Edge 159. Other browsers/OS versions were not exercised.

---

## Limitations and responsible use

- **Not a medical or diagnostic tool.** Scores are 0–100 indices for these specific practice tasks. They are not IQ, attention-deficit, memory-disorder or any other clinical measures, and the app does not use EEG, MRI, fMRI or any brain scan. Do not use it to make health, educational-placement or employment decisions.
- **Training tasks are simplified.** Number/Word/Pattern Memory and the attention tasks are short practice exercises inspired by common cognitive-training paradigms. Performance on them may improve with task-specific practice and may not transfer to other activities.
- **No clinical validation.** The tasks and the 0–100 mappings have not been psychometrically validated. Reaction Time and Visual Search timings depend on the device, browser event timing and input method; they are only comparable within similar setups.
- **AI can be wrong.** Gemini-generated questions, explanations, plans and analyses may contain mistakes even after schema validation and unsafe-claim screening. Every AI panel is labelled with its source; built-in fallback content is curated but limited to 40 questions / 12 word sets / 5 topics.
- **Spaced repetition is a heuristic.** The SM-2 variant is a practical scheduling aid and is not a model of an individual's memory.
- **Single-user local setup.** There is no authentication or encryption at rest; profiles are local convenience records in SQLite and the API is open on localhost. Do not expose it to the public internet as-is.
- **Live Gemini mode is unverified here** (see above), though the integration is implemented and unit-tested with mocked transport.
- **Demo data is fake.** The Maya Chen profile is deterministic simulated data for showcasing the app.

---

## Project structure

```
NeuroAI/
├── README.md                     ← this file
├── .env.example                  ← combined env reference
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/fc5281ece6f8_initial_schema.py
│   ├── app/
│   │   ├── main.py               ← FastAPI app, startup migrate + seed, CORS, health
│   │   ├── config.py             ← env settings
│   │   ├── database.py           ← engine, session, Base
│   │   ├── models.py             ← 8 SQLAlchemy models
│   │   ├── schemas.py            ← Pydantic request/response contracts + validators
│   │   ├── scoring.py            ← server-side memory/attention scoring
│   │   ├── srs.py                ← SM-2 variant scheduler
│   │   ├── content.py            ← fixed topics, 40-question bank, 12 word sets
│   │   ├── gemini.py             ← httpx client for Gemini JSON generation
│   │   ├── ai_service.py         ← prompts, validation, unsafe-claim screen, fallbacks
│   │   ├── grading.py            ← grade quiz/review answers + update schedule
│   │   ├── insights.py           ← dashboard + analytics aggregation
│   │   ├── assessments.py        ← shared memory/attention persistence helpers
│   │   ├── seed.py               ← content bank + deterministic demo profile
│   │   └── routers/              ← users, memory, attention, quiz, revision, ai, dashboard, analytics
│   ├── data/                     ← neurolearn.db (created at runtime, git-ignored)
│   └── tests/                    ← pytest suite (64 tests)
├── frontend/
│   ├── .env.example
│   ├── next.config.ts
│   ├── package.json
│   └── src/
│       ├── app/
│       │   ├── page.tsx          ← landing page
│       │   ├── layout.tsx, globals.css
│       │   └── (app)/            ← app shell + dashboard, memory, attention, assistant, revision, analytics, profile
│       ├── components/
│       │   ├── landing/          ← site-nav, brain-hero (animated SVG)
│       │   ├── layout/app-shell.tsx
│       │   ├── ui/primitives.tsx ← Card, Button, Badge, Progress, InfoNote, EmptyState, ErrorState, Skeleton
│       │   ├── charts/           ← Recharts wrappers
│       │   ├── memory/           ← number-memory, word-memory, pattern-memory, shared
│       │   ├── attention/        ← reaction-time, focus-challenge, visual-search
│       │   └── assistant/        ← quiz-studio, study-plan, analysis-panel
│       └── lib/                  ← api client, hooks, types, user-context, utils
├── e2e/
│   ├── run_e2e.py                ← Playwright walkthrough
│   ├── results.json              ← machine-readable check results
│   └── run.log                   ← captured console transcript
└── screenshots/                  ← landing, dashboard, memory, attention, assistant, revision, analytics, profile, dashboard-final
```
