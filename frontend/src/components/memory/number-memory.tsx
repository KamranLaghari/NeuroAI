"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, Hash, Keyboard, Play, Timer } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AssessmentSubmission, Difficulty } from "@/lib/types";
import { cn, formatMs, formatScore } from "@/lib/utils";
import { PhasePill, RoundProgress, SaveError, SessionResult } from "./shared";

interface NumberRound {
  expected: string;
  entered: string;
  response_ms: number;
}

type Phase = "idle" | "showing" | "recalling" | "feedback" | "saving" | "save_error" | "done";

const CONFIG: Record<Difficulty, { start: number; rounds: number }> = {
  easy: { start: 4, rounds: 4 },
  medium: { start: 5, rounds: 4 },
  hard: { start: 6, rounds: 4 },
};

function randomDigits(count: number): string {
  let out = String(1 + Math.floor(Math.random() * 9));
  for (let i = 1; i < count; i += 1) out += String(Math.floor(Math.random() * 10));
  return out;
}

function DigitTiles({ value, compare }: { value: string; compare?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2" aria-label={compare ? undefined : "Number to memorise"}>
      {value.split("").map((digit, index) => {
        const status = compare === undefined ? "neutral" : compare[index] === undefined ? "missing" : compare[index] === digit ? "match" : "miss";
        return (
          <span
            key={`${index}-${digit}`}
            className={cn(
              "animate-pop flex h-14 w-10 items-center justify-center rounded-xl border font-display text-3xl font-semibold tabular-nums sm:h-20 sm:w-14 sm:text-5xl",
              status === "neutral" && "border-indigo-400/30 bg-gradient-to-b from-indigo-500/20 to-violet-500/10 text-white shadow-[0_10px_30px_-14px_rgba(99,102,241,0.9)]",
              status === "match" && "border-emerald-400/40 bg-emerald-500/15 text-emerald-100",
              status === "miss" && "border-rose-400/40 bg-rose-500/15 text-rose-100",
              status === "missing" && "border-white/10 bg-white/[0.03] text-slate-500",
            )}
            style={{ animationDelay: `${index * 45}ms` }}
          >
            {digit}
          </span>
        );
      })}
    </div>
  );
}

export function NumberMemory({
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
  const [sequence, setSequence] = useState("");
  const [entered, setEntered] = useState("");
  const [roundIndex, setRoundIndex] = useState(0);
  const [rounds, setRounds] = useState<NumberRound[]>([]);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const recallStartRef = useRef(0);
  const roundsRef = useRef<NumberRound[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const beginRound = useCallback(
    (index: number) => {
      const digits = Math.min(20, config.start + index);
      const next = randomDigits(digits);
      setRoundIndex(index);
      setSequence(next);
      setEntered("");
      setPhase("showing");
      clearTimer();
      const showMs = 900 + digits * 850;
      timerRef.current = window.setTimeout(() => {
        setPhase("recalling");
        recallStartRef.current = performance.now();
      }, showMs);
    },
    [clearTimer, config.start],
  );

  // Reset whenever the difficulty changes or the component unmounts.
  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  useEffect(() => {
    if (phase === "recalling") inputRef.current?.focus();
  }, [phase, roundIndex]);

  function start() {
    clearTimer();
    roundsRef.current = [];
    setRounds([]);
    setRoundIndex(0);
    setEntered("");
    setSubmission(null);
    setSaveError(null);
    startedAtRef.current = performance.now();
    beginRound(0);
  }

  const save = useCallback(
    async (all: NumberRound[]) => {
      setPhase("saving");
      setSaveError(null);
      try {
        const durationMs = Math.min(600_000, Math.max(1000, Math.round(performance.now() - startedAtRef.current)));
        const result = await apiRequest<AssessmentSubmission>("/api/memory/assessments", {
          method: "POST",
          body: {
            user_id: userId,
            assessment_type: "number_memory",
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
    },
    [userId, difficulty, onSaved],
  );

  const submitRecall = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      if (phase !== "recalling" || entered.length === 0) return;
      const responseMs = Math.max(0, Math.round(performance.now() - recallStartRef.current));
      const next: NumberRound[] = [...roundsRef.current, { expected: sequence, entered, response_ms: responseMs }];
      roundsRef.current = next;
      setRounds(next);
      setPhase("feedback");
    },
    [phase, entered, sequence],
  );

  const continueAfterFeedback = useCallback(() => {
    if (rounds.length < config.rounds) {
      beginRound(rounds.length);
    } else {
      void save(rounds);
    }
  }, [rounds, config.rounds, beginRound, save]);

  const current = rounds[rounds.length - 1];
  const digitCount = Math.min(20, config.start + roundIndex);

  return (
    <Card className="overflow-hidden p-5 sm:p-7" data-testid="number-memory">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/15 text-violet-100">
            <Hash className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Number Memory</h3>
            <p className="text-xs text-slate-400">See the digits, then type them back from memory</p>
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
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/25 bg-violet-500/15 text-violet-200">
            <Hash className="h-6 w-6" aria-hidden />
          </span>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">
            {config.rounds} rounds · starting at {config.start} digits
          </h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            Each number appears for a few seconds and then disappears. Type exactly what you saw. Every round adds
            one more digit, and your score reflects how many digit positions you recalled correctly.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge tone="violet" icon={Eye}>Memorise</Badge>
            <Badge tone="cyan" icon={EyeOff}>Number hides</Badge>
            <Badge tone="emerald" icon={Keyboard}>Type from memory</Badge>
          </div>
          <Button size="lg" className="mt-7" onClick={start} data-testid="number-start">
            <Play className="h-4 w-4" aria-hidden />
            Start Number Memory
          </Button>
        </div>
      ) : null}

      {phase === "showing" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <PhasePill tone="indigo" pulse>
            Memorise · {digitCount} digits · Round {roundIndex + 1} of {config.rounds}
          </PhasePill>
          <p className="mt-6 text-xs tracking-wide text-slate-400 uppercase">Study this number</p>
          <div className="mt-4" data-testid="number-sequence" data-sequence={sequence}>
            <DigitTiles value={sequence} />
          </div>
          <div className="mt-7 h-1.5 w-56 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              key={`${sequence}-${roundIndex}`}
              className="h-full rounded-full bg-gradient-to-r from-violet-400 to-cyan-300"
              style={{ animation: `shrink-bar ${900 + digitCount * 850}ms linear forwards` }}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500">The number hides automatically. Get ready to type.</p>
        </div>
      ) : null}

      {phase === "recalling" ? (
        <form onSubmit={submitRecall} className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <PhasePill tone="cyan" pulse>
            Recall · Round {roundIndex + 1} of {config.rounds}
          </PhasePill>
          <label htmlFor="number-recall-input" className="mt-6 text-sm font-medium text-slate-200">
            What number did you see?
          </label>
          <input
            id="number-recall-input"
            ref={inputRef}
            value={entered}
            onChange={(event) => setEntered(event.target.value.replace(/\D/g, "").slice(0, 20))}
            inputMode="numeric"
            autoComplete="off"
            placeholder={"_".repeat(digitCount)}
            className="mt-4 w-full max-w-sm rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-4 text-center font-display text-3xl font-semibold tracking-[0.28em] text-white tabular-nums outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:bg-white/[0.07] focus:shadow-[0_0_0_4px_rgba(34,211,238,0.12)]"
            aria-describedby="number-recall-help"
            data-testid="number-input"
          />
          <p id="number-recall-help" className="mt-2.5 text-xs text-slate-500">
            {entered.length} digit{entered.length === 1 ? "" : "s"} entered · the number had {digitCount}
          </p>
          <Button type="submit" size="lg" className="mt-6" disabled={entered.length === 0} data-testid="number-submit">
            Submit recall
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </form>
      ) : null}

      {phase === "feedback" && current ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-9 text-center">
          <PhasePill tone={current.expected === current.entered ? "emerald" : "amber"}>
            {current.expected === current.entered
              ? "Exact match"
              : `${current.expected.split("").filter((d, i) => current.entered[i] === d).length} of ${current.expected.length} digits in the right place`}
          </PhasePill>

          <div className="mt-6 w-full max-w-2xl space-y-4">
            <div>
              <p className="mb-2 text-[11px] tracking-[0.16em] text-slate-500 uppercase">What you saw</p>
              <DigitTiles value={current.expected} />
            </div>
            <div>
              <p className="mb-2 text-[11px] tracking-[0.16em] text-slate-500 uppercase">What you typed</p>
              <DigitTiles value={current.entered} compare={current.expected} />
            </div>
          </div>

          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Timer className="h-3.5 w-3.5" aria-hidden />
            Recalled in {formatMs(current.response_ms)}
          </p>
          <Button size="lg" className="mt-6" onClick={continueAfterFeedback} data-testid="number-continue">
            {rounds.length < config.rounds ? `Next number (${rounds.length + 1} of ${config.rounds})` : "See my results"}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : null}

      {phase === "saving" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-violet-400/30 border-t-violet-300" aria-hidden />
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
          rawLabel="Longest exact span"
          rawValue={`${submission.assessment.raw_score ?? 0} digits`}
          retryLabel="Play again"
        >
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Round breakdown</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                  <th className="pb-2 font-medium">Round</th>
                  <th className="pb-2 font-medium">Shown</th>
                  <th className="pb-2 font-medium">You typed</th>
                  <th className="pb-2 font-medium">Matched</th>
                  <th className="pb-2 text-right font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rounds.map((round, index) => {
                  const matched = round.expected.split("").filter((d, i) => round.entered[i] === d).length;
                  return (
                    <tr key={index}>
                      <td className="py-2.5 text-slate-400">{index + 1}</td>
                      <td className="py-2.5 font-mono tracking-widest text-slate-200">{round.expected}</td>
                      <td className="py-2.5 font-mono tracking-widest text-slate-200">{round.entered}</td>
                      <td className="py-2.5">
                        <span className={round.expected === round.entered ? "text-emerald-300" : "text-amber-300"}>
                          {matched}/{round.expected.length} {round.expected === round.entered ? "· exact" : ""}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-xs text-slate-500">{formatMs(round.response_ms)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Session score: {formatScore(submission.assessment.score)} = correct digit positions ÷ total digits across all rounds.
          </p>
        </SessionResult>
      ) : null}
    </Card>
  );
}
