"use client";

import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Screen Wake Lock API hook
 * Keeps device screen awake while the stopwatch is actively running.
 */
export function useWakeLock(shouldLock: boolean = false) {
  const [isLocked, setIsLocked] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      Promise.resolve().then(() => {
        if (isMountedRef.current) setIsSupported(true);
      });
    }
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleSentinelRelease = useCallback(() => {
    wakeLockRef.current = null;
    if (isMountedRef.current) setIsLocked(false);
  }, []);

  const requestLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      if (wakeLockRef.current === null) {
        const sentinel = await navigator.wakeLock.request('screen');
        if (!isMountedRef.current) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setIsLocked(true);
        sentinel.addEventListener('release', handleSentinelRelease);
      }
    } catch {
      if (isMountedRef.current) setIsLocked(false);
    }
  }, [handleSentinelRelease]);

  const releaseLock = useCallback(async () => {
    const sentinel = wakeLockRef.current;
    if (sentinel) {
      sentinel.removeEventListener('release', handleSentinelRelease);
      wakeLockRef.current = null;
      try {
        await sentinel.release();
      } catch {
        // Sentinel already released
      }
      if (isMountedRef.current) setIsLocked(false);
    }
  }, [handleSentinelRelease]);

  useEffect(() => {
    if (shouldLock && isSupported) {
      requestLock();
    } else {
      releaseLock();
    }

    return () => {
      releaseLock();
    };
  }, [shouldLock, isSupported, requestLock, releaseLock]);

  // Re-acquire lock when user switches back to tab
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && shouldLock && isSupported) {
        requestLock();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }
  }, [shouldLock, isSupported, requestLock]);

  return { isLocked, isSupported, requestLock, releaseLock };
}
