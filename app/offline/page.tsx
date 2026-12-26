"use client";

import React from "react";
import Link from "next/link";
import { WifiOff, Home, RefreshCw } from "lucide-react";
import { m } from "framer-motion";

export default function OfflinePage() {
  return (
    <div className="min-h-tool-viewport-lg flex flex-col items-center justify-center p-6 text-center space-y-8">
      <m.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text"
        aria-hidden="true"
      >
        <WifiOff size={40} aria-hidden="true" />
      </m.div>

      <div className="space-y-3 max-w-md">
        <h1 className="text-3xl font-semibold tracking-tight text-text">You are offline</h1>
        <p className="text-text-2 leading-relaxed">
          This page has not been cached yet. Core KaruviLab tools remain available offline after your first visit.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          aria-label="Reload application"
          className="flex items-center justify-center gap-2 min-h-11 px-6 bg-primary hov:bg-primary-hover text-white text-sm font-medium rounded-btn active:scale-[0.985] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
        >
          <RefreshCw size={16} aria-hidden="true" />
          Try again
        </button>

        <Link
          href="/"
          className="flex items-center justify-center gap-2 min-h-11 px-6 bg-surface border border-border text-text text-sm font-medium rounded-btn hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <Home size={16} aria-hidden="true" />
          Go home
        </Link>
      </div>

      <div className="pt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 text-left max-w-2xl w-full">
        <div className="p-5 bg-surface border border-border rounded-card space-y-1.5">
          <h2 className="font-medium text-sm text-accent-text">Local tools</h2>
          <p className="text-sm text-text-2">Core calculators, converters, and file utilities work offline once cached.</p>
        </div>
        <div className="p-5 bg-surface border border-border rounded-card space-y-1.5">
          <h2 className="font-medium text-sm text-accent-text">Data privacy</h2>
          <p className="text-sm text-text-2">Local tools process data inside your browser without uploading files to a server.</p>
        </div>
      </div>
    </div>
  );
}
