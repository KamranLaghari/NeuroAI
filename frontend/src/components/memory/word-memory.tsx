"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, EyeOff, Play, RotateCcw, Sparkles, Timer, X } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AssessmentSubmission, Difficulty, WordSet, WordSetsOut } from "@/lib/types";
import { cn, formatMs, formatScore, shuffle } from "@/lib/utils";
import { PhasePill, RoundProgress, SaveError, SessionResult } from "./shared";

interface WordRound {
  studied: string[];
  selected: string[];
  response_ms: number;
}

type Phase = "idle" | "loading" | "load_error" | "studying" | "recalling" | "feedback" | "saving" | "save_error" | "done";

const ROUNDS = 2;

function classify(studied: string[], selected: string[]) {
  const studiedSet = new Set(studied.map((w) => w.trim().toLowerCase()));
  const selectedSet = new Set(selected.map((w) => w.trim().toLowerCase()));
  const hits = studied.filter((w) => selectedSet.has(w.toLowerCase()));
  const missed = studied.filter((w) => !selectedSet.has(w.toLowerCase()));
  const falseAlarms = selected.filter((w) => !studiedSet.has(w.toLowerCase()));
  return { hits, missed, falseAlarms };
}

export function WordMemory({
  userId,
  difficulty,
  onSaved,
}: {
  userId: number;
  difficulty: Difficulty;
  onSaved: (submission: AssessmentSubmission) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [sets, setSets] = useState<WordSet[]>([]);
  const [setSource, setSetSource] = useState("builtin");
  const [setNotice, setSetNotice] = useState<string | null>(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [rounds, setRounds] = useState<WordRound[]>([]);
  const [submission, setSubmission] = useState<AssessmentSubmission | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const recallStartRef = useRef(0);
  const roundsRef = useRef<WordRound[]>([]);
  const setsRef = useRef<WordSet[]>([]);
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
    (index: number, allSets: WordSet[]) => {
      const set = allSets[index];
      if (!set) return;
      clearTimer();
      setRoundIndex(index);
      setCandidates(shuffle([...set.words, ...set.distractors]));
      setSelected([]);
      setPhase("studying");
      const showMs = 1400 + set.words.length * 850;
      timerRef.current = window.setTimeout(() => {
        setPhase("recalling");
        recallStartRef.current = performance.now();
      }, showMs);
    },
    [clearTimer],
  );

  async function prepare() {
    setPhase("loading");
    setLoadError(null);
    setSetNotice(null);
    setSubmission(null);
    try {
      const data = await apiRequest<WordSetsOut>("/api/memory/word-sets", {
        query: { user_id: userId, difficulty, count: ROUNDS, prefer_ai: "true" },
      });
      if (!aliveRef.current) return;
      setSets(data.sets);
      setsRef.current = data.sets;
      setSetSource(data.source);
      setSetNotice(data.notice);
      roundsRef.current = [];
      setRounds([]);
      startedAtRef.current = performance.now();
      beginRound(0, data.sets);
    } catch (error) {
      if (!aliveRef.current) return;
      setLoadError(errorMessage(error));
      setPhase("load_error");
    }
  }

  function toggle(word: string) {
    if (phase !== "recalling") return;
    setSelected((prev) => (prev.includes(word) ? prev.filter((w) => w !== word) : [...prev, word]));
  }

  function submitRecall() {
    if (phase !== "recalling") return;
    const set = setsRef.current[roundIndex];
    if (!set) return;
    const responseMs = Math.max(0, Math.round(performance.now() - recallStartRef.current));
    const next: WordRound[] = [...roundsRef.current, { studied: set.words, selected, response_ms: responseMs }];
    roundsRef.current = next;
    setRounds(next);
    setPhase("feedback");
  }

  function continueAfterFeedback() {
    if (roundsRef.current.length < Math.min(ROUNDS, setsRef.current.length)) {
      beginRound(roundsRef.current.length, setsRef.current);
    } else {
      void save(roundsRef.current);
    }
  }

  async function save(all: WordRound[]) {
    setPhase("saving");
    setSaveError(null);
    try {
      const durationMs = Math.min(600_000, Math.max(1000, Math.round(performance.now() - startedAtRef.current)));
      const result = await apiRequest<AssessmentSubmission>("/api/memory/assessments", {
        method: "POST",
        body: {
          user_id: userId,
          assessment_type: "word_memory",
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

  const currentSet = sets[roundIndex];
  const currentRound = rounds[rounds.length - 1];
  const feedback = currentRound ? classify(currentRound.studied, currentRound.selected) : null;

  return (
    <Card className="overflow-hidden p-5 sm:p-7" data-testid="word-memory">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/15 text-blue-100">
            <BookOpen className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Word Memory</h3>
            <p className="text-xs text-slate-400">Study a word list, then pick those words out of a mixed set</p>
          </div>
        </div>
        <RoundProgress
          total={ROUNDS}
          current={phase === "done" ? ROUNDS : rounds.length}
          label={phase === "done" ? "Complete" : `Round ${Math.min(rounds.length + (phase === "feedback" ? 0 : 1), ROUNDS)} of ${ROUNDS}`}
        />
      </div>

      {phase === "idle" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-400/25 bg-blue-500/15 text-blue-200">
            <BookOpen className="h-6 w-6" aria-hidden />
          </span>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">
            {ROUNDS} word sets · {difficulty === "easy" ? "5" : difficulty === "medium" ? "7" : "9"} words each
          </h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
            A themed list of words appears briefly, then hides. On the next screen you&apos;ll see those words mixed
            with an equal number of new ones — select only the words you studied. Guessing is penalised: each false
            alarm cancels out a correct pick.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge tone="blue" icon={BookOpen}>Study the words</Badge>
            <Badge tone="cyan" icon={EyeOff}>The list hides</Badge>
            <Badge tone="violet" icon={Check}>Pick only what you saw</Badge>
          </div>
          <Button size="lg" className="mt-7" onClick={() => void prepare()} data-testid="word-start">
            <Play className="h-4 w-4" aria-hidden />
            Load words &amp; start
          </Button>
          <p className="mt-3 text-[11px] text-slate-500">
            Word sets come from Gemini when a key is configured, otherwise from the built-in bank.
          </p>
        </div>
      ) : null}

      {phase === "loading" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-300" aria-hidden />
          <p className="mt-4 text-sm text-slate-300">Preparing your word sets…</p>
          <p className="mt-1 text-xs text-slate-500">Asking Gemini for fresh words, or using the built-in bank.</p>
        </div>
      ) : null}

      {phase === "load_error" ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/[0.07] px-5 py-8 text-center">
          <p className="text-sm font-semibold text-rose-100">Could not load word sets</p>
          <p className="max-w-md text-sm text-rose-100/75">{loadError}</p>
          <Button variant="secondary" size="sm" onClick={() => void prepare()}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Try again
          </Button>
        </div>
      ) : null}

      {phase === "studying" && currentSet ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-9 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <PhasePill tone="indigo" pulse>
              Study · Round {roundIndex + 1} of {ROUNDS}
            </PhasePill>
            <Badge tone={setSource === "gemini" ? "cyan" : "slate"} icon={setSource === "gemini" ? Sparkles : undefined}>
              {setSource === "gemini" ? "Gemini word set" : "Built-in word set"} · {currentSet.theme}
            </Badge>
          </div>
          <p className="mt-5 text-xs tracking-wide text-slate-400 uppercase">Remember these {currentSet.words.length} words</p>
          <div className="mt-4 grid w-full max-w-2xl grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="word-study-list">
            {currentSet.words.map((word, index) => (
              <span
                key={`${word}-${index}`}
                className="animate-pop flex h-14 items-center justify-center rounded-xl border border-blue-400/25 bg-gradient-to-b from-blue-500/15 to-indigo-500/10 px-3 font-display text-lg font-semibold tracking-wide text-white shadow-[0_10px_30px_-18px_rgba(59,130,246,0.9)]"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                {word}
              </span>
            ))}
          </div>
          <div className="mt-7 h-1.5 w-56 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              key={`${roundIndex}-${currentSet.id}`}
              className="h-full rounded-full bg-gradient-to-r from-blue-400 to-violet-400"
              style={{ animation: `shrink-bar ${1400 + currentSet.words.length * 850}ms linear forwards` }}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500">The list hides automatically. Next you&apos;ll pick these words out of a mixed set.</p>
        </div>
      ) : null}

      {phase === "recalling" && currentSet ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-9 text-center">
          <PhasePill tone="cyan" pulse>
            Recall · Round {roundIndex + 1} of {ROUNDS}
          </PhasePill>
          <h4 className="font-display mt-4 text-xl font-semibold text-white">Which words did you just study?</h4>
          <p className="mt-1.5 max-w-md text-sm text-slate-400">
            Select every word you remember from the list. {currentSet.words.length} of these {candidates.length} words
            were on it — the rest are new.
          </p>
          <div className="mt-6 grid w-full max-w-2xl grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="word-options">
            {candidates.map((word) => {
              const isSelected = selected.includes(word);
              return (
                <button
                  key={word}
                  type="button"
                  onClick={() => toggle(word)}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex h-13 min-h-12 items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left font-display text-base font-medium transition-all duration-150 active:scale-[0.98]",
                    isSelected
                      ? "border-cyan-300/60 bg-cyan-500/15 text-white shadow-[0_0_0_3px_rgba(34,211,238,0.12)]"
                      : "border-white/[0.1] bg-white/[0.04] text-slate-200 hover:border-white/25 hover:bg-white/[0.075]",
                  )}
                >
                  <span className="truncate">{word}</span>
                  <span
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition",
                      isSelected ? "border-cyan-300 bg-cyan-400 text-slate-950" : "border-white/20 bg-white/[0.03] text-transparent",
                    )}
                    aria-hidden
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" onClick={submitRecall} data-testid="word-submit">
              Submit recall · {selected.length} selected
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
          <p className="mt-3 text-xs text-slate-500">Take your time — there is no timer on the recall step.</p>
        </div>
      ) : null}

      {phase === "feedback" && currentRound && feedback ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-9 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge tone="emerald" icon={Check}>{feedback.hits.length} remembered</Badge>
            <Badge tone="amber" icon={EyeOff}>{feedback.missed.length} missed</Badge>
            <Badge tone="rose" icon={X}>{feedback.falseAlarms.length} not on the list</Badge>
          </div>

          <div className="mt-6 grid w-full max-w-2xl gap-3 text-left sm:grid-cols-3">
            <FeedbackGroup title="Remembered" tone="emerald" words={feedback.hits} empty="No hits this round" />
            <FeedbackGroup title="On the list, missed" tone="amber" words={feedback.missed} empty="Nothing missed" />
            <FeedbackGroup title="Picked but not on it" tone="rose" words={feedback.falseAlarms} empty="No false alarms" />
          </div>

          <p className="mt-5 inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Timer className="h-3.5 w-3.5" aria-hidden />
            Recall took {formatMs(currentRound.response_ms)} · score uses (hits − false alarms) ÷ {currentRound.studied.length} studied words
          </p>
          <Button size="lg" className="mt-6" onClick={continueAfterFeedback} data-testid="word-continue">
            {roundsRef.current.length < Math.min(ROUNDS, setsRef.current.length)
              ? `Next word set (${roundsRef.current.length + 1} of ${ROUNDS})`
              : "See my results"}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : null}

      {phase === "saving" ? (
        <div className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-[#060a1a]/60 px-5 py-14 text-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-blue-400/30 border-t-blue-300" aria-hidden />
          <p className="mt-4 text-sm text-slate-300">Scoring on the server and saving your session…</p>
        </div>
      ) : null}

      {phase === "save_error" ? (
        <SaveError message={saveError ?? "Unknown error"} onRetry={() => void save(roundsRef.current)} />
      ) : null}

      {phase === "done" && submission ? (
        <SessionResult
          submission={submission}
          onRetry={() => void prepare()}
          rawLabel="Total hits"
          rawValue={`${submission.assessment.raw_score ?? 0} words`}
          retryLabel="Play again"
        >
          <p className="mb-3 text-xs font-semibold tracking-[0.16em] text-slate-500 uppercase">Round breakdown</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                  <th className="pb-2 font-medium">Round</th>
                  <th className="pb-2 font-medium">Words shown</th>
                  <th className="pb-2 font-medium">Hits</th>
                  <th className="pb-2 font-medium">False alarms</th>
                  <th className="pb-2 text-right font-medium">Recall time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rounds.map((round, index) => {
                  const stats = classify(round.studied, round.selected);
                  return (
                    <tr key={index}>
                      <td className="py-2.5 text-slate-400">{index + 1}</td>
                      <td className="py-2.5 text-slate-200">{round.studied.length}</td>
                      <td className="py-2.5 text-emerald-300">{stats.hits.length}</td>
                      <td className="py-2.5 text-rose-300">{stats.falseAlarms.length}</td>
                      <td className="py-2.5 text-right text-xs text-slate-500">{formatMs(round.response_ms)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            Session score: {formatScore(submission.assessment.score)} = max(0, hits − false alarms) ÷ words shown, across both rounds.
          </p>
        </SessionResult>
      ) : null}

      {setNotice && phase !== "idle" && phase !== "done" && setSource !== "gemini" ? (
        <p className="mt-4 text-[11px] leading-relaxed text-slate-500">{setNotice}</p>
      ) : null}
    </Card>
  );
}

function FeedbackGroup({
  title,
  tone,
  words,
  empty,
}: {
  title: string;
  tone: "emerald" | "amber" | "rose";
  words: string[];
  empty: string;
}) {
  const tones = {
    emerald: "border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-100",
    amber: "border-amber-400/25 bg-amber-500/[0.08] text-amber-100",
    rose: "border-rose-400/25 bg-rose-500/[0.08] text-rose-100",
  } as const;
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
      <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{title}</p>
      {words.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">{empty}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {words.map((word) => (
            <span key={word} className={cn("rounded-lg border px-2 py-0.5 text-xs font-medium", tones[tone])}>
              {word}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
