// components/ui/search/SearchBar.tsx
"use client";

import React from "react";
import { Search, Command } from "lucide-react";
import { useSearchStore } from "@/src/store/useSearchStore";
import { TOOL_COUNT } from "@/src/tool-registry";
import { cn } from "@/src/lib/utils";

interface SearchBarProps {
  variant?: "header" | "hero";
  className?: string;
}

export function SearchBar({ variant = "header", className }: SearchBarProps) {
  const setIsPaletteOpen = useSearchStore(state => state.setIsPaletteOpen);
  const isHero = variant === "hero";

  return (
    <button 
      type="button"
      onClick={() => setIsPaletteOpen(true)}
      aria-label="Search tools"
      aria-haspopup="dialog"
      className={cn(
        "group flex items-center justify-between gap-3 bg-surface border border-border-strong transition-colors duration-150 outline-none cursor-pointer",
        "hov:border-text hov:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
        isHero 
          ? "px-4 min-h-12 h-12 rounded-btn w-full text-base font-normal" 
          : "px-3 sm:px-4 min-h-11 h-11 rounded-btn w-full md:min-w-60 lg:min-w-80 text-sm font-normal",
        className
      )}
    >
      <span className="flex items-center gap-2.5 flex-1 min-w-0">
        <Search className="w-4 h-4 text-text-muted group-hover:text-text transition-colors shrink-0" aria-hidden="true" />
        <span className="text-text-muted truncate">
          <span className="hidden sm:inline">Search {TOOL_COUNT} tools or paste JSON, JWT...</span>
          <span className="sm:hidden">Search tools...</span>
        </span>
      </span>
      <kbd className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 bg-bg border border-border rounded text-[13px] font-mono text-text-muted shrink-0">
        <Command className="w-3 h-3" aria-hidden="true" />
        <span>K</span>
      </kbd>
    </button>
  );
}
