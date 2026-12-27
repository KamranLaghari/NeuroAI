"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrainCircuit, Loader2 } from "lucide-react";
import { apiRequest, errorMessage } from "@/lib/api";
import type { AuthOut } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await apiRequest<AuthOut>(`/api/auth/${mode}`, {
        method: "POST",
        body: mode === "register" ? { name, email, password } : { email, password },
      });
      window.localStorage.setItem("neurolearn.authToken", result.token);
      window.localStorage.setItem("neurolearn.activeLearnerId", String(result.user.id));
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-white/[0.08] bg-[#0b1020]/95 p-7 shadow-2xl">
        <Link href="/" className="mb-8 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400">
            <BrainCircuit className="h-6 w-6 text-white" />
          </span>
          <span className="font-display text-xl font-semibold text-white">NeuroLearn <span className="text-cyan-300">AI</span></span>
        </Link>
        <div className="mb-6 grid grid-cols-2 rounded-xl bg-white/[0.04] p-1">
          {(["login", "register"] as const).map((item) => (
            <button key={item} type="button" onClick={() => setMode(item)} className={`rounded-lg py-2 text-sm capitalize ${mode === item ? "bg-violet-500 text-white" : "text-slate-400"}`}>
              {item}
            </button>
          ))}
        </div>
        <h1 className="font-display text-2xl font-semibold text-white">{mode === "login" ? "Welcome back" : "Create account"}</h1>
        <p className="mt-2 text-sm text-slate-400">{mode === "login" ? "Sign in to continue your learning." : "Start saving your cognitive training progress."}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "register" && (
            <label className="block text-sm text-slate-300">Name
              <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 py-3 text-white outline-none focus:border-violet-400" />
            </label>
          )}
          <label className="block text-sm text-slate-300">Email
            <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 py-3 text-white outline-none focus:border-violet-400" />
          </label>
          <label className="block text-sm text-slate-300">Password
            <input required minLength={mode === "register" ? 8 : 1} type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 py-3 text-white outline-none focus:border-violet-400" />
          </label>
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          <button disabled={loading} className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-violet-500 to-blue-500 font-medium text-white disabled:opacity-60">
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>
    </main>
  );
}
