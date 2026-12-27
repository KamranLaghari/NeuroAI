"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, Calendar, CheckCircle2, History, ListChecks, XCircle } from "lucide-react";
import { AnalysisPanel } from "@/components/assistant/analysis-panel";
import { QuizStudio } from "@/components/assistant/quiz-studio";
import { StudyPlanPanel } from "@/components/assistant/study-plan";
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui/primitives";
import { apiRequest } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import type { QuizHistoryItem } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import { cn, formatDate, formatMs } from "@/lib/utils";

export default function AssistantPage() {
  const { user, dataVersion } = useRequiredUser();

  const historyQuery = useAsync<QuizHistoryItem[]>(
    (signal) =>
      apiRequest<QuizHistoryItem[]>("/api/quiz/history", {
        query: { user_id: user.id, limit: 60 },
        signal,
      }),
    [user.id, dataVersion],
  );

  const rows = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const answered = rows.length;
  const correct = rows.filter((row) => row.is_correct).length;
  const accuracy = answered > 0 ? Math.round((1000 * correct) / answered) / 10 : null;

  return (
    <div>
      <QuizStudio key={`quiz-${user.id}`} />

      {/* ====================================================== AI PLANNING TOOLS */}
      <section className="mt-8 grid gap-5 xl:grid-cols-2" aria-label="AI study plan and performance analysis">
        <StudyPlanPanel key={`plan-${user.id}`} />
        <AnalysisPanel key={`analysis-${user.id}`} />
      </section>

      {/* ========================================================== QUIZ HISTORY */}
      <section className="mt-8">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                <History className="h-4 w-4 text-violet-300" aria-hidden />
                Recent quiz &amp; revision answers
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {historyQuery.data
                  ? `${answered} saved answer${answered === 1 ? "" : "s"} for ${user.name}`
                  : "Loading your answer history…"}
                {accuracy !== null ? ` · ${correct}/${answered} correct (${accuracy}%)` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {user.is_demo ? <Badge tone="demo">Demo data</Badge> : null}
              <Link
                href="/revision"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 underline-offset-2 hover:text-indigo-200 hover:underline"
              >
                Revision queue
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </div>

          {historyQuery.error && !historyQuery.data ? (
            <ErrorState compact className="mt-4" message={historyQuery.error} onRetry={historyQuery.reload} />
          ) : historyQuery.loading && !historyQuery.data ? (
            <div className="mt-4 space-y-2.5">
              {[0, 1, 2, 3].map((row) => (
                <Skeleton key={row} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              compact
              className="mt-4"
              icon={History}
              title="No quiz answers yet"
              description="Generate a quiz above and answer a few questions. Every answer is stored with its topic, correctness and the spaced-repetition update it caused."
            />
          ) : (
            <>
              <div className="mt-4 overflow-x-auto rounded-2xl border border-white/[0.07] bg-[#060a1a]/50">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-[11px] tracking-wide text-slate-500 uppercase">
                      <th className="px-3.5 py-2.5 font-medium">When</th>
                      <th className="px-3.5 py-2.5 font-medium">Topic</th>
                      <th className="px-3.5 py-2.5 font-medium">Question</th>
                      <th className="px-3.5 py-2.5 font-medium">Result</th>
                      <th className="px-3.5 py-2.5 font-medium">Mode</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {rows.slice(0, 20).map((row) => (
                      <tr key={row.id} data-testid="quiz-history-row" className="align-top">
                        <td className="px-3.5 py-3 text-xs whitespace-nowrap text-slate-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3 w-3 text-slate-500" aria-hidden />
                            {formatDate(row.created_at)}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-xs text-slate-300">
                          <span className="inline-flex rounded-lg border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-violet-100">
                            {row.topic}
                          </span>
                        </td>
                        <td className="max-w-[340px] px-3.5 py-3 text-[13px] leading-snug text-slate-300">
                          <span className="line-clamp-2">{row.question}</span>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                              row.is_correct
                                ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
                                : "border-rose-400/25 bg-rose-500/10 text-rose-200",
                            )}
                          >
                            {row.is_correct ? (
                              <CheckCircle2 className="h-3 w-3" aria-hidden />
                            ) : (
                              <XCircle className="h-3 w-3" aria-hidden />
                            )}
                            {row.is_correct ? "Correct" : "Incorrect"}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-xs text-slate-400 capitalize">
                          {row.mode === "revision" ? "Revision" : "Quiz"}
                        </td>
                        <td className="px-3.5 py-3 text-right text-xs text-slate-400 tabular-nums">
                          {formatMs(row.response_time_ms)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                <ListChecks className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Showing the {Math.min(20, rows.length)} most recent answers. Questions are persisted quiz records, and
                each answer is graded on the server — the correct option is never sent to the browser until you submit.
              </p>
            </>
          )}
        </Card>
      </section>
    </div>
  );
}
