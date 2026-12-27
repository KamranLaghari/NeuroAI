"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { Badge, Button, Card, InfoNote, Skeleton } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AnalyzeResponse } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";

export function AnalysisPanel() {
  const { user, tz } = useRequiredUser();
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<AnalyzeResponse>("/api/ai/analyze", {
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
    <Card className="flex h-full flex-col p-5 sm:p-6" data-testid="analysis-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-100">
            <TrendingUp className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Performance analysis</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              A plain-language summary of what your recorded practice shows — strengths, growth areas and next steps.
            </p>
          </div>
        </div>
        {result ? (
          <Badge tone={result.source === "gemini" ? "cyan" : "slate"} icon={result.source === "gemini" ? Sparkles : BookOpen}>
            {result.source === "gemini" ? "Gemini analysis" : "Rule-based analysis"}
          </Badge>
        ) : null}
      </div>

      {!result && !loading ? (
        <div className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-[12px] leading-relaxed text-slate-400">
          <p className="flex items-start gap-2">
            <ClipboardList className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden />
            <span>
              The analysis reads your recent memory and attention sessions, quiz accuracy by topic, review schedule and
              activity streak. Every claim it makes is tied to one of those numbers.
            </span>
          </p>
        </div>
      ) : null}

      {loading ? (
        <div className="mt-5 space-y-3" data-testid="analysis-loading">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
        </div>
      ) : null}

      {error ? (
        <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Could not analyze your data">
          {error}
        </InfoNote>
      ) : null}

      {result ? (
        <div className="mt-5 flex flex-1 flex-col" data-testid="analysis-result">
          {result.notice ? (
            <InfoNote tone="warning" icon={AlertCircle} className="mb-4">
              {result.notice}
            </InfoNote>
          ) : null}

          <div className="rounded-xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.08] via-indigo-500/[0.05] to-transparent p-4">
            <h4 className="font-display text-lg leading-snug font-semibold text-white">{result.headline}</h4>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-300">{result.summary}</p>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.04] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-emerald-200 uppercase">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Strengths
              </p>
              <ul className="mt-2.5 space-y-2">
                {result.strengths.map((item, index) => (
                  <li key={index} className="flex gap-2 text-[13px] leading-relaxed text-slate-300">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.04] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-amber-200 uppercase">
                <Target className="h-3.5 w-3.5" aria-hidden />
                Growth areas
              </p>
              <ul className="mt-2.5 space-y-2">
                {result.growth_areas.map((item, index) => (
                  <li key={index} className="flex gap-2 text-[13px] leading-relaxed text-slate-300">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-violet-400/20 bg-violet-500/[0.04] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-violet-200 uppercase">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                Suggested next steps
              </p>
              <ul className="mt-2.5 space-y-2">
                {result.suggested_next_steps.map((item, index) => (
                  <li key={index} className="flex gap-2 text-[13px] leading-relaxed text-slate-300">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="mt-4 flex items-start gap-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
            <span>{result.disclaimer}</span>
          </p>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button
          onClick={() => void analyze()}
          loading={loading}
          variant={result ? "secondary" : "primary"}
          data-testid="analysis-generate"
        >
          {result ? <RefreshCw className="h-4 w-4" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
          {loading ? "Analyzing your practice…" : result ? "Re-run analysis" : "Analyze my learning"}
        </Button>
        <span className="text-[11px] text-slate-500">Grounded in recorded stats only — no medical or diagnostic claims.</span>
      </div>
    </Card>
  );
}
