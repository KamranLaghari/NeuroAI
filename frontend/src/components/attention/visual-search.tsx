"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Play, Search, Star } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AssessmentSubmission, Difficulty } from "@/lib/types";
import { cn, formatMs, formatScore, shuffle } from "@/lib/utils";
import { MetricTile, RoundProgress, SaveError, SessionResult } from "@/components/memory/shared";

interface SearchTrial {
  correct: boolean;
  rt_ms: number;
  distractors: number;
}

interface Board {
  target: number;
  distractors: Set<number>;
  distractorCount: number;
}

type Phase = "idle" | "trial" | "feedback" | "saving" | "save_error" | "done";

const GRID = 25; // 5 x 5
const TOTAL_TRIALS = 10;
const CONFIG: Record<Difficulty, { distractors: number }> = {
  easy: { distractors: 7 },
  medium: { distractors: 11 },
  hard: { distractors: 15 },
};

export function VisualSearch({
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
  const [board, setBoard] = useState<Board | null>(null);
  const [trials, setTrials] = useState<SearchTrial[]>([]);
  const [feedback, setFeedback] = useState<{ clicked: number; correct: boolean; rt_ms: number } | null>(null);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const boardRef = useRef<Board | null>(null);
  const trialsRef = useRef<SearchTrial[]>([]);
  const startedAtRef = useRef(0);
  const shownAtRef = useRef(0);
  const advanceRef = useRef<(all: SearchTrial[]) => void>(() => {});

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
    async (all: SearchTrial[]) => {
      setStage("saving");
      setSaveError(null);
      try {
        const durationMs = Math.min(600_000, Math.max(1000, Math.round(performance.now() - startedAtRef.current)));
        const result = await apiRequest<AssessmentSubmission>("/api/attention/assessments", {
          method: "POST",
          body: {
            user_id: userId,
            assessment_type: "visual_attention",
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
    const positions = shuffle(Array.from({ length: GRID }, (_, i) => i));
    const target = positions[0];
    const distractors = new Set(positions.slice(1, 1 + config.distractors));
    const nextBoard: Board = { target, distractors, distractorCount: config.distractors };
    boardRef.current = nextBoard;
    setBoard(nextBoard);
    shownAtRef.current = performance.now();
    setStage("trial");
  }, [clearTimer, config.distractors, setStage]);

  const advance = useCallback(
    (all: SearchTrial[]) => {
      if (all.length >= TOTAL_TRIALS) {
        void save(all);
      } else {
        beginTrial();
      }
    },
    [beginTrial, save],
  );
  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  const handleCell = useCallback(
    (cell: number) => {
      if (phaseRef.current !== "trial") return;
      const current = boardRef.current;
      if (!current) return;
      clearTimer();
      const rt = Math.max(1, Math.round(performance.now() - shownAtRef.current));
      const correct = cell === current.target;
      const record: SearchTrial = { correct, rt_ms: rt, distractors: current.distractorCount };
      const next = [...trialsRef.current, record];
      trialsRef.current = next;
      setTrials(next);
      setFeedback({ clicked: cell, correct, rt_ms: rt });
      setStage("feedback");
      timerRef.current = window.setTimeout(() => advanceRef.current(next), 750);
    },
    [clearTimer, setStage],
  );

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

  const correctTrials = trials.filter((t) => t.correct);
  const meanCorrectRt = correctTrials.length ? Math.round(correctTrials.reduce((sum, t) => sum + t.rt_ms, 0) / correctTrials.length) : null;
  const fastestCorrect = correctTrials.length ? Math.min(...correctTrials.map((t) => t.rt_ms)) : null;
  const active = phase === "trial" || phase === "feedback";

  return (
    <Card className="overflow-hidden p-5 sm:p-7" data-testid="visual-search">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-100">
            <Search className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Visual Search</h3>
            <p className="text-xs text-slate-400">Find the gold star among the blue dots as quickly as you can</p>
          </div>
        </div>
        <RoundProgress
          total={TOTAL_TRIALS}
          current={phase === "done" ? TOTAL_TRIALS : Math.min(trials.length + (phase === "trial" ? 1 : 0), TOTAL_TRIALS)}
          label={phase === "done" ? "Complete" : `Trial ${Math.min(trials.length + (phase === "trial" ? 1 : 0), TOTAL_TRIALS)} of ${TOTAL_TRIALS}`}
        />
      </div>

      {phase === "idle" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-500/15 text-sky-200">
            <Search className="h-6 w-6" aria-hidden />
          </span>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">
            {TOTAL_TRIALS} searches · {config.distractors} distractors per grid
          </h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            Each grid hides one <span className="font-medium text-amber-200">gold star</span> among blue dots. Click the
            star as quickly as you can. Every search gets a fresh layout, and both accuracy and search time count
            towards your score.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge tone="amber" icon={Star}>Spot the gold star</Badge>
            <Badge tone="blue" icon={Eye}>Scan, don&apos;t hunt at random</Badge>
            <Badge tone="slate">5 × 5 grid</Badge>
          </div>
          <Button size="lg" className="mt-7" onClick={start} data-testid="visual-start">
            <Play className="h-4 w-4" aria-hidden />
            Start Visual Search
          </Button>
        </div>
      ) : null}

      {active && board ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-4 py-7 sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {phase === "trial" ? (
              <Badge tone="amber" icon={Star}>Find the gold star — trial {trials.length + 1} of {TOTAL_TRIALS}</Badge>
            ) : feedback ? (
              <Badge tone={feedback.correct ? "emerald" : "rose"}>
                {feedback.correct ? `Found it in ${feedback.rt_ms} ms` : `Not the star · ${feedback.rt_ms} ms`}
              </Badge>
            ) : null}
          </div>
          <p className="mt-2.5 text-xs text-slate-500">
            {phase === "trial" ? "Click the star as soon as you spot it." : feedback?.correct ? "Nice. Loading the next grid…" : "The real star is highlighted in green. Next grid coming up…"}
          </p>

          <div className="mt-5 grid w-full max-w-[380px] grid-cols-5 gap-1.5 sm:gap-2" data-testid="visual-grid" role="group" aria-label="Visual search grid">
            {Array.from({ length: GRID }, (_, cell) => {
              const isTarget = cell === board.target;
              const isDistractor = board.distractors.has(cell);
              const isFeedback = phase === "feedback" && feedback !== null;
              const clicked = isFeedback && feedback.clicked === cell;
              const revealTarget = isFeedback && isTarget;
              return (
                <button
                  key={`${trials.length}-${cell}`}
                  type="button"
                  disabled={phase !== "trial"}
                  data-testid={`visual-cell-${cell}`}
                  data-target={isTarget ? "true" : "false"}
                  aria-label={isTarget ? "Gold star (target)" : isDistractor ? "Blue dot (distractor)" : "Empty cell"}
                  onClick={() => handleCell(cell)}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-lg border transition-all duration-150 sm:rounded-xl",
                    phase === "trial" && "border-white/[0.07] bg-white/[0.035] hover:border-white/20 hover:bg-white/[0.06] active:scale-95",
                    phase === "trial" && !isTarget && !isDistractor && "cursor-default hover:border-white/[0.07] hover:bg-white/[0.035]",
                    isFeedback && revealTarget && "border-2 border-emerald-300/80 bg-emerald-500/15 shadow-[0_0_18px_rgba(52,211,153,0.4)]",
                    isFeedback && clicked && !feedback.correct && "border-2 border-rose-300/80 bg-rose-500/20",
                    isFeedback && !revealTarget && !(clicked && !feedback.correct) && "border-white/[0.05] bg-white/[0.02]",
                  )}
                >
                  {isTarget ? (
                    <Star
                      className={cn(
                        "h-6 w-6 sm:h-7 sm:w-7",
                        phase === "trial" || revealTarget ? "text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]" : "text-amber-300/40",
                      )}
                      fill="currentColor"
                      strokeWidth={1.2}
                      aria-hidden
                    />
                  ) : isDistractor ? (
                    <span
                      className={cn(
                        "block h-3.5 w-3.5 rounded-full sm:h-4 sm:w-4",
                        phase === "trial" || clicked ? "bg-sky-400/80 shadow-[0_0_10px_rgba(56,189,248,0.45)]" : "bg-sky-400/25",
                      )}
                      aria-hidden
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            {trials.filter((t) => t.correct).length} of {trials.length} found so far
            {meanCorrectRt !== null ? ` · mean ${meanCorrectRt} ms` : ""}
          </p>
        </div>
      ) : null}

      {phase === "saving" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-sky-400/30 border-t-sky-300" aria-hidden />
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
          rawLabel="Mean search time"
          rawValue={formatMs(submission.assessment.avg_response_ms)}
          retryLabel="Run again"
        >
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Trial breakdown</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {trials.map((trial, index) => (
              <div
                key={index}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-center",
                  trial.correct ? "border-emerald-400/25 bg-emerald-500/[0.08]" : "border-rose-400/25 bg-rose-500/[0.08]",
                )}
              >
                <p className="text-[10px] tracking-wide text-slate-500 uppercase">Trial {index + 1}</p>
                <p className={cn("mt-0.5 text-sm font-semibold tabular-nums", trial.correct ? "text-emerald-200" : "text-rose-200")}>
                  {trial.rt_ms} ms
                </p>
                <p className="text-[10px] text-slate-500">{trial.correct ? "found" : "missed"}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            <MetricTile label="Found" value={`${correctTrials.length} / ${trials.length}`} hint={`${config.distractors} distractors per grid`} />
            <MetricTile label="Fastest correct" value={formatMs(fastestCorrect)} />
            <MetricTile label="Mean correct time" value={formatMs(meanCorrectRt)} />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Score = accuracy × (0.7 + 0.3 × speed factor), where the speed factor compares your mean correct search
            time with a 700 ms–4000 ms range. Session score: {formatScore(submission.assessment.score)}.
          </p>
        </SessionResult>
      ) : null}
    </Card>
  );
}
