import { useState, useEffect, useCallback, useRef } from 'react';
import { getToolState, saveToolState } from './db';
import { blobManager } from './blob-manager';

/**
 * Hook to manage Blob URL lifecycles automatically.
 * Returns a createUrl function that tracks the URL and revokes it on unmount,
 * and a revokeUrl function to manually clean up.
 * Use { autoRevoke: false } for URLs that should persist across navigation.
 */
export function useObjectUrlManager(options: { autoRevoke?: boolean } = { autoRevoke: true }) {
  const urls = useRef<Set<string>>(new Set());

  const createUrl = useCallback((obj: Blob | MediaSource | File) => {
    const url = blobManager.create(obj);
    if (options.autoRevoke) {
      urls.current.add(url);
    }
    return url;
  }, [options.autoRevoke]);

  const revokeUrl = useCallback((url: string | null | undefined) => {
    if (url) {
      blobManager.revoke(url);
      urls.current.delete(url);
    }
  }, []);

  useEffect(() => {
    const currentUrls = urls.current;
    return () => {
      if (options.autoRevoke) {
        currentUrls.forEach(url => {
          blobManager.revoke(url);
        });
        currentUrls.clear();
      }
    };
  }, [options.autoRevoke]);

  return { createUrl, revokeUrl };
}

/**
 * Hook to prevent state updates after a component has unmounted.
 * (IMG-RUNTIME-006)
 */
export function useIsMounted() {
  const isMounted = useRef(true);
  useEffect(() => {
    return () => {
      isMounted.current = false;
    };
  }, []);
  return useCallback(() => isMounted.current, []);
}

export function useAsyncSafeState<T>(initialValue: T): [T, (val: T) => void] {
  const [state, setState] = useState<T>(initialValue);
  const isMounted = useIsMounted();

  const safeSetState = useCallback((val: T) => {
    if (isMounted()) {
      setState(val);
    }
  }, [isMounted]);

  return [state, safeSetState];
}

export function usePersistentState<T extends Record<string, unknown>>(toolId: string, initialState: T) {
  const [state, setState] = useState<T>(initialState);
  const [isLoaded, setIsLoaded] = useState(false);
  const initialStateRef = useRef(initialState);

  useEffect(() => {
    initialStateRef.current = initialState;
  });

  // Load state from IndexedDB on mount or toolId change
  useEffect(() => {
    let active = true;
    setIsLoaded(false);

    async function load() {
      try {
        const saved = await getToolState(toolId);
        if (!active) return;
        if (saved && saved.state) {
          setState(saved.state as T);
        } else {
          setState(initialStateRef.current);
        }
      } catch (err) {
        if (active) {
          console.error(`Failed to load state for ${toolId}:`, err);
        }
      } finally {
        if (active) {
          setIsLoaded(true);
        }
      }
    }
    load();

    return () => {
      active = false;
    };
  }, [toolId]);

  // Save state to IndexedDB whenever it changes
  useEffect(() => {
    if (isLoaded) {
      const timer = setTimeout(() => {
        saveToolState(toolId, state);
      }, 500); // Debounce saves
      return () => clearTimeout(timer);
    }
  }, [toolId, state, isLoaded]);

  return [state, setState, isLoaded] as const;
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    Promise.resolve().then(() => {
      setIsOnline(navigator.onLine);
    });
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, []);

  return isOnline;
}

export interface NetworkQuality {
  isOnline: boolean;
  trueInternet: boolean;
  effectiveType: string | null;
  downlink: number | null;
  rtt: number | null;
}

export function useNetworkQuality(): NetworkQuality {
  const [quality, setQuality] = useState<NetworkQuality>({
    isOnline: true,
    trueInternet: true,
    effectiveType: null,
    downlink: null,
    rtt: null
  });

  useEffect(() => {
    let mounted = true;
    let activeController: AbortController | null = null;

    const updateQuality = (trueInternetVal?: boolean) => {
      if (!mounted) return;
      const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
      const nextIsOnline = navigator.onLine;
      const nextEffectiveType = conn?.effectiveType || null;
      const nextDownlink = conn?.downlink ?? null;
      const nextRtt = conn?.rtt ?? null;
      setQuality(prev => {
        const nextTrueInternet = trueInternetVal !== undefined ? trueInternetVal : prev.trueInternet;
        if (
          prev.isOnline === nextIsOnline &&
          prev.trueInternet === nextTrueInternet &&
          prev.effectiveType === nextEffectiveType &&
          prev.downlink === nextDownlink &&
          prev.rtt === nextRtt
        ) {
          return prev;
        }
        return {
          isOnline: nextIsOnline,
          trueInternet: nextTrueInternet,
          effectiveType: nextEffectiveType,
          downlink: nextDownlink,
          rtt: nextRtt,
        };
      });
    };

    const checkTrueInternet = async () => {
      if (!mounted) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!navigator.onLine) {
        updateQuality(false);
        return;
      }
      if (activeController) {
        activeController.abort();
      }
      const controller = new AbortController();
      activeController = controller;
      try {
        const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
        const res = await fetch(`${basePath}/manifest.json?_t=${Date.now()}`, {
          method: 'HEAD',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          updateQuality(res.ok);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        updateQuality(false);
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
      }
    };

    Promise.resolve().then(() => {
      updateQuality();
      void checkTrueInternet();
    });

    const conn = (navigator as any).connection;
    const handleChange = () => updateQuality();
    if (conn) conn.addEventListener('change', handleChange);

    const online = () => { updateQuality(); void checkTrueInternet(); };
    const offline = () => {
      if (activeController) activeController.abort();
      updateQuality(false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkTrueInternet();
      }
    };

    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const interval = setInterval(() => {
      void checkTrueInternet();
    }, 60000);

    return () => {
      mounted = false;
      if (activeController) activeController.abort();
      if (conn) conn.removeEventListener('change', handleChange);
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, []);

  return quality;
}

export function usePerformanceSettings() {
  const [shouldBlur, setShouldBlur] = useState(true);

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const isLowPerf = (navigator.hardwareConcurrency || 4) < 4;
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (isLowPerf || prefersReducedMotion) {
        Promise.resolve().then(() => {
          setShouldBlur(false);
        });
      }
    }
  }, []);

  return { shouldBlur };
}
