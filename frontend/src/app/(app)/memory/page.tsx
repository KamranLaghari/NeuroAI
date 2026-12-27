"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Brain,
  Calendar,
  Gauge,
  Grid3x3,
  Hash,
  History,
  Info,
  Lightbulb,
  ListChecks,
  ShieldAlert,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { ScoreTrendChart, CHART_COLORS } from "@/components/charts";
import { PageIntro } from "@/components/layout/app-shell";
import { NumberMemory } from "@/components/memory/number-memory";
import { PatternMemory } from "@/components/memory/pattern-memory";
import { WordMemory } from "@/components/memory/word-memory";
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  InfoNote,
  Skeleton,
} from "@/components/ui/primitives";
import { apiRequest } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { Assessment, AssessmentSubmission, Difficulty, HistoryOut, MemoryType } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import {
  MEMORY_LABELS,
  cn,
  formatDate,
  formatMs,
  formatScore,
  scoreTone,
} from "@/lib/utils";

interface ExerciseMeta {
  type: MemoryType;
  name: string;
  short: string;
  icon: LucideIcon;
  tone: string;
  iconTone: string;
  summary: string;
  steps: string[];
  unit: string;
  science: string;
}

const EXERCISES: ExerciseMeta[] = [
  {
    type: "number_memory",
    name: "Number Memory",
    short: "Numbers",
    icon: Hash,
    tone: "border-violet-400/40 bg-violet-500/15 text-violet-100",
    iconTone: "border-violet-400/25 bg-violet-500/15 text-violet-200",
    summary: "Recall a sequence of digits after it disappears. Each round adds one digit.",
    steps: [
      "A number appears on screen for a few seconds.",
      "It hides automatically — no peeking.",
      "Type the digits exactly as you remember them.",
      "4 rounds, each one digit longer than the last.",
    ],
    unit: "digits",
    science:
      "Digit span is a classic way to probe the capacity of verbal short-term memory. Most people hold roughly 5–9 digits at once, and chunking (grouping digits) is a well-known way to extend it.",
  },
  {
    type: "word_memory",
    name: "Word Memory",
    short: "Words",
    icon: BookOpen,
    tone: "border-blue-400/40 bg-blue-500/15 text-blue-100",
    iconTone: "border-blue-400/25 bg-blue-500/15 text-blue-200",
    summary: "Study a themed word list, then pick those exact words out of a mixed set.",
    steps: [
      "Study a themed list of 5, 7 or 9 words.",
      "The list hides and the same words return mixed with new ones.",
      "Select only the words you actually saw.",
      "False alarms cancel out correct picks — guessing hurts.",
    ],
    unit: "words",
    science:
      "Recognising studied items among new ones is a recognition-memory task. Adding distractors (lures) forces you to rely on a specific memory trace rather than a feeling of familiarity.",
  },
  {
    type: "pattern_memory",
    name: "Pattern Memory",
    short: "Patterns",
    icon: Grid3x3,
    tone: "border-cyan-400/40 bg-cyan-500/15 text-cyan-100",
    iconTone: "border-cyan-400/25 bg-cyan-500/15 text-cyan-200",
    summary: "Watch tiles light up on a 6×6 grid, then rebuild the pattern from memory.",
    steps: [
      "A pattern of tiles lights up on the grid.",
      "The grid clears automatically.",
      "Click the tiles you remember, then submit.",
      "3 rounds, each adding one more tile; scored by overlap (F1).",
    ],
    unit: "tiles",
    science:
      "Spatial span tasks tap visuospatial short-term memory — the same kind of temporary store you use to hold a route or a diagram in mind while doing something else.",
  },
];

const DIFFICULTIES: { value: Difficulty; label: string; hint: string }[] = [
  { value: "easy", label: "Easy", hint: "4 digits · 5 words · 4 tiles" },
  { value: "medium", label: "Medium", hint: "5 digits · 7 words · 5 tiles" },
  { value: "hard", label: "Hard", hint: "6 digits · 9 words · 6 tiles" },
];

export default function MemoryPage() {
  const { user, tz, dataVersion, bumpData } = useRequiredUser();
  const [activeType, setActiveType] = useState<MemoryType>("number_memory");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [lastSaved, setLastSaved] = useState<AssessmentSubmission | null>(null);

  const history = useAsync<HistoryOut>(
    (signal) => apiRequest<HistoryOut>("/api/memory/history", { query: { user_id: user.id, tz_offset: tz }, signal }),
    [user.id, tz, dataVersion],
  );

  const meta = EXERCISES.find((item) => item.type === activeType) ?? EXERCISES[0];

  const typeAssessments = useMemo<Assessment[]>(
    () => (history.data?.assessments ?? []).filter((item) => item.assessment_type === activeType),
    [history.data?.assessments, activeType],
  );

  const summaryByType = useMemo(() => {
    const map = new Map<string, HistoryOut["by_type"][number]>();
    for (const row of history.data?.by_type ?? []) map.set(row.assessment_type, row);
    return map;
  }, [history.data?.by_type]);

  const chartData = useMemo(
    () =>
      [...typeAssessments]
        .reverse()
        .map((item, index) => ({
          label: `${formatDate(item.created_at)} · #${index + 1}`,
          score: item.score,
          accuracy: item.accuracy,
        })),
    [typeAssessments],
  );

  const activeSummary = summaryByType.get(activeType);

  function handleSaved(submission: AssessmentSubmission) {
    setLastSaved(submission);
    history.reload();
    bumpData();
  }

  function switchType(type: MemoryType) {
    setActiveType(type);
    setLastSaved(null);
  }

  return (
    <div>
      <PageIntro
        eyebrow="Memory Training"
        title="Train your short-term recall"
        description="Three quick exercises that make working memory visible: numbers, words and spatial patterns. Each session takes one to three minutes and is scored consistently by the backend."
        icon={Brain}
      >
        {lastSaved ? (
          <Badge tone="emerald">Last session saved · {formatScore(lastSaved.assessment.score)}</Badge>
        ) : null}
      </PageIntro>

      <InfoNote tone="info" icon={ShieldAlert} className="mb-6" title="Practice, not diagnosis">
        These exercises are educational practice activities inspired by cognitive-psychology paradigms. Scores are
        simple practice metrics for these specific tasks — they are not IQ tests, medical assessments or clinical
        memory evaluations, and they do not measure brain activity.
      </InfoNote>

      {/* ------------------------------------------------------------- exercise tabs */}
      <section aria-label="Choose a memory exercise" className="mb-6 grid gap-3 sm:grid-cols-3">
        {EXERCISES.map((item) => {
          const isActive = item.type === activeType;
          const summary = summaryByType.get(item.type);
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => switchType(item.type)}
              aria-pressed={isActive}
              data-testid={`memory-tab-${item.type}`}
              className={cn(
                "group relative flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all duration-200 sm:p-5",
                isActive
                  ? "border-indigo-400/45 bg-gradient-to-br from-indigo-500/[0.18] via-violet-500/[0.08] to-transparent shadow-[0_20px_50px_-28px_rgba(99,102,241,0.95)]"
                  : "border-white/[0.08] bg-white/[0.03] hover:border-white/[0.16] hover:bg-white/[0.05]",
              )}
            >
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border", item.iconTone)}>
                <item.icon className="h-4.5 w-4.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-display text-[15px] font-semibold text-white">{item.name}</span>
                  {isActive ? <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.9)]" aria-hidden /> : null}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-400">{item.summary}</span>
                <span className="mt-2.5 block text-[11px] text-slate-500">
                  {summary && summary.attempts > 0
                    ? `${summary.attempts} attempt${summary.attempts === 1 ? "" : "s"} · best ${formatScore(summary.best_score)} · latest ${formatScore(summary.latest_score)}`
                    : "No attempts yet"}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        {/* --------------------------------------------------------- active exercise */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <Gauge className="h-4 w-4 text-indigo-300" aria-hidden />
              <span className="font-medium">Difficulty</span>
              <span className="hidden text-xs text-slate-500 sm:inline">
                {DIFFICULTIES.find((d) => d.value === difficulty)?.hint}
              </span>
            </div>
            <div className="flex rounded-xl border border-white/[0.08] bg-[#060a1a]/70 p-1" role="group" aria-label="Difficulty">
              {DIFFICULTIES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setDifficulty(item.value);
                    setLastSaved(null);
                  }}
                  aria-pressed={difficulty === item.value}
                  data-testid={`difficulty-${item.value}`}
                  className={cn(
                    "rounded-lg px-3.5 py-1.5 text-xs font-medium transition",
                    difficulty === item.value
                      ? "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow"
                      : "text-slate-400 hover:text-white",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* key forces a clean reset when the exercise/difficulty changes */}
          {activeType === "number_memory" ? (
            <NumberMemory key={`number-${difficulty}`} userId={user.id} difficulty={difficulty} onSaved={handleSaved} />
          ) : null}
          {activeType === "word_memory" ? (
            <WordMemory key={`word-${difficulty}`} userId={user.id} difficulty={difficulty} onSaved={handleSaved} />
          ) : null}
          {activeType === "pattern_memory" ? (
            <PatternMemory key={`pattern-${difficulty}`} userId={user.id} difficulty={difficulty} onSaved={handleSaved} />
          ) : null}
        </div>

        {/* ------------------------------------------------------------ side panel */}
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl border", meta.iconTone)}>
                <meta.icon className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">How {meta.name} works</h3>
                <p className="text-[11px] text-slate-500">{DIFFICULTIES.find((d) => d.value === difficulty)?.hint}</p>
              </div>
            </div>
            <ol className="mt-4 space-y-2.5">
              {meta.steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-[13px] leading-relaxed text-slate-300">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-500/15 text-[10px] font-semibold text-indigo-200">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                <Lightbulb className="h-3.5 w-3.5 text-amber-300" aria-hidden />
                Strategy tip
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                {activeType === "number_memory"
                  ? "Group digits into chunks — “482 917” is easier to hold than seven separate digits. Silent rehearsal in a rhythmic loop also helps."
                  : activeType === "word_memory"
                    ? "Bind each word to its theme with a quick mental image. At recall, rely on the specific memory — if you only feel that a word “looks familiar”, it is probably a lure."
                    : "Group lit tiles into shapes or rows instead of individual cells. Naming the shape (“an L in the top-left”) gives your memory a second handle."}
              </p>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Trophy className="h-4 w-4 text-amber-300" aria-hidden />
                {meta.name} personal best
              </h3>
              <Badge tone="slate">{activeSummary?.attempts ?? 0} attempts</Badge>
            </div>
            {activeSummary && activeSummary.attempts > 0 ? (
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
                  <p className="text-[10px] tracking-wide text-slate-500 uppercase">Best score</p>
                  <p className="font-display mt-1 text-xl font-semibold text-white tabular-nums">{formatScore(activeSummary.best_score)}</p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
                  <p className="text-[10px] tracking-wide text-slate-500 uppercase">Average</p>
                  <p className="font-display mt-1 text-xl font-semibold text-white tabular-nums">{formatScore(activeSummary.avg_score)}</p>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
                  <p className="text-[10px] tracking-wide text-slate-500 uppercase">Latest</p>
                  <p className="font-display mt-1 text-xl font-semibold text-white tabular-nums">{formatScore(activeSummary.latest_score)}</p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-[13px] leading-relaxed text-slate-400">
                Nothing recorded yet for {MEMORY_LABELS[activeType]}. Finish one session and your best, average and
                latest scores will show up here.
              </p>
            )}
            {activeSummary && activeSummary.attempts > 0 ? (
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Scores across difficulties are combined as a 0–100 practice index, so a strong Easy run and a Hard run
                can be compared at a glance. Average recall time: {formatMs(activeSummary.avg_response_ms)}.
              </p>
            ) : null}
          </Card>

          <Card className="p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-cyan-300" aria-hidden />
              Why this exercise exists
            </h3>
            <p className="mt-2.5 text-[13px] leading-relaxed text-slate-400">{meta.science}</p>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              Training one task tends to improve performance on that task. Whether gains carry over to everyday memory
              is still debated, so treat these scores as a personal practice log rather than a promise of real-world gains.
            </p>
          </Card>
        </div>
      </section>

      {/* ---------------------------------------------------------------- history */}
      <section className="mt-8">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                <History className="h-4 w-4 text-indigo-300" aria-hidden />
                Your {meta.short.toLowerCase()} history
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {history.data
                  ? `${typeAssessments.length} saved ${MEMORY_LABELS[activeType]} session${typeAssessments.length === 1 ? "" : "s"} for ${user.name}`
                  : "Loading your saved sessions…"}
              </p>
            </div>
            {user.is_demo ? <Badge tone="demo">Demo data</Badge> : null}
          </div>

          {history.error && !history.data ? (
            <ErrorState compact className="mt-4" message={history.error} onRetry={history.reload} />
          ) : history.loading && !history.data ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-56 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : typeAssessments.length === 0 ? (
            <EmptyState
              compact
              className="mt-4"
              icon={History}
              title={`No ${meta.name} sessions yet`}
              description="Complete a session above and it will be saved here with its score, accuracy and timing. Switch tabs to see your history for the other exercises."
            />
          ) : (
            <div className="mt-5 grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Score over time</p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.violet }} />Score</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.cyan }} />Accuracy</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.07] bg-[#060a1a]/50 p-3">
                  <ScoreTrendChart
                    data={chartData}
                    series={[
                      { key: "score", name: "Practice score", color: CHART_COLORS.violet },
                      { key: "accuracy", name: "Accuracy", color: CHART_COLORS.cyan, dashed: true },
                    ]}
                    height={230}
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">Recent attempts</p>
                <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#060a1a]/50">
                  <table className="w-full min-w-[420px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                        <th className="px-3.5 py-2.5 font-medium">Date</th>
                        <th className="px-3.5 py-2.5 font-medium">Difficulty</th>
                        <th className="px-3.5 py-2.5 font-medium">Score</th>
                        <th className="px-3.5 py-2.5 font-medium">Accuracy</th>
                        <th className="px-3.5 py-2.5 text-right font-medium">Avg time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {typeAssessments.slice(0, 8).map((item) => (
                        <tr key={item.id} data-testid="memory-history-row">
                          <td className="px-3.5 py-2.5 text-xs whitespace-nowrap text-slate-300">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="h-3 w-3 text-slate-500" aria-hidden />
                              {formatDate(item.created_at, { year: "numeric" })}
                              {item.is_demo ? <Badge tone="demo" className="px-1.5 py-0 text-[9px]">Demo</Badge> : null}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-slate-400 capitalize">{item.difficulty ?? "—"}</td>
                          <td className="px-3.5 py-2.5">
                            <span className={cn("font-semibold tabular-nums", scoreTone(item.score) === "cyan" ? "text-cyan-200" : scoreTone(item.score) === "violet" ? "text-violet-200" : "text-amber-200")}>
                              {formatScore(item.score)}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-xs text-slate-300 tabular-nums">{formatScore(item.accuracy)}%</td>
                          <td className="px-3.5 py-2.5 text-right text-xs text-slate-400 tabular-nums">{formatMs(item.avg_response_ms)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                  <ListChecks className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  Every row is a persisted CognitiveAssessment record; the score is recomputed on the server from your
                  raw response details when you submit. Showing the {Math.min(8, typeAssessments.length)} most recent.
                </p>
              </div>
            </div>
          )}
        </Card>
      </section>

      <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Scores: Number Memory = correct digit positions ÷ total digits. Word Memory = max(0, hits − false alarms) ÷
        words studied. Pattern Memory = mean F1 overlap per round. See the README for the full formulas.
      </div>
    </div>
  );
}
