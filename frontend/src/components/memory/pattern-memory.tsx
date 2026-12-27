"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Grid3x3, Play, Timer } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AssessmentSubmission, Difficulty } from "@/lib/types";
import { cn, formatMs, formatScore } from "@/lib/utils";
import { PhasePill, RoundProgress, SaveError, SessionResult } from "./shared";

interface PatternRound {
  target: number[];
  selected: number[];
  response_ms: number;
}

type Phase = "idle" | "showing" | "recalling" | "feedback" | "saving" | "save_error" | "done";

const GRID = 36;
const CONFIG: Record<Difficulty, { start: number; rounds: number }> = {
  easy: { start: 4, rounds: 3 },
  medium: { start: 5, rounds: 3 },
  hard: { start: 6, rounds: 3 },
};

function randomCells(count: number): number[] {
  const pool = Array.from({ length: GRID }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, GRID - 4)).sort((a, b) => a - b);
}

export function PatternMemory({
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
  const [roundIndex, setRoundIndex] = useState(0);
  const [target, setTarget] = useState<number[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [rounds, setRounds] = useState<PatternRound[]>([]);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const recallStartRef = useRef(0);
  const roundsRef = useRef<PatternRound[]>([]);
  const aliveRef = useRef(true);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      clearTimer();
    };
  }, [clearTimer]);

  const beginRound = useCallback(
    (index: number) => {
      const tiles = Math.min(config.start + index, 14);
      const nextTarget = randomCells(tiles);
      clearTimer();
      setRoundIndex(index);
      setTarget(nextTarget);
      setSelected([]);
      setPhase("showing");
      const showMs = 500 + tiles * 620;
      timerRef.current = window.setTimeout(() => {
        setPhase("recalling");
        recallStartRef.current = performance.now();
      }, showMs);
    },
    [clearTimer, config.start],
  );

  function start() {
    clearTimer();
    roundsRef.current = [];
    setRounds([]);
    setSubmission(null);
    setSaveError(null);
    startedAtRef.current = performance.now();
    beginRound(0);
  }

  function toggle(cell: number) {
    if (phase !== "recalling") return;
    setSelected((prev) => (prev.includes(cell) ? prev.filter((c) => c !== cell) : [...prev, cell].sort((a, b) => a - b)));
  }

  function submitRecall() {
    if (phase !== "recalling") return;
    const responseMs = Math.max(0, Math.round(performance.now() - recallStartRef.current));
    const next: PatternRound[] = [...roundsRef.current, { target, selected, response_ms: responseMs }];
    roundsRef.current = next;
    setRounds(next);
    setPhase("feedback");
  }

  function continueAfterFeedback() {
    if (roundsRef.current.length < config.rounds) {
      beginRound(roundsRef.current.length);
    } else {
      void save(roundsRef.current);
    }
  }

  async function save(all: PatternRound[]) {
    setPhase("saving");
    setSaveError(null);
    try {
      const durationMs = Math.min(600_000, Math.max(1000, Math.round(performance.now() - startedAtRef.current)));
      const result = await apiRequest<AssessmentSubmission>("/api/memory/assessments", {
        method: "POST",
        body: {
          user_id: userId,
          assessment_type: "pattern_memory",
          difficulty,
          duration_ms: durationMs,
          details: { rounds: all },
        },
      });
      setSubmission(result);
      setPhase("done");
      onSaved(result);
    } catch (error) {
      setSaveError(errorMessage(error));
      setPhase("save_error");
    }
  }

  const currentRound = rounds[rounds.length - 1];
  const targetSet = new Set(target);
  const selectedSet = new Set(selected);
  const currentHits = currentRound ? currentRound.target.filter((c) => currentRound.selected.includes(c)).length : 0;
  const currentMissed = currentRound ? currentRound.target.filter((c) => !currentRound.selected.includes(c)).length : 0;
  const currentWrong = currentRound ? currentRound.selected.filter((c) => !currentRound.target.includes(c)).length : 0;
  const tilesCount = Math.min(config.start + roundIndex, 14);

  return (
    <Card className="overflow-hidden p-5 sm:p-7" data-testid="pattern-memory">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-100">
            <Grid3x3 className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Pattern Memory</h3>
            <p className="text-xs text-slate-400">Remember which tiles light up, then rebuild the pattern</p>
          </div>
        </div>
        <RoundProgress
          total={config.rounds}
          current={phase === "done" ? config.rounds : rounds.length}
          label={phase === "done" ? "Complete" : `Round ${Math.min(rounds.length + (phase === "feedback" ? 0 : 1), config.rounds)} of ${config.rounds}`}
        />
      </div>

      {phase === "idle" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-200">
            <Grid3x3 className="h-6 w-6" aria-hidden />
          </span>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">
            {config.rounds} patterns on a 6×6 grid · starting with {config.start} tiles
          </h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            A set of tiles lights up for a moment. When the grid clears, click the tiles you remember. Each round
            adds one more tile, and each round is scored by overlap (F1) between the tiles shown and the tiles you picked.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge tone="cyan" icon={Grid3x3}>Watch the tiles</Badge>
            <Badge tone="violet" icon={Check}>Rebuild the pattern</Badge>
            <Badge tone="amber" icon={Timer}>Rounds grow by one tile</Badge>
          </div>
          <Button size="lg" className="mt-7" onClick={start} data-testid="pattern-start">
            <Play className="h-4 w-4" aria-hidden />
            Start Pattern Memory
          </Button>
        </div>
      ) : null}

      {phase === "showing" || phase === "recalling" || phase === "feedback" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-4 py-7 sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {phase === "showing" ? (
              <PhasePill tone="cyan" pulse>
                Watch · {tilesCount} tiles · Round {roundIndex + 1} of {config.rounds}
              </PhasePill>
            ) : null}
            {phase === "recalling" ? (
              <PhasePill tone="indigo" pulse>
                Recall · click the {tilesCount} tiles you saw · {selected.length} selected
              </PhasePill>
            ) : null}
            {phase === "feedback" && currentRound ? (
              <>
                <Badge tone="emerald" icon={Check}>{currentHits} tiles correct</Badge>
                <Badge tone="amber">{currentMissed} missed</Badge>
                <Badge tone="rose">{currentWrong} wrong</Badge>
              </>
            ) : null}
          </div>

          <p className="mt-4 text-center text-sm text-slate-400">
            {phase === "showing"
              ? "Memorise the glowing tiles. The grid resets automatically."
              : phase === "recalling"
                ? "Tap tiles to toggle them, then submit your pattern."
                : "Green = correct tile · amber ring = you missed it · red = tile wasn't lit."}
          </p>

          <div
            className="mt-5 grid w-full max-w-[380px] grid-cols-6 gap-1.5 sm:gap-2"
            data-testid="pattern-grid"
            role="group"
            aria-label="Pattern memory grid"
          >
            {Array.from({ length: GRID }, (_, cell) => {
              const inTarget = targetSet.has(cell);
              const isSelected = selectedSet.has(cell);
              const isFeedback = phase === "feedback";
              const hit = inTarget && isSelected;
              const missed = inTarget && !isSelected;
              const wrong = !inTarget && isSelected;
              return (
                <button
                  key={cell}
                  type="button"
                  disabled={phase !== "recalling"}
                  aria-pressed={phase === "recalling" ? isSelected : undefined}
                  aria-label={`Tile ${cell + 1}`}
                  data-testid={`pattern-cell-${cell}`}
                  data-lit={inTarget ? "true" : "false"}
                  data-state={isFeedback ? (hit ? "hit" : missed ? "missed" : wrong ? "wrong" : "idle") : isSelected ? "selected" : inTarget && phase === "showing" ? "lit" : "idle"}
                  onClick={() => toggle(cell)}
                  className={cn(
                    "aspect-square rounded-lg border transition-all duration-200 sm:rounded-xl",
                    phase === "showing" && inTarget &&
                      "scale-[1.04] border-cyan-200/70 bg-gradient-to-br from-violet-400 via-indigo-400 to-cyan-300 shadow-[0_0_20px_rgba(103,232,249,0.65)]",
                    phase === "showing" && !inTarget && "border-white/[0.05] bg-white/[0.025]",
                    phase === "recalling" && !isSelected && "cursor-pointer border-white/[0.09] bg-white/[0.04] hover:border-indigo-300/50 hover:bg-indigo-500/15 active:scale-95",
                    phase === "recalling" && isSelected && "scale-[1.03] border-cyan-200/70 bg-gradient-to-br from-violet-500/80 to-cyan-400/80 shadow-[0_0_16px_rgba(103,232,249,0.45)]",
                    phase === "feedback" && hit && "border-emerald-300/70 bg-emerald-400/70",
                    phase === "feedback" && missed && "border-2 border-amber-300/80 bg-amber-400/15 ring-2 ring-amber-300/15",
                    phase === "feedback" && wrong && "border-rose-300/70 bg-rose-500/65",
                    phase === "feedback" && !hit && !missed && !wrong && "border-white/[0.05] bg-white/[0.025]",
                  )}
                />
              );
            })}
          </div>

          {phase === "showing" ? (
            <div className="mt-6 h-1.5 w-56 overflow-hidden rounded-full bg-white/[0.07]">
              <div
                key={roundIndex}
                className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-violet-400"
                style={{ animation: `shrink-bar ${500 + tilesCount * 620}ms linear forwards` }}
              />
            </div>
          ) : null}

          {phase === "recalling" ? (
            <div className="mt-6 flex flex-col items-center gap-2">
              <Button size="lg" onClick={submitRecall} data-testid="pattern-submit">
                Submit pattern ({selected.length} selected)
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
              <button
                type="button"
                onClick={() => setSelected([])}
                disabled={selected.length === 0}
                className="text-xs text-slate-400 underline-offset-4 transition hover:text-slate-200 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
              >
                Clear selection
              </button>
            </div>
          ) : null}

          {phase === "feedback" && currentRound ? (
            <div className="mt-6 flex flex-col items-center gap-2">
              <Button size="lg" onClick={continueAfterFeedback} data-testid="pattern-continue">
                {roundsRef.current.length < config.rounds ? `Next pattern (${roundsRef.current.length + 1} of ${config.rounds})` : "See my results"}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Timer className="h-3.5 w-3.5" aria-hidden />
                Rebuilt in {formatMs(currentRound.response_ms)}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {phase === "saving" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" aria-hidden />
          <p className="mt-4 text-sm text-slate-300">Scoring on the server and saving your session…</p>
        </div>
      ) : null}

      {phase === "save_error" ? (
        <SaveError message={saveError ?? "Unknown error"} onRetry={() => void save(roundsRef.current)} />
      ) : null}

      {phase === "done" && submission ? (
        <SessionResult
          submission={submission}
          onRetry={start}
          rawLabel="Exact pattern span"
          rawValue={`${submission.assessment.raw_score ?? 0} tiles`}
          retryLabel="Play again"
        >
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Round breakdown</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                  <th className="pb-2 font-medium">Round</th>
                  <th className="pb-2 font-medium">Tiles lit</th>
                  <th className="pb-2 font-medium">Correct</th>
                  <th className="pb-2 font-medium">Missed / wrong</th>
                  <th className="pb-2 font-medium">F1</th>
                  <th className="pb-2 text-right font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rounds.map((round, index) => {
                  const hits = round.target.filter((c) => round.selected.includes(c)).length;
                  const denom = round.target.length + round.selected.length;
                  const f1 = denom ? (2 * hits) / denom : 0;
                  return (
                    <tr key={index}>
                      <td className="py-2.5 text-slate-400">{index + 1}</td>
                      <td className="py-2.5 text-slate-200">{round.target.length}</td>
                      <td className="py-2.5 text-emerald-300">{hits}</td>
                      <td className="py-2.5 text-amber-300">
                        {round.target.length - hits} / {round.selected.length - hits}
                      </td>
                      <td className="py-2.5 text-slate-200 tabular-nums">{(f1 * 100).toFixed(0)}%</td>
                      <td className="py-2.5 text-right text-xs text-slate-500">{formatMs(round.response_ms)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Session score: {formatScore(submission.assessment.score)} = mean F1 across rounds × 100, where F1 = 2 × overlap ÷ (tiles lit + tiles selected).
          </p>
        </SessionResult>
      ) : null}
    </Card>
  );
}
