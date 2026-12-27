"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Brain,
  ChevronDown,
  Eye,
  LayoutDashboard,
  LineChart,
  Menu,
  Repeat2,
  Sparkles,
  UserCog,
  X,
  type LucideIcon,
} from "lucide-react";
import { BrandMark } from "@/components/landing/site-nav";
import { Badge, Button, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useLearner } from "@/lib/user-context";
import { cn, initials } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard, description: "Your daily overview" },
  { href: "/memory", label: "Memory Training", shortLabel: "Memory", icon: Brain, description: "Numbers, words, patterns" },
  { href: "/attention", label: "Attention Training", shortLabel: "Attention", icon: Eye, description: "Reaction, focus, search" },
  { href: "/assistant", label: "AI Learning Assistant", shortLabel: "Assistant", icon: Sparkles, description: "Quizzes & study plans" },
  { href: "/revision", label: "Spaced Repetition", shortLabel: "Revision", icon: Repeat2, description: "Review what's due" },
  { href: "/analytics", label: "Cognitive Analytics", shortLabel: "Analytics", icon: LineChart, description: "Progress charts" },
  { href: "/profile", label: "Profile & Settings", shortLabel: "Profile", icon: UserCog, description: "Goals, profiles, data" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, users, error, aiStatus, switchUser, reload, dataVersion } = useLearner();
  // Menu open state is tied to the current pathname, so navigating closes any open drawer/menu
  // without needing an effect that resets state.
  const [mobileOpenAt, setMobileOpenAt] = useState<string | null>(null);
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const active = NAV_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ?? NAV_ITEMS[0];
  const mobileOpen = mobileOpenAt === pathname;
  const menuOpen = menuOpenAt === pathname;
  const setMobileOpen = (open: boolean) => setMobileOpenAt(open ? pathname : null);
  const setMenuOpen = (open: boolean) => setMenuOpenAt(open ? pathname : null);

  useEffect(() => {
    if (!window.localStorage.getItem("neurolearn.authToken")) {
      router.replace("/login");
    }
  }, [router]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpenAt(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpenAt(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  if (error) {
    return (
      <div className="relative flex min-h-screen items-center justify-center px-5">
        <div className="w-full max-w-lg space-y-4">
          <div className="flex items-center justify-center gap-2.5">
            <BrandMark />
            <span className="font-display text-lg font-semibold text-white">NeuroLearn AI</span>
          </div>
          <ErrorState
            message={`${error} Start the backend with "uvicorn app.main:app --port 8000" from the backend folder and try again.`}
            onRetry={reload}
          />
          <p className="text-center text-sm text-slate-400">
            <Link href="/" className="text-indigo-300 underline-offset-4 hover:underline">Back to the landing page</Link>
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen">
        <div className="hidden w-64 shrink-0 border-r border-white/[0.07] bg-[#060915]/80 p-5 lg:block">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <Skeleton className="h-5 w-28" />
          </div>
          <div className="mt-10 space-y-2.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        </div>
        <div className="flex-1 p-5 sm:p-8">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="mt-3 h-4 w-80 max-w-full" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="mt-5 h-80 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5" aria-label="NeuroLearn AI landing page">
          <BrandMark />
          <span className="font-display text-[17px] font-semibold tracking-tight text-white">
            NeuroLearn <span className="text-gradient">AI</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-2 text-slate-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4.5 w-4.5" aria-hidden />
        </button>
      </div>

      <nav className="mt-3 flex-1 space-y-1 overflow-y-auto px-3.5 pb-4" aria-label="Main navigation">
        <p className="px-3 pb-2 text-[10px] font-semibold tracking-[0.2em] text-slate-500 uppercase">Workspace</p>
        {NAV_ITEMS.map((item) => {
          const isActive = item.href === active.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all",
                isActive
                  ? "bg-gradient-to-r from-violet-500/[0.22] via-indigo-500/[0.12] to-transparent text-white shadow-[inset_0_0_0_1px_rgba(139,92,246,0.28)]"
                  : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100",
              )}
            >
              {isActive ? (
                <span className="absolute top-1/2 left-0 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-violet-400 to-cyan-300" aria-hidden />
              ) : null}
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg border transition-colors",
                  isActive
                    ? "border-violet-400/30 bg-violet-500/20 text-violet-100"
                    : "border-white/[0.07] bg-white/[0.03] text-slate-400 group-hover:text-slate-200",
                )}
              >
                <item.icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{item.label}</span>
                <span className={cn("block truncate text-[11px]", isActive ? "text-indigo-200/70" : "text-slate-500")}>
                  {item.description}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="mx-3.5 mb-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-[13px] font-medium text-slate-200">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" aria-hidden />
            AI engine
          </span>
          <Badge tone={aiStatus?.configured ? "emerald" : "amber"} className="text-[10px]">
            {aiStatus?.configured ? "Gemini live" : "Fallback"}
          </Badge>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          {aiStatus?.configured
            ? `${aiStatus.model} generates quizzes, explanations and plans, validated before display.`
            : "No Gemini key configured. Quizzes and plans use the built-in bank and rule-based engine."}
        </p>
        <Link href="/profile" className="mt-2 inline-block text-[11px] font-medium text-indigo-300 hover:text-indigo-200">
          AI &amp; privacy details →
        </Link>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen" data-data-version={dataVersion}>
      {/* ambient background */}
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden>
        <div className="absolute inset-0 bg-[#04060f]" />
        <div className="bg-grid absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black_10%,transparent_70%)]" />
        <div className="absolute -top-48 left-1/3 h-[520px] w-[720px] rounded-full bg-[radial-gradient(closest-side,rgba(109,40,217,0.22),transparent)] blur-2xl" />
        <div className="absolute -right-40 bottom-0 h-[480px] w-[480px] rounded-full bg-[radial-gradient(closest-side,rgba(8,145,178,0.14),transparent)] blur-2xl" />
      </div>

      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/[0.07] bg-[#050814]/85 backdrop-blur-xl lg:block">
        {sidebar}
      </aside>

      {/* mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation overlay"
          />
          <aside className="animate-slide-in-right absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-white/10 bg-[#050814] shadow-2xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* topbar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#04060f]/75 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-slate-300 hover:bg-white/[0.08] hover:text-white lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4.5 w-4.5" aria-hidden />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-semibold text-white sm:text-base">{active.label}</h1>
                <p className="hidden truncate text-[11px] text-slate-500 sm:block">
                  {user.is_demo ? "Demo profile · " : ""}Practising as {user.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {user.is_demo ? (
                <Badge tone="demo" className="hidden sm:inline-flex">Demo data</Badge>
              ) : null}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  className="flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] py-1.5 pr-2.5 pl-1.5 text-sm text-slate-200 transition hover:border-white/20 hover:bg-white/[0.08]"
                  data-testid="profile-switcher"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 text-[11px] font-semibold text-white">
                    {initials(user.name)}
                  </span>
                  <span className="hidden max-w-[120px] truncate font-medium sm:block">{user.name}</span>
                  <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 transition-transform", menuOpen && "rotate-180")} aria-hidden />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    className="animate-scale-in absolute right-0 mt-2 w-72 origin-top-right rounded-2xl border border-white/[0.1] bg-[#0a1024]/95 p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl"
                  >
                    <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
                      Switch learner profile
                    </p>
                    <div className="max-h-64 overflow-y-auto thin-scrollbar">
                      {users.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={item.id === user.id}
                          onClick={() => {
                            switchUser(item.id);
                            setMenuOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition",
                            item.id === user.id ? "bg-indigo-500/15 text-white" : "text-slate-300 hover:bg-white/[0.06]",
                          )}
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500/80 to-cyan-400/80 text-[11px] font-semibold text-white">
                            {initials(item.name)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{item.name}</span>
                            <span className="block truncate text-[11px] text-slate-500">
                              {item.is_demo ? "Demo profile" : "Local profile"}
                            </span>
                          </span>
                          {item.is_demo ? <Badge tone="demo" className="px-2 py-0 text-[10px]">Demo</Badge> : null}
                        </button>
                      ))}
                    </div>
                    <div className="mt-1.5 border-t border-white/[0.08] p-1.5">
                      <Link
                        href="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-indigo-200 transition hover:bg-white/[0.06]"
                      >
                        <UserCog className="h-4 w-4" aria-hidden />
                        Manage profiles &amp; settings
                      </Link>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/api/auth/logout`, {
                              method: "POST",
                              headers: { Authorization: `Bearer ${window.localStorage.getItem("neurolearn.authToken") || ""}` },
                            });
                          } finally {
                            window.localStorage.removeItem("neurolearn.authToken");
                            window.localStorage.removeItem("neurolearn.activeLearnerId");
                            router.replace("/login");
                          }
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-rose-300 transition hover:bg-white/[0.06]"
                      >
                        Log out
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={`${user.id}-${pathname}`} className="animate-fade-in mx-auto w-full max-w-6xl">
            {children}
          </div>
        </main>

        <footer className="border-t border-white/[0.06] px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col gap-1.5 text-[11px] leading-relaxed text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              <span className="font-medium text-slate-400">Educational tool only.</span> Not a medical device or clinical
              assessment. Scores reflect practice on these tasks, not ability or diagnosis.
            </p>
            <Link href="/" className="shrink-0 text-slate-400 transition hover:text-slate-200">
              About NeuroLearn AI →
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** Consistent page intro used at the top of each feature page. */
export function PageIntro({
  eyebrow,
  title,
  description,
  children,
  icon: Icon,
}: {
  eyebrow: string;
  title: string;
  description: ReactNode;
  children?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <div className="mb-2 flex items-center gap-2">
          {Icon ? (
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-500/15 text-indigo-200">
              <Icon className="h-3.5 w-3.5" aria-hidden />
            </span>
          ) : null}
          <p className="text-[11px] font-semibold tracking-[0.2em] text-cyan-300/85 uppercase">{eyebrow}</p>
        </div>
        <h2 className="font-display text-2xl font-semibold text-white sm:text-[28px]">{title}</h2>
        <div className="mt-2 text-sm leading-relaxed text-slate-400">{description}</div>
      </div>
      {children ? <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

/** Inline spinner + label shown while an action is in flight. */
export function InlineLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-sm text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-400/30 border-t-indigo-300" aria-hidden />
      {label}
    </div>
  );
}

export { Button };
