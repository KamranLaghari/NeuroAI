"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Brain,
  Check,
  CheckCircle2,
  Database,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCog,
  UserPlus,
  Users,
} from "lucide-react";
import { PageIntro } from "@/components/layout/app-shell";
import { Badge, Button, Card, InfoNote } from "@/components/ui/primitives";
import { apiRequest, errorMessage } from "@/lib/api";
import type { User } from "@/lib/types";
import { useRequiredUser } from "@/lib/user-context";
import { cn, formatDate, formatMinutes, initials } from "@/lib/utils";

const DEMO_EMAIL = "maya.demo@neurolearn.local";

function isDemoEmail(email: string | null): boolean {
  return (email ?? "").trim().toLowerCase() === DEMO_EMAIL;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const DAILY_PRESETS = [10, 15, 20, 30, 45];
const SESSION_PRESETS = [5, 10, 15, 25];

export default function ProfilePage() {
  const { user, aiStatus } = useRequiredUser();

  return (
    <div>
      <PageIntro
        eyebrow="Profile & Settings"
        title="Your learner profile and data controls"
        description="Adjust your goals, switch or create learner profiles, and decide what happens to your recorded activity. Everything is stored in the local NeuroLearn AI SQLite database on this machine."
        icon={UserCog}
      >
        {user.is_demo ? <Badge tone="demo">Demo profile</Badge> : <Badge tone="emerald">Personal profile</Badge>}
        <Badge tone="slate">Profile #{user.id}</Badge>
      </PageIntro>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-5">
          <ProfileDetailsCard key={`details-${user.id}`} user={user} />
          <LearnersCard key={`learners-${user.id}`} />
          <DataControlsCard key={`data-${user.id}`} />
        </div>

        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-100">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <div>
                  <h3 className="text-base font-semibold text-white">AI engine</h3>
                  <p className="mt-0.5 text-xs text-slate-400">How quizzes, explanations and plans are generated</p>
                </div>
              </div>
              {aiStatus ? (
                <Badge tone={aiStatus.configured ? "emerald" : "amber"}>
                  {aiStatus.configured ? "Gemini configured" : "Fallback mode"}
                </Badge>
              ) : null}
            </div>

            {aiStatus ? (
              <>
                <dl className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                    <dt className="text-[10px] tracking-wide text-slate-500 uppercase">Provider</dt>
                    <dd className="mt-0.5 text-sm font-medium text-white capitalize">{aiStatus.provider}</dd>
                  </div>
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                    <dt className="text-[10px] tracking-wide text-slate-500 uppercase">Model</dt>
                    <dd className="mt-0.5 truncate text-sm font-medium text-white" title={aiStatus.model}>{aiStatus.model}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-[13px] leading-relaxed text-slate-400">{aiStatus.message}</p>
              </>
            ) : (
              <p className="mt-3 text-[13px] text-slate-400">AI status is unavailable right now.</p>
            )}

            <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#060a1a]/50 p-3.5">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">When Gemini is enabled</p>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
                The backend sends only anonymised learning context: topic names, accuracy and score summaries, counts of
                due reviews, and the text of the question being explained. It is used to write quiz questions, explain
                wrong answers, suggest revision topics, draft a five-day study plan and summarise your recorded
                performance.
              </p>
              <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-emerald-100/85">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden />
                <span>
                  Your <strong className="font-semibold">name and email address are never sent to Gemini</strong>, and
                  neither are raw assessment payloads. Without an API key the app runs fully offline using a curated
                  question bank, stored explanations and a rule-based planner.
                </span>
              </p>
            </div>

            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              Every AI response is parsed, schema-validated and screened before it is shown, and each card labels
              whether it came from Gemini or the built-in fallback.
            </p>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-100">
                <Database className="h-4 w-4" aria-hidden />
              </span>
              <div>
                <h3 className="text-base font-semibold text-white">What is stored about this profile</h3>
                <p className="mt-0.5 text-xs text-slate-400">Local SQLite database · {user.name}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2 text-[13px] leading-relaxed text-slate-400">
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" aria-hidden />Memory and attention practice scores with their raw response details</li>
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" aria-hidden />Quiz answers, graded results and answer explanations</li>
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden />Spaced-repetition schedules (ease, interval, due dates, lapses)</li>
              <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden />Learning sessions that power streaks, activity charts and recommendations</li>
            </ul>
            <dl className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                <dt className="text-[10px] tracking-wide text-slate-500 uppercase">Profile created</dt>
                <dd className="mt-0.5 text-sm font-medium text-white">{formatDate(user.created_at, { year: "numeric" })}</dd>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                <dt className="text-[10px] tracking-wide text-slate-500 uppercase">Data origin</dt>
                <dd className="mt-0.5 text-sm font-medium text-white">{user.is_demo ? "Simulated demo history" : "Your own activity"}</dd>
              </div>
            </dl>
            {user.is_demo ? (
              <InfoNote tone="warning" icon={AlertTriangle} className="mt-4" title="About this demo profile">
                Maya Chen is a built-in sample learner. Her sessions, scores and quiz answers are deterministic
                simulated data generated for the hackathon demo and labelled as demo throughout the app — they are not
                measurements of a real person.
              </InfoNote>
            ) : (
              <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
                This profile starts empty and only contains activity recorded while it is selected. Nothing is shared
                between profiles.
              </p>
            )}
            <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
              <Brain className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              NeuroLearn AI is an educational practice tool. It makes no medical, diagnostic or intelligence claims and
              does not use EEG, MRI or any brain scan.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ============================================================== profile details card
function ProfileDetailsCard({ user }: { user: User }) {
  const { syncUser, bumpData } = useRequiredUser();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? "");
  const [goal, setGoal] = useState(user.learning_goal);
  const [dailyGoal, setDailyGoal] = useState(String(user.daily_goal_minutes));
  const [sessionLength, setSessionLength] = useState(String(user.preferred_session_minutes));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const trimmedGoal = goal.trim();
  const dailyNum = Number(dailyGoal);
  const sessionNum = Number(sessionLength);

  const nameError = trimmedName.length < 2 || trimmedName.length > 60 ? "Name must be 2–60 characters." : null;
  const emailError = trimmedEmail.length > 0 && !isValidEmail(trimmedEmail) ? "Enter a valid email address, or leave it blank." : null;
  const goalError = trimmedGoal.length > 280 ? "Learning goal must be 280 characters or fewer." : null;
  const dailyError =
    !Number.isInteger(dailyNum) || dailyNum < 5 || dailyNum > 180 ? "Daily goal must be a whole number between 5 and 180 minutes." : null;
  const sessionError =
    !Number.isInteger(sessionNum) || sessionNum < 5 || sessionNum > 60 ? "Session length must be a whole number between 5 and 60 minutes." : null;
  const validationError = nameError ?? emailError ?? goalError ?? dailyError ?? sessionError;

  const dirty =
    trimmedName !== user.name ||
    (trimmedEmail.length > 0 && trimmedEmail !== (user.email ?? "")) ||
    trimmedGoal !== user.learning_goal ||
    dailyNum !== user.daily_goal_minutes ||
    sessionNum !== user.preferred_session_minutes;

  async function save() {
    if (validationError || !dirty || saving) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const payload: Record<string, unknown> = {
        name: trimmedName,
        learning_goal: trimmedGoal,
        daily_goal_minutes: dailyNum,
        preferred_session_minutes: sessionNum,
      };
      if (trimmedEmail.length > 0) payload.email = trimmedEmail;
      const updated = await apiRequest<User>(`/api/users/${user.id}`, { method: "PATCH", body: payload });
      syncUser(updated);
      bumpData();
      setEmail(updated.email ?? "");
      setName(updated.name);
      setGoal(updated.learning_goal);
      setDailyGoal(String(updated.daily_goal_minutes));
      setSessionLength(String(updated.preferred_session_minutes));
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setName(user.name);
    setEmail(user.email ?? "");
    setGoal(user.learning_goal);
    setDailyGoal(String(user.daily_goal_minutes));
    setSessionLength(String(user.preferred_session_minutes));
    setError(null);
    setSaved(false);
  }

  return (
    <Card className="p-5 sm:p-6" data-testid="profile-details">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/15 text-violet-100">
            <UserCog className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Profile details</h3>
            <p className="mt-0.5 text-xs text-slate-400">Your name, study goal and session preferences</p>
          </div>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 text-sm font-semibold text-white shadow-lg">
          {initials(user.name)}
        </span>
      </div>

      {saved ? (
        <InfoNote tone="success" icon={CheckCircle2} className="mt-4" data-testid="profile-saved">
          Profile saved. Your dashboard greeting and daily goal now use these settings.
        </InfoNote>
      ) : null}

      {error ? (
        <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Changes could not be saved">
          {error}
        </InfoNote>
      ) : null}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-name" className="field-label">Display name</label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value.slice(0, 60));
              setSaved(false);
            }}
            maxLength={60}
            autoComplete="name"
            className={cn("field", nameError && "border-rose-400/50")}
            data-testid="profile-name"
          />
          <p className={cn("mt-1.5 text-[11px]", nameError ? "text-rose-300" : "text-slate-500")}>
            {nameError ?? "2–60 characters. Shown in the sidebar and dashboard greeting."}
          </p>
        </div>

        <div>
          <label htmlFor="profile-email" className="field-label">Email (optional)</label>
          <input
            id="profile-email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value.slice(0, 254));
              setSaved(false);
            }}
            maxLength={254}
            placeholder="you@example.com"
            autoComplete="email"
            className={cn("field", emailError && "border-rose-400/50")}
            data-testid="profile-email"
          />
          <p className={cn("mt-1.5 text-[11px]", emailError ? "text-rose-300" : "text-slate-500")}>
            {emailError ??
              (user.email
                ? "Used only to identify profiles here — never sent to Gemini. Leave blank to keep your current email."
                : "Used only to identify profiles here — never sent to Gemini.")}
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="profile-goal" className="field-label">Learning goal</label>
          <textarea
            id="profile-goal"
            value={goal}
            onChange={(event) => {
              setGoal(event.target.value.slice(0, 280));
              setSaved(false);
            }}
            rows={2}
            maxLength={280}
            placeholder="e.g. Remember key terms from my neuroscience course without cramming"
            className={cn("field min-h-[76px] resize-y", goalError && "border-rose-400/50")}
            data-testid="profile-goal"
          />
          <p className={cn("mt-1.5 flex items-center justify-between gap-2 text-[11px]", goalError ? "text-rose-300" : "text-slate-500")}>
            <span>{goalError ?? "Optional. The study-plan generator will keep this goal in mind."}</span>
            <span className="shrink-0 tabular-nums">{goal.length}/280</span>
          </p>
        </div>

        <div>
          <label htmlFor="profile-daily-goal" className="field-label">Daily practice goal</label>
          <div className="flex items-center gap-2">
            <input
              id="profile-daily-goal"
              type="number"
              inputMode="numeric"
              min={5}
              max={180}
              step={1}
              value={dailyGoal}
              onChange={(event) => {
                setDailyGoal(event.target.value);
                setSaved(false);
              }}
              className={cn("field w-28", dailyError && "border-rose-400/50")}
              data-testid="profile-daily-goal"
            />
            <span className="text-xs text-slate-400">minutes per day</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DAILY_PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setDailyGoal(String(value));
                  setSaved(false);
                }}
                aria-pressed={dailyNum === value}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition",
                  dailyNum === value
                    ? "border-violet-400/60 bg-violet-500/20 text-violet-100"
                    : "border-white/[0.09] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-white",
                )}
              >
                {value} min
              </button>
            ))}
          </div>
          <p className={cn("mt-1.5 text-[11px]", dailyError ? "text-rose-300" : "text-slate-500")}>
            {dailyError ?? `Drives your dashboard goal ring (currently ${formatMinutes(user.daily_goal_minutes)}).`}
          </p>
        </div>

        <div>
          <label htmlFor="profile-session-length" className="field-label">Preferred session length</label>
          <div className="flex items-center gap-2">
            <input
              id="profile-session-length"
              type="number"
              inputMode="numeric"
              min={5}
              max={60}
              step={1}
              value={sessionLength}
              onChange={(event) => {
                setSessionLength(event.target.value);
                setSaved(false);
              }}
              className={cn("field w-28", sessionError && "border-rose-400/50")}
              data-testid="profile-session-length"
            />
            <span className="text-xs text-slate-400">minutes per study block</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SESSION_PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setSessionLength(String(value));
                  setSaved(false);
                }}
                aria-pressed={sessionNum === value}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition",
                  sessionNum === value
                    ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-100"
                    : "border-white/[0.09] bg-white/[0.03] text-slate-400 hover:border-white/20 hover:text-white",
                )}
              >
                {value} min
              </button>
            ))}
          </div>
          <p className={cn("mt-1.5 text-[11px]", sessionError ? "text-rose-300" : "text-slate-500")}>
            {sessionError ?? "Used when planning daily study activities."}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button
          onClick={() => void save()}
          disabled={!dirty || Boolean(validationError)}
          loading={saving}
          data-testid="profile-save"
        >
          {!saving ? <Save className="h-4 w-4" aria-hidden /> : null}
          {saving ? "Saving…" : "Save changes"}
        </Button>
        <Button variant="ghost" onClick={resetForm} disabled={!dirty || saving} data-testid="profile-reset-form">
          Discard edits
        </Button>
        {!dirty ? <span className="text-[11px] text-slate-500">No unsaved changes.</span> : null}
      </div>
    </Card>
  );
}

// =================================================================== learners card
function LearnersCard() {
  const { users, user, switchUser, createProfile } = useRequiredUser();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dailyGoal, setDailyGoal] = useState("15");
  const [sessionLength, setSessionLength] = useState("10");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const trimmedName = name.trim();
  const trimmedEmail = email.trim();
  const dailyNum = Number(dailyGoal);
  const sessionNum = Number(sessionLength);
  const nameError = trimmedName.length < 2 || trimmedName.length > 60 ? "Enter a name between 2 and 60 characters." : null;
  const emailError = trimmedEmail.length > 0 && !isValidEmail(trimmedEmail) ? "Enter a valid email address, or leave it blank." : null;
  const dailyError = !Number.isInteger(dailyNum) || dailyNum < 5 || dailyNum > 180 ? "Daily goal must be 5–180 minutes." : null;
  const sessionError = !Number.isInteger(sessionNum) || sessionNum < 5 || sessionNum > 60 ? "Session length must be 5–60 minutes." : null;
  const formError = nameError ?? emailError ?? dailyError ?? sessionError;

  async function handleCreate() {
    if (formError || creating) return;
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createProfile({
        name: trimmedName,
        email: trimmedEmail.length > 0 ? trimmedEmail : null,
        daily_goal_minutes: dailyNum,
        preferred_session_minutes: sessionNum,
      });
      setNotice(`Created and switched to “${created.name}”. New profiles start with an empty history.`);
      setName("");
      setEmail("");
      setDailyGoal("15");
      setSessionLength("10");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Card className="p-5 sm:p-6" data-testid="profiles-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/15 text-cyan-100">
            <Users className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-semibold text-white">Learner profiles</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {users.length} profile{users.length === 1 ? "" : "s"} stored locally · activity is kept separate per profile
            </p>
          </div>
        </div>
        <Badge tone="slate">{users.length} total</Badge>
      </div>

      <ul className="mt-4 space-y-2.5">
        {users.map((item) => {
          const active = item.id === user.id;
          return (
            <li
              key={item.id}
              data-testid={`profile-row-${item.id}`}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-2xl border px-3.5 py-3 transition",
                active
                  ? "border-indigo-400/45 bg-gradient-to-r from-indigo-500/[0.16] via-violet-500/[0.08] to-transparent"
                  : "border-white/[0.08] bg-white/[0.025]",
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white shadow",
                  active
                    ? "bg-gradient-to-br from-violet-500 to-cyan-500"
                    : "border border-white/10 bg-white/[0.06] text-slate-200",
                )}
              >
                {initials(item.name)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-white">{item.name}</p>
                  {active ? <Badge tone="emerald" icon={Check}>Active</Badge> : null}
                  {isDemoEmail(item.email) ? <Badge tone="demo">Built-in demo</Badge> : null}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {item.email ?? "No email"} · {formatMinutes(item.daily_goal_minutes)}/day · {item.preferred_session_minutes} min sessions
                </p>
              </div>
              {active ? (
                <span className="text-[11px] text-slate-500">Currently selected</span>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    switchUser(item.id);
                    setNotice(null);
                    setError(null);
                  }}
                  data-testid={`profile-switch-${item.id}`}
                >
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  Switch to {item.name.split(" ")[0]}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      {notice ? (
        <InfoNote tone="success" icon={CheckCircle2} className="mt-4" data-testid="profiles-notice">
          {notice}
        </InfoNote>
      ) : null}

      {error ? (
        <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Profile could not be created">
          {error}
        </InfoNote>
      ) : null}

      <div className="mt-5 rounded-2xl border border-white/[0.08] bg-[#060a1a]/50 p-4 sm:p-5">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
          <UserPlus className="h-4 w-4 text-violet-300" aria-hidden />
          Create a new profile
        </h4>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          A fresh profile starts with no sessions, quiz history or recommendations, so your charts reflect only your own
          practice. It becomes the active profile as soon as it is created.
        </p>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="new-profile-name" className="field-label">Name</label>
            <input
              id="new-profile-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value.slice(0, 60));
                setError(null);
              }}
              maxLength={60}
              placeholder="e.g. Alex Rivera"
              className={cn("field", name.length > 0 && nameError && "border-rose-400/50")}
              data-testid="new-profile-name"
            />
          </div>
          <div>
            <label htmlFor="new-profile-email" className="field-label">Email (optional)</label>
            <input
              id="new-profile-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value.slice(0, 254));
                setError(null);
              }}
              maxLength={254}
              placeholder="alex@example.com"
              className={cn("field", email.length > 0 && emailError && "border-rose-400/50")}
              data-testid="new-profile-email"
            />
          </div>
          <div>
            <label htmlFor="new-profile-daily" className="field-label">Daily goal (minutes)</label>
            <input
              id="new-profile-daily"
              type="number"
              inputMode="numeric"
              min={5}
              max={180}
              value={dailyGoal}
              onChange={(event) => setDailyGoal(event.target.value)}
              className={cn("field", dailyError && "border-rose-400/50")}
              data-testid="new-profile-daily"
            />
          </div>
          <div>
            <label htmlFor="new-profile-session" className="field-label">Session length (minutes)</label>
            <input
              id="new-profile-session"
              type="number"
              inputMode="numeric"
              min={5}
              max={60}
              value={sessionLength}
              onChange={(event) => setSessionLength(event.target.value)}
              className={cn("field", sessionError && "border-rose-400/50")}
              data-testid="new-profile-session"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={() => void handleCreate()} loading={creating} data-testid="new-profile-submit">
            {!creating ? <Plus className="h-4 w-4" aria-hidden /> : null}
            {creating ? "Creating profile…" : "Create profile"}
          </Button>
          {name.length > 0 && formError ? (
            <span className="text-[11px] text-rose-300">{formError}</span>
          ) : (
            <span className="text-[11px] text-slate-500">Daily goal 5–180 min · session 5–60 min.</span>
          )}
        </div>
      </div>
    </Card>
  );
}

// ================================================================ data controls card
type PendingAction = "reset" | "clear" | "delete" | null;

function DataControlsCard() {
  const { user, users, resetDemo, clearActivity, deleteProfile } = useRequiredUser();
  const [pending, setPending] = useState<PendingAction>(null);
  const [busy, setBusy] = useState<PendingAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const demoEmail = isDemoEmail(user.email);
  const otherProfiles = users.filter((item) => item.id !== user.id);
  const canDelete = !demoEmail && otherProfiles.length > 0;

  async function run(action: Exclude<PendingAction, null>) {
    setBusy(action);
    setError(null);
    setMessage(null);
    try {
      if (action === "reset") {
        const restored = await resetDemo();
        setMessage(`Demo data restored for ${restored.name}. The simulated history and schedule are back to their original state.`);
      } else if (action === "clear") {
        const cleared = await clearActivity();
        setMessage(
          `All recorded activity for ${cleared.name} has been deleted. Profile settings were kept and the profile is no longer marked as demo.`,
        );
      } else {
        const removedName = user.name;
        await deleteProfile(user.id);
        setMessage(`Profile “${removedName}” was deleted and the active profile was switched.`);
      }
      setPending(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="p-5 sm:p-6" data-testid="data-controls">
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-500/15 text-rose-200">
          <Database className="h-4 w-4" aria-hidden />
        </span>
        <div>
          <h3 className="text-base font-semibold text-white">Data controls</h3>
          <p className="mt-0.5 text-xs text-slate-400">Reset, clear or delete the data stored for this profile</p>
        </div>
      </div>

      {message ? (
        <InfoNote tone="success" icon={CheckCircle2} className="mt-4" data-testid="data-controls-message">
          {message}
        </InfoNote>
      ) : null}

      {error ? (
        <InfoNote tone="warning" icon={AlertCircle} className="mt-4" title="Action failed">
          {error}
        </InfoNote>
      ) : null}

      <div className="mt-4 space-y-3">
        {/* ------------------------------------------------------------ reset demo */}
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                <RefreshCw className="h-4 w-4 text-amber-300" aria-hidden />
                Reset demo data
              </h4>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                {demoEmail
                  ? "Restore Maya Chen's deterministic sample history, scores, quiz answers and revision schedule. Replaces whatever is currently stored for this profile."
                  : "Only the built-in demo profile (maya.demo@neurolearn.local) can be reset to sample data. This profile keeps its own activity."}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={!demoEmail || pending !== null || busy !== null}
              onClick={() => {
                setPending("reset");
                setError(null);
                setMessage(null);
              }}
              data-testid="reset-demo"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              Reset demo data
            </Button>
          </div>
          {pending === "reset" ? (
            <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-500/[0.07] p-3.5" data-testid="confirm-panel-reset">
              <p className="text-[12px] leading-relaxed text-amber-50/90">
                This replaces everything currently stored for {user.name} with the original simulated demo dataset.
                Your profile settings (name, email, goals) are kept.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  loading={busy === "reset"}
                  onClick={() => void run("reset")}
                  data-testid="confirm-reset-demo"
                >
                  {busy === "reset" ? "Resetting…" : "Yes, restore demo data"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPending(null)} disabled={busy !== null}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {/* --------------------------------------------------------- clear activity */}
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Trash2 className="h-4 w-4 text-rose-300" aria-hidden />
                Clear activity history
              </h4>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                Delete every memory and attention session, quiz answer, revision schedule, learning session and AI
                recommendation for this profile. Your profile settings and the built-in question bank are kept.
                {user.is_demo ? " On the demo profile this removes the simulated history." : ""}
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              disabled={pending !== null || busy !== null}
              onClick={() => {
                setPending("clear");
                setError(null);
                setMessage(null);
              }}
              data-testid="clear-activity"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Clear activity
            </Button>
          </div>
          {pending === "clear" ? (
            <div className="mt-3 rounded-xl border border-rose-400/25 bg-rose-500/[0.07] p-3.5" data-testid="confirm-panel-clear">
              <p className="text-[12px] leading-relaxed text-rose-50/90">
                This permanently deletes all recorded activity for {user.name}. It cannot be undone
                {demoEmail ? " — though you can restore the original demo dataset afterwards with Reset demo data." : "."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  loading={busy === "clear"}
                  onClick={() => void run("clear")}
                  data-testid="confirm-clear-activity"
                >
                  {busy === "clear" ? "Clearing…" : "Yes, delete all activity"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPending(null)} disabled={busy !== null}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {/* ---------------------------------------------------------- delete profile */}
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                <UserCog className="h-4 w-4 text-rose-300" aria-hidden />
                Delete this profile
              </h4>
              <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                {demoEmail
                  ? "The built-in demo profile cannot be deleted so the sample experience stays available."
                  : otherProfiles.length === 0
                    ? "Create another profile first — at least one profile must remain so the app has somewhere to store activity."
                    : "Permanently remove this profile together with all of its recorded activity. Another profile will become active."}
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              disabled={!canDelete || pending !== null || busy !== null}
              onClick={() => {
                setPending("delete");
                setError(null);
                setMessage(null);
              }}
              data-testid="delete-profile"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Delete profile
            </Button>
          </div>
          {pending === "delete" ? (
            <div className="mt-3 rounded-xl border border-rose-400/25 bg-rose-500/[0.07] p-3.5" data-testid="confirm-panel-delete">
              <p className="text-[12px] leading-relaxed text-rose-50/90">
                Permanently delete “{user.name}” and everything recorded for it? This cannot be undone. You will be
                switched to another learner profile automatically.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  loading={busy === "delete"}
                  onClick={() => void run("delete")}
                  data-testid="confirm-delete-profile"
                >
                  {busy === "delete" ? "Deleting…" : "Yes, delete this profile"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPending(null)} disabled={busy !== null}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        Data lives only in the backend SQLite database configured by NEUROLEARN_DATABASE_URL. Clearing browser storage
        removes your saved profile selection, not your records.
      </p>
    </Card>
  );
}
