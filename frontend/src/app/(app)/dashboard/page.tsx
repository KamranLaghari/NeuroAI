"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Brain,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Eye,
  Flame,
  Info,
  Repeat2,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { ActivityBarChart, ActivityLegend, CHART_COLORS, ScoreTrendChart } from "@/components/charts";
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
import { apiRequest, errorMessage, tzOffset } from "@/lib/api";
import { useAsync, useNow } from "@/lib/hooks";
import type { DashboardData, Recommendation, RecommendationsOut } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import {
  ATTENTION_LABELS,
  MEMORY_LABELS,
  assessmentLabel,
  cn,
  formatMinutes,
  formatRelative,
  formatScore,
  formatShortDate,
  greetingForHour,
  scoreTone,
} from "@/lib/utils";

const toneText: Record<string, string> = {
  violet: "text-violet-200 from-violet-500/25 to-violet-500/5 border-violet-400/25",
  cyan: "text-cyan-200 from-cyan-500/25 to-cyan-500/5 border-cyan-400/25",
  emerald: "text-emerald-200 from-emerald-500/25 to-emerald-500/5 border-emerald-400/25",
  amber: "text-amber-200 from-amber-500/25 to-amber-500/5 border-amber-400/25",
  blue: "text-blue-200 from-blue-500/25 to-blue-500/5 border-blue-400/25",
  rose: "text-rose-200 from-rose-500/25 to-rose-500/5 border-rose-400/25",
};

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null || delta === undefined) {
    return <span className="text-[11px] text-slate-500">No prior window yet</span>;
  }
  if (Math.abs(delta) < 0.05) {
    return <span className="text-[11px] text-slate-400">No change vs previous 7 days</span>;
  }
  const positive = delta > 0;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium", positive ? "text-emerald-300" : "text-amber-300")}>
      {positive ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
      {positive ? "+" : ""}
      {delta.toFixed(1)} pts vs previous 7 days
    </span>
  );
}

function StatCard({
  label,
  value,
  unit,
  icon: Icon,
  tone,
  footer,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: LucideIcon;
  tone: keyof typeof toneText;
  footer: React.ReactNode;
  hint?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-slate-400">{label}</p>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="font-display text-[32px] leading-none font-semibold text-white tabular-nums">{value}</span>
            {unit ? <span className="text-xs text-slate-500">{unit}</span> : null}
          </p>
        </div>
        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br", toneText[tone])}>
          <Icon className="h-4.5 w-4.5" aria-hidden />
        </span>
      </div>
      <div className="mt-4 space-y-1.5">
        {footer}
        {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
      </div>
    </Card>
  );
}

function sourceLabel(source: string | null | undefined): { text: string; tone: "cyan" | "emerald" | "slate" | "violet" } {
  if (source === "gemini") return { text: "Gemini", tone: "cyan" };
  if (source === "rule_based") return { text: "Rule-based engine", tone: "emerald" };
  return { text: "Fallback", tone: "slate" };
}

function RecommendationItem({ rec }: { rec: Recommendation }) {
  const isGeneral = rec.category === "general";
  const source = sourceLabel(rec.source);
  const icons: Record<string, LucideIcon> = {
    revision: Repeat2,
    memory: Brain,
    attention: Eye,
    schedule: CalendarClock,
    break: Clock3,
    general: Info,
  };
  const Icon = icons[rec.category] ?? Info;
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-white/[0.14] hover:bg-white/[0.045]">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
            isGeneral ? "border-slate-400/20 bg-slate-500/10 text-slate-300" : "border-indigo-400/25 bg-indigo-500/15 text-indigo-200",
          )}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={isGeneral ? "slate" : "violet"} className="text-[10px]">
              {isGeneral ? "General advice" : "From your data"}
            </Badge>
            <Badge tone={source.tone} className="text-[10px]">
              {source.text}
            </Badge>
          </div>
          <h4 className="mt-2 text-sm font-semibold text-white">{rec.title}</h4>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{rec.body}</p>
          {rec.rationale ? (
            <p className="mt-2 border-l-2 border-indigo-400/30 pl-2.5 text-xs leading-relaxed text-slate-500">
              <span className="font-medium text-slate-400">{isGeneral ? "Why this is suggested:" : "Based on:"}</span> {rec.rationale}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, aiStatus, dataVersion, tz } = useRequiredUser();
  const [refreshingRecs, setRefreshingRecs] = useState(false);
  const [recsNotice, setRecsNotice] = useState<string | null>(null);
  const [recsError, setRecsError] = useState<string | null>(null);

  const dashboard = useAsync<DashboardData>(
    (signal) => apiRequest<DashboardData>("/api/dashboard", { query: { user_id: user.id, tz_offset: tz }, signal }),
    [user.id, tz, dataVersion],
  );

  const data = dashboard.data;
  const tzNow = tz;

  async function refreshRecommendations() {
    setRefreshingRecs(true);
    setRecsError(null);
    setRecsNotice(null);
    try {
      const result = await apiRequest<RecommendationsOut>("/api/ai/recommendations/generate", {
        method: "POST",
        body: { user_id: user.id, tz_offset: tzNow || tzOffset() },
      });
      dashboard.setData((previous) =>
        previous
          ? {
              ...previous,
              recommendations: result.recommendations,
              recommendations_source: result.source,
            }
          : previous,
      );
      setRecsNotice(
        result.source === "gemini"
          ? "Fresh suggestions generated by Gemini from your latest stored stats."
          : result.notice ?? "Fresh suggestions generated by the built-in rule-based engine from your latest stored stats.",
      );
    } catch (error) {
      setRecsError(errorMessage(error));
    } finally {
      setRefreshingRecs(false);
    }
  }

  const stats = data?.stats;
  const progress = data?.progress;
  const now = useNow(60_000);
  const hour = now ? now.getHours() : 9;
  const firstName = user.name.split(/\s+/)[0];
  const isDemo = user.is_demo || Boolean(data?.user.is_demo);

  const activityData = useMemo(
    () =>
      (data?.activity ?? []).map((day) => ({
        label: formatShortDate(day.date),
        memory: day.memory,
        attention: day.attention,
        quiz: day.quiz,
        revision: day.revision,
        minutes: day.minutes,
        sessions: day.sessions,
      })),
    [data?.activity],
  );

  const suggestedActivities = useMemo(() => {
    if (!stats || !progress) return [];
    const list: { title: string; body: string; href: string; cta: string; reason: string; icon: LucideIcon; tone: keyof typeof toneText }[] = [];
    if (progress.due_revisions > 0) {
      list.push({
        title: "Clear your review queue",
        body: `${progress.due_revisions} question${progress.due_revisions === 1 ? "" : "s"} scheduled for today. Short reviews keep intervals growing.`,
        href: "/revision",
        cta: "Start reviewing",
        reason: `${progress.due_revisions} due now`,
        icon: Repeat2,
        tone: "emerald",
      });
    }
    if (stats.memory_index === null) {
      list.push({
        title: "Get a memory baseline",
        body: "Try one Number Memory run. It takes about two minutes and starts your memory history.",
        href: "/memory",
        cta: "Train memory",
        reason: "No memory attempts recorded yet",
        icon: Brain,
        tone: "violet",
      });
    } else {
      list.push({
        title: "Keep your recall warm",
        body: "A couple of short rounds today add a fresh point to your memory trend.",
        href: "/memory",
        cta: "Train memory",
        reason: `Memory score ${formatScore(stats.memory_index)} from your assessments`,
        icon: Brain,
        tone: "violet",
      });
    }
    if (stats.attention_index === null) {
      list.push({
        title: "Try an attention exercise",
        body: "Reaction Time, Focus Challenge or Visual Search — pick one to start your attention history.",
        href: "/attention",
        cta: "Train attention",
        reason: "No attention attempts recorded yet",
        icon: Eye,
        tone: "cyan",
      });
    } else if (progress.quiz_accuracy === null || progress.quiz_accuracy < 75) {
      list.push({
        title: "Quiz your weaker topics",
        body: "Short quizzes feed the revision scheduler and show which topics need another pass.",
        href: "/assistant",
        cta: "Open AI assistant",
        reason: progress.quiz_accuracy === null ? "No quiz answers recorded yet" : `Quiz accuracy ${formatScore(progress.quiz_accuracy)}%`,
        icon: Sparkles,
        tone: "blue",
      });
    } else {
      list.push({
        title: "Practise sustained focus",
        body: "A Go / No-Go Focus Challenge keeps inhibitory control sharp between study blocks.",
        href: "/attention",
        cta: "Train attention",
        reason: `Attention score ${formatScore(stats.attention_index)} · quiz accuracy ${formatScore(progress.quiz_accuracy)}%`,
        icon: Eye,
        tone: "cyan",
      });
    }
    if (progress.questions_practiced < 10) {
      list.push({
        title: "Take a first quiz",
        body: "Answer a few questions so the spaced-repetition scheduler can start tracking what you know.",
        href: "/assistant",
        cta: "Generate a quiz",
        reason: `${progress.questions_practiced} question${progress.questions_practiced === 1 ? "" : "s"} answered so far`,
        icon: Sparkles,
        tone: "amber",
      });
    }
    return list.slice(0, 3);
  }, [stats, progress]);

  return (
    <div>
      <PageIntro
        eyebrow="Dashboard"
        title={`${greetingForHour(hour)}, ${firstName}.`}
        description={
          <>
            {stats && stats.streak_days > 0
              ? `You've practised ${stats.streak_days} day${stats.streak_days === 1 ? "" : "s"} in a row. `
              : ""}
            {isDemo
              ? "You're viewing the demo profile — every number below comes from clearly-labelled simulated activity stored in the database."
              : "Everything on this page is calculated from your own stored sessions, assessments and quiz answers."}
          </>
        }
      >
        {isDemo ? <Badge tone="demo" icon={Info}>Demo data</Badge> : null}
        <Button variant="secondary" size="sm" onClick={dashboard.reload} loading={dashboard.loading && !!data}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          Refresh
        </Button>
      </PageIntro>

      {dashboard.error && !data ? (
        <ErrorState message={dashboard.error} onRetry={dashboard.reload} />
      ) : !data || !stats || !progress ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {isDemo ? (
            <InfoNote tone="warning" icon={Info} title="Demo profile">
              Maya Chen is a built-in demo learner with about three weeks of simulated practice. Scores, streaks and
              charts here are illustrative demo data, not real performance. Create your own profile from{" "}
              <Link href="/profile" className="font-medium underline underline-offset-2">Profile &amp; Settings</Link>{" "}
              to start fresh, or reset this demo anytime.
            </InfoNote>
          ) : null}

          {dashboard.error ? (
            <ErrorState compact message={`Could not refresh: ${dashboard.error}`} onRetry={dashboard.reload} />
          ) : null}

          {/* ------------------------------------------------------------- stats */}
          <section aria-label="Key statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Memory score"
              value={formatScore(stats.memory_index)}
              unit={stats.memory_index !== null ? "/ 100" : undefined}
              icon={Brain}
              tone="violet"
              footer={
                stats.memory_index === null ? (
                  <Link href="/memory" className="text-xs font-medium text-indigo-300 hover:text-indigo-200">Start your first memory exercise →</Link>
                ) : (
                  <DeltaBadge delta={stats.memory_delta} />
                )
              }
              hint="Average of your latest memory exercises"
            />
            <StatCard
              label="Attention score"
              value={formatScore(stats.attention_index)}
              unit={stats.attention_index !== null ? "/ 100" : undefined}
              icon={Eye}
              tone="cyan"
              footer={
                stats.attention_index === null ? (
                  <Link href="/attention" className="text-xs font-medium text-indigo-300 hover:text-indigo-200">Try an attention exercise →</Link>
                ) : (
                  <DeltaBadge delta={stats.attention_delta} />
                )
              }
              hint="Practice metric — not a clinical attention test"
            />
            <StatCard
              label="Today's practice"
              value={formatMinutes(stats.today_minutes).replace(" min", "")}
              unit={stats.today_minutes < 1 ? "" : "minutes"}
              icon={Target}
              tone="blue"
              footer={
                <div className="space-y-1.5">
                  <Progress
                    value={stats.today_goal_pct}
                    tone={stats.today_goal_pct >= 100 ? "emerald" : "blue"}
                    label="Daily goal progress"
                  />
                  <p className="text-[11px] text-slate-400">
                    {stats.today_goal_pct}% of your {stats.daily_goal_minutes}-minute daily goal ·{" "}
                    {stats.today_sessions} session{stats.today_sessions === 1 ? "" : "s"}
                  </p>
                </div>
              }
            />
            <StatCard
              label="Practice streak"
              value={String(stats.streak_days)}
              unit={stats.streak_days === 1 ? "day" : "days"}
              icon={Flame}
              tone="amber"
              footer={
                <span className="text-[11px] text-slate-400">
                  Longest streak: {stats.longest_streak} day{stats.longest_streak === 1 ? "" : "s"} ·{" "}
                  {formatMinutes(stats.total_minutes_14d)} in the last 14 days
                </span>
              }
            />
          </section>

          {!data.has_activity ? (
            <Card className="p-6 sm:p-8">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-xl">
                  <Badge tone="violet" icon={UserPlus}>Fresh profile</Badge>
                  <h3 className="font-display mt-3 text-xl font-semibold text-white sm:text-2xl">
                    Your dashboard is ready for its first data points
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    Nothing has been recorded for {firstName} yet, so scores and charts are empty rather than filled with
                    placeholders. Pick any starting point — a two-minute exercise or a short quiz — and this page will
                    start filling in.
                  </p>
                </div>
                <div className="grid shrink-0 gap-2.5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  <Link href="/memory" className={buttonClasses("primary", "md")}>
                    <Brain className="h-4 w-4" aria-hidden /> Memory exercise
                  </Link>
                  <Link href="/assistant" className={buttonClasses("secondary", "md")}>
                    <Sparkles className="h-4 w-4" aria-hidden /> Take a quiz
                  </Link>
                  <Link href="/attention" className={buttonClasses("secondary", "md")}>
                    <Eye className="h-4 w-4" aria-hidden /> Attention exercise
                  </Link>
                </div>
              </div>
            </Card>
          ) : null}

          {/* -------------------------------------------------- activity + goal */}
          <section className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
            <Card className="p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                    <Activity className="h-4 w-4 text-cyan-300" aria-hidden />
                    Daily activity
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">Sessions per day over the last 14 days, grouped by type</p>
                </div>
                <ActivityLegend />
              </div>
              <ActivityBarChart data={activityData} height={250} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>Hover a bar to see sessions for that day.</span>
                <span>
                  {stats.total_sessions_14d} sessions · {formatMinutes(stats.total_minutes_14d)} in 14 days
                </span>
              </div>
            </Card>

            <Card className="flex flex-col p-5 sm:p-6">
              <h3 className="text-base font-semibold text-white">Today&apos;s goal</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Daily target: {stats.daily_goal_minutes} minutes
              </p>
              <div className="mt-5 flex flex-1 flex-col items-center justify-center">
                <GoalRing percent={stats.today_goal_pct} minutes={stats.today_minutes} goal={stats.daily_goal_minutes} />
                <p className="mt-4 text-center text-[13px] leading-relaxed text-slate-400">
                  {stats.today_goal_pct >= 100
                    ? "Goal reached. Extra practice is a bonus — consolidation happens during rest too."
                    : stats.today_sessions === 0
                      ? "No sessions yet today. A single short exercise is enough to get started."
                      : `${formatMinutes(Math.max(0, stats.daily_goal_minutes - stats.today_minutes))} to go. Short, frequent sessions beat one long cram.`}
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Link href="/memory" className={buttonClasses("secondary", "sm")}>
                  <Brain className="h-3.5 w-3.5" aria-hidden /> Memory
                </Link>
                <Link href="/assistant" className={buttonClasses("primary", "sm")}>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden /> Quiz me
                </Link>
              </div>
            </Card>
          </section>

          {/* ------------------------------------------------------ progress row */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MiniStat icon={CheckCircle2} label="Quiz accuracy" value={progress.quiz_accuracy === null ? "—" : `${formatScore(progress.quiz_accuracy)}%`} hint={`${progress.quizzes_taken} quiz answers graded`} />
            <MiniStat icon={Brain} label="Questions mastered" value={String(progress.questions_mastered)} hint={`of ${progress.questions_tracked} tracked · next review ≥ 21 days away`} />
            <MiniStat icon={Repeat2} label="Due for review" value={String(progress.due_revisions)} hint={`${progress.reviews_completed_7d} reviews completed in 7 days`} tone={progress.due_revisions > 0 ? "emerald" : undefined} />
            <MiniStat icon={CalendarClock} label="Questions practised" value={String(progress.questions_practiced)} hint={`${progress.questions_tracked} currently in the revision schedule`} />
          </section>

          {/* ------------------------------------------------------ suggestions */}
          <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <Card className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                    <Sparkles className="h-4 w-4 text-violet-300" aria-hidden />
                    Recommended for you
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Suggestions built from your stored stats. General study advice is labelled separately.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {data.recommendations_source ? (
                    <Badge tone={data.recommendations_source === "gemini" ? "cyan" : "emerald"}>
                      {data.recommendations_source === "gemini" ? "Gemini" : "Rule-based"}
                    </Badge>
                  ) : null}
                  <Button variant="secondary" size="sm" onClick={refreshRecommendations} loading={refreshingRecs}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Refresh
                  </Button>
                </div>
              </div>

              {recsNotice ? <InfoNote tone="success" className="mt-4" icon={CheckCircle2}>{recsNotice}</InfoNote> : null}
              {recsError ? <InfoNote tone="warning" className="mt-4" title="Could not refresh suggestions">{recsError}</InfoNote> : null}

              {data.recommendations.length === 0 ? (
                <EmptyState
                  compact
                  className="mt-4"
                  icon={Sparkles}
                  title="No recommendations yet"
                  description="Complete an exercise or a quiz, then refresh to get suggestions derived from your data. General study advice: try explaining one idea aloud from memory today."
                />
              ) : (
                <div className="mt-4 space-y-3">
                  {data.recommendations.map((rec) => (
                    <RecommendationItem key={rec.id} rec={rec} />
                  ))}
                </div>
              )}

              {aiStatus && !aiStatus.configured ? (
                <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
                  AI mode: fallback. No Gemini key is configured, so suggestions come from the rule-based engine. Add a
                  key in <code className="rounded bg-white/[0.06] px-1 py-0.5 text-slate-300">backend/.env</code> to let
                  Gemini phrase them.
                </p>
              ) : null}
            </Card>

            <div className="space-y-5">
              <Card className="p-5 sm:p-6">
                <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                  <TrendingUp className="h-4 w-4 text-cyan-300" aria-hidden />
                  Suggested activities
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">Data-driven picks based on your latest stats</p>
                <div className="mt-4 space-y-3">
                  {suggestedActivities.map((item) => (
                    <Link
                      key={item.title}
                      href={item.href}
                      className="group block rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-white/[0.16] hover:bg-white/[0.055]"
                    >
                      <div className="flex items-start gap-3">
                        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br", toneText[item.tone])}>
                          <item.icon className="h-4 w-4" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-cyan-200" aria-hidden />
                          </div>
                          <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{item.body}</p>
                          <p className="mt-2 text-[11px] text-slate-500">Why: {item.reason}</p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </Card>

              {data.upcoming_revisions.length > 0 ? (
                <Card className="p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                      <CalendarClock className="h-4 w-4 text-emerald-300" aria-hidden />
                      Upcoming revisions
                    </h3>
                    <Link href="/revision" className="text-xs font-medium text-indigo-300 hover:text-indigo-200">View all →</Link>
                  </div>
                  <div className="mt-3 divide-y divide-white/[0.06]">
                    {data.upcoming_revisions.slice(0, 4).map((item) => (
                      <div key={item.question_id} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] text-slate-200">{item.question}</p>
                          <p className="text-[11px] text-slate-500">{item.topic}</p>
                        </div>
                        <Badge tone={item.is_due ? "emerald" : "slate"} className="shrink-0 text-[10px]">
                          {item.is_due ? "Due now" : formatRelative(item.due_at).replace(" ago", "") === "just now" ? "Soon" : formatDue(item.due_at)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              ) : null}
            </div>
          </section>

          {/* ------------------------------------------------------ recent table */}
          <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-white">Recent assessments</h3>
                  <p className="mt-0.5 text-xs text-slate-400">Your latest memory and attention exercise attempts</p>
                </div>
                <Link href="/analytics" className="text-xs font-medium text-indigo-300 hover:text-indigo-200">Open analytics →</Link>
              </div>
              {data.recent_assessments.length === 0 ? (
                <EmptyState
                  compact
                  className="mt-4"
                  icon={Brain}
                  title="No assessments recorded yet"
                  description="Complete a memory or attention exercise and it will appear here with its score."
                  action={
                    <Link href="/memory" className={buttonClasses("primary", "sm")}>
                      Start a memory exercise
                    </Link>
                  }
                />
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                        <th className="pb-2.5 font-medium">Exercise</th>
                        <th className="pb-2.5 font-medium">Score</th>
                        <th className="pb-2.5 font-medium">Accuracy</th>
                        <th className="pb-2.5 text-right font-medium">When</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {data.recent_assessments.map((item) => (
                        <tr key={item.id}>
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2">
                              <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg border", item.domain === "memory" ? "border-violet-400/25 bg-violet-500/10 text-violet-200" : "border-cyan-400/25 bg-cyan-500/10 text-cyan-200")}>
                                {item.domain === "memory" ? <Brain className="h-3.5 w-3.5" aria-hidden /> : <Timer className="h-3.5 w-3.5" aria-hidden />}
                              </span>
                              <div>
                                <p className="font-medium text-slate-100">{assessmentLabel(item.assessment_type)}</p>
                                <p className="text-[11px] text-slate-500 capitalize">
                                  {item.difficulty ?? "standard"} · {item.domain === "memory" ? MEMORY_LABELS[item.assessment_type] ?? "Memory" : ATTENTION_LABELS[item.assessment_type] ?? "Attention"}
                                  {item.is_demo ? " · demo" : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2">
                              <span className="w-11 font-semibold text-white tabular-nums">{formatScore(item.score)}</span>
                              <Progress
                                value={item.score}
                                tone={scoreTone(item.score) === "cyan" ? "cyan" : scoreTone(item.score) === "violet" ? "violet" : scoreTone(item.score) === "amber" ? "amber" : "emerald"}
                                size="sm"
                                className="w-16"
                              />
                            </div>
                          </td>
                          <td className="py-3 pr-3 text-slate-300 tabular-nums">{formatScore(item.accuracy)}%</td>
                          <td className="py-3 text-right text-xs whitespace-nowrap text-slate-500">{formatRelative(item.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="p-5 sm:p-6">
              <h3 className="text-base font-semibold text-white">How scores are computed</h3>
              <p className="mt-0.5 text-xs text-slate-400">A quick, honest reference for the numbers above</p>
              <ul className="mt-4 space-y-3 text-[13px] leading-relaxed text-slate-400">
                <li className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" aria-hidden />
                  <span><span className="font-medium text-slate-200">Memory score</span> averages the latest attempt per exercise type (number, word, pattern) on a 0–100 scale.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" aria-hidden />
                  <span><span className="font-medium text-slate-200">Attention score</span> averages the latest Reaction Time, Focus Challenge and Visual Search attempts, combining accuracy and speed.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden />
                  <span><span className="font-medium text-slate-200">Streak</span> counts consecutive local calendar days with at least one completed session.</span>
                </li>
                <li className="flex gap-2.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                  <span><span className="font-medium text-slate-200">Mastered</span> means a question&apos;s next review is at least 21 days away in the spaced-repetition schedule.</span>
                </li>
              </ul>
              <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                <p className="text-xs leading-relaxed text-slate-400">
                  <span className="font-medium text-slate-200">Desk check:</span> reaction time below 1.3 s counts as a
                  valid trial; Go / No-Go responses slower than 1.2 s count as misses. The backend recomputes every
                  score from raw trial details, so the browser can never submit an arbitrary score.
                </p>
              </div>
            </Card>
          </section>

          {/* trend preview, only when there is more than a day of data */}
          {data.has_activity && data.activity.some((d) => d.sessions > 0) ? (
            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-white">Daily practice minutes</h3>
                  <p className="mt-0.5 text-xs text-slate-400">Total time recorded per day over the last 14 days</p>
                </div>
                <Badge tone="blue">{formatMinutes(stats.total_minutes_14d)} total</Badge>
              </div>
              <div className="mt-4">
                <MinutesArea data={data.activity.map((d) => ({ label: formatShortDate(d.date), minutes: Math.round(d.minutes * 10) / 10, sessions: d.sessions }))} />
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}

function formatDue(iso: string): string {
  const target = new Date(iso).getTime();
  const diff = target - Date.now();
  if (diff <= 0) return "Due now";
  const hours = diff / 3_600_000;
  if (hours < 24) return `In ${Math.max(1, Math.round(hours))}h`;
  const days = Math.round(hours / 24);
  return `In ${days}d`;
}

function GoalRing({ percent, minutes, goal }: { percent: number; minutes: number; goal: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const done = clamped >= 100;
  return (
    <div className="relative h-36 w-36">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90" aria-hidden>
        <defs>
          <linearGradient id="goalRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={done ? "#34d399" : "#a78bfa"} />
            <stop offset="100%" stopColor={done ? "#2dd4bf" : "#22d3ee"} />
          </linearGradient>
        </defs>
        <circle cx="64" cy="64" r={radius} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="url(#goalRingGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-semibold text-white tabular-nums">{clamped}%</span>
        <span className="text-[11px] text-slate-400 tabular-nums">
          {Math.round(minutes)} / {goal} min
        </span>
      </div>
    </div>
  );
}

function MiniStat({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  tone?: "emerald";
}) {
  return (
    <Card className="flex items-start gap-3.5 p-4">
      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border", tone === "emerald" ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-white/10 bg-white/[0.04] text-slate-300")}>
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium tracking-wide text-slate-400">{label}</p>
        <p className="font-display mt-0.5 text-2xl leading-none font-semibold text-white tabular-nums">{value}</p>
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{hint}</p>
      </div>
    </Card>
  );
}

function MinutesArea({ data }: { data: Array<{ label: string; minutes: number; sessions: number }> }) {
  // Reuse the generic ScoreTrendChart with a flexible domain so we don't need another chart type.
  return (
    <>
      <ScoreTrendChart
        data={data}
        series={[{ key: "minutes", name: "Minutes practised", color: CHART_COLORS.violet }]}
        yDomain={["auto", "auto"]}
        suffix=" min"
        height={200}
      />
      <div className="mt-1 text-[11px] text-slate-500">
        <ChartTooltipHint />
      </div>
    </>
  );
}

function ChartTooltipHint() {
  return <>Minutes include exercise time, quiz answers and spaced-repetition reviews.</>;
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dashboard">
      <Skeleton className="h-14 w-full rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-72 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}


