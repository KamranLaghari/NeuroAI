"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  CalendarRange,
  CheckCircle2,
  Clock,
  Layers,
  LineChart,
  ListChecks,
  PieChart as PieChartIcon,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import {
  AccuracyAreaChart,
  ActivityBarChart,
  ActivityLegend,
  CHART_COLORS,
  ForecastBars,
  HorizontalBars,
  MasteryDonut,
  QuizAccuracyChart,
  ScoreTrendChart,
} from "@/components/charts";
import { PageIntro } from "@/components/layout/app-shell";
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  InfoNote,
  Skeleton,
  buttonClasses,
} from "@/components/ui/primitives";
import { apiRequest } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { AnalyticsOverview } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import {
  cn,
  formatDayShort,
  formatMinutes,
  formatScore,
  formatShortDate,
} from "@/lib/utils";

const RANGES = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const MASTERY_COLORS = [CHART_COLORS.amber, CHART_COLORS.indigo, CHART_COLORS.emerald];

const ACTIVITY_TONES: Record<string, string> = {
  memory: CHART_COLORS.violet,
  attention: CHART_COLORS.cyan,
  quiz: CHART_COLORS.blue,
  revision: CHART_COLORS.emerald,
};

export default function AnalyticsPage() {
  const { user, tz, dataVersion } = useRequiredUser();
  const [days, setDays] = useState(30);

  const query = useAsync<AnalyticsOverview>(
    (signal) =>
      apiRequest<AnalyticsOverview>("/api/analytics/overview", {
        query: { user_id: user.id, days, tz_offset: tz },
        signal,
      }),
    [user.id, days, tz, dataVersion],
  );

  const data = query.data;
  const summary = data?.summary;

  // ------------------------------------------------------------------ chart datasets
  const memoryTrend = useMemo(
    () =>
      (data?.memory_trend ?? []).map((point) => ({
        label: formatShortDate(point.date),
        overall: point.overall,
        number_memory: point.number_memory,
        word_memory: point.word_memory,
        pattern_memory: point.pattern_memory,
      })),
    [data?.memory_trend],
  );

  const attentionTrend = useMemo(
    () =>
      (data?.attention_trend ?? []).map((point) => ({
        label: formatShortDate(point.date),
        overall: point.overall,
        reaction_time: point.reaction_time,
        focus_challenge: point.focus_challenge,
        visual_attention: point.visual_attention,
      })),
    [data?.attention_trend],
  );

  const quizTrend = useMemo(
    () =>
      (data?.quiz_trend ?? []).map((point) => ({
        label: formatShortDate(point.date),
        accuracy: point.accuracy,
        questions: point.questions,
      })),
    [data?.quiz_trend],
  );

  const quizByTopic = useMemo(
    () =>
      (data?.quiz_by_topic ?? []).map((row) => ({
        label: row.label.length > 22 ? `${row.label.slice(0, 21)}…` : row.label,
        value: row.accuracy,
        color: row.accuracy >= 80 ? CHART_COLORS.emerald : row.accuracy >= 60 ? CHART_COLORS.indigo : CHART_COLORS.amber,
      })),
    [data?.quiz_by_topic],
  );

  const activityData = useMemo(
    () =>
      (data?.activity ?? []).map((day) => ({
        label: days <= 14 ? formatDayShort(day.date) : formatShortDate(day.date),
        memory: day.memory,
        attention: day.attention,
        quiz: day.quiz,
        revision: day.revision,
        minutes: day.minutes,
        sessions: day.sessions,
      })),
    [data?.activity, days],
  );

  const forecastData = useMemo(
    () =>
      (data?.revision_forecast ?? []).map((point) => ({
        label: formatDayShort(point.date),
        value: point.count,
      })),
    [data?.revision_forecast],
  );

  const masteryData = useMemo(
    () =>
      (data?.revision_mastery ?? []).map((bucket, index) => ({
        name: bucket.name,
        value: bucket.value,
        color: MASTERY_COLORS[index % MASTERY_COLORS.length],
      })),
    [data?.revision_mastery],
  );

  const reviewAccuracy = useMemo(
    () =>
      (data?.revision_reviews ?? []).map((point) => ({
        label: formatShortDate(point.date),
        value: point.accuracy,
      })),
    [data?.revision_reviews],
  );

  const memoryCount = (data?.memory_trend ?? []).reduce(
    (sum, point) => sum + (point.overall === null ? 0 : 1),
    0,
  );
  const attentionCount = (data?.attention_trend ?? []).reduce(
    (sum, point) => sum + (point.overall === null ? 0 : 1),
    0,
  );
  const tracked = summary?.tracked_questions ?? 0;
  const totalReviews = (data?.revision_reviews ?? []).reduce((sum, point) => sum + point.reviews, 0);
  const maxActivityMinutes = Math.max(1, ...(data?.activity_by_type ?? []).map((row) => row.minutes));

  const rangeLabel = RANGES.find((range) => range.value === days)?.label ?? `${days} days`;

  return (
    <div>
      <PageIntro
        eyebrow="Cognitive Analytics"
        title="See your practice patterns clearly"
        description="Every chart on this page is computed from your stored sessions, assessments, quiz answers and revision schedule. Use them to spot trends in your own practice — not to measure intelligence or diagnose anything."
        icon={BarChart3}
      >
        <div
          className="flex rounded-xl border border-white/[0.08] bg-[#060a1a]/70 p-1"
          role="group"
          aria-label="Analytics time range"
        >
          {RANGES.map((range) => (
            <button
              key={range.value}
              type="button"
              onClick={() => setDays(range.value)}
              aria-pressed={days === range.value}
              data-testid={`analytics-range-${range.value}`}
              className={cn(
                "rounded-lg px-3.5 py-1.5 text-xs font-medium transition",
                days === range.value
                  ? "bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow"
                  : "text-slate-400 hover:text-white",
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
        {user.is_demo ? <Badge tone="demo">Demo data</Badge> : null}
      </PageIntro>

      <InfoNote tone="info" icon={ShieldCheck} className="mb-6" title="What these numbers are — and are not">
        Memory and attention scores are 0–100 practice indices for the specific exercises in this app. They are not IQ
        scores, clinical assessments or measures of brain activity, and we never use EEG, MRI or any medical scan. All
        charts are educational feedback built from your own recorded activity over the last {rangeLabel}.
      </InfoNote>

      {query.error && !data ? (
        <ErrorState message={query.error} onRetry={query.reload} />
      ) : query.loading && !data ? (
        <AnalyticsSkeleton />
      ) : data && !data.has_activity ? (
        <EmptyState
          icon={BarChart3}
          title="No recorded activity in this window yet"
          description={`Nothing has been logged in the last ${rangeLabel.toLowerCase()}. Complete a memory or attention session, answer a few quiz questions, or try a wider time range to see your charts.`}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Link href="/memory" className={buttonClasses("primary", "md")}>
                Memory Training
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/assistant" className={buttonClasses("secondary", "md")}>
                Quiz Studio
              </Link>
              {days !== 90 ? (
                <button
                  type="button"
                  onClick={() => setDays(90)}
                  className={buttonClasses("ghost", "md")}
                >
                  <CalendarRange className="h-4 w-4" aria-hidden />
                  Try 90 days
                </button>
              ) : null}
            </div>
          }
        />
      ) : data && summary ? (
        <div className={cn("transition-opacity", query.loading && "opacity-70")}>
          {/* ---------------------------------------------------------- summary tiles */}
          <section className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-3 xl:grid-cols-6" aria-label="Summary metrics">
            <SummaryTile
              icon={Brain}
              label="Memory index"
              value={summary.memory_index === null ? "—" : formatScore(summary.memory_index)}
              hint={deltaHint(summary.memory_delta, "vs previous 14 days")}
              delta={summary.memory_delta}
              tone="violet"
            />
            <SummaryTile
              icon={Target}
              label="Attention index"
              value={summary.attention_index === null ? "—" : formatScore(summary.attention_index)}
              hint={deltaHint(summary.attention_delta, "vs previous 14 days")}
              delta={summary.attention_delta}
              tone="cyan"
            />
            <SummaryTile
              icon={CheckCircle2}
              label="Quiz accuracy"
              value={summary.quiz_accuracy === null ? "—" : `${formatScore(summary.quiz_accuracy)}%`}
              hint="Across quiz-mode answers in range"
              tone="blue"
            />
            <SummaryTile
              icon={Clock}
              label="Practice time"
              value={formatMinutes(summary.total_minutes)}
              hint={`${summary.total_sessions} session${summary.total_sessions === 1 ? "" : "s"} · ${summary.active_days} active day${summary.active_days === 1 ? "" : "s"}`}
              tone="emerald"
            />
            <SummaryTile
              icon={Layers}
              label="Revision queue"
              value={`${summary.due_now} due`}
              hint={`${summary.tracked_questions} tracked · ${summary.mature_questions} mature`}
              tone="amber"
            />
            <SummaryTile
              icon={RefreshCw}
              label="Reviews completed"
              value={String(summary.reviews_completed)}
              hint={
                summary.revision_accuracy === null
                  ? "No reviews in range"
                  : `${formatScore(summary.revision_accuracy)}% review accuracy`
              }
              tone="rose"
            />
          </section>

          <div className="space-y-5">
            {/* ---------------------------------------------------- memory & attention */}
            <div className="grid gap-5 xl:grid-cols-2">
              <ChartCard
                icon={Brain}
                title="Memory practice over time"
                subtitle={`Daily average score per exercise · ${rangeLabel.toLowerCase()}`}
                badge={<Badge tone="slate">{memoryCount} day{memoryCount === 1 ? "" : "s"} with data</Badge>}
              >
                {memoryTrend.length === 0 ? (
                  <ChartEmpty
                    icon={Brain}
                    title="No memory sessions in this window"
                    description="Complete a Number, Word or Pattern Memory session and your daily scores will be plotted here."
                    href="/memory"
                    linkLabel="Open Memory Training"
                  />
                ) : (
                  <>
                    <ScoreTrendChart
                      data={memoryTrend}
                      height={260}
                      series={[
                        { key: "overall", name: "Overall average", color: CHART_COLORS.cyan },
                        { key: "number_memory", name: "Number Memory", color: CHART_COLORS.violet },
                        { key: "word_memory", name: "Word Memory", color: CHART_COLORS.blue },
                        { key: "pattern_memory", name: "Pattern Memory", color: CHART_COLORS.amber },
                      ]}
                    />
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
                      <LegendDot color={CHART_COLORS.cyan} label="Overall average" />
                      <LegendDot color={CHART_COLORS.violet} label="Number Memory" />
                      <LegendDot color={CHART_COLORS.blue} label="Word Memory" />
                      <LegendDot color={CHART_COLORS.amber} label="Pattern Memory" />
                    </div>
                  </>
                )}
                <BreakdownTable
                  rows={(data.memory_by_type ?? []).map((row) => ({
                    key: row.type,
                    label: row.label,
                    attempts: row.attempts,
                    avg: row.avg_score,
                    extra: row.best_score === null ? "—" : `Best ${formatScore(row.best_score)}`,
                  }))}
                  avgLabel="Avg score"
                />
              </ChartCard>

              <ChartCard
                icon={Target}
                title="Attention practice over time"
                subtitle={`Daily average score per activity · ${rangeLabel.toLowerCase()}`}
                badge={<Badge tone="slate">{attentionCount} day{attentionCount === 1 ? "" : "s"} with data</Badge>}
              >
                {attentionTrend.length === 0 ? (
                  <ChartEmpty
                    icon={Target}
                    title="No attention sessions in this window"
                    description="Try Reaction Time, Focus Challenge or Visual Search and your daily scores will appear here."
                    href="/attention"
                    linkLabel="Open Attention Training"
                  />
                ) : (
                  <>
                    <ScoreTrendChart
                      data={attentionTrend}
                      height={260}
                      series={[
                        { key: "overall", name: "Overall average", color: CHART_COLORS.cyan },
                        { key: "reaction_time", name: "Reaction Time", color: CHART_COLORS.amber },
                        { key: "focus_challenge", name: "Focus Challenge", color: CHART_COLORS.emerald },
                        { key: "visual_attention", name: "Visual Search", color: CHART_COLORS.blue },
                      ]}
                    />
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
                      <LegendDot color={CHART_COLORS.cyan} label="Overall average" />
                      <LegendDot color={CHART_COLORS.amber} label="Reaction Time" />
                      <LegendDot color={CHART_COLORS.emerald} label="Focus Challenge" />
                      <LegendDot color={CHART_COLORS.blue} label="Visual Search" />
                    </div>
                  </>
                )}
                <BreakdownTable
                  rows={(data.attention_by_type ?? []).map((row) => ({
                    key: row.type,
                    label: row.label,
                    attempts: row.attempts,
                    avg: row.avg_score,
                    extra: row.best_score === null ? "—" : `Best ${formatScore(row.best_score)}`,
                  }))}
                  avgLabel="Avg score"
                />
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Reminder: these are practice indices for specific tasks, not validated clinical attention tests.
                </p>
              </ChartCard>
            </div>

            {/* ------------------------------------------------------------- quiz stats */}
            <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
              <ChartCard
                icon={CheckCircle2}
                title="Quiz accuracy over time"
                subtitle={`Percentage of correct quiz answers per day · ${rangeLabel.toLowerCase()}`}
                badge={<Badge tone="slate">{quizTrend.length} active day{quizTrend.length === 1 ? "" : "s"}</Badge>}
              >
                {quizTrend.length === 0 ? (
                  <ChartEmpty
                    icon={CheckCircle2}
                    title="No quiz answers in this window"
                    description="Answer questions in the Quiz Studio to build an accuracy trend."
                    href="/assistant"
                    linkLabel="Open Quiz Studio"
                  />
                ) : (
                  <QuizAccuracyChart data={quizTrend} height={250} />
                )}
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Hover a point to see that day&apos;s accuracy. Revision-mode reviews are excluded here so the trend
                  reflects fresh quiz attempts; review accuracy is shown in the revision section below.
                </p>
              </ChartCard>

              <ChartCard
                icon={ListChecks}
                title="Quiz accuracy by topic"
                subtitle="Topics sorted by accuracy · lower bars are revision priorities"
              >
                {quizByTopic.length === 0 ? (
                  <ChartEmpty
                    icon={ListChecks}
                    title="No topic data yet"
                    description="Once you answer quiz questions, accuracy per topic appears here."
                    href="/assistant"
                    linkLabel="Take a quiz"
                  />
                ) : (
                  <>
                    <HorizontalBars data={quizByTopic} height={Math.max(200, quizByTopic.length * 44)} suffix="%" />
                    <div className="mt-3 space-y-1.5">
                      {(data.quiz_by_topic ?? []).slice(0, 5).map((row) => (
                        <p key={row.topic} className="flex items-center justify-between gap-3 text-xs">
                          <span className="truncate text-slate-300">{row.label}</span>
                          <span className="shrink-0 text-slate-500 tabular-nums">
                            {row.correct}/{row.attempts} correct · {formatScore(row.accuracy)}%
                          </span>
                        </p>
                      ))}
                    </div>
                  </>
                )}
              </ChartCard>
            </div>

            {/* -------------------------------------------------------------- activity */}
            <ChartCard
              icon={Activity}
              title="Practice activity"
              subtitle={`Sessions per day by type · ${rangeLabel.toLowerCase()} · stacked bars show how many sessions you completed`}
              badge={
                <Badge tone="slate">
                  {summary.total_sessions} session{summary.total_sessions === 1 ? "" : "s"} · {formatMinutes(summary.total_minutes)}
                </Badge>
              }
            >
              <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
                <div>
                  <ActivityBarChart data={activityData} height={260} />
                  <div className="mt-3">
                    <ActivityLegend />
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[0.07] bg-[#060a1a]/50 p-4">
                  <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Time by activity</p>
                  <ul className="mt-3.5 space-y-3.5">
                    {(data.activity_by_type ?? []).map((row) => (
                      <li key={row.type}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-2 font-medium text-slate-200">
                            <span
                              className="h-2 w-2 rounded-sm"
                              style={{ backgroundColor: ACTIVITY_TONES[row.type] ?? CHART_COLORS.indigo }}
                              aria-hidden
                            />
                            {row.label}
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {formatMinutes(row.minutes)} · {row.sessions} session{row.sessions === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.round((100 * row.minutes) / maxActivityMinutes)}%`,
                              backgroundColor: ACTIVITY_TONES[row.type] ?? CHART_COLORS.indigo,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                  {maxActivityMinutes <= 0 || (data.activity_by_type ?? []).every((row) => row.sessions === 0) ? (
                    <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                      No sessions logged in this window yet — the chart fills in as you practise.
                    </p>
                  ) : null}
                </div>
              </div>
            </ChartCard>

            {/* ------------------------------------------------------------- revision */}
            <div className="grid gap-5 lg:grid-cols-3">
              <ChartCard
                icon={CalendarRange}
                title="Revision forecast · next 7 days"
                subtitle="Questions scheduled to come due each day"
                badge={
                  summary.avg_interval_days !== null && summary.avg_interval_days !== undefined ? (
                    <Badge tone="slate">Avg interval {formatScore(summary.avg_interval_days)} d</Badge>
                  ) : undefined
                }
              >
                {forecastData.length === 0 ? (
                  <ChartEmpty
                    icon={CalendarRange}
                    title="Nothing scheduled"
                    description="Answer quiz questions to start building a review schedule."
                    href="/assistant"
                    linkLabel="Go to Quiz Studio"
                  />
                ) : (
                  <ForecastBars data={forecastData} height={200} />
                )}
                <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {summary.due_now} due now · {summary.mature_questions} mature (21+ days)
                  {summary.avg_ease !== null && summary.avg_ease !== undefined
                    ? ` · avg ease ${summary.avg_ease.toFixed(2)}`
                    : ""}
                </p>
              </ChartCard>

              <ChartCard
                icon={PieChartIcon}
                title="Revision mastery"
                subtitle="How your tracked questions split by interval length"
                badge={<Badge tone="slate">{tracked} tracked</Badge>}
              >
                {tracked === 0 ? (
                  <ChartEmpty
                    icon={PieChartIcon}
                    title="No tracked questions yet"
                    description="Every quiz answer adds its question to your spaced-repetition schedule."
                    href="/revision"
                    linkLabel="Open Spaced Repetition"
                  />
                ) : (
                  <>
                    <MasteryDonut
                      data={masteryData}
                      centerLabel="Tracked"
                      centerValue={tracked}
                      height={205}
                    />
                    <ul className="mt-1 space-y-1.5">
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
              </ChartCard>

              <ChartCard
                icon={LineChart}
                title="Revision accuracy"
                subtitle="Accuracy of review answers per day"
                badge={<Badge tone="slate">{totalReviews} review{totalReviews === 1 ? "" : "s"}</Badge>}
              >
                {reviewAccuracy.length === 0 ? (
                  <ChartEmpty
                    icon={Repeat}
                    title="No reviews in this window"
                    description="Clear due questions in Spaced Repetition to see your review accuracy trend."
                    href="/revision"
                    linkLabel="Open Spaced Repetition"
                  />
                ) : (
                  <AccuracyAreaChart
                    data={reviewAccuracy}
                    height={205}
                    color={CHART_COLORS.emerald}
                    name="Review accuracy"
                    gradientId="analyticsReviewFill"
                  />
                )}
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Each review is a retrieval attempt. A steady or rising accuracy line usually means the expanding
                  intervals are well matched to what you remember.
                </p>
              </ChartCard>
            </div>
          </div>

          <div className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
            <ListChecks className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              All figures are computed on the backend from rows in your account (CognitiveAssessments, MemoryExercises,
              QuizResults, LearningSessions and RevisionSchedules). Days are grouped by your local timezone. Nothing
              here is sent to Gemini to build the charts, and no chart claims to measure intelligence, brain activity or
              a medical condition.
              {user.is_demo ? " This profile contains deterministic demo data, clearly labelled as demo." : ""}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------------ small pieces
function deltaHint(delta: number | null, suffix: string): string {
  if (delta === null || delta === undefined) return "No earlier practice to compare";
  if (delta === 0) return `No change ${suffix}`;
  return `${delta > 0 ? "+" : ""}${delta.toFixed(1)} points ${suffix}`;
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  hint,
  delta,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  delta?: number | null;
  tone: "violet" | "cyan" | "blue" | "emerald" | "amber" | "rose";
}) {
  const tones: Record<string, string> = {
    violet: "border-violet-400/25 bg-violet-500/15 text-violet-200",
    cyan: "border-cyan-400/25 bg-cyan-500/15 text-cyan-200",
    blue: "border-blue-400/25 bg-blue-500/15 text-blue-200",
    emerald: "border-emerald-400/25 bg-emerald-500/15 text-emerald-200",
    amber: "border-amber-400/25 bg-amber-500/15 text-amber-200",
    rose: "border-rose-400/25 bg-rose-500/15 text-rose-200",
  };
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-medium tracking-wide text-slate-400 uppercase">{label}</p>
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg border", tones[tone])}>
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
      <p className="font-display mt-2 text-[26px] leading-none font-semibold text-white tabular-nums">{value}</p>
      <p className="mt-1.5 flex items-center gap-1 text-[11px] leading-snug text-slate-500">
        {delta !== undefined && delta !== null && delta !== 0 ? (
          delta > 0 ? (
            <TrendingUp className="h-3 w-3 shrink-0 text-emerald-300" aria-hidden />
          ) : (
            <TrendingDown className="h-3 w-3 shrink-0 text-rose-300" aria-hidden />
          )
        ) : null}
        {hint}
      </p>
    </Card>
  );
}

function ChartCard({
  icon: Icon,
  title,
  subtitle,
  badge,
  children,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-100">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold text-white">{title}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{subtitle}</p>
          </div>
        </div>
        {badge}
      </div>
      <div className="flex-1">{children}</div>
    </Card>
  );
}

function ChartEmpty({
  icon: Icon,
  title,
  description,
  href,
  linkLabel,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] px-5 py-7 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-indigo-200">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h4 className="mt-3 text-sm font-semibold text-slate-100">{title}</h4>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-400">{description}</p>
      <Link href={href} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-300 underline-offset-2 hover:text-indigo-200 hover:underline">
        {linkLabel}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </Link>
    </div>
  );
}

function BreakdownTable({
  rows,
  avgLabel,
}: {
  rows: Array<{ key: string; label: string; attempts: number; avg: number | null; extra: string }>;
  avgLabel: string;
}) {
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-white/[0.07] bg-[#060a1a]/50">
      <table className="w-full min-w-[420px] text-left text-xs">
        <thead>
          <tr className="border-b border-white/[0.07] text-[10px] tracking-wide text-slate-500 uppercase">
            <th className="px-3.5 py-2 font-medium">Exercise</th>
            <th className="px-3.5 py-2 text-right font-medium">Attempts</th>
            <th className="px-3.5 py-2 text-right font-medium">{avgLabel}</th>
            <th className="px-3.5 py-2 text-right font-medium">Detail</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05]">
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="px-3.5 py-2.5 font-medium text-slate-200">{row.label}</td>
              <td className="px-3.5 py-2.5 text-right text-slate-400 tabular-nums">{row.attempts}</td>
              <td className="px-3.5 py-2.5 text-right font-semibold text-white tabular-nums">
                {row.avg === null ? "—" : formatScore(row.avg)}
              </td>
              <td className="px-3.5 py-2.5 text-right text-slate-400 tabular-nums">{row.extra}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  );
}

function AnalyticsSkeleton() {
  return (
    <div>
      <div className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-[108px] rounded-2xl" />
        ))}
      </div>
      <div className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-2">
          <Skeleton className="h-[430px] rounded-2xl" />
          <Skeleton className="h-[430px] rounded-2xl" />
        </div>
        <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
          <Skeleton className="h-[360px] rounded-2xl" />
          <Skeleton className="h-[360px] rounded-2xl" />
        </div>
        <Skeleton className="h-[360px] rounded-2xl" />
      </div>
    </div>
  );
}
