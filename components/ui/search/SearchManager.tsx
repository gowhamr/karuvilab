// components/ui/search/SearchManager.tsx
"use client";

import React, { useEffect } from "react";
import { useSearchStore } from "@/src/store/useSearchStore";
import { SearchOverlay } from "./SearchOverlay";

export function SearchManager() {
  const isPaletteOpen  = useSearchStore(state => state.isPaletteOpen);
  const setIsPaletteOpen = useSearchStore(state => state.setIsPaletteOpen);
  // Read the prefilled query set by Paste & Detect (or any other caller)
  const pendingQuery   = useSearchStore(state => state.searchQuery);
  const setSearchQuery = useSearchStore(state => state.setSearchQuery);

  // Support SearchAction URL template (/?q=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q")?.trim();
    if (q) {
      setSearchQuery(q);
      setIsPaletteOpen(true);
    }
  }, [setSearchQuery, setIsPaletteOpen]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Cmd+K or / to open search
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsPaletteOpen(true);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const active = document.activeElement as HTMLElement | null;
        const tag = active?.tagName;
        const isEditable =
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          Boolean(active?.isContentEditable) ||
          Boolean(active?.closest('[contenteditable="true"]'));
        if (!isEditable) {
          e.preventDefault();
          setIsPaletteOpen(true);
        }
      }
    };
    
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [setIsPaletteOpen]);

  const handleClose = () => {
    setIsPaletteOpen(false);
    // Clear pending query so next Ctrl+K open starts blank
    setSearchQuery('');
  };

  return (
    <SearchOverlay 
      isOpen={isPaletteOpen} 
      onClose={handleClose}
      initialQuery={pendingQuery}
    />
  );
}
