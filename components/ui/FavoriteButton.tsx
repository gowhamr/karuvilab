"use client";

import { Heart } from "lucide-react";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { useState, useEffect } from "react";
import { m } from "framer-motion";
import { useShallow } from "zustand/react/shallow";

export function FavoriteButton({ toolId }: { toolId: string }) {
  const favorites = useFavoriteStore(useShallow(state => state.favorites));
  const toggleFavorite = useFavoriteStore(state => state.toggleFavorite);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    Promise.resolve().then(() => {
      setHydrated(true);
    });
  }, []);

  if (!hydrated) {
    return (
      <div className="w-11 h-11 bg-surface border border-border rounded-btn shimmer-wrapper opacity-50" />
    );
  }

  const active = favorites.includes(toolId);

  return (
    <button
      type="button"
      onClick={() => toggleFavorite(toolId)}
      className={`min-w-11 min-h-11 w-11 h-11 p-2 rounded-btn transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg flex items-center justify-center active:scale-[0.985] cursor-pointer ${
        active
          ? "bg-danger/10 border border-danger/30 text-danger"
          : "bg-surface border border-border text-text-2 hov:text-danger hov:border-danger/30 hov:bg-danger/5"
      }`}
      aria-label={active ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={active}
    >
      <m.div
        animate={active ? { scale: [1, 1.2, 1] } : {}}
        transition={{ duration: 0.25 }}
      >
        <Heart className={`w-5 h-5 ${active ? "fill-current" : ""}`} aria-hidden="true" />
      </m.div>
    </button>
  );
}
