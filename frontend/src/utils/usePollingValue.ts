/**
 * usePollingValue \u2014 reusable polling primitive for mobile screens.
 *
 * Polls an async fetcher at the given interval while the component is mounted
 * AND the device is foregrounded. Pauses when backgrounded (AppState change)
 * and resumes immediately on return \u2014 saves battery + bandwidth.
 *
 * Pattern used by booking tracking, mechanic job feed, and any future
 * near-real-time list. Replaces ad-hoc setInterval scattered across screens.
 *
 * Usage:
 *   const { data, loading, refresh } = usePollingValue(
 *     () => api.get(`/bookings/${id}`).then(r => r.data),
 *     { intervalMs: 5_000, enabled: !!id }
 *   );
 */
import { useEffect, useRef, useState, useCallback } from "react";
import { AppState, type AppStateStatus } from "react-native";

export type PollingOptions = {
  /** How often to refetch (ms). Default 5000. Don\u2019t go below 1000. */
  intervalMs?: number;
  /** Pause polling when false (no requests fired). Default true. */
  enabled?: boolean;
  /** Fire one immediate fetch on mount before the interval starts. Default true. */
  immediate?: boolean;
  /** Called after each successful fetch \u2014 useful for analytics / side effects. */
  onSuccess?: (data: unknown) => void;
};

export function usePollingValue<T>(
  fetcher: () => Promise<T>,
  opts: PollingOptions = {},
): { data: T | null; loading: boolean; error: string | null; refresh: () => Promise<void> } {
  const { intervalMs = 5_000, enabled = true, immediate = true, onSuccess } = opts;
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  const onSuccessRef = useRef(onSuccess);
  const isMountedRef = useRef(true);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  // Keep latest closures without re-triggering the interval setup.
  useEffect(() => { fetcherRef.current = fetcher; });
  useEffect(() => { onSuccessRef.current = onSuccess; });

  const tick = useCallback(async () => {
    if (!isMountedRef.current) return;
    setLoading(true);
    try {
      const v = await fetcherRef.current();
      if (!isMountedRef.current) return;
      setData(v);
      setError(null);
      onSuccessRef.current?.(v);
    } catch (e) {
      if (!isMountedRef.current) return;
      const msg = e instanceof Error ? e.message : "Network error";
      setError(msg);
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, []);

  const refresh = useCallback(() => tick(), [tick]);

  useEffect(() => {
    isMountedRef.current = true;
    if (!enabled) return;

    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      if (immediate) void tick();
      timer = setInterval(() => {
        if (appStateRef.current === "active") void tick();
      }, Math.max(1_000, intervalMs));
    };
    const stop = () => {
      if (timer) { clearInterval(timer); timer = null; }
    };

    const sub = AppState.addEventListener("change", (next) => {
      appStateRef.current = next;
      if (next === "active") { start(); void tick(); }
      else stop();
    });

    start();
    return () => {
      isMountedRef.current = false;
      sub.remove();
      stop();
    };
  }, [enabled, intervalMs, immediate, tick]);

  return { data, loading, error, refresh };
}
