"use client";

import { memo, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { CATEGORIES, ToolEntry } from "@/src/tool-registry";
import { ToolIcon } from "@/components/ui/Icons";
import { cn } from "@/src/lib/utils";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Heart } from "lucide-react";

import { useRouter } from "next/navigation";

import { useToast } from "@/components/ui/Toast";

interface ToolCardProps {
  tool: ToolEntry;
  compact?: boolean;
  hideCategory?: boolean;
}

export const ToolCard = memo(function ToolCard({ tool, compact, hideCategory }: ToolCardProps) {
  const router = useRouter();
  const favorites = useFavoriteStore(state => state.favorites);
  const toggleFavorite = useFavoriteStore(state => state.toggleFavorite);
  const { toast } = useToast();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const isFavorite = hydrated && favorites.includes(tool.id);
  const categoryLabel = CATEGORIES.find(c => c.id === tool.category)?.label ?? tool.category;

  const handlePreload = useCallback(() => {
    if (!tool.href) return;
    if (typeof navigator !== "undefined" && "connection" in navigator) {
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      if (conn?.saveData || conn?.effectiveType === "2g" || conn?.effectiveType === "slow-2g") {
        return; // Skip prefetching on data saver mode or 2G networks
      }
    }
    router.prefetch(tool.href);
  }, [router, tool.href]);

  const handleFavClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const willBeFav = !isFavorite;
    toggleFavorite(tool.id);
    toast(willBeFav ? `Added ${tool.name} to favorites` : `Removed ${tool.name} from favorites`, "info");
  }, [toggleFavorite, tool.id, isFavorite, tool.name, toast]);

  return (
    <div className="relative group w-full h-full min-w-0 max-w-full">
      <Link
        href={tool.href}
        aria-label={tool.name}
        onMouseEnter={handlePreload}
        onTouchStart={handlePreload}
        className="block h-full min-w-0 max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg rounded-card"
      >
        <Card
          variant="interactive"
          padding={compact ? "sm" : "md"}
          className={cn(
            "flex flex-col h-full gap-3 select-none justify-between min-w-0 max-w-full",
            compact ? "min-h-[120px]" : "min-h-[160px]"
          )}
        >
          <div className="space-y-3 min-w-0">
            <div className="flex items-start justify-between pr-10">
              <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0">
                <ToolIcon toolId={tool.id} category={tool.category} className="w-5 h-5" />
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <h3 className="text-base font-medium text-text group-hover:text-accent-text transition-colors line-clamp-2 leading-snug">
                {tool.name}
              </h3>
              <p className="text-sm text-text-2 line-clamp-2 leading-relaxed">
                {tool.desc}
              </p>
            </div>
          </div>

          {!hideCategory && (
            <div className="flex items-center gap-1.5 flex-wrap mt-auto">
              <Badge variant="neutral" size="sm">
                {categoryLabel}
              </Badge>
            </div>
          )}
        </Card>
      </Link>

      {hydrated && (
        <button
          onClick={handleFavClick}
          className={cn(
            "absolute top-2.5 right-2.5 z-content w-11 h-11 flex items-center justify-center rounded-full border transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-border-focus active:scale-95",
            isFavorite
              ? "bg-danger/10 border-danger/30 text-danger-text"
              : "bg-bg border-border text-text-muted hov:text-danger-text hov:border-danger/30 hov:bg-danger/5"
          )}
          aria-label={isFavorite ? `Remove ${tool.name} from favorites` : `Add ${tool.name} to favorites`}
          aria-pressed={isFavorite}
        >
          <Heart className={cn("w-4 h-4", isFavorite && "fill-current")} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

ToolCard.displayName = "ToolCard";
