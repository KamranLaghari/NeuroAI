"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Calendar,
  Gauge,
  History,
  Info,
  Lightbulb,
  ListChecks,
  Search,
  ShieldAlert,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { CHART_COLORS, ScoreTrendChart } from "@/components/charts";
import { FocusChallenge } from "@/components/attention/focus-challenge";
import { ReactionTime } from "@/components/attention/reaction-time";
import { VisualSearch } from "@/components/attention/visual-search";
import { PageIntro } from "@/components/layout/app-shell";
import { Badge, Card, EmptyState, ErrorState, InfoNote, Skeleton } from "@/components/ui/primitives";
import { apiRequest } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { Assessment, AssessmentSubmission, AttentionType, Difficulty, HistoryOut } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import { ATTENTION_LABELS, cn, formatDate, formatMs, formatScore, scoreTone } from "@/lib/utils";

interface AttentionMeta {
  type: AttentionType;
  name: string;
  icon: LucideIcon;
  iconTone: string;
  summary: string;
  steps: string[];
  science: string;
  caveat: string;
}

const ACTIVITIES: AttentionMeta[] = [
  {
    type: "reaction_time",
    name: "Reaction Time",
    icon: Zap,
    iconTone: "border-amber-400/25 bg-amber-500/15 text-amber-200",
    summary: "Tap the instant the stage turns green. Measures simple visual reaction speed and impulse control.",
    steps: [
      "A red stage says “Wait for green…” — don't tap yet.",
      "The moment it turns green, click the stage or press Space.",
      "Tapping early is a false start and costs accuracy.",
      "4–6 trials depending on difficulty; invalid trials fall outside 80–3000 ms.",
    ],
    science:
      "Simple reaction-time tasks measure how quickly you detect a visual signal and initiate a motor response. They are among the oldest and most replicated paradigms in experimental psychology.",
    caveat:
      "Your keyboard, mouse, display refresh rate and browser timing all add delay. Compare your own attempts with each other, never with “norms” from other devices.",
  },
  {
    type: "focus_challenge",
    name: "Focus Challenge",
    icon: Target,
    iconTone: "border-emerald-400/25 bg-emerald-500/15 text-emerald-200",
    summary: "A Go / No-Go task: tap quickly for GO circles, hold back for STOP squares.",
    steps: [
      "After a fixation cross, a shape appears for one second.",
      "Tap (or press Space) for every green GO circle, as fast as you can.",
      "Do nothing for red STOP squares — that is response inhibition.",
      "16–24 trials depending on difficulty; GO hits count within 1.2 s.",
    ],
    science:
      "Go / No-Go tasks are used to study response inhibition — the ability to stop an already-prepared action. The mix of fast GO trials and occasional STOP trials makes both speed and restraint matter.",
    caveat:
      "This is a simplified practice version with 16–24 trials. It is far too short and uncontrolled to be a clinical measure of impulsivity, ADHD or any other condition.",
  },
  {
    type: "visual_attention",
    name: "Visual Search",
    icon: Search,
    iconTone: "border-sky-400/25 bg-sky-500/15 text-sky-200",
    summary: "Find the single gold star among blue-dot distractors across 10 fresh 5×5 grids.",
    steps: [
      "A 5×5 grid appears with one gold star and 7–15 blue dots.",
      "Click the star as quickly as you can.",
      "Each trial is scored for accuracy; correct search times drive the speed component.",
      "10 trials per session, every layout newly randomised.",
    ],
    science:
      "Visual search tasks study how attention selects a target among distractors and how search time grows with the number of competing items (the classic set-size effect).",
    caveat:
      "Search time depends heavily on screen size and pointer accuracy. Fewer distractors naturally makes the search easier, so compare sessions at the same difficulty.",
  },
];

const DIFFICULTIES: { value: Difficulty; label: string; hint: string }[] = [
  { value: "easy", label: "Easy", hint: "4 RT trials · 16 Go/No-Go · 7 distractors" },
  { value: "medium", label: "Medium", hint: "5 RT trials · 20 Go/No-Go · 11 distractors" },
  { value: "hard", label: "Hard", hint: "6 RT trials · 24 Go/No-Go · 15 distractors" },
];

export default function AttentionPage() {
  const { user, tz, dataVersion, bumpData } = useRequiredUser();
  const [activeType, setActiveType] = useState<AttentionType>("reaction_time");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [lastSaved, setLastSaved] = useState<AssessmentSubmission | null>(null);

  const history = useAsync<HistoryOut>(
    (signal) => apiRequest<HistoryOut>("/api/attention/history", { query: { user_id: user.id, tz_offset: tz }, signal }),
    [user.id, tz, dataVersion],
  );

  const meta = ACTIVITIES.find((item) => item.type === activeType) ?? ACTIVITIES[0];

  const summaryByType = useMemo(() => {
    const map = new Map<string, HistoryOut["by_type"][number]>();
    for (const row of history.data?.by_type ?? []) map.set(row.assessment_type, row);
    return map;
  }, [history.data?.by_type]);

  const typeAssessments = useMemo<Assessment[]>(
    () => (history.data?.assessments ?? []).filter((item) => item.assessment_type === activeType),
    [history.data?.assessments, activeType],
  );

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

  function switchType(type: AttentionType) {
    setActiveType(type);
    setLastSaved(null);
  }

  return (
    <div>
      <PageIntro
        eyebrow="Attention Training"
        title="Practise focus, speed and visual scanning"
        description="Three short activities adapted from classic experimental tasks: simple reaction time, a Go / No-Go focus challenge and visual search. Each one records accuracy and response time so you can track your own practice."
        icon={Target}
      >
        {lastSaved ? <Badge tone="emerald">Last session saved · {formatScore(lastSaved.assessment.score)}</Badge> : null}
      </PageIntro>

      <InfoNote tone="warning" icon={ShieldAlert} className="mb-6" title="Not validated clinical attention tests">
        Reaction Time, Focus Challenge and Visual Search are <strong>educational practice activities</strong> adapted
        from experimental paradigms. They are <strong>not validated clinical attention tests</strong> and cannot
        diagnose ADHD, attention disorders or any other condition. Scores are not normed, are affected by your device
        and surroundings, and say nothing about your general attention or intelligence.
      </InfoNote>

      {/* ------------------------------------------------------------- activity tabs */}
      <section aria-label="Choose an attention activity" className="mb-6 grid gap-3 sm:grid-cols-3">
        {ACTIVITIES.map((item) => {
          const isActive = item.type === activeType;
          const summary = summaryByType.get(item.type);
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => switchType(item.type)}
              aria-pressed={isActive}
              data-testid={`attention-tab-${item.type}`}
              className={cn(
                "group relative flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all duration-200 sm:p-5",
                isActive
                  ? "border-cyan-400/40 bg-gradient-to-br from-cyan-500/[0.14] via-indigo-500/[0.08] to-transparent shadow-[0_20px_50px_-28px_rgba(34,211,238,0.9)]"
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
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <Gauge className="h-4 w-4 text-cyan-300" aria-hidden />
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
                  data-testid={`attention-difficulty-${item.value}`}
                  className={cn(
                    "rounded-lg px-3.5 py-1.5 text-xs font-medium transition",
                    difficulty === item.value
                      ? "bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow"
                      : "text-slate-400 hover:text-white",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {activeType === "reaction_time" ? (
            <ReactionTime key={`rt-${difficulty}`} userId={user.id} difficulty={difficulty} onSaved={handleSaved} />
          ) : null}
          {activeType === "focus_challenge" ? (
            <FocusChallenge key={`focus-${difficulty}`} userId={user.id} difficulty={difficulty} onSaved={handleSaved} />
          ) : null}
          {activeType === "visual_attention" ? (
            <VisualSearch key={`visual-${difficulty}`} userId={user.id} difficulty={difficulty} onSaved={handleSaved} />
          ) : null}
        </div>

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
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-cyan-400/30 bg-cyan-500/15 text-[10px] font-semibold text-cyan-200">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                <Lightbulb className="h-3.5 w-3.5 text-amber-300" aria-hidden />
                Try this
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                {activeType === "reaction_time"
                  ? "Rest your finger on the mouse button or keep your thumb over the space bar, breathe normally and keep your eyes on the centre of the stage."
                  : activeType === "focus_challenge"
                    ? "Adopt a steady rhythm: respond to the shape's colour and form, not to the urge to tap. A short pause after each trial helps reset."
                    : "Scan the grid systematically row by row instead of darting around. The star is larger and brighter than the dots, so let it “pop out”."}
              </p>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Trophy className="h-4 w-4 text-amber-300" aria-hidden />
                {meta.name} best
              </h3>
              <Badge tone="slate">{activeSummary?.attempts ?? 0} attempts</Badge>
            </div>
            {activeSummary && activeSummary.attempts > 0 ? (
              <>
                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
                    <p className="text-[10px] tracking-wide text-slate-500 uppercase">Best</p>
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
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Average response time: {formatMs(activeSummary.avg_response_ms)}. Scores are 0–100 practice indices
                  for this task only and blend accuracy with speed.
                </p>
              </>
            ) : (
              <p className="mt-3 text-[13px] leading-relaxed text-slate-400">
                No {ATTENTION_LABELS[activeType]} attempts recorded yet. Finish one session and your best, average and
                latest practice scores will appear here.
              </p>
            )}
          </Card>

          <Card className="p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-cyan-300" aria-hidden />
              What this task taps
            </h3>
            <p className="mt-2.5 text-[13px] leading-relaxed text-slate-400">{meta.science}</p>
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5 text-xs leading-relaxed text-amber-50/85">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden />
              <span>{meta.caveat}</span>
            </div>
          </Card>
        </div>
      </section>

      {/* ---------------------------------------------------------------- history */}
      <section className="mt-8">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                <History className="h-4 w-4 text-cyan-300" aria-hidden />
                Your {meta.name} history
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {history.data
                  ? `${typeAssessments.length} saved session${typeAssessments.length === 1 ? "" : "s"} for ${user.name}`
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
              description="Complete a session above and it will appear here with its score, accuracy and response time. Switch tabs to view your history for the other activities."
            />
          ) : (
            <div className="mt-5 grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Score over time</p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.cyan }} />Score</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.amber }} />Accuracy</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.07] bg-[#060a1a]/50 p-3">
                  <ScoreTrendChart
                    data={chartData}
                    series={[
                      { key: "score", name: "Practice score", color: CHART_COLORS.cyan },
                      { key: "accuracy", name: "Accuracy", color: CHART_COLORS.amber, dashed: true },
                    ]}
                    height={230}
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">Recent sessions</p>
                <div className="overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#060a1a]/50">
                  <table className="w-full min-w-[420px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                        <th className="px-3.5 py-2.5 font-medium">Date</th>
                        <th className="px-3.5 py-2.5 font-medium">Difficulty</th>
                        <th className="px-3.5 py-2.5 font-medium">Score</th>
                        <th className="px-3.5 py-2.5 font-medium">Accuracy</th>
                        <th className="px-3.5 py-2.5 text-right font-medium">Mean response</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {typeAssessments.slice(0, 8).map((item) => (
                        <tr key={item.id} data-testid="attention-history-row">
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
                  Each row is a stored CognitiveAssessment with domain “attention”. Scores are recomputed on the server
                  from the raw trial details you produced in the browser. Showing the latest {Math.min(8, typeAssessments.length)}.
                </p>
              </div>
            </div>
          )}
        </Card>
      </section>

      <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Reaction Time = speed component × valid-trial rate. Focus Challenge = accuracy × (0.75 + 0.25 × GO speed
        factor). Visual Search = accuracy × (0.7 + 0.3 × speed factor). Full formulas are documented in the README.
      </div>
    </div>
  );
}
