"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function HtmlPrecacher() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator) || window.location.pathname === '/') {
      return;
    }
    if (!navigator.onLine) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;

    const targetUrl = window.location.href;
    const controller = new AbortController();
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const runPrecache = async () => {
      if (controller.signal.aborted || !navigator.onLine) return;
      try {
        if ('caches' in window) {
          const cached = await caches.match(targetUrl);
          if (cached || controller.signal.aborted) return;
        }
        // Fetch HTML during idle time to populate SW cache for offline hard-reloads
        await fetch(targetUrl, {
          headers: { 'Accept': 'text/html' },
          signal: controller.signal,
        });
      } catch {
        // Ignore abort / network failures
      }
    };

    if ('requestIdleCallback' in window) {
      idleId = window.requestIdleCallback(() => {
        void runPrecache();
      }, { timeout: 3000 });
    } else {
      timerId = setTimeout(() => {
        void runPrecache();
      }, 1500);
    }

    return () => {
      controller.abort();
      if (idleId !== null && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [pathname]);

  return null;
}
