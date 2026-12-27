"use client";

import { useCallback, useEffect, useState, type DependencyList } from "react";
import { errorMessage } from "./api";

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Small data-fetching hook with abort handling, loading/error state and reload().
 * Existing data is kept while reloading so pages can show subtle refreshing states.
 */
export function useAsync<T>(loader: (signal: AbortSignal) => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: true, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // Flag the refresh immediately; previous data stays visible while the new request runs.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState((prev) => ({ ...prev, loading: true, error: null }));
    loader(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error as Error)?.name === "AbortError") return;
        setState((prev) => ({ data: prev.data, loading: false, error: errorMessage(error) }));
      });
    return () => controller.abort();
    // `loader` is intentionally excluded: it is a fresh closure on every render, and the
    // effect should only re-run when the caller's explicit deps or reload() change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((updater: T | ((previous: T | null) => T | null)) => {
    setState((prev) => ({
      ...prev,
      data: typeof updater === "function" ? (updater as (previous: T | null) => T | null)(prev.data) : updater,
    }));
  }, []);

  return { ...state, reload, setData };
}

/** Returns the current local time, updating every `intervalMs` (client-only). */
export function useNow(intervalMs = 60_000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // Clock synchronisation with the browser is exactly what effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
