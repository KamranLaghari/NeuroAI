import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { AlertTriangle, ArrowRight, Loader2, RefreshCw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// ----------------------------------------------------------------------------- Card
interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ className, interactive = false, children, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        "relative rounded-2xl border border-white/[0.085] bg-gradient-to-b from-white/[0.055] to-white/[0.02] shadow-[0_24px_60px_-36px_rgba(2,6,23,0.95)] backdrop-blur-xl",
        interactive &&
          "transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.16] hover:from-white/[0.075] hover:to-white/[0.03]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

// --------------------------------------------------------------------------- Button
type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "success" | "danger";
type ButtonSize = "sm" | "md" | "lg" | "icon";

const buttonBase =
  "inline-flex select-none items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500 text-white shadow-[0_12px_32px_-12px_rgba(99,102,241,0.9)] hover:brightness-110 hover:shadow-[0_16px_38px_-12px_rgba(99,102,241,1)] active:scale-[0.98]",
  secondary:
    "border border-white/[0.12] bg-white/[0.06] text-slate-100 hover:border-white/20 hover:bg-white/[0.1] active:scale-[0.98]",
  ghost: "text-slate-300 hover:bg-white/[0.07] hover:text-white active:scale-[0.98]",
  outline:
    "border border-indigo-400/40 bg-indigo-500/[0.08] text-indigo-100 hover:border-indigo-300/60 hover:bg-indigo-500/[0.16] active:scale-[0.98]",
  success:
    "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-[0_12px_32px_-14px_rgba(16,185,129,0.9)] hover:brightness-110 active:scale-[0.98]",
  danger:
    "border border-rose-400/30 bg-rose-500/10 text-rose-200 hover:border-rose-400/50 hover:bg-rose-500/20 active:scale-[0.98]",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[15px]",
  icon: "h-10 w-10",
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(buttonBase, buttonVariants[variant], buttonSizes[size], className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------- Badge
export type BadgeTone = "violet" | "cyan" | "emerald" | "amber" | "rose" | "slate" | "blue" | "demo";

const badgeTones: Record<BadgeTone, string> = {
  violet: "border-violet-400/25 bg-violet-500/12 text-violet-200",
  cyan: "border-cyan-400/25 bg-cyan-500/12 text-cyan-200",
  emerald: "border-emerald-400/25 bg-emerald-500/12 text-emerald-200",
  amber: "border-amber-400/25 bg-amber-500/12 text-amber-200",
  rose: "border-rose-400/25 bg-rose-500/12 text-rose-200",
  slate: "border-white/10 bg-white/[0.05] text-slate-300",
  blue: "border-blue-400/25 bg-blue-500/12 text-blue-200",
  demo: "border-amber-300/35 bg-amber-400/12 text-amber-200",
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: LucideIcon;
}

export function Badge({ tone = "slate", icon: Icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        badgeTones[tone],
        className,
      )}
      {...rest}
    >
      {Icon ? <Icon className="h-3 w-3" aria-hidden /> : null}
      {children}
    </span>
  );
}

// ------------------------------------------------------------------------- Progress
interface ProgressProps {
  value: number;
  tone?: "violet" | "cyan" | "emerald" | "amber" | "rose" | "blue";
  size?: "sm" | "md";
  className?: string;
  label?: string;
}

const progressTones: Record<string, string> = {
  violet: "from-violet-500 to-indigo-400",
  cyan: "from-cyan-400 to-sky-400",
  emerald: "from-emerald-400 to-teal-400",
  amber: "from-amber-400 to-orange-400",
  rose: "from-rose-500 to-pink-400",
  blue: "from-blue-500 to-indigo-400",
};

export function Progress({ value, tone = "violet", size = "md", className, label }: ProgressProps) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className={cn("w-full overflow-hidden rounded-full bg-white/[0.07]", size === "sm" ? "h-1.5" : "h-2.5", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
    >
      <div
        className={cn("h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-out", progressTones[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

// ------------------------------------------------------------------------- Skeleton
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

// ------------------------------------------------------------------------ InfoNote
interface InfoNoteProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  children: ReactNode;
  tone?: "info" | "warning" | "success" | "neutral";
  icon?: LucideIcon;
  className?: string;
  title?: string;
}

const noteTones = {
  info: "border-cyan-400/20 bg-cyan-500/[0.07] text-cyan-50",
  warning: "border-amber-400/25 bg-amber-500/[0.08] text-amber-50",
  success: "border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-50",
  neutral: "border-white/10 bg-white/[0.04] text-slate-300",
} as const;

const noteIconTones = {
  info: "text-cyan-300",
  warning: "text-amber-300",
  success: "text-emerald-300",
  neutral: "text-slate-400",
} as const;

export function InfoNote({ children, tone = "info", icon: Icon = AlertTriangle, className, title, ...rest }: InfoNoteProps) {
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-[13px] leading-relaxed", noteTones[tone], className)} {...rest}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", noteIconTones[tone])} aria-hidden />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------- EmptyState
interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({ icon: Icon, title, description, action, className, compact = false }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] text-center",
        compact ? "gap-2 px-5 py-7" : "gap-3 px-6 py-12",
        className,
      )}
    >
      <div className="relative">
        <div className="absolute inset-0 rounded-2xl bg-indigo-500/25 blur-xl" aria-hidden />
        <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-indigo-200">
          <Icon className="h-5 w-5" aria-hidden />
        </div>
      </div>
      <div className="max-w-sm space-y-1">
        <h3 className="text-base font-semibold text-slate-100">{title}</h3>
        <p className="text-sm leading-relaxed text-slate-400">{description}</p>
      </div>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

// ----------------------------------------------------------------------- ErrorState
interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}

export function ErrorState({ message, onRetry, className, compact = false }: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-400/25 bg-rose-500/[0.06] text-center",
        compact ? "px-4 py-5" : "px-6 py-10",
        className,
      )}
      role="alert"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/10 text-rose-300">
        <AlertTriangle className="h-5 w-5" aria-hidden />
      </div>
      <div className="max-w-md space-y-1">
        <p className="text-sm font-semibold text-rose-100">Something needs your attention</p>
        <p className="text-sm leading-relaxed text-rose-100/75">{message}</p>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

// -------------------------------------------------------------------- SectionHeading
interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
  action?: ReactNode;
}

export function SectionHeading({ eyebrow, title, description, align = "left", className, action }: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        align === "center" ? "items-center text-center" : "items-start",
        action && "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className={cn("max-w-2xl space-y-2.5", align === "center" && "mx-auto")}>
        {eyebrow ? (
          <p className="text-[11px] font-semibold tracking-[0.22em] text-cyan-300/90 uppercase">{eyebrow}</p>
        ) : null}
        <h2 className="text-3xl font-semibold text-white sm:text-4xl">{title}</h2>
        {description ? <p className="text-[15px] leading-relaxed text-slate-400">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------------------- Link arrow
export function ArrowLink({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm font-medium text-indigo-200", className)}>
      {children}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </span>
  );
}
