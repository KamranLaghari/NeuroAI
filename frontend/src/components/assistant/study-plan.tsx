"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Clock,
  Lightbulb,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Badge, Button, Card, InfoNote, Skeleton } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { StudyPlanResponse } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";

export function StudyPlanPanel() {
  const { user, tz } = useRequiredUser();
  const [result, setResult] = useState<StudyPlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<StudyPlanResponse>("/api/ai/study-plan", {
        method: "POST",
        body: { user_id: user.id, tz_offset: tz },
      });
      setResult(response);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex h-full flex-col p-5 sm:p-6" data-testid="study-plan-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-100">
            <CalendarDays className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Five-day study plan</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              A day-by-day schedule built from your recorded memory, attention, quiz and revision data for{" "}
              {user.name.split(" ")[0]}.
            </p>
          </div>
        </div>
        {result ? (
          <Badge tone={result.source === "gemini" ? "cyan" : "slate"} icon={result.source === "gemini" ? Sparkles : BookOpen}>
            {result.source === "gemini" ? "Gemini plan" : "Rule-based plan"}
          </Badge>
        ) : null}
      </div>

      {!result && !loading ? (
        <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-[12px] leading-relaxed text-slate-400">
          <p className="flex items-start gap-2">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden />
            <span>
              Each day pairs a focus topic with a concrete activity and a time budget that fits your daily goal.
              Weaker topics and due reviews get scheduled earlier. This is a general study suggestion, not a
              prescription.
            </span>
          </p>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-5 space-y-2.5" data-testid="study-plan-loading">
          {[0, 1, 2, 3, 4].map((row) => (
            <Skeleton key={row} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : null}

      {error ? (
        <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Could not build the plan">
          {error}
        </InfoNote>
      ) : null}

      {result ? (
        <div className="mt-5 flex flex-1 flex-col" data-testid="study-plan-result">
          {result.notice ? (
            <InfoNote tone="warning" icon={AlertCircle} className="mb-4">
              {result.notice}
            </InfoNote>
          ) : null}
          <ol className="space-y-2.5">
            {result.plan.map((day, index) => (
              <li
                key={`${day.day}-${index}`}
                className="rounded-xl border border-white/[0.07] bg-[#060a1a]/50 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 items-center rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-2 text-[11px] font-semibold text-indigo-100">
                      {day.day}
                    </span>
                    <p className="text-sm font-semibold text-white">{day.focus}</p>
                  </div>
                  <Badge tone="slate" icon={Clock} className="px-2 py-0.5 text-[10px]">
                    {day.minutes} min
                  </Badge>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{day.activity}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">Why: {day.reason}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button
          onClick={() => void generate()}
          loading={loading}
          variant={result ? "secondary" : "primary"}
          data-testid="study-plan-generate"
        >
          {result ? <RefreshCw className="h-4 w-4" aria-hidden /> : <Wand2 className="h-4 w-4" aria-hidden />}
          {loading ? "Building your plan…" : result ? "Regenerate plan" : "Build my study plan"}
        </Button>
        <span className="text-[11px] text-slate-500">
          Uses only anonymised stats — never your name or email.
        </span>
      </div>
    </Card>
  );
}
