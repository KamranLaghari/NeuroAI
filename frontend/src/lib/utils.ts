import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ASSESSMENT_LABELS: Record<string, string> = {
  number_memory: "Number Memory",
  word_memory: "Word Memory",
  pattern_memory: "Pattern Memory",
  reaction_time: "Reaction Time",
  focus_challenge: "Focus Challenge",
  visual_attention: "Visual Search",
};

export const MEMORY_LABELS: Record<string, string> = {
  number_memory: "Number Memory",
  word_memory: "Word Memory",
  pattern_memory: "Pattern Memory",
};

export const ATTENTION_LABELS: Record<string, string> = {
  reaction_time: "Reaction Time",
  focus_challenge: "Focus Challenge",
  visual_attention: "Visual Search",
};

export const SESSION_TYPE_LABELS: Record<string, string> = {
  memory: "Memory",
  attention: "Attention",
  quiz: "AI Quiz",
  revision: "Revision",
};

export function assessmentLabel(type: string): string {
  return ASSESSMENT_LABELS[type] ?? type.replace(/_/g, " ");
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function parseDate(iso: string): Date {
  return new Date(iso);
}

export function formatDate(iso: string, options: Intl.DateTimeFormatOptions = {}): string {
  try {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", ...options }).format(parseDate(iso));
  } catch {
    return iso;
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(parseDate(iso));
  } catch {
    return iso;
  }
}

export function formatRelative(iso: string): string {
  const then = parseDate(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return formatDate(iso);
}

export function formatDueLabel(iso: string): string {
  const target = parseDate(iso).getTime();
  if (Number.isNaN(target)) return "";
  const diff = target - Date.now();
  const hours = diff / 3_600_000;
  if (diff <= 0) {
    const overdueHours = Math.abs(hours);
    if (overdueHours < 1) return "Due now";
    if (overdueHours < 24) return `Due ${Math.round(overdueHours)}h ago`;
    const days = Math.round(overdueHours / 24);
    return `Overdue by ${days}d`;
  }
  if (hours < 1) return `Due in ${Math.max(1, Math.round(diff / 60_000))}m`;
  if (hours < 24) return `Due in ${Math.round(hours)}h`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Due tomorrow";
  if (days < 30) return `Due in ${days} days`;
  const months = Math.round(days / 30);
  return `Due in ${months} month${months > 1 ? "s" : ""}`;
}

export function formatShortDate(isoDate: string): string {
  // isoDate is YYYY-MM-DD (a local calendar day)
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(y, m - 1, d));
}

export function formatDayShort(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(new Date(y, m - 1, d));
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes < 60) return `${minutes % 1 === 0 ? minutes.toFixed(0) : minutes.toFixed(1)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value % 1 === 0 ? value.toFixed(0) : value.toFixed(1);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function scoreTone(score: number | null | undefined): "cyan" | "violet" | "amber" | "slate" {
  if (score === null || score === undefined) return "slate";
  if (score >= 80) return "cyan";
  if (score >= 55) return "violet";
  return "amber";
}

export function greetingForHour(hour: number): string {
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good evening";
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
