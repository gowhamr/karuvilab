"use client";

import { useMemo, useState, useEffect } from "react";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { ALL_TOOLS, ToolEntry } from "@/src/tool-registry";
import { ToolCard } from "@/components/ToolCard";
import { Heart, Sparkles } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import Link from "next/link";

// 5 curated core tool suggestions when no favorites are set
const CURATED_SUGGESTIONS = [
  "json-formatter",
  "merge-pdf",
  "compress-pdf",
  "currency-converter",
  "gst-calculator"
];

export default function FavoritesClient() {
  const favoriteIds = useFavoriteStore(state => state.favorites);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const favoriteTools = useMemo(() => {
    if (!hydrated) return [];
    return ALL_TOOLS.filter(t => favoriteIds.includes(t.id));
  }, [favoriteIds, hydrated]);

  const suggestedTools = useMemo(() => {
    return ALL_TOOLS.filter(t => CURATED_SUGGESTIONS.includes(t.id));
  }, []);

  if (!hydrated) {
    return (
      <div className="animate-pulse space-y-8">
        <div className="h-10 w-1/4 bg-surface rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="h-40 w-full bg-surface rounded-3xl" />
          <div className="h-40 w-full bg-surface rounded-3xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12">
      {/* Header */}
      <header className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-danger/10 border border-danger/20 flex items-center justify-center text-danger-text shrink-0">
            <Heart className="w-5 h-5 fill-current" aria-hidden="true" />
          </div>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-text">Favorites</h1>
        </div>
        <p className="text-base text-text-2 max-w-2xl leading-relaxed">
          Your pinned quick-access tools. Stored locally in your browser without an account.
        </p>
      </header>

      <AnimatePresence mode="wait">
        {favoriteTools.length > 0 ? (
          <m.div
            key="grid"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-8"
          >
            {/* Grid of favorited tools */}
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-6 min-w-0 max-w-full">
              {favoriteTools.map(tool => (
                <div key={tool.id} className="flex flex-col h-full min-w-0 max-w-full">
                  <ToolCard tool={tool} compact={false} />
                </div>
              ))}
            </div>
          </m.div>
        ) : (
          <m.div
            key="empty"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-12"
          >
            {/* Empty State Card */}
            <div className="flex flex-col items-center justify-center text-center p-8 md:p-14 bg-surface border border-border rounded-card max-w-3xl mx-auto space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-danger/10 border border-danger/20 flex items-center justify-center text-danger-text">
                <Heart className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl md:text-2xl font-semibold tracking-tight text-text">No favorites yet</h2>
                <p className="text-sm text-text-2 max-w-md mx-auto leading-relaxed">
                  Click the heart button on any tool card or inside a tool header to pin it here for quick access.
                </p>
              </div>
              <Link
                href="/all-tools/"
                className="min-h-11 h-11 px-6 bg-primary hov:bg-primary-hover text-white rounded-btn text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                Browse all tools
              </Link>
            </div>

            {/* Curated suggestions section */}
            <section className="space-y-6 max-w-5xl mx-auto">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-medium tracking-tight text-text">Recommended tools</h3>
              </div>

              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 min-w-0 max-w-full">
                {suggestedTools.map(tool => (
                  <div key={tool.id} className="flex flex-col h-full min-w-0 max-w-full">
                    <ToolCard tool={tool} compact={false} />
                  </div>
                ))}
              </div>
            </section>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
