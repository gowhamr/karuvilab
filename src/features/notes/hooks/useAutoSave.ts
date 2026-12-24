import { useCallback, useEffect, useRef, useState } from "react";
import { AUTO_SAVE_DELAY } from "../constants";

export type AutoSaveStatus = "saved" | "saving" | "unsaved" | "error";

export function useAutoSave<T>(
  data: T,
  onSave: (data: T) => Promise<void> | void,
  delay: number = AUTO_SAVE_DELAY,
  identityKey?: string | null,
  enabled: boolean = true
) {
  const onSaveRef = useRef(onSave);
  const latestDataRef = useRef<T>(data);
  const lastSavedRef = useRef<T>(data);
  const lastIdentityRef = useRef<string | null | undefined>(identityKey);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDirtyRef = useRef(false);
  const mountedRef = useRef(true);
  const [status, setStatus] = useState<AutoSaveStatus>("saved");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!enabled || !isDirtyRef.current || !latestDataRef.current) return;
    const payload = latestDataRef.current;
    isDirtyRef.current = false;
    lastSavedRef.current = payload;
    if (mountedRef.current) setStatus("saving");
    try {
      await onSaveRef.current(payload);
      if (mountedRef.current && !isDirtyRef.current) setStatus("saved");
    } catch {
      isDirtyRef.current = true;
      if (mountedRef.current) setStatus("error");
    }
  }, [enabled]);

  useEffect(() => {
    if (lastIdentityRef.current !== identityKey) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      lastIdentityRef.current = identityKey;
      latestDataRef.current = data;
      lastSavedRef.current = data;
      isDirtyRef.current = false;
      Promise.resolve().then(() => {
        if (mountedRef.current) setStatus("saved");
      });
      return;
    }

    latestDataRef.current = data;

    if (!enabled || !data || data === lastSavedRef.current) return;

    isDirtyRef.current = true;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    Promise.resolve().then(() => {
      if (mountedRef.current && isDirtyRef.current) setStatus("unsaved");
    });

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void flush();
    }, delay);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [data, delay, identityKey, enabled, flush]);

  return { status, flush };
}
