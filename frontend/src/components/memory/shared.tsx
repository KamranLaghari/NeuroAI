"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, RotateCcw, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, buttonClasses } from "@/components/ui/primitives";
import type { AssessmentSubmission } from "@/lib/types";
import { cn, formatMs, formatScore } from "@/lib/utils";

export function ScoreRing({
  score,
  size = 148,
  stroke = 11,
  label = "Score",
}: {
  score: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const gradientId = `scoreGrad-${size}-${Math.round(clamped)}`;
  const colors: [string, string] =
    clamped >= 80 ? ["#34d399", "#22d3ee"] : clamped >= 55 ? ["#a78bfa", "#60a5fa"] : ["#fbbf24", "#fb7185"];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={colors[0]} />
            <stop offset="100%" stopColor={colors[1]} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[34px] leading-none font-semibold text-white tabular-nums" data-testid="result-score">
          {formatScore(clamped)}
        </span>
        <span className="mt-1.5 text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">{label}</span>
      </div>
    </div>
  );
}

export function MetricTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-3">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">{label}</p>
      <p className="font-display mt-1 text-xl font-semibold text-white tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

/** Phase chip shown at the top of the exercise stage. */
export function PhasePill({
  tone = "indigo",
  children,
  pulse = false,
}: {
  tone?: "indigo" | "cyan" | "amber" | "emerald" | "rose" | "slate";
  children: ReactNode;
  pulse?: boolean;
}) {
  const tones: Record<string, string> = {
    indigo: "border-indigo-400/30 bg-indigo-500/15 text-indigo-100",
    cyan: "border-cyan-400/30 bg-cyan-500/15 text-cyan-100",
    amber: "border-amber-400/30 bg-amber-500/15 text-amber-100",
    emerald: "border-emerald-400/30 bg-emerald-500/15 text-emerald-100",
    rose: "border-rose-400/30 bg-rose-500/15 text-rose-100",
    slate: "border-white/10 bg-white/[0.05] text-slate-300",
  };
  return (
    <span className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium", tones[tone])}>
      {pulse ? <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" /></span> : null}
      {children}
    </span>
  );
}

/** Small round progress dots (e.g. 1 of 3 rounds). */
export function RoundProgress({ total, current, label }: { total: number; current: number; label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-1.5">
        {Array.from({ length: total }).map((_, index) => (
          <span
            key={index}
            className={cn(
              "h-1.5 rounded-full transition-all duration-300",
              index < current
                ? "w-6 bg-gradient-to-r from-violet-400 to-cyan-300"
                : index === current
                  ? "w-6 bg-white/30"
                  : "w-3 bg-white/10",
            )}
          />
        ))}
      </div>
      {label ? <span className="text-[11px] text-slate-500">{label}</span> : null}
    </div>
  );
}

/** Result panel shown after a session is scored and stored by the backend. */
export function SessionResult({
  submission,
  onRetry,
  rawLabel,
  rawValue,
  children,
  retryLabel = "Try again",
}: {
  submission: AssessmentSubmission;
  onRetry: () => void;
  rawLabel: string;
  rawValue: string;
  children?: ReactNode;
  retryLabel?: string;
}) {
  const { assessment } = submission;
  return (
    <Card className="animate-scale-in overflow-hidden p-5 sm:p-7" data-testid="session-result">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <ScoreRing score={assessment.score} />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <Badge tone="emerald" icon={CheckCircle2}>Session saved to your history</Badge>
          <h3 className="font-display mt-3 text-2xl font-semibold text-white">Session complete</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            Scored on the server from your raw responses and stored with a timestamp. This is a practice metric for
            this task only — not a measure of general memory or intelligence.
          </p>
          <div className="mt-4 grid gap-2.5 text-left sm:grid-cols-4">
            <MetricTile label="Score" value={`${formatScore(assessment.score)} / 100`} />
            <MetricTile label="Accuracy" value={`${formatScore(assessment.accuracy)}%`} hint="Exact rounds" />
            <MetricTile label="Avg response" value={formatMs(assessment.avg_response_ms)} hint="Time to recall" />
            <MetricTile label={rawLabel} value={rawValue} hint={`Difficulty: ${assessment.difficulty ?? "—"}`} />
          </div>
        </div>
      </div>

      {children ? <div className="mt-6 border-t border-white/[0.07] pt-5">{children}</div> : null}

      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <Button onClick={onRetry}>
          <RotateCcw className="h-4 w-4" aria-hidden />
          {retryLabel}
        </Button>
        <Link href="/analytics" className={buttonClasses("secondary", "md")}>
          View analytics
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          Session #{submission.session.id} · saved
        </span>
      </div>
    </Card>
  );
}

/** Shared "save failed" banner with retry. */
export function SaveError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/[0.07] px-5 py-6 text-center">
      <p className="text-sm font-semibold text-rose-100">Your session could not be saved yet</p>
      <p className="max-w-md text-sm text-rose-100/75">{message}</p>
      <p className="max-w-md text-xs text-rose-100/60">Your responses are still here — retry the save without redoing the exercise.</p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        Retry save
      </Button>
    </div>
  );
}
