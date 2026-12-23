'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

type ParamValue = string | number | boolean | null;
type ParamSchema = Record<string, ParamValue>;

interface UseUrlStateOptions<T extends ParamSchema> {
  defaults: T;
  aliases?: Record<string, keyof T & string>;
  debounceMs?: number;
  prefix?: string;
  encode?: boolean;
  historyMode?: 'replace' | 'push';
}

interface UseUrlStateReturn<T extends ParamSchema> {
  state: T;
  setState: (updates: Partial<T>) => void;
  resetState: () => void;
  shareUrl: string;
  isSynced: boolean;
  hasParams: boolean;
}

export function useUrlState<T extends ParamSchema>(
  options: UseUrlStateOptions<T>
): UseUrlStateReturn<T> {
  const {
    defaults,
    aliases,
    debounceMs = 400,
    prefix = '',
    encode = true,
    historyMode = 'replace',
  } = options;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isDebouncingRef = useRef(false);
  const lastWrittenUrlRef = useRef<string | null>(null);
  const [isSynced, setIsSynced] = useState(false);
  const [initialHasParams] = useState(() => searchParams.toString().length > 0);

  const defaultsStr = JSON.stringify(defaults);
  const aliasesStr = JSON.stringify(aliases || {});

  const parseFromUrl = useCallback((): T => {
    const currentDefaults = JSON.parse(defaultsStr) as T;
    const currentAliases = JSON.parse(aliasesStr) as Record<string, string>;
    const result = { ...currentDefaults } as T;
    for (const key in currentDefaults) {
      const paramKey = prefix ? `${prefix}_${key}` : key;
      let raw = searchParams.get(paramKey);
      if (raw === null) {
        for (const aliasKey in currentAliases) {
          if (currentAliases[aliasKey] === key) {
            const aliasParamKey = prefix ? `${prefix}_${aliasKey}` : aliasKey;
            const aliasRaw = searchParams.get(aliasParamKey);
            if (aliasRaw !== null) {
              raw = aliasRaw;
              break;
            }
          }
        }
      }
      if (raw === null) continue;
      const defaultVal = currentDefaults[key];
      try {
        if (typeof defaultVal === 'number') {
          const parsed = Number(raw);
          if (!isNaN(parsed)) (result as Record<string, unknown>)[key] = parsed;
        } else if (typeof defaultVal === 'boolean') {
          (result as Record<string, unknown>)[key] = raw === '1' || raw === 'true';
        } else {
          (result as Record<string, unknown>)[key] = encode ? decodeURIComponent(raw) : raw;
        }
      } catch {
        // keep default value on parse error
      }
    }
    return result;
  }, [defaultsStr, aliasesStr, prefix, encode, searchParams]);

  const [state, setStateInternal] = useState<T>(() => parseFromUrl());
  const stateRef = useRef<T>(state);
  stateRef.current = state;

  const buildUrl = useCallback((s: T): string => {
    const currentDefaults = JSON.parse(defaultsStr) as T;
    const params = new URLSearchParams();
    let hasNonDefault = false;
    for (const key in s) {
      const paramKey = prefix ? `${prefix}_${key}` : key;
      const val = s[key];
      const def = currentDefaults[key];
      if (val === def || val === null || val === undefined) continue;
      hasNonDefault = true;
      if (typeof val === 'boolean') {
        params.set(paramKey, val ? '1' : '0');
      } else if (typeof val === 'string' && encode) {
        params.set(paramKey, encodeURIComponent(val));
      } else {
        params.set(paramKey, String(val));
      }
    }
    if (!hasNonDefault) return pathname;
    return `${pathname}?${params.toString()}`;
  }, [defaultsStr, prefix, encode, pathname]);

  const setState = useCallback((updates: Partial<T>) => {
    const prev = stateRef.current;
    let changed = false;
    for (const key in updates) {
      if (prev[key] !== updates[key]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;

    const next = { ...prev, ...updates };
    stateRef.current = next;
    setStateInternal(next);
    setIsSynced(false);
    isDebouncingRef.current = true;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const url = buildUrl(next);
      lastWrittenUrlRef.current = url;
      isDebouncingRef.current = false;
      if (historyMode === 'replace') {
        window.history.replaceState(window.history.state, '', url);
      } else {
        window.history.pushState(window.history.state, '', url);
      }
      setIsSynced(true);
    }, debounceMs);
  }, [debounceMs, historyMode, buildUrl]);

  const resetState = useCallback(() => {
    clearTimeout(debounceRef.current);
    isDebouncingRef.current = false;
    const resetVal = JSON.parse(defaultsStr) as T;
    stateRef.current = resetVal;
    setStateInternal(resetVal);
    lastWrittenUrlRef.current = pathname;
    window.history.replaceState(window.history.state, '', pathname);
    setIsSynced(true);
  }, [pathname, defaultsStr]);

  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  useEffect(() => {
    if (isDebouncingRef.current) return;
    const currentUrl = searchParams.toString() ? `${pathname}?${searchParams.toString()}` : pathname;
    if (lastWrittenUrlRef.current === currentUrl) {
      lastWrittenUrlRef.current = null;
      return;
    }
    const parsed = parseFromUrl();
    Promise.resolve().then(() => {
      if (isDebouncingRef.current) return;
      setStateInternal(prev => {
        if (JSON.stringify(prev) === JSON.stringify(parsed)) return prev;
        stateRef.current = parsed;
        return parsed;
      });
      setIsSynced(true);
    });
  }, [parseFromUrl, pathname, searchParams]);

  const shareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}${buildUrl(state)}`
    : buildUrl(state);

  return { state, setState, resetState, shareUrl, isSynced, hasParams: initialHasParams };
}
