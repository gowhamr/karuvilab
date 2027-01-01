'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import type { Workbox as WorkboxInstance } from 'workbox-window';
import { X, Download, Share } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';
import { usePWAStore } from '@/src/store/usePWAStore';
import { useSearchStore } from '@/src/store/useSearchStore';
import { useShallow } from 'zustand/react/shallow';

export function PWARegistration() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isSafari, setIsSafari] = useState(false);
  const bannerRef = useRef<HTMLDivElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);

  // Read persisted PWA state and hydration state from Zustand + IndexedDB
  const { pwaVisitCount, pwaDismissedAt, incrementPWAVisit, dismissPWA, hasHydrated, forceShowPrompt, setForceShowPrompt } = usePWAStore(
    useShallow((s) => ({
      pwaVisitCount: s.pwaVisitCount,
      pwaDismissedAt: s.pwaDismissedAt,
      incrementPWAVisit: s.incrementPWAVisit,
      dismissPWA: s.dismissPWA,
      hasHydrated: s.hasHydrated,
      forceShowPrompt: s.forceShowPrompt,
      setForceShowPrompt: s.setForceShowPrompt,
    }))
  );
  
  // Non-modal corner banner: do not trap Tab focus, only allow Escape dismiss and restore focus on close.
  const isPaletteOpen = useSearchStore((s) => s.isPaletteOpen);
  const isBannerVisible = showPrompt && !isPaletteOpen;

  const handleDismiss = useCallback(() => {
    setShowPrompt(false);
    dismissPWA();
    previousActiveRef.current?.focus();
    previousActiveRef.current = null;
  }, [dismissPWA]);

  useEffect(() => {
    if (!isBannerVisible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isBannerVisible, handleDismiss]);

  // 1. Dynamically load workbox-window and register Service Worker off initial critical bundle
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    let wb: WorkboxInstance | null = null;

    const onUpdate = () => {
      wb?.messageSkipWaiting();
    };

    const registerSw = async () => {
      try {
        const { Workbox } = await import('workbox-window');
        if (cancelled) return;
        const swPath = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/sw.js";
        const instance = new Workbox(swPath);
        wb = instance;
        instance.addEventListener('waiting', onUpdate);
        instance.register().catch((err) => {
          // Non-critical: SW registration can fail in private mode or blocked environments
          console.warn('[KV] Service Worker registration skipped:', err);
        });
      } catch (err) {
        // Silently handle environments that don't support Workbox
        console.warn('[KV] Service Worker unavailable:', err);
      }
    };

    void registerSw();
    return () => {
      cancelled = true;
      wb?.removeEventListener('waiting', onUpdate);
    };
  }, []);

  // 2. Setup eligibility check once store has hydrated from IndexedDB
  useEffect(() => {
    if (!hasHydrated || typeof window === 'undefined') return;

    const ua = window.navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
    const safari = /^((?!chrome|android).)*safari/i.test(ua);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;

    Promise.resolve().then(() => {
      setIsIOS(ios);
      setIsSafari(safari);
    });

    if (isStandalone) return; // Already installed, do nothing

    // Track visit count (once per session)
    let currentVisits = pwaVisitCount;
    if (!sessionStorage.getItem('kv-visit-incremented')) {
      currentVisits = pwaVisitCount + 1;
      Promise.resolve().then(() => {
        incrementPWAVisit();
      });
      sessionStorage.setItem('kv-visit-incremented', 'true');
    }

    // Check if dismissed in last 7 days
    if (pwaDismissedAt) {
      const elapsed = Date.now() - pwaDismissedAt;
      if (elapsed < 7 * 24 * 60 * 60 * 1000) return; // 7 days cooldown
    }

    // User requested to disable automatic PWA popup.
    // It will now only be triggered manually from the Settings page.
  }, [hasHydrated, pwaVisitCount, pwaDismissedAt, incrementPWAVisit]);

  // 3. Native prompt listener
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  // Manage focus when prompt appears for accessibility without trapping keyboard navigation
  useEffect(() => {
    if (showPrompt && bannerRef.current) {
      previousActiveRef.current = document.activeElement as HTMLElement | null;
      bannerRef.current.focus();
    }
  }, [showPrompt]);

  useEffect(() => {
    if (forceShowPrompt) {
      setShowPrompt(true);
      setForceShowPrompt(false);
    }
  }, [forceShowPrompt, setForceShowPrompt]);

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt['prompt']();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowPrompt(false);
      }
      setDeferredPrompt(null);
    }
  };

  // Keep AnimatePresence mounted so exit animation runs cleanly when dismissed
  return (
    <AnimatePresence>
      {isBannerVisible && (
      <m.div
        ref={bannerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label="Install KaruviLab PWA"
        initial={{ opacity: 0, y: -50, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -50, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="
          fixed left-4 right-4 z-max
          top-20 md:top-24 md:right-6 md:left-auto md:w-96
          p-5 rounded-3xl
          bg-mat-surface border border-mat-border shadow-2xl shadow-mat-shine
          flex flex-col gap-4 outline-none focus:ring-2 focus:ring-blue/30
        "
      >
        {/* Dismiss Button */}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="absolute top-2 right-2 min-w-11 min-h-11 flex items-center justify-center rounded-xl text-text-3 hov:text-text hov:bg-mat-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Content */}
        <div className="flex gap-4 pr-10">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0" aria-hidden="true">
            <Download className="w-6 h-6 text-accent-text" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-text tracking-tight">Install KaruviLab</h3>
            <p className="text-xs text-text-2 leading-relaxed">
              Install as a private offline web app.
            </p>
          </div>
        </div>

        {/* Action Button */}
        {isIOS && isSafari ? (
          // iOS Safari Share Sheet Instructions
          <div className="flex items-start gap-2.5 p-3 bg-bg/50 border border-border/30 rounded-2xl text-xs text-text-2">
            <Share className="w-4 h-4 text-accent-text shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-normal">
              To install: tap the <strong className="text-text">Share</strong> button in Safari, then select <strong className="text-text">Add to Home Screen</strong>.
            </p>
          </div>
        ) : (
          // Native PWA Install Action or Fallback for Brave/Opera
          <div className="space-y-3">
            {!deferredPrompt && !isIOS && !isSafari ? (
              <div className="p-3 bg-danger/10 border border-danger/25 rounded-xl text-xs text-text-2">
                <p className="font-semibold text-danger-text mb-1">Automatic install blocked</p>
                <p>Your browser (like Brave, Opera, or Firefox) blocks automatic installation. To install, look for the <strong>Install</strong> icon in your URL address bar or open the browser menu (⋮) and select <strong>Install App</strong>.</p>
              </div>
            ) : null}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleInstall}
                disabled={!deferredPrompt}
                aria-label="Install KaruviLab app"
                className="flex-1 min-h-11 py-2.5 bg-primary hov:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-btn text-[13px] font-medium transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Install
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="min-h-11 px-4 py-2.5 bg-bg border border-border-strong rounded-btn text-[13px] font-medium text-text-2 hov:text-text hov:bg-mat-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </m.div>
      )}
    </AnimatePresence>
  );
}
