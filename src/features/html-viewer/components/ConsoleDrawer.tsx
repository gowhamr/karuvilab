'use client';

import React from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { cn } from "@/src/lib/utils";

interface LogEntry {
  type: "log" | "error" | "warn" | "info";
  content: string;
  id: number;
}

interface ConsoleDrawerProps {
  isOpen: boolean;
  logs: LogEntry[];
  onClear: () => void;
}

export function ConsoleDrawer({ isOpen, logs, onClear }: ConsoleDrawerProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          className="absolute bottom-20 right-6 w-80 max-h-72 bg-black/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-dropdown"
        >
            <div className="px-4 py-2 border-b border-border flex items-center justify-between bg-surface">
              <span className="text-tiny font-bold uppercase tracking-widest-sm text-primary">Output Logs</span>
              <button
                type="button"
                onClick={onClear}
                className="min-h-11 px-2 text-tiny font-bold uppercase tracking-widest-sm text-error hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg"
                aria-label="Clear console logs"
              >
                Clear
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 no-scrollbar" aria-live="polite">
              {logs.length === 0 && <p className="text-xs text-text-muted italic">No output yet...</p>}
              {logs.map(log => (
                <div key={log.id} className={cn(
                  "text-xs font-mono break-all",
                  log.type === "error" ? "text-error" : log.type === "warn" ? "text-warning" : "text-text"
                )}>
                    <span className="opacity-30 mr-2">[{log.type}]</span>
                    {log.content}
                </div>
              ))}
            </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
