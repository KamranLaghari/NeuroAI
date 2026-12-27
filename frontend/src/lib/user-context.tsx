"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, errorMessage, tzOffset } from "./api";
import type { AIStatus, User } from "./types";

const STORAGE_KEY = "neurolearn.activeLearnerId";

export interface CreateProfilePayload {
  name: string;
  email?: string | null;
  learning_goal?: string;
  daily_goal_minutes?: number;
  preferred_session_minutes?: number;
}

interface LearnerContextValue {
  users: User[];
  user: User | null;
  loading: boolean;
  error: string | null;
  aiStatus: AIStatus | null;
  dataVersion: number;
  tz: number;
  switchUser: (id: number) => void;
  refreshUsers: (preferredId?: number) => Promise<void>;
  syncUser: (user: User) => void;
  createProfile: (payload: CreateProfilePayload) => Promise<User>;
  resetDemo: () => Promise<User>;
  clearActivity: () => Promise<User>;
  deleteProfile: (id: number) => Promise<void>;
  reload: () => void;
  bumpData: () => void;
}

const LearnerContext = createContext<LearnerContextValue | null>(null);

function readStoredId(): number | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function storeId(id: number | null) {
  try {
    if (id === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, String(id));
  } catch {
    // localStorage can be unavailable in private mode; selection still works in memory.
  }
}

function pickUser(list: User[], preferredId?: number | null) {
  const wanted = preferredId ?? readStoredId();
  return (
    list.find((item) => item.id === wanted) ??
    list.find((item) => item.email === "maya.demo@neurolearn.local") ??
    list[0] ??
    null
  );
}

export function LearnerProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  // Resolved lazily on the client; the server render uses 0 and never fetches data.
  const [tz] = useState(() => (typeof window === "undefined" ? 0 : tzOffset()));
  const [bootNonce, setBootNonce] = useState(0);
  const userRef = useRef<User | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function boot() {
      setLoading(true);
      setError(null);
      try {
        const [list, status] = await Promise.all([
          apiRequest<User[]>("/api/users", { signal: controller.signal }),
          apiRequest<AIStatus>("/api/ai/status", { signal: controller.signal }).catch(() => null),
        ]);
        if (cancelled) return;
        let allUsers = list;
        if (allUsers.length === 0) {
          // The database may have been seeded without the demo profile: start with a clean profile.
          const starter = await apiRequest<User>("/api/users", {
            method: "POST",
            body: { name: "New Learner", daily_goal_minutes: 15, preferred_session_minutes: 10 },
            signal: controller.signal,
          });
          if (cancelled) return;
          allUsers = [starter];
        }
        setAiStatus(status);
        setUsers(allUsers);
        setUser((previous) => pickUser(allUsers, previous?.id));
        setLoading(false);
      } catch (err) {
        if (cancelled || (err as Error)?.name === "AbortError") return;
        setError(errorMessage(err));
        setLoading(false);
      }
    }

    void boot();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [bootNonce]);

  useEffect(() => {
    if (user) storeId(user.id);
  }, [user]);

  const reload = useCallback(() => setBootNonce((n) => n + 1), []);
  const bumpData = useCallback(() => setDataVersion((n) => n + 1), []);

  const refreshUsers = useCallback(async (preferredId?: number) => {
    const list = await apiRequest<User[]>("/api/users");
    setUsers(list);
    setUser((previous) => pickUser(list, preferredId ?? previous?.id));
  }, []);

  const syncUser = useCallback((updated: User) => {
    setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setUser((prev) => (prev && prev.id === updated.id ? updated : prev));
  }, []);

  const switchUser = useCallback(
    (id: number) => {
      setUser((prev) => {
        const next = users.find((item) => item.id === id) ?? prev;
        if (next) storeId(next.id);
        return next;
      });
    },
    [users],
  );

  const createProfile = useCallback(
    async (payload: CreateProfilePayload) => {
      const created = await apiRequest<User>("/api/users", { method: "POST", body: payload });
      const list = await apiRequest<User[]>("/api/users");
      setUsers(list);
      setUser(created);
      storeId(created.id);
      setDataVersion((n) => n + 1);
      return created;
    },
    [],
  );

  const resetDemo = useCallback(async () => {
    const current = userRef.current;
    if (!current) throw new Error("No active profile.");
    const restored = await apiRequest<User>(`/api/users/${current.id}/reset-demo`, { method: "POST" });
    setUsers((prev) => prev.map((item) => (item.id === restored.id ? restored : item)));
    setUser(restored);
    setDataVersion((n) => n + 1);
    return restored;
  }, []);

  const clearActivity = useCallback(async () => {
    const current = userRef.current;
    if (!current) throw new Error("No active profile.");
    const cleared = await apiRequest<User>(`/api/users/${current.id}/activity`, { method: "DELETE" });
    setUsers((prev) => prev.map((item) => (item.id === cleared.id ? cleared : item)));
    setUser(cleared);
    setDataVersion((n) => n + 1);
    return cleared;
  }, []);

  const deleteProfile = useCallback(async (id: number) => {
    await apiRequest<void>(`/api/users/${id}`, { method: "DELETE" });
    const list = await apiRequest<User[]>("/api/users");
    setUsers(list);
    setUser((previous) => {
      if (previous && previous.id !== id) return pickUser(list, previous.id);
      return pickUser(list);
    });
    setDataVersion((n) => n + 1);
  }, []);

  const value = useMemo<LearnerContextValue>(
    () => ({
      users,
      user,
      loading,
      error,
      aiStatus,
      dataVersion,
      tz,
      switchUser,
      refreshUsers,
      syncUser,
      createProfile,
      resetDemo,
      clearActivity,
      deleteProfile,
      reload,
      bumpData,
    }),
    [
      users,
      user,
      loading,
      error,
      aiStatus,
      dataVersion,
      tz,
      switchUser,
      refreshUsers,
      syncUser,
      createProfile,
      resetDemo,
      clearActivity,
      deleteProfile,
      reload,
      bumpData,
    ],
  );

  return <LearnerContext.Provider value={value}>{children}</LearnerContext.Provider>;
}

export function useLearner(): LearnerContextValue {
  const context = useContext(LearnerContext);
  if (!context) throw new Error("useLearner must be used inside <LearnerProvider>.");
  return context;
}

/** For pages rendered inside AppShell, which guarantees an active profile. */
export function useRequiredUser(): LearnerContextValue & { user: User } {
  const context = useLearner();
  if (!context.user) throw new Error("No active learner profile is loaded.");
  return context as LearnerContextValue & { user: User };
}
