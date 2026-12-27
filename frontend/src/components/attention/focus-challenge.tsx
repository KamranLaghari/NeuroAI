"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Hand, Play, ShieldCheck, Target, Zap } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AssessmentSubmission, Difficulty } from "@/lib/types";
import { cn, formatMs, formatScore, shuffle } from "@/lib/utils";
import { MetricTile, RoundProgress, SaveError, SessionResult } from "@/components/memory/shared";

type Stim = "go" | "nogo";

interface FocusTrial {
  stimulus: Stim;
  responded: boolean;
  rt_ms: number | null;
}

type Phase = "idle" | "fixation" | "stimulus" | "feedback" | "saving" | "save_error" | "done";

const CONFIG: Record<Difficulty, { trials: number; nogoRatio: number }> = {
  easy: { trials: 16, nogoRatio: 0.25 },
  medium: { trials: 20, nogoRatio: 0.3 },
  hard: { trials: 24, nogoRatio: 0.35 },
};
const STIMULUS_WINDOW_MS = 1000;
const HIT_RT_LIMIT_MS = 1200;

function buildSequence(total: number, nogoRatio: number): Stim[] {
  const nogoCount = Math.max(2, Math.round(total * nogoRatio));
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const seq: Stim[] = shuffle([
      ...Array.from({ length: nogoCount }, () => "nogo" as Stim),
      ...Array.from({ length: total - nogoCount }, () => "go" as Stim),
    ]);
    if (seq[0] !== "go") {
      const swapIndex = seq.findIndex((s) => s === "go");
      [seq[0], seq[swapIndex]] = [seq[swapIndex], seq[0]];
    }
    let run = 0;
    let maxRun = 0;
    for (const stim of seq) {
      run = stim === "nogo" ? run + 1 : 0;
      maxRun = Math.max(maxRun, run);
    }
    if (maxRun <= 2) return seq;
  }
  const fallback: Stim[] = Array.from({ length: total }, (_, i) => (i % 3 === 2 ? "nogo" : "go"));
  return fallback;
}

interface FocusFeedback {
  outcome: "hit" | "miss" | "correct_rejection" | "false_alarm";
  rt_ms: number | null;
  stimulus: Stim;
}

export function FocusChallenge({
  userId,
  difficulty,
  onSaved,
}: {
  userId: number;
  difficulty: Difficulty;
  onSaved: (submission: AssessmentSubmission) => void;
}) {
  const config = CONFIG[difficulty];
  const [phase, setPhase] = useState<Phase>("idle");
  const [stimulus, setStimulus] = useState<Stim | null>(null);
  const [trials, setTrials] = useState<FocusTrial[]>([]);
  const [feedback, setFeedback] = useState<FocusFeedback | null>(null);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const stimulusRef = useRef<Stim | null>(null);
  const sequenceRef = useRef<Stim[]>([]);
  const trialsRef = useRef<FocusTrial[]>([]);
  const startedAtRef = useRef(0);
  const stimAtRef = useRef(0);
  const pressRef = useRef<() => void>(() => {});
  const advanceRef = useRef<(all: FocusTrial[]) => void>(() => {});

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
    async (all: FocusTrial[]) => {
      setStage("saving");
      setSaveError(null);
      try {
        const durationMs = Math.min(600_000, Math.max(1000, Math.round(performance.now() - startedAtRef.current)));
        const result = await apiRequest<AssessmentSubmission>("/api/attention/assessments", {
          method: "POST",
          body: {
            user_id: userId,
            assessment_type: "focus_challenge",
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

  const finishTrial = useCallback(
    (record: FocusTrial) => {
      const next = [...trialsRef.current, record];
      trialsRef.current = next;
      setTrials(next);
      const outcome: FocusFeedback["outcome"] =
        record.stimulus === "go"
          ? record.responded && record.rt_ms !== null && record.rt_ms <= HIT_RT_LIMIT_MS
            ? "hit"
            : "miss"
          : record.responded
            ? "false_alarm"
            : "correct_rejection";
      setFeedback({ outcome, rt_ms: record.rt_ms, stimulus: record.stimulus });
      setStage("feedback");
      timerRef.current = window.setTimeout(() => advanceRef.current(next), 1000);
    },
    [setStage],
  );

  const beginTrial = useCallback(() => {
    clearTimer();
    setStimulus(null);
    stimulusRef.current = null;
    setFeedback(null);
    setStage("fixation");
    timerRef.current = window.setTimeout(() => {
      if (phaseRef.current !== "fixation") return;
      const nextStim = sequenceRef.current[trialsRef.current.length];
      if (!nextStim) return;
      stimulusRef.current = nextStim;
      setStimulus(nextStim);
      stimAtRef.current = performance.now();
      setStage("stimulus");
      timerRef.current = window.setTimeout(() => {
        if (phaseRef.current !== "stimulus") return;
        const stim = stimulusRef.current;
        if (!stim) return;
        finishTrial({ stimulus: stim, responded: false, rt_ms: null });
      }, STIMULUS_WINDOW_MS);
    }, 650);
  }, [clearTimer, finishTrial, setStage]);

  const advance = useCallback(
    (all: FocusTrial[]) => {
      if (all.length >= config.trials) {
        void save(all);
      } else {
        beginTrial();
      }
    },
    [beginTrial, config.trials, save],
  );
  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  const handlePress = useCallback(() => {
    if (phaseRef.current !== "stimulus") return;
    const stim = stimulusRef.current;
    if (!stim) return;
    clearTimer();
    const rt = Math.max(1, Math.round(performance.now() - stimAtRef.current));
    finishTrial({ stimulus: stim, responded: true, rt_ms: rt });
  }, [clearTimer, finishTrial]);

  useEffect(() => {
    pressRef.current = handlePress;
  }, [handlePress]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" && event.code !== "Enter") return;
      if (phaseRef.current !== "stimulus") return;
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
    sequenceRef.current = buildSequence(config.trials, config.nogoRatio);
    trialsRef.current = [];
    setTrials([]);
    setFeedback(null);
    setSubmission(null);
    setSaveError(null);
    startedAtRef.current = performance.now();
    beginTrial();
  }

  const active = phase === "fixation" || phase === "stimulus" || phase === "feedback";
  const stats = {
    hits: trials.filter((t) => t.stimulus === "go" && t.responded && t.rt_ms !== null && t.rt_ms <= HIT_RT_LIMIT_MS).length,
    misses: trials.filter((t) => t.stimulus === "go" && !(t.responded && t.rt_ms !== null && t.rt_ms <= HIT_RT_LIMIT_MS)).length,
    falseAlarms: trials.filter((t) => t.stimulus === "nogo" && t.responded).length,
    correctRejections: trials.filter((t) => t.stimulus === "nogo" && !t.responded).length,
    goTotal: trials.filter((t) => t.stimulus === "go").length,
    nogoTotal: trials.filter((t) => t.stimulus === "nogo").length,
  };

  return (
    <Card className="overflow-hidden p-5 sm:p-7" data-testid="focus-challenge">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-100">
            <Target className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Focus Challenge</h3>
            <p className="text-xs text-slate-400">Go / No-Go: respond to GO, hold back on STOP</p>
          </div>
        </div>
        <RoundProgress
          total={config.trials}
          current={phase === "done" ? config.trials : Math.min(trials.length + (phase === "fixation" || phase === "stimulus" ? 1 : 0), config.trials)}
          label={phase === "done" ? "Complete" : `Trial ${Math.min(trials.length + (phase === "fixation" || phase === "stimulus" ? 1 : 0), config.trials)} of ${config.trials}`}
        />
      </div>

      {phase === "idle" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-200">
            <Target className="h-6 w-6" aria-hidden />
          </span>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">
            {config.trials} quick trials · {Math.round(config.nogoRatio * 100)}% are STOP signals
          </h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            A shape flashes after a short fixation cross. Tap (or press Space) for every <strong className="text-emerald-200">GO</strong> circle
            as fast as you can, and do nothing when a <strong className="text-rose-200">STOP</strong> square appears. Each stimulus is
            only on screen for one second, so speed and restraint both matter.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge tone="emerald" icon={Zap}>GO → tap fast</Badge>
            <Badge tone="rose" icon={Ban}>STOP → hold back</Badge>
            <Badge tone="slate">1.0 s response window</Badge>
          </div>
          <Button size="lg" className="mt-7" onClick={start} data-testid="focus-start">
            <Play className="h-4 w-4" aria-hidden />
            Start Focus Challenge
          </Button>
        </div>
      ) : null}

      {active ? (
        <div className="flex flex-col items-center">
          <button
            type="button"
            data-testid="focus-stage"
            data-phase={phase}
            data-stimulus={stimulus ?? ""}
            aria-label={
              phase === "fixation"
                ? "Get ready"
                : phase === "stimulus"
                  ? stimulus === "go"
                    ? "GO — tap now"
                    : "STOP — do not tap"
                  : "Trial feedback"
            }
            onPointerDown={(event) => {
              if (phase !== "stimulus") return;
              if (event.pointerType === "mouse" && event.button !== 0) return;
              event.preventDefault();
              handlePress();
            }}
            className={cn(
              "relative flex min-h-[330px] w-full touch-manipulation flex-col items-center justify-center overflow-hidden rounded-3xl border text-center transition-colors duration-100 select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300",
              phase === "fixation" && "cursor-default border-white/[0.08] bg-[#070b1b]",
              phase === "stimulus" && stimulus === "go" && "cursor-pointer border-emerald-300/60 bg-[radial-gradient(circle_at_50%_40%,rgba(16,185,129,0.55),rgba(6,78,59,0.65)_55%,rgba(5,20,28,0.95))]",
              phase === "stimulus" && stimulus === "nogo" && "cursor-default border-rose-300/60 bg-[radial-gradient(circle_at_50%_40%,rgba(244,63,94,0.55),rgba(127,29,29,0.65)_55%,rgba(28,6,14,0.95))]",
              phase === "feedback" && "cursor-default border-white/10 bg-[#080d20]",
            )}
          >
            {phase === "fixation" ? (
              <>
                <span className="font-display text-6xl font-light text-slate-300" aria-hidden>+</span>
                <p className="mt-5 text-sm text-slate-400">Get ready…</p>
              </>
            ) : null}

            {phase === "stimulus" && stimulus === "go" ? (
              <>
                <span className="relative flex h-36 w-36 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-emerald-300/25" aria-hidden />
                  <span className="relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-emerald-300 to-teal-400 text-emerald-950 shadow-[0_0_60px_rgba(52,211,153,0.6)]">
                    <Zap className="h-14 w-14" strokeWidth={2.4} aria-hidden />
                  </span>
                </span>
                <p className="font-display mt-5 text-4xl font-bold tracking-wide text-white">GO</p>
                <p className="mt-1 text-sm text-emerald-50/85">Tap or press Space</p>
              </>
            ) : null}

            {phase === "stimulus" && stimulus === "nogo" ? (
              <>
                <span className="flex h-32 w-32 items-center justify-center rounded-[26px] border-2 border-rose-200/40 bg-gradient-to-br from-rose-400 to-rose-600 text-white shadow-[0_0_60px_rgba(244,63,94,0.55)]">
                  <Hand className="h-14 w-14" strokeWidth={2.3} aria-hidden />
                </span>
                <p className="font-display mt-5 text-4xl font-bold tracking-wide text-white">STOP</p>
                <p className="mt-1 text-sm text-rose-50/85">Hold back — do not tap</p>
              </>
            ) : null}

            {phase === "feedback" && feedback ? (
              <>
                <span
                  className={cn(
                    "flex h-16 w-16 items-center justify-center rounded-2xl border",
                    feedback.outcome === "hit" || feedback.outcome === "correct_rejection"
                      ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                      : "border-rose-400/30 bg-rose-500/15 text-rose-200",
                  )}
                >
                  {feedback.outcome === "hit" || feedback.outcome === "correct_rejection" ? (
                    <ShieldCheck className="h-7 w-7" aria-hidden />
                  ) : (
                    <Ban className="h-7 w-7" aria-hidden />
                  )}
                </span>
                <p className="font-display mt-5 text-2xl font-semibold text-white">
                  {feedback.outcome === "hit" && `Hit · ${feedback.rt_ms} ms`}
                  {feedback.outcome === "miss" && "Missed the GO signal"}
                  {feedback.outcome === "correct_rejection" && "Correct — you held back"}
                  {feedback.outcome === "false_alarm" && "Impulse! That was a STOP"}
                </p>
                <p className="mt-2 max-w-xs text-sm text-slate-400">
                  {feedback.outcome === "hit" && "Fast and accurate. Next trial coming up…"}
                  {feedback.outcome === "miss" && "GO signals need a tap within 1.2 seconds. Next trial coming up…"}
                  {feedback.outcome === "correct_rejection" && "Nicely inhibited. Next trial coming up…"}
                  {feedback.outcome === "false_alarm" && "Tapping on STOP counts against accuracy. Next trial coming up…"}
                </p>
                <span className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-white/[0.07]">
                  <span className="block h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ animation: "shrink-bar 1s linear forwards" }} />
                </span>
              </>
            ) : null}
          </button>
          <p className="mt-4 text-xs text-slate-500">
            Trial {Math.min(trials.length + (phase === "fixation" || phase === "stimulus" ? 1 : 0), config.trials)} of {config.trials} ·
            GO {stats.goTotal - stats.misses}/{stats.goTotal} hit · STOP {stats.correctRejections}/{stats.nogoTotal} held
          </p>
        </div>
      ) : null}

      {phase === "saving" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-400/30 border-t-emerald-300" aria-hidden />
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
          rawLabel="Response accuracy"
          rawValue={`${formatScore(submission.assessment.raw_score)}%`}
          retryLabel="Run again"
        >
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Response breakdown</p>
          <div className="grid gap-2.5 sm:grid-cols-4">
            <MetricTile label="GO hits" value={`${stats.hits} / ${stats.goTotal}`} hint="Tapped within 1.2 s" />
            <MetricTile label="GO misses" value={`${stats.misses} / ${stats.goTotal}`} hint="No tap, or too slow" />
            <MetricTile label="STOP held" value={`${stats.correctRejections} / ${stats.nogoTotal}`} hint="Correct inhibition" />
            <MetricTile label="STOP impulses" value={`${stats.falseAlarms} / ${stats.nogoTotal}`} hint="Tapped on STOP" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="emerald">Mean GO hit time: {formatMs(submission.assessment.avg_response_ms)}</Badge>
            <Badge tone="slate">Accuracy = (GO hits + STOP held) ÷ {trials.length} trials</Badge>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Score = accuracy × (0.75 + 0.25 × speed factor), where the speed factor compares your mean GO hit time with
            700 ms. A fast but impulsive session cannot score highly, and neither can a slow but cautious one.
          </p>
        </SessionResult>
      ) : null}
    </Card>
  );
}
