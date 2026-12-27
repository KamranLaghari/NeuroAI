"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Hand, Play, RotateCcw, Timer, Zap } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AssessmentSubmission, Difficulty } from "@/lib/types";
import { cn, formatMs, formatScore } from "@/lib/utils";
import { MetricTile, RoundProgress, SaveError, SessionResult } from "@/components/memory/shared";

interface ReactionTrial {
  rt_ms: number | null;
  false_start: boolean;
}

type Phase = "idle" | "waiting" | "go" | "feedback" | "saving" | "save_error" | "done";

const TRIALS: Record<Difficulty, number> = { easy: 4, medium: 5, hard: 6 };
const RESPONSE_WINDOW_MS = 2500;

interface FeedbackState {
  outcome: "hit" | "too_slow" | "false_start";
  rt_ms: number | null;
}

export function ReactionTime({
  userId,
  difficulty,
  onSaved,
}: {
  userId: number;
  difficulty: Difficulty;
  onSaved: (submission: AssessmentSubmission) => void;
}) {
  const totalTrials = TRIALS[difficulty];
  const [phase, setPhase] = useState<Phase>("idle");
  const [trials, setTrials] = useState<ReactionTrial[]>([]);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const trialsRef = useRef<ReactionTrial[]>([]);
  const startedAtRef = useRef(0);
  const goAtRef = useRef(0);
  const pressRef = useRef<() => void>(() => {});
  const advanceRef = useRef<(all: ReactionTrial[]) => void>(() => {});

  const setStage = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const save = useCallback(
    async (all: ReactionTrial[]) => {
      setStage("saving");
      setSaveError(null);
      try {
        const durationMs = Math.min(600_000, Math.max(1000, Math.round(performance.now() - startedAtRef.current)));
        const result = await apiRequest<AssessmentSubmission>("/api/attention/assessments", {
          method: "POST",
          body: {
            user_id: userId,
            assessment_type: "reaction_time",
            difficulty,
            duration_ms: durationMs,
            details: { trials: all },
          },
        });
        setSubmission(result);
        setStage("done");
        onSaved(result);
      } catch (error) {
        setSaveError(errorMessage(error));
        setStage("save_error");
      }
    },
    [difficulty, onSaved, setStage, userId],
  );

  const beginTrial = useCallback(() => {
    clearTimer();
    setFeedback(null);
    setStage("waiting");
    const delay = 1300 + Math.random() * 2200;
    timerRef.current = window.setTimeout(() => {
      if (phaseRef.current !== "waiting") return;
      goAtRef.current = performance.now();
      setStage("go");
      timerRef.current = window.setTimeout(() => {
        if (phaseRef.current !== "go") return;
        const next = [...trialsRef.current, { rt_ms: null, false_start: false }];
        trialsRef.current = next;
        setTrials(next);
        setFeedback({ outcome: "too_slow", rt_ms: null });
        setStage("feedback");
        timerRef.current = window.setTimeout(() => advanceRef.current(next), 1250);
      }, RESPONSE_WINDOW_MS);
    }, delay);
  }, [clearTimer, setStage]);

  const advance = useCallback(
    (all: ReactionTrial[]) => {
      if (all.length >= totalTrials) {
        void save(all);
      } else {
        beginTrial();
      }
    },
    [beginTrial, save, totalTrials],
  );
  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  const handlePress = useCallback(() => {
    const current = phaseRef.current;
    if (current === "waiting") {
      clearTimer();
      const next = [...trialsRef.current, { rt_ms: null, false_start: true }];
      trialsRef.current = next;
      setTrials(next);
      setFeedback({ outcome: "false_start", rt_ms: null });
      setStage("feedback");
      timerRef.current = window.setTimeout(() => advanceRef.current(next), 1250);
    } else if (current === "go") {
      clearTimer();
      const rt = Math.max(1, Math.round(performance.now() - goAtRef.current));
      const next = [...trialsRef.current, { rt_ms: rt, false_start: false }];
      trialsRef.current = next;
      setTrials(next);
      setFeedback({ outcome: "hit", rt_ms: rt });
      setStage("feedback");
      timerRef.current = window.setTimeout(() => advanceRef.current(next), 950);
    }
  }, [clearTimer, setStage]);

  useEffect(() => {
    pressRef.current = handlePress;
  }, [handlePress]);

  // Space / Enter also count as a tap.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" && event.code !== "Enter") return;
      const current = phaseRef.current;
      if (current !== "waiting" && current !== "go") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      event.preventDefault();
      pressRef.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function start() {
    clearTimer();
    trialsRef.current = [];
    setTrials([]);
    setFeedback(null);
    setSubmission(null);
    setSaveError(null);
    startedAtRef.current = performance.now();
    beginTrial();
  }

  const waitingOrGo = phase === "waiting" || phase === "go";
  const validRts = trials
    .filter((trial) => !trial.false_start && trial.rt_ms !== null && trial.rt_ms >= 80 && trial.rt_ms <= 3000)
    .map((trial) => trial.rt_ms as number);
  const fastestValid = validRts.length > 0 ? Math.min(...validRts) : null;

  return (
    <Card className="overflow-hidden p-5 sm:p-7" data-testid="reaction-time">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/15 text-amber-100">
            <Zap className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Reaction Time</h3>
            <p className="text-xs text-slate-400">Tap the moment the screen turns green — but not before</p>
          </div>
        </div>
        <RoundProgress
          total={totalTrials}
          current={phase === "done" ? totalTrials : Math.min(trials.length + (waitingOrGo ? 1 : 0), totalTrials)}
          label={phase === "done" ? "Complete" : `Trial ${Math.min(trials.length + (waitingOrGo ? 1 : 0), totalTrials)} of ${totalTrials}`}
        />
      </div>

      {phase === "idle" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-500/15 text-amber-200">
            <Zap className="h-6 w-6" aria-hidden />
          </span>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">{totalTrials} trials · simple visual reaction</h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            Each trial starts with a dim red stage. When it turns green, tap as fast as you can — by clicking the
            stage or pressing Space. Tapping too early counts as a false start and lowers your accuracy for the session.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge tone="amber" icon={Timer}>Wait for green</Badge>
            <Badge tone="emerald" icon={Hand}>Tap fast</Badge>
            <Badge tone="rose" icon={AlertTriangle}>False starts hurt accuracy</Badge>
          </div>
          <Button size="lg" className="mt-7" onClick={start} data-testid="reaction-start">
            <Play className="h-4 w-4" aria-hidden />
            Start Reaction Time
          </Button>
          <p className="mt-3 text-[11px] text-slate-500">
            Times below 80 ms are not counted as valid (they are anticipation, not reaction).
          </p>
        </div>
      ) : null}

      {waitingOrGo || phase === "feedback" ? (
        <div className="flex flex-col items-center">
          <button
            type="button"
            data-testid="reaction-stage"
            data-phase={phase}
            aria-label={
              phase === "waiting"
                ? "Wait for green — tap only when the stage turns green"
                : phase === "go"
                  ? "TAP NOW — the stage is green"
                  : "Trial feedback"
            }
            onPointerDown={(event) => {
              if (phase !== "waiting" && phase !== "go") return;
              if (event.pointerType === "mouse" && event.button !== 0) return;
              event.preventDefault();
              handlePress();
            }}
            className={cn(
              "relative flex min-h-[330px] w-full touch-manipulation flex-col items-center justify-center overflow-hidden rounded-3xl border text-center transition-colors duration-100 select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300",
              phase === "waiting" && "cursor-wait border-rose-400/30 bg-[radial-gradient(circle_at_50%_35%,rgba(244,63,94,0.32),rgba(76,5,25,0.55)_55%,rgba(8,10,24,0.9))]",
              phase === "go" && "cursor-pointer border-emerald-300/50 bg-[radial-gradient(circle_at_50%_35%,rgba(52,211,153,0.75),rgba(13,148,136,0.55)_55%,rgba(6,40,44,0.95))] shadow-[0_0_80px_-10px_rgba(52,211,153,0.65)]",
              phase === "feedback" && "cursor-default border-white/10 bg-[#080d20]",
            )}
          >
            {phase === "waiting" ? (
              <>
                <span className="relative flex h-20 w-20 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/20" aria-hidden />
                  <span className="relative flex h-16 w-16 items-center justify-center rounded-full border border-rose-300/40 bg-rose-500/25 text-rose-100">
                    <Timer className="h-7 w-7" aria-hidden />
                  </span>
                </span>
                <p className="font-display mt-6 text-3xl font-semibold text-white">Wait for green…</p>
                <p className="mt-2 text-sm text-rose-100/75">Keep your finger ready, but don&apos;t tap yet.</p>
              </>
            ) : null}

            {phase === "go" ? (
              <>
                <span className="relative flex h-24 w-24 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-white/25" aria-hidden />
                  <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-white/95 text-emerald-700 shadow-2xl">
                    <Zap className="h-10 w-10" aria-hidden />
                  </span>
                </span>
                <p className="font-display mt-6 text-5xl font-bold tracking-tight text-white">TAP NOW!</p>
                <p className="mt-2 text-sm font-medium text-emerald-50/90">Click the stage or press Space</p>
              </>
            ) : null}

            {phase === "feedback" && feedback ? (
              <>
                <span
                  className={cn(
                    "flex h-16 w-16 items-center justify-center rounded-2xl border",
                    feedback.outcome === "hit"
                      ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                      : "border-rose-400/30 bg-rose-500/15 text-rose-200",
                  )}
                >
                  {feedback.outcome === "hit" ? <Zap className="h-7 w-7" aria-hidden /> : <AlertTriangle className="h-7 w-7" aria-hidden />}
                </span>
                <p className="font-display mt-5 text-3xl font-semibold text-white">
                  {feedback.outcome === "hit" ? `${feedback.rt_ms} ms` : feedback.outcome === "false_start" ? "Too soon!" : "Too slow"}
                </p>
                <p className="mt-2 max-w-xs text-sm text-slate-400">
                  {feedback.outcome === "hit"
                    ? feedback.rt_ms !== null && feedback.rt_ms < 220
                      ? "Lightning fast. Next trial starting…"
                      : "Nice reaction. Next trial starting…"
                    : feedback.outcome === "false_start"
                      ? "That counted as a false start. Wait until the stage actually turns green."
                      : "The green stage timed out before a tap was recorded."}
                </p>
                <span className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-white/[0.07]">
                  <span className="block h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ animation: "shrink-bar 1.2s linear forwards" }} />
                </span>
              </>
            ) : null}
          </button>
          <p className="mt-4 text-xs text-slate-500">
            Trial {Math.min(trials.length + (waitingOrGo ? 1 : 0), totalTrials)} of {totalTrials} · completed {trials.length}
          </p>
        </div>
      ) : null}

      {phase === "saving" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-amber-400/30 border-t-amber-300" aria-hidden />
          <p className="mt-4 text-sm text-slate-300">Scoring on the server and saving your session…</p>
        </div>
      ) : null}

      {phase === "save_error" ? (
        <SaveError message={saveError ?? "Unknown error"} onRetry={() => void save(trialsRef.current)} />
      ) : null}

      {phase === "done" && submission ? (
        <SessionResult
          submission={submission}
          onRetry={start}
          rawLabel="Mean reaction time"
          rawValue={formatMs(submission.assessment.avg_response_ms)}
          retryLabel="Run again"
        >
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Trial breakdown</p>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {trials.map((trial, index) => (
              <div key={index} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-sm">
                <span className="text-slate-400">Trial {index + 1}</span>
                {trial.false_start ? (
                  <Badge tone="rose">False start</Badge>
                ) : trial.rt_ms === null ? (
                  <Badge tone="amber">No response</Badge>
                ) : (
                  <span className="font-semibold text-white tabular-nums">{trial.rt_ms} ms</span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            <MetricTile label="Valid trials" value={`${validRts.length} / ${trials.length}`} hint="80–3000 ms counted" />
            <MetricTile label="Fastest valid" value={formatMs(fastestValid)} />
            <MetricTile label="Score formula" value={formatScore(submission.assessment.score)} hint="Speed component × valid trial rate" />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Score = clamp((650 − mean RT) ÷ (650 − 220)) × (valid trials ÷ total trials) × 100. Faster and more consistent
            reactions score higher. Browser and device timing add noise of roughly 10–40 ms.
          </p>
        </SessionResult>
      ) : null}

      {phase === "done" ? (
        <div className="mt-4 flex justify-center">
          <button type="button" onClick={start} className="inline-flex items-center gap-1.5 text-xs text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Start another session from the top
          </button>
        </div>
      ) : null}
    </Card>
  );
}
