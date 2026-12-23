import { useEffect, useRef, useState } from "react";
import { AUTO_SAVE_DELAY } from "../constants";

export type AutoSaveStatus = "saved" | "saving" | "unsaved" | "error";

export function useAutoSave<T>(
  data: T,
  onSave: (data: T) => Promise<void> | void,
  delay: number = AUTO_SAVE_DELAY,
  identityKey?: string | null
) {
  const onSaveRef = useRef(onSave);
  const lastIdentityRef = useRef<string | null | undefined>(identityKey);
  const hasMountedRef = useRef(false);
  const [status, setStatus] = useState<AutoSaveStatus>("saved");

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  useEffect(() => {
    if (!hasMountedRef.current || lastIdentityRef.current !== identityKey) {
      hasMountedRef.current = true;
      lastIdentityRef.current = identityKey;
      Promise.resolve().then(() => setStatus("saved"));
      return;
    }

    if (!data) return;

    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setStatus("unsaved");
    });

    const timer = setTimeout(async () => {
      if (cancelled) return;
      setStatus("saving");
      try {
        await onSaveRef.current(data);
        if (!cancelled) setStatus("saved");
      } catch {
        if (!cancelled) setStatus("error");
      }
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [data, delay, identityKey]);

  return status;
}
