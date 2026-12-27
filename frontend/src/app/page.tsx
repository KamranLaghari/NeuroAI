import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Brain,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  Eye,
  FileJson,
  GraduationCap,
  Layers,
  LineChart,
  Lock,
  Repeat2,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Target,
  Timer,
  UserCog,
  Zap,
} from "lucide-react";
import { BrainHero } from "@/components/landing/brain-hero";
import { SiteNav } from "@/components/landing/site-nav";
import { Badge } from "@/components/ui/primitives";

const FEATURES = [
  {
    icon: Brain,
    tone: "from-violet-500/25 to-violet-500/5 text-violet-200 border-violet-400/25",
    title: "Memory Training",
    body: "Three classic short-term memory exercises: Number Memory, Word Memory and Pattern Memory. Each run scores your recall on the server and is saved to your history.",
    href: "/memory",
    link: "Train memory",
  },
  {
    icon: Timer,
    tone: "from-cyan-500/25 to-cyan-500/5 text-cyan-200 border-cyan-400/25",
    title: "Attention Training",
    body: "Reaction Time, a Go / No-Go Focus Challenge and a Visual Search task. Practice sustained focus and visual scanning — clearly labelled as practice, not clinical testing.",
    href: "/attention",
    link: "Train attention",
  },
  {
    icon: Sparkles,
    tone: "from-fuchsia-500/25 to-fuchsia-500/5 text-fuchsia-200 border-fuchsia-400/25",
    title: "AI Learning Assistant",
    body: "Gemini generates fresh quizzes, explains wrong answers, drafts a study schedule and summarises your recorded performance. Every response is validated JSON with a built-in fallback.",
    href: "/assistant",
    link: "Open the assistant",
  },
  {
    icon: Repeat2,
    tone: "from-emerald-500/25 to-emerald-500/5 text-emerald-200 border-emerald-400/25",
    title: "Spaced Repetition",
    body: "An SM-2 style scheduler tracks every question you answer. Correct answers stretch the next review from 1 to 3 to 8+ days; mistakes reset the interval so you see them again tomorrow.",
    href: "/revision",
    link: "Review what's due",
  },
  {
    icon: LineChart,
    tone: "from-blue-500/25 to-blue-500/5 text-blue-200 border-blue-400/25",
    title: "Cognitive Analytics",
    body: "Charts built only from your stored activity: memory and attention history, quiz accuracy by topic, daily practice minutes and revision progress. No IQ scores, no diagnoses.",
    href: "/analytics",
    link: "See your analytics",
  },
  {
    icon: UserCog,
    tone: "from-amber-500/25 to-amber-500/5 text-amber-200 border-amber-400/25",
    title: "Profile & Settings",
    body: "Set a daily goal and learning goal, switch between local profiles, edit or delete your data, and restore the clearly-labelled demo profile at any time.",
    href: "/profile",
    link: "Manage profile",
  },
];

const STEPS = [
  {
    number: "01",
    icon: Target,
    title: "Train memory & attention",
    body: "Complete short, timed exercises. Each attempt is scored consistently on the backend from the raw trial data — the browser never reports its own score.",
  },
  {
    number: "02",
    icon: Sparkles,
    title: "Quiz yourself with AI",
    body: "Pick a topic or jump straight to a mixed review built from your weak areas. Gemini writes questions or extends the built-in bank when no API key is configured.",
  },
  {
    number: "03",
    icon: Repeat2,
    title: "Review on a schedule",
    body: "Every answer feeds a spaced-repetition schedule. Questions that are due come back at the right moment; easy ones gradually disappear from your queue.",
  },
  {
    number: "04",
    icon: BarChart3,
    title: "Watch your own data",
    body: "Dashboards and charts are generated from your stored sessions. AI recommendations are labelled as data-driven, and general study advice is kept separate.",
  },
];

const SCIENCE = [
  {
    icon: Brain,
    title: "Retrieval practice",
    body: "Trying to recall information — instead of rereading it — strengthens the memory trace. Quizzes and spaced reviews are built around active retrieval.",
  },
  {
    icon: Repeat2,
    title: "Spaced repetition",
    body: "Reviews spread over increasing intervals feel harder but produce more durable retention than massed cramming. Our scheduler approximates the well-known SM-2 algorithm.",
  },
  {
    icon: Layers,
    title: "Working memory limits",
    body: "Short-term memory holds only a handful of items at once. Number, word and pattern recall exercises make those limits visible and give you a way to practise.",
  },
  {
    icon: Eye,
    title: "Attention & cognitive load",
    body: "Reaction, inhibition (Go / No-Go) and visual search tasks are classic experimental paradigms used to study attention. Here they are practice activities, not assessments.",
  },
  {
    icon: BookOpenCheck,
    title: "Metacognition & feedback",
    body: "Immediate feedback and explanations help you notice what you didn't know. The assistant turns mistakes into explanations and next-step suggestions.",
  },
];

const AI_PIPELINE = [
  { icon: Lock, title: "Minimal context only", body: "Prompts carry learning statistics — topic accuracy, due reviews, exercise scores. Names, emails and profile details are never sent." },
  { icon: FileJson, title: "Structured JSON output", body: "Gemini is asked for a strict JSON schema and the response is parsed, type-checked and screened before anything is displayed." },
  { icon: ShieldCheck, title: "Validated before display", body: "Questions must have four distinct options and one correct answer; explanations and plans are checked for unsafe clinical claims." },
  { icon: Zap, title: "Graceful fallback", body: "No key, a timeout, a rate limit or invalid JSON? The built-in question bank and rule-based engine take over and the UI tells you which source was used." },
];

export default function LandingPage() {
  return (
    <div id="top" className="relative min-h-screen overflow-hidden">
      {/* background layers */}
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        <div className="absolute inset-0 bg-[#04060f]" />
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_72%)]" />
        <div className="absolute -top-40 left-1/2 h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(109,40,217,0.38),transparent)] blur-2xl" />
        <div className="absolute top-[28%] -left-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(8,145,178,0.2),transparent)] blur-2xl" />
        <div className="absolute top-[55%] -right-40 h-[560px] w-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(79,70,229,0.22),transparent)] blur-2xl" />
      </div>

      <SiteNav />

      <main>
        {/* ---------------------------------------------------------------- HERO */}
        <section className="relative mx-auto max-w-7xl px-5 pt-28 pb-16 sm:px-8 lg:pt-36 lg:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.08fr_0.92fr]">
            <div className="animate-fade-up">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-400/25 bg-violet-500/[0.09] py-1.5 pr-4 pl-1.5 text-xs text-violet-100">
                <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 px-2.5 py-1 text-[11px] font-semibold text-white">
                  <Sparkles className="h-3 w-3" aria-hidden />
                  NeuroAI Hackathon
                </span>
                <span className="text-violet-100/85">Educational cognitive training, powered by Gemini</span>
              </div>

              <h1 className="font-display text-[2.6rem] leading-[1.05] font-semibold tracking-tight text-white sm:text-6xl lg:text-[4.1rem]">
                Understand How You Learn.
                <span className="text-gradient mt-1 block">Improve How You Remember.</span>
              </h1>

              <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-slate-300/90">
                NeuroLearn AI blends classic memory and attention exercises with AI-generated quizzes,
                an adaptive spaced-repetition schedule and honest analytics built from your own practice data.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/dashboard"
                  className="group inline-flex h-12 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500 px-6 text-[15px] font-medium text-white shadow-[0_18px_44px_-14px_rgba(99,102,241,0.95)] transition hover:brightness-110"
                >
                  Start training free
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
                <Link
                  href="/analytics"
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] px-6 text-[15px] font-medium text-slate-100 transition hover:border-white/25 hover:bg-white/[0.09]"
                >
                  <BarChart3 className="h-4 w-4" aria-hidden />
                  Explore the dashboard
                </Link>
              </div>

              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
                {["No account or email needed", "Works offline with a built-in fallback", "Demo data is clearly labelled"].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-300/90" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>

              <div className="mt-9 flex flex-wrap gap-2">
                <Badge tone="violet" icon={Brain}>6 scored exercises</Badge>
                <Badge tone="cyan" icon={Sparkles}>Gemini 2.5 Flash · JSON mode</Badge>
                <Badge tone="emerald" icon={Repeat2}>SM-2 style scheduling</Badge>
                <Badge tone="blue" icon={GraduationCap}>5 learning-science topics</Badge>
              </div>
            </div>

            <div className="animate-fade-up [animation-delay:150ms]">
              <BrainHero />
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ FEATURES */}
        <section id="features" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-cyan-300/90 uppercase">Everything in one place</p>
            <h2 className="font-display mt-3 text-3xl font-semibold text-white sm:text-4xl">
              Six connected tools for <span className="text-gradient-soft">deliberate practice</span>
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-400">
              Every feature writes to the same local database, so your dashboard, analytics and revision queue
              always reflect what you actually did.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <Link
                key={feature.title}
                href={feature.href}
                className="group relative flex flex-col rounded-2xl border border-white/[0.085] bg-gradient-to-b from-white/[0.055] to-white/[0.02] p-6 shadow-[0_24px_60px_-36px_rgba(2,6,23,0.95)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-white/[0.18] hover:from-white/[0.08]"
              >
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl border bg-gradient-to-br ${feature.tone}`}>
                  <feature.icon className="h-5 w-5" aria-hidden />
                </div>
                <h3 className="mt-5 text-lg font-semibold text-white">{feature.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-400">{feature.body}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-200 transition group-hover:text-cyan-200">
                  {feature.link}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* --------------------------------------------------------- HOW IT WORKS */}
        <section id="how-it-works" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8">
          <div className="rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-white/[0.01] p-6 sm:p-10 lg:p-12">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-violet-300/90 uppercase">How it works</p>
              <h2 className="font-display mt-3 text-3xl font-semibold text-white sm:text-4xl">
                A simple loop that turns practice into progress
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-slate-400">
                Each step feeds the next: exercises and quizzes produce records, records drive the revision
                schedule, and the schedule shapes what you practice tomorrow.
              </p>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {STEPS.map((step, index) => (
                <div key={step.number} className="relative rounded-2xl border border-white/[0.08] bg-[#070b1c]/70 p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-semibold tracking-widest text-violet-300/80">{step.number}</span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-cyan-200">
                      <step.icon className="h-4 w-4" aria-hidden />
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{step.body}</p>
                  {index < STEPS.length - 1 ? (
                    <span className="absolute top-1/2 -right-3 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-[#0a1026] text-slate-500 xl:flex" aria-hidden>
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------------- SCIENCE */}
        <section id="science" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div className="lg:sticky lg:top-28">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-emerald-300/90 uppercase">Neuroscience × AI</p>
              <h2 className="font-display mt-3 text-3xl font-semibold text-white sm:text-4xl">
                Grounded in learning science. <span className="text-gradient-soft">Clear about its limits.</span>
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-slate-400">
                The exercises borrow paradigms from cognitive psychology and the study loop follows well-supported
                principles of memory. AI is used where language helps — writing questions, explaining mistakes
                and planning — never to grade your ability.
              </p>
              <div className="mt-7 rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-100">
                  <ShieldAlert className="h-4 w-4" aria-hidden />
                  What NeuroLearn AI is not
                </div>
                <ul className="mt-3 space-y-2 text-sm leading-relaxed text-amber-50/80">
                  <li>• It is not a medical device and does not diagnose, treat or prevent any condition.</li>
                  <li>• Scores are practice metrics for these specific tasks — not IQ, not a clinical attention test.</li>
                  <li>• It does not read brain activity: no EEG, MRI or other brain scans are involved.</li>
                  <li>• Improvements here may not transfer to other tasks; more research is needed on far transfer.</li>
                </ul>
              </div>
            </div>

            <div className="space-y-4">
              {SCIENCE.map((item) => (
                <div key={item.title} className="flex gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5 transition hover:border-white/[0.15] hover:bg-white/[0.05]">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-200">
                    <item.icon className="h-4.5 w-4.5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-white">{item.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-400">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI pipeline */}
          <div className="mt-16 rounded-3xl border border-white/[0.08] bg-gradient-to-br from-indigo-500/[0.08] via-transparent to-cyan-500/[0.06] p-6 sm:p-10">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <p className="text-[11px] font-semibold tracking-[0.22em] text-cyan-300/90 uppercase">Gemini integration</p>
                <h3 className="font-display mt-2 text-2xl font-semibold text-white sm:text-3xl">
                  Structured JSON in, validated content out
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-slate-400">
                  Gemini generates quizzes, explanations, study schedules, recommendations and word sets.
                  The backend treats every response as untrusted input.
                </p>
              </div>
              <Badge tone="cyan" icon={Sparkles} className="self-start sm:self-auto">Runs without a key too</Badge>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AI_PIPELINE.map((step) => (
                <div key={step.title} className="rounded-2xl border border-white/[0.08] bg-[#070b1c]/70 p-5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-200">
                    <step.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <h4 className="mt-4 text-sm font-semibold text-white">{step.title}</h4>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------------- PRIVACY */}
        <section id="privacy" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8">
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-7">
              <Lock className="h-6 w-6 text-violet-300" aria-hidden />
              <h3 className="mt-4 text-lg font-semibold text-white">Your data stays local</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Profiles, assessments, quiz results and schedules live in a SQLite database on the machine
                running the backend. Profiles are selected locally — there are no passwords or sign-ups.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-7">
              <ShieldCheck className="h-6 w-6 text-emerald-300" aria-hidden />
              <h3 className="mt-4 text-lg font-semibold text-white">Privacy-minimal AI context</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Requests to Gemini contain only anonymised learning statistics and the question being discussed.
                Your name, email address and profile identifiers are never included, and the API key lives
                only in backend environment variables.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-7">
              <UserCog className="h-6 w-6 text-cyan-300" aria-hidden />
              <h3 className="mt-4 text-lg font-semibold text-white">You are in control</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                Clear your activity, edit your goals or delete a profile at any time from Profile &amp; Settings.
                The pre-loaded demo profile (Maya Chen) is tagged as demo data everywhere it appears.
              </p>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------------- CTA */}
        <section className="relative mx-auto max-w-7xl px-5 pb-24 sm:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-indigo-400/25 bg-gradient-to-br from-violet-600/30 via-indigo-600/20 to-cyan-500/15 px-6 py-14 text-center sm:px-12">
            <div className="bg-dots pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" aria-hidden />
            <div className="relative">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur">
                <BrainCircuit className="h-6 w-6 text-white" aria-hidden />
              </div>
              <h2 className="font-display mx-auto mt-5 max-w-2xl text-3xl font-semibold text-white sm:text-4xl">
                Ready to see how your memory works today?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-indigo-100/80">
                Start with a two-minute number-recall run or explore the demo dashboard to see what the
                analytics look like with three weeks of practice.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/dashboard"
                  className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-indigo-950 shadow-xl transition hover:bg-indigo-50"
                >
                  Open the dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <Link
                  href="/memory"
                  className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 text-[15px] font-medium text-white backdrop-blur transition hover:bg-white/[0.16]"
                >
                  Try a memory exercise
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ---------------------------------------------------------------- FOOTER */}
      <footer className="relative border-t border-white/[0.07] bg-[#03050c]/80">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400">
                  <BrainCircuit className="h-4.5 w-4.5 text-white" aria-hidden />
                </span>
                <span className="font-display text-base font-semibold text-white">
                  NeuroLearn <span className="text-gradient">AI</span>
                </span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
                An educational cognitive-training and study assistant built for the NeuroAI Hackathon.
                It helps you practise recall, sustain attention and review on a schedule — nothing more, nothing less.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-widest text-slate-300 uppercase">Train</p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li><Link className="transition hover:text-white" href="/memory">Memory Training</Link></li>
                <li><Link className="transition hover:text-white" href="/attention">Attention Training</Link></li>
                <li><Link className="transition hover:text-white" href="/assistant">AI Learning Assistant</Link></li>
                <li><Link className="transition hover:text-white" href="/revision">Spaced Repetition</Link></li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-widest text-slate-300 uppercase">Understand</p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li><Link className="transition hover:text-white" href="/dashboard">Dashboard</Link></li>
                <li><Link className="transition hover:text-white" href="/analytics">Cognitive Analytics</Link></li>
                <li><Link className="transition hover:text-white" href="/profile">Profile &amp; Settings</Link></li>
                <li><Link className="transition hover:text-white" href="/dashboard">API health</Link></li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-widest text-slate-300 uppercase">Good to know</p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
                <li className="flex gap-2"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Sessions take 1–10 minutes</li>
                <li className="flex gap-2"><LineChart className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Scores are practice metrics only</li>
                <li className="flex gap-2"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />Runs locally, data stays yours</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-white/[0.07] pt-6">
            <p className="text-xs leading-relaxed text-slate-500">
              <strong className="font-medium text-slate-400">Disclaimer:</strong> NeuroLearn AI is an educational
              tool for practising memory and attention tasks and for studying with spaced repetition. It is not a
              medical device, does not provide medical or psychological advice, and must not be used to diagnose
              or evaluate any condition. Exercise scores reflect performance on these specific tasks only.
            </p>
            <p className="mt-4 text-xs text-slate-500">
              © {new Date().getFullYear()} NeuroLearn AI · Built for the NeuroAI Hackathon · Next.js, FastAPI, SQLite and Gemini.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
