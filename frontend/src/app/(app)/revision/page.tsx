"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BrainCircuit,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  History,
  Layers,
  Lightbulb,
  ListChecks,
  Loader2,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  XCircle,
} from "lucide-react";
import { AccuracyAreaChart, CHART_COLORS, ForecastBars, MasteryDonut } from "@/components/charts";
import { PageIntro } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  InfoNote,
  Progress,
  Skeleton,
  buttonClasses,
} from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type {
  RevisionDueOut,
  RevisionItem,
  RevisionReviewResponse,
  RevisionSummary,
} from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import { cn, formatDayShort, formatDueLabel, formatScore } from "@/lib/utils";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];
const MASTERY_COLORS = [CHART_COLORS.amber, CHART_COLORS.indigo, CHART_COLORS.emerald];

interface SessionSnapshot {
  reviewed: number;
  correct: number;
  durationSeconds: number;
}

export default function RevisionPage() {
  const { user } = useRequiredUser();
  return <RevisionWorkspace key={user.id} />;
}

function RevisionWorkspace() {
  const { user, tz, dataVersion, bumpData } = useRequiredUser();

  const summaryQuery = useAsync<RevisionSummary>(
    (signal) =>
      apiRequest<RevisionSummary>("/api/revision/summary", {
        query: { user_id: user.id, tz_offset: tz },
        signal,
      }),
    [user.id, tz, dataVersion],
  );

  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const dueQuery = useAsync<RevisionDueOut>(
    (signal) =>
      apiRequest<RevisionDueOut>("/api/revision/due", {
        query: { user_id: user.id, limit: 50, include_upcoming: includeUpcoming },
        signal,
      }),
    [user.id, includeUpcoming, dataVersion],
  );

  // ------------------------------------------------------------------ session state
  const [reviewedIds, setReviewedIds] = useState<number[]>([]);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answer, setAnswer] = useState<RevisionReviewResponse | null>(null);
  const [answeredItem, setAnsweredItem] = useState<RevisionItem | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sessionSaving, setSessionSaving] = useState(false);
  const [sessionSaved, setSessionSaved] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const sessionStartedAtRef = useRef<number | null>(null);
  const questionStartRef = useRef(0);
  const lastSessionRef = useRef<SessionSnapshot | null>(null);

  const summary = summaryQuery.data;
  const items = useMemo(() => dueQuery.data?.items ?? [], [dueQuery.data]);
  const queue = useMemo(
    () => items.filter((item) => !reviewedIds.includes(item.question_id)),
    [items, reviewedIds],
  );
  const activeItem = answer ? null : (queue[0] ?? null);

  useEffect(() => {
    if (activeItem) questionStartRef.current = performance.now();
  }, [activeItem]);

  const sessionAccuracy =
    reviewedCount > 0 ? Math.round((1000 * correctCount) / reviewedCount) / 10 : null;

  // ------------------------------------------------------------------------ actions
  function resetSessionState() {
    setReviewedIds([]);
    setReviewedCount(0);
    setCorrectCount(0);
    setAnswer(null);
    setAnsweredItem(null);
    setSelectedIndex(null);
    setSubmitError(null);
    sessionStartedAtRef.current = null;
  }

  async function saveSession(snapshot: SessionSnapshot) {
    if (snapshot.reviewed === 0) return;
    lastSessionRef.current = snapshot;
    setSessionSaving(true);
    setSessionError(null);
    try {
      const score = Math.round((snapshot.correct / snapshot.reviewed) * 1000) / 10;
      await apiRequest("/api/sessions", {
        method: "POST",
        body: {
          user_id: user.id,
          session_type: "revision",
          activity: "revision",
          duration_seconds: snapshot.durationSeconds,
          items_completed: snapshot.reviewed,
          score,
        },
      });
      setSessionSaved(true);
      bumpData();
    } catch (error) {
      setSessionError(errorMessage(error));
    } finally {
      setSessionSaving(false);
    }
  }

  async function submitReview() {
    if (!activeItem || selectedIndex === null || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    if (sessionStartedAtRef.current === null) sessionStartedAtRef.current = Date.now();
    try {
      const responseMs = Math.min(
        600_000,
        Math.max(0, Math.round(performance.now() - questionStartRef.current)),
      );
      const result = await apiRequest<RevisionReviewResponse>("/api/revision/review", {
        method: "POST",
        body: {
          user_id: user.id,
          question_id: activeItem.question_id,
          selected_index: selectedIndex,
          response_time_ms: responseMs,
          mode: "revision",
        },
      });
      setAnswer(result);
      setAnsweredItem(activeItem);
      setReviewedIds((prev) => [...prev, activeItem.question_id]);
      setReviewedCount((n) => n + 1);
      if (result.is_correct) setCorrectCount((n) => n + 1);
      setSessionSaved(false);
      setSessionError(null);
      bumpData();
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  function advance() {
    if (!answer) return;
    setAnswer(null);
    setAnsweredItem(null);
    setSelectedIndex(null);
    setSubmitError(null);
    if (queue.length === 0) {
      const durationSeconds = Math.min(
        7200,
        Math.max(1, Math.round((Date.now() - (sessionStartedAtRef.current ?? Date.now())) / 1000)),
      );
      void saveSession({ reviewed: reviewedCount, correct: correctCount, durationSeconds });
    }
  }

  async function endSessionEarly() {
    if (reviewedCount === 0) return;
    const durationSeconds = Math.min(
      7200,
      Math.max(1, Math.round((Date.now() - (sessionStartedAtRef.current ?? Date.now())) / 1000)),
    );
    await saveSession({ reviewed: reviewedCount, correct: correctCount, durationSeconds });
    resetSessionState();
    dueQuery.reload();
    summaryQuery.reload();
  }

  function startFreshSession() {
    resetSessionState();
    setSessionSaved(false);
    setSessionError(null);
    dueQuery.reload();
    summaryQuery.reload();
  }

  function toggleUpcoming() {
    setIncludeUpcoming((value) => !value);
  }

  // ------------------------------------------------------------------ derived chart data
  const forecastData = useMemo(
    () =>
      (summary?.forecast ?? []).map((point) => ({
        label: formatDayShort(point.date),
        value: point.count,
      })),
    [summary?.forecast],
  );

  const masteryData = useMemo(
    () =>
      (summary?.mastery ?? []).map((bucket, index) => ({
        name: bucket.name,
        value: bucket.value,
        color: MASTERY_COLORS[index % MASTERY_COLORS.length],
      })),
    [summary?.mastery],
  );

  const reviews7dTotal = useMemo(
    () => (summary?.reviews_7d ?? []).reduce((sum, day) => sum + day.reviews, 0),
    [summary?.reviews_7d],
  );

  const reviewsChartData = useMemo(
    () =>
      (summary?.reviews_7d ?? []).map((day) => ({
        label: formatDayShort(day.date),
        value: day.accuracy,
      })),
    [summary?.reviews_7d],
  );

  const dueNow = summary?.due_now ?? dueQuery.data?.due_now ?? 0;
  const tracked = summary?.tracked ?? 0;
  const sessionBusy = submitting || sessionSaving;

  return (
    <div>
      <PageIntro
        eyebrow="Spaced Repetition"
        title="Review at the moment you're about to forget"
        description="Every quiz answer enters an SM-2 style schedule. Correct answers push the next review further out; misses bring a question back sooner. Clear what's due below and watch the intervals grow."
        icon={Layers}
      >
        {summary ? (
          <Badge
            tone={dueNow > 0 ? "amber" : "emerald"}
            icon={dueNow > 0 ? CalendarClock : CheckCircle2}
            data-testid="revision-due-badge"
          >
            {dueNow > 0 ? `${dueNow} due now` : "Nothing due now"}
          </Badge>
        ) : null}
      </PageIntro>

      <InfoNote tone="info" icon={BrainCircuit} className="mb-6" title="How this schedule works">
        Each answer gets a quality grade (0–5) from correctness and speed. Quality below 3 is a <strong>lapse</strong>:
        the interval resets to 1 day, a lapse is counted and the ease factor drops by 0.2 (minimum 1.3). Otherwise the
        interval grows <strong>1 day → 3 days → previous interval × ease factor</strong>. Questions with an interval of
        21 days or more count as <strong>mature</strong>. This is a practical study-planning heuristic inspired by the
        spacing effect — not a clinical memory assessment.
      </InfoNote>

      {/* ------------------------------------------------------------------ stat tiles */}
      <section className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4" aria-label="Revision statistics">
        <SummaryTile
          icon={CalendarClock}
          label="Due now"
          value={summary ? String(summary.due_now) : "—"}
          hint={summary ? `${summary.due_next_24h} more in the next 24 h` : "Loading…"}
          tone="amber"
          loading={summaryQuery.loading && !summary}
        />
        <SummaryTile
          icon={Layers}
          label="Tracked questions"
          value={summary ? String(summary.tracked) : "—"}
          hint={summary ? `${summary.upcoming_7d} reviews scheduled in 7 days` : "Loading…"}
          tone="violet"
          loading={summaryQuery.loading && !summary}
        />
        <SummaryTile
          icon={Trophy}
          label="Mature questions"
          value={summary ? String(summary.mature_count) : "—"}
          hint="Interval of 21 days or more"
          tone="emerald"
          loading={summaryQuery.loading && !summary}
        />
        <SummaryTile
          icon={Repeat}
          label="Average ease"
          value={summary?.avg_ease !== null && summary?.avg_ease !== undefined ? summary.avg_ease.toFixed(2) : "—"}
          hint={
            summary?.avg_interval_days !== null && summary?.avg_interval_days !== undefined
              ? `Average interval ${formatScore(summary.avg_interval_days)} days`
              : "Ease factor (min 1.30)"
          }
          tone="cyan"
          loading={summaryQuery.loading && !summary}
        />
      </section>

      {summaryQuery.error && !summary ? (
        <ErrorState
          className="mb-6"
          message={summaryQuery.error}
          onRetry={summaryQuery.reload}
        />
      ) : null}

      <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        {/* ================================================================ review card */}
        <Card className="overflow-hidden p-5 sm:p-6" data-testid="revision-queue">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-100">
                <Repeat className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-base font-semibold text-white">Review queue</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {includeUpcoming
                    ? "Due reviews first, then questions coming up soon — you can review either early."
                    : "Only questions whose scheduled review time has arrived."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleUpcoming}
                aria-pressed={includeUpcoming}
                data-testid="revision-toggle-upcoming"
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                  includeUpcoming
                    ? "border-indigo-400/50 bg-indigo-500/15 text-indigo-100"
                    : "border-white/[0.1] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white",
                )}
              >
                {includeUpcoming ? "Showing upcoming too" : "Include upcoming"}
              </button>
            </div>
          </div>

          {reviewedCount > 0 || sessionSaving || sessionSaved || sessionError ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#060a1a]/55 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <Badge tone="emerald" icon={CheckCircle2} data-testid="revision-session-count">
                  This session: {reviewedCount} reviewed · {correctCount} correct
                  {sessionAccuracy !== null ? ` (${formatScore(sessionAccuracy)}%)` : ""}
                </Badge>
                {sessionSaving ? (
                  <Badge tone="slate" icon={Loader2}>Saving session…</Badge>
                ) : sessionSaved ? (
                  <Badge tone="emerald" icon={Check}>Session saved</Badge>
                ) : null}
              </div>
              {reviewedCount > 0 && !sessionBusy ? (
                <button
                  type="button"
                  onClick={() => void endSessionEarly()}
                  data-testid="revision-end-session"
                  className="text-xs text-slate-400 underline-offset-4 transition hover:text-white hover:underline"
                >
                  End session &amp; save
                </button>
              ) : null}
            </div>
          ) : null}

          {sessionError ? (
            <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Session summary not saved yet">
              <p>{sessionError} Your answers and schedule updates are already stored — only the activity-log entry is missing.</p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-2"
                loading={sessionSaving}
                onClick={() => {
                  if (lastSessionRef.current) void saveSession(lastSessionRef.current);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Retry saving session
              </Button>
            </InfoNote>
          ) : null}

          {/* ------------------------------------------------------------- loading / error */}
          {dueQuery.error && !dueQuery.data ? (
            <ErrorState className="mt-5" message={dueQuery.error} onRetry={dueQuery.reload} />
          ) : dueQuery.loading && !dueQuery.data ? (
            <div className="mt-5 space-y-3">
              <Skeleton className="h-7 w-1/2" />
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ) : answer && answeredItem ? (
            /* --------------------------------------------------------------- feedback */
            <div className="mt-5 animate-fade-up space-y-4" data-testid="revision-feedback">
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5",
                  answer.is_correct
                    ? "border-emerald-400/30 bg-emerald-500/[0.09]"
                    : "border-rose-400/30 bg-rose-500/[0.09]",
                )}
              >
                <div className="flex items-center gap-3">
                  {answer.is_correct ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-300" aria-hidden />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-300" aria-hidden />
                  )}
                  <div>
                    <p className={cn("text-sm font-semibold", answer.is_correct ? "text-emerald-100" : "text-rose-100")}>
                      {answer.is_correct
                        ? "Correct — interval moved out."
                        : `Not quite. The correct answer is “${answer.correct_option}”.`}
                    </p>
                    <p className="text-xs text-slate-400">
                      You chose “{answer.selected_option}” · saved to your review history
                    </p>
                  </div>
                </div>
                <Badge tone="amber" icon={CalendarClock}>
                  Next review: {answer.revision.next_review_label}
                </Badge>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 p-4 sm:p-5">
                <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Schedule update</p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  <ScheduleDelta
                    label="Interval"
                    before={`${formatScore(answeredItem.interval_days)} d`}
                    after={`${formatScore(answer.revision.interval_days)} d`}
                    direction={
                      answer.revision.interval_days > answeredItem.interval_days
                        ? "up"
                        : answer.revision.interval_days < answeredItem.interval_days
                          ? "down"
                          : "flat"
                    }
                    hint={`Quality grade ${answer.revision.last_quality ?? "—"} / 5`}
                  />
                  <ScheduleDelta
                    label="Ease factor"
                    before={answeredItem.ease_factor.toFixed(2)}
                    after={answer.revision.ease_factor.toFixed(2)}
                    direction={
                      answer.revision.ease_factor > answeredItem.ease_factor
                        ? "up"
                        : answer.revision.ease_factor < answeredItem.ease_factor
                          ? "down"
                          : "flat"
                    }
                    hint="Moves with your quality grade · minimum 1.30"
                  />
                  <ScheduleDelta
                    label="Repetitions"
                    before={String(answeredItem.repetitions)}
                    after={String(answer.revision.repetitions)}
                    direction={
                      answer.revision.repetitions > answeredItem.repetitions
                        ? "up"
                        : answer.revision.repetitions < answeredItem.repetitions
                          ? "down"
                          : "flat"
                    }
                    hint={`Lapses: ${answeredItem.lapses} → ${answer.revision.lapses}${answer.is_correct ? "" : " · a miss resets the streak"}`}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Lightbulb className="h-4 w-4 text-amber-300" aria-hidden />
                    {answer.is_correct ? "Why that's right" : "Why the right answer is right"}
                  </h4>
                  <Badge
                    tone={answer.explanation.source === "gemini" ? "cyan" : "slate"}
                    icon={answer.explanation.source === "gemini" ? Sparkles : Lightbulb}
                  >
                    {answer.explanation.source === "gemini" ? "Gemini explanation" : "Built-in explanation"}
                  </Badge>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">{answer.explanation.explanation}</p>
                {answer.explanation.misconception ? (
                  <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5 text-[13px] leading-relaxed text-amber-50/90">
                    <p className="text-[11px] font-semibold tracking-wide text-amber-200 uppercase">Common misconception</p>
                    <p className="mt-1">{answer.explanation.misconception}</p>
                  </div>
                ) : null}
                {answer.explanation.tip ? (
                  <div className="mt-3 rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] p-3.5 text-[13px] leading-relaxed text-cyan-50/90">
                    <p className="text-[11px] font-semibold tracking-wide text-cyan-200 uppercase">Try this tip</p>
                    <p className="mt-1">{answer.explanation.tip}</p>
                  </div>
                ) : null}
                {answer.explanation.notice ? (
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-500">{answer.explanation.notice}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button size="lg" onClick={advance} data-testid="revision-next">
                  {queue.length > 0 ? `Next question (${queue.length} left)` : "Finish session"}
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
                <span className="text-xs text-slate-500">
                  {queue.length > 0
                    ? "Keep going to clear the rest of the queue."
                    : "Last one — finishing saves this session to your activity log."}
                </span>
              </div>
            </div>
          ) : activeItem ? (
            /* --------------------------------------------------------------- question */
            <div className="mt-5 space-y-4" data-testid="revision-active">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#060a1a]/55 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="violet">{activeItem.topic}</Badge>
                  <Badge tone="slate" className="capitalize">{activeItem.difficulty}</Badge>
                  <Badge tone={activeItem.due_at <= new Date().toISOString() ? "amber" : "cyan"} icon={Clock}>
                    {formatDueLabel(activeItem.due_at)}
                  </Badge>
                </div>
                <span className="text-xs text-slate-400">
                  {reviewedCount + 1} of {reviewedCount + queue.length} in this run
                </span>
              </div>
              <Progress
                value={(reviewedCount / Math.max(1, reviewedCount + queue.length)) * 100}
                tone="emerald"
                size="sm"
                label="Session progress"
              />

              <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Repeat className="h-3.5 w-3.5 text-emerald-300" aria-hidden />
                    Interval {formatScore(activeItem.interval_days)} d
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="h-3.5 w-3.5 text-indigo-300" aria-hidden />
                    Ease {activeItem.ease_factor.toFixed(2)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5 text-violet-300" aria-hidden />
                    Reps {activeItem.repetitions}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <TrendingDown className="h-3.5 w-3.5 text-rose-300" aria-hidden />
                    Lapses {activeItem.lapses}
                  </span>
                </div>

                <h4
                  className="font-display mt-4 text-xl leading-snug font-semibold text-white sm:text-[22px]"
                  data-testid="revision-question"
                >
                  {activeItem.question}
                </h4>

                <div className="mt-5 grid gap-2.5" role="group" aria-label="Answer options">
                  {activeItem.options.map((option, index) => {
                    const isSelected = selectedIndex === index;
                    return (
                      <button
                        key={`${activeItem.question_id}-${index}`}
                        type="button"
                        onClick={() => setSelectedIndex(index)}
                        disabled={submitting}
                        aria-pressed={isSelected}
                        data-testid={`revision-option-${index}`}
                        data-selected={isSelected ? "true" : "false"}
                        className={cn(
                          "flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left text-sm transition-all duration-150 disabled:opacity-70",
                          isSelected
                            ? "border-indigo-400/70 bg-indigo-500/15 text-white shadow-[0_0_0_3px_rgba(99,102,241,0.15)]"
                            : "border-white/[0.09] bg-white/[0.03] text-slate-200 hover:border-white/25 hover:bg-white/[0.06]",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold",
                            isSelected
                              ? "border-indigo-300 bg-indigo-500 text-white"
                              : "border-white/15 bg-white/[0.04] text-slate-300",
                          )}
                        >
                          {OPTION_LETTERS[index] ?? index + 1}
                        </span>
                        <span className="flex-1">{option}</span>
                      </button>
                    );
                  })}
                </div>

                {submitError ? (
                  <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Review could not be submitted">
                    {submitError}
                  </InfoNote>
                ) : null}

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button
                    size="lg"
                    onClick={() => void submitReview()}
                    disabled={selectedIndex === null || submitting}
                    loading={submitting}
                    data-testid="revision-submit"
                  >
                    {submitting ? "Checking answer…" : "Submit review"}
                    {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden /> : null}
                  </Button>
                  <span className="text-xs text-slate-500">
                    Your answer updates the interval immediately — answer honestly, no peeking at notes.
                  </span>
                </div>
              </div>

              {queue.length > 1 ? (
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    Up next in the queue ({queue.length - 1} more)
                  </p>
                  <ul className="mt-2.5 space-y-1.5">
                    {queue.slice(1, 5).map((item) => (
                      <li key={item.question_id} className="flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0 flex-1 truncate text-slate-400">{item.question}</span>
                        <span className="shrink-0 rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-slate-400">
                          {item.topic}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : reviewedCount > 0 ? (
            /* ---------------------------------------------------------- queue cleared */
            <div
              className="mt-5 flex flex-col items-center rounded-2xl border border-emerald-400/20 bg-gradient-to-b from-emerald-500/[0.08] to-transparent px-5 py-9 text-center"
              data-testid="revision-complete"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-200">
                <Trophy className="h-6 w-6" aria-hidden />
              </span>
              <h4 className="font-display mt-4 text-2xl font-semibold text-white">Queue cleared</h4>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
                You reviewed <strong className="text-slate-200">{reviewedCount}</strong> question
                {reviewedCount === 1 ? "" : "s"} this run and got{" "}
                <strong className="text-emerald-200">
                  {correctCount} right ({formatScore(sessionAccuracy ?? 0)}%)
                </strong>
                . Correct answers moved further out; misses will come back sooner.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {sessionSaving ? (
                  <Badge tone="slate" icon={Loader2}>Saving session to your activity log…</Badge>
                ) : sessionSaved ? (
                  <Badge tone="emerald" icon={CheckCircle2} data-testid="revision-saved">
                    Session saved to your activity log
                  </Badge>
                ) : (
                  <Badge tone="amber" icon={AlertCircle}>Session summary not saved yet</Badge>
                )}
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {!includeUpcoming ? (
                  <Button onClick={toggleUpcoming} data-testid="revision-review-upcoming">
                    <CalendarClock className="h-4 w-4" aria-hidden />
                    Review upcoming early
                  </Button>
                ) : null}
                <Button variant="secondary" onClick={startFreshSession} data-testid="revision-check-again">
                  <RefreshCw className="h-4 w-4" aria-hidden />
                  Check for due reviews again
                </Button>
                <Link href="/assistant" className={buttonClasses("ghost", "md")}>
                  Take a quiz to add more
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
              {summary?.next_due_at ? (
                <p className="mt-4 text-xs text-slate-500">
                  Next scheduled review: {formatDueLabel(summary.next_due_at)}
                </p>
              ) : null}
            </div>
          ) : (
            /* ------------------------------------------------------------- empty queue */
            <EmptyState
              className="mt-5"
              icon={CheckCircle2}
              title={includeUpcoming ? "No questions in your schedule yet" : "Nothing due right now"}
              description={
                includeUpcoming
                  ? "Answer a quiz question and it will enter the spaced-repetition queue automatically, even if it was correct."
                  : summary && summary.tracked > 0
                    ? `All ${summary.tracked} tracked question${summary.tracked === 1 ? "" : "s"} reviewed. ${
                        summary.next_due_at ? `Next review ${formatDueLabel(summary.next_due_at)}.` : ""
                      } Turn on “Include upcoming” to review ahead of schedule, or take a quiz to add new questions.`
                    : "Your schedule is empty because no quiz questions have been answered yet. Take a short quiz in the AI Learning Assistant and every answer will be scheduled here."
              }
              action={
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {summary && summary.tracked > 0 && !includeUpcoming ? (
                    <Button onClick={toggleUpcoming} data-testid="revision-empty-upcoming">
                      <CalendarClock className="h-4 w-4" aria-hidden />
                      Include upcoming
                    </Button>
                  ) : null}
                  <Link href="/assistant" className={buttonClasses("primary", "md")}>
                    Go to Quiz Studio
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              }
            />
          )}
        </Card>

        {/* ============================================================== right column */}
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <CalendarClock className="h-4 w-4 text-emerald-300" aria-hidden />
                  Review forecast · next 7 days
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  How many questions will come due each day if you don&apos;t review early.
                </p>
              </div>
            </div>
            {summaryQuery.loading && !summary ? (
              <Skeleton className="mt-4 h-[200px] w-full rounded-2xl" />
            ) : forecastData.length === 0 ? (
              <EmptyState
                compact
                className="mt-4"
                icon={CalendarClock}
                title="No forecast yet"
                description="Answer quiz questions to start building your review schedule."
              />
            ) : (
              <div className="mt-4 rounded-2xl border border-white/[0.07] bg-[#060a1a]/50 p-3">
                <ForecastBars data={forecastData} height={190} />
              </div>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-violet-300" aria-hidden />
              Mastery distribution
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Learning is under 3 days, young is 3–20 days, mature is 21+ days.
            </p>
            {summaryQuery.loading && !summary ? (
              <Skeleton className="mt-4 h-[220px] w-full rounded-2xl" />
            ) : tracked === 0 ? (
              <EmptyState
                compact
                className="mt-4"
                icon={Layers}
                title="Nothing tracked yet"
                description="Your mastered / learning split will appear once you answer quiz questions."
              />
            ) : (
              <>
                <div className="mt-2">
                  <MasteryDonut
                    data={masteryData}
                    centerLabel="Tracked"
                    centerValue={tracked}
                    height={210}
                  />
                </div>
                <ul className="mt-2 space-y-1.5">
                  {masteryData.map((entry) => (
                    <li key={entry.name} className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 text-slate-300">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden />
                        {entry.name}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {entry.value} · {tracked > 0 ? Math.round((100 * entry.value) / tracked) : 0}%
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <History className="h-4 w-4 text-cyan-300" aria-hidden />
                  Last 7 days of reviews
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  {reviews7dTotal} review{reviews7dTotal === 1 ? "" : "s"} completed · accuracy per day
                </p>
              </div>
              <Badge tone="slate">{reviews7dTotal} reviews</Badge>
            </div>
            {summaryQuery.loading && !summary ? (
              <Skeleton className="mt-4 h-[200px] w-full rounded-2xl" />
            ) : reviews7dTotal === 0 ? (
              <EmptyState
                compact
                className="mt-4"
                icon={History}
                title="No reviews in the last 7 days"
                description="Complete a due review above and your daily review accuracy will be plotted here."
              />
            ) : (
              <div className="mt-4 rounded-2xl border border-white/[0.07] bg-[#060a1a]/50 p-3">
                <AccuracyAreaChart data={reviewsChartData} height={180} color={CHART_COLORS.cyan} name="Review accuracy" gradientId="revisionReviewFill" />
              </div>
            )}
            {summary?.next_due_at ? (
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Timer className="h-3.5 w-3.5" aria-hidden />
                Next due: {formatDueLabel(summary.next_due_at)}
              </p>
            ) : null}
          </Card>
        </div>
      </section>

      {/* ------------------------------------------------------------ neuroscience note */}
      <section className="mt-8">
        <Card className="p-5 sm:p-7">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-100">
              <BrainCircuit className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <h3 className="text-base font-semibold text-white">The neuroscience behind spaced repetition</h3>
              <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-slate-400">
                Why does reviewing at expanding intervals beat cramming? Three well-studied ideas explain most of it —
                and none of them requires a brain scan to use.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <p className="text-[11px] font-semibold tracking-wide text-cyan-300 uppercase">1 · The forgetting curve</p>
              <h4 className="mt-1.5 text-sm font-semibold text-white">Memory fades fastest right after learning</h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                Without review, retention drops steeply within hours and days. Each successful retrieval at the moment
                memory is weakening flattens the curve and slows the next decay.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <p className="text-[11px] font-semibold tracking-wide text-violet-300 uppercase">2 · The spacing effect</p>
              <h4 className="mt-1.5 text-sm font-semibold text-white">Spread-out practice beats massed practice</h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                The same total study time produces stronger long-term memory when sessions are separated by rest.
                Expanding intervals (1 day, 3 days, then longer) turn that into a concrete schedule.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <p className="text-[11px] font-semibold tracking-wide text-emerald-300 uppercase">3 · Retrieval practice</p>
              <h4 className="mt-1.5 text-sm font-semibold text-white">Recall strengthens memory more than rereading</h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                Trying to answer before seeing the solution is the “testing effect”. A small amount of effort at recall
                — desirable difficulty — makes the memory easier to retrieve later and exposes true gaps.
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-[#060a1a]/50 p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <p className="text-[12px] leading-relaxed text-slate-400">
              <span className="font-medium text-slate-200">How NeuroLearn AI adapts the schedule:</span> quality is 5
              for a fast correct answer (≤ 8 s), 4 for a slower correct one, 2 for a quick miss (≤ 15 s) and 1 for a slow
              miss. Quality 5 raises ease by +0.10, quality 4 by +0.00, and a lapse lowers it by 0.20. Ease never drops
              below 1.30 and intervals are capped at 365 days. This is a transparent study heuristic inspired by SM-2,
              not a model of your brain and not a medical or diagnostic tool.
            </p>
          </div>
        </Card>
      </section>

      <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <ListChecks className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Every review is graded on the server with the same engine as the quiz. Question options shown here come from
          the verified question record; correct answers are never sent to the browser until after you submit.
          {user.is_demo ? " The demo profile's history and schedule are simulated sample data, labelled as demo throughout." : ""}
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------- small pieces
function SummaryTile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  loading,
}: {
  icon: typeof CalendarClock;
  label: string;
  value: string;
  hint: string;
  tone: "amber" | "violet" | "emerald" | "cyan";
  loading: boolean;
}) {
  const tones: Record<string, string> = {
    amber: "border-amber-400/25 bg-amber-500/15 text-amber-200",
    violet: "border-violet-400/25 bg-violet-500/15 text-violet-200",
    emerald: "border-emerald-400/25 bg-emerald-500/15 text-emerald-200",
    cyan: "border-cyan-400/25 bg-cyan-500/15 text-cyan-200",
  };
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">{label}</p>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border", tones[tone])}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-2.5 h-8 w-16 rounded-lg" />
      ) : (
        <p className="font-display mt-1.5 text-3xl font-semibold text-white tabular-nums">{value}</p>
      )}
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{hint}</p>
    </Card>
  );
}

function ScheduleDelta({
  label,
  before,
  after,
  direction,
  hint,
}: {
  label: string;
  before: string;
  after: string;
  direction: "up" | "down" | "flat";
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
      <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      <div className="mt-1.5 flex items-center gap-2 text-base font-semibold tabular-nums">
        <span className="text-slate-400">{before}</span>
        <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden />
        <span className={direction === "up" ? "text-emerald-200" : direction === "down" ? "text-rose-200" : "text-white"}>
          {after}
        </span>
        {direction === "up" ? (
          <TrendingUp className="h-3.5 w-3.5 text-emerald-300" aria-hidden />
        ) : direction === "down" ? (
          <TrendingDown className="h-3.5 w-3.5 text-rose-300" aria-hidden />
        ) : null}
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{hint}</p>
    </div>
  );
}
