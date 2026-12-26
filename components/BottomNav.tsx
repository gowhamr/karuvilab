"use client";

import React, { memo, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, Layers, Grid, Settings } from "lucide-react";
import { useSearchStore } from "@/src/store/useSearchStore";
import { m, AnimatePresence } from "framer-motion";
import { useFullscreenContext } from "@/src/contexts/FullscreenContext";

const NAV_ITEMS = [
  { label: "Home", href: "/", icon: Home },
  { label: "Search", action: "search", icon: Search },
  { label: "Workbench", shortLabel: "Bench", href: "/workbench/", icon: Layers },
  { label: "All Tools", shortLabel: "Tools", href: "/all-tools/", icon: Grid },
  { label: "Settings", href: "/settings/", icon: Settings },
];

export const BottomNav = memo(function BottomNav() {
  const { isFullscreen } = useFullscreenContext();
  const pathname = usePathname() || "";
  const setIsPaletteOpen = useSearchStore(state => state.setIsPaletteOpen);

  const handleSearch = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsPaletteOpen(true);
  }, [setIsPaletteOpen]);

  if (isFullscreen) return null;

  return (
    <nav
      className="fixed left-3 right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-nav md:hidden bg-surface border border-border rounded-2xl py-1 px-2 shadow-md"
      aria-label="Mobile navigation"
    >
      <div className="flex items-center justify-between max-w-md mx-auto gap-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const baseHref = item.href ? item.href.replace(/\/$/, "") : "";
          const isActive = item.href ? (item.href === "/" ? pathname === "/" : pathname.startsWith(baseHref)) : false;
          const visibleLabel = item.shortLabel || item.label;

          if (item.action === "search") {
            return (
              <button
                key={item.label}
                type="button"
                onClick={handleSearch}
                className="relative flex-1 flex flex-col items-center justify-center gap-0.5 text-text-2 hov:text-text hov:bg-surface-elevated transition-colors min-h-12 py-1 px-1 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-[0.985] cursor-pointer"
                aria-label="Search tools"
              >
                <Icon className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                <span className="text-[11px] font-medium leading-none truncate max-w-full">{visibleLabel}</span>
              </button>
            );
          }

          return (
            <Link
              key={item.label}
              href={item.href!}
              aria-current={isActive ? "page" : undefined}
              className="relative flex-1 flex flex-col items-center justify-center gap-0.5 min-h-12 py-1 px-1 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface hov:bg-surface-elevated transition-colors group"
            >
              <div className="relative flex items-center justify-center transition-transform active:scale-[0.985]">
                <Icon 
                  className={`w-5 h-5 transition-colors duration-150 ${
                    isActive ? "text-accent-text" : "text-text-2 group-hover:text-text"
                  }`} 
                  strokeWidth={isActive ? 2.2 : 1.8}
                  aria-hidden="true"
                />
              </div>
              <span className={`text-[11px] font-medium leading-none truncate max-w-full ${isActive ? "text-accent-text" : "text-text-2 group-hover:text-text"}`}>
                {visibleLabel}
              </span>
              <AnimatePresence>
                {isActive && (
                  <m.span 
                    layoutId="mobile-nav-dot"
                    className="absolute top-0.5 left-1/2 -translate-x-1/2 w-4 h-0.5 rounded-full bg-primary"
                    transition={{ duration: 0.18 }}
                  />
                )}
              </AnimatePresence>
            </Link>
          );
        })}
      </div>
    </nav>
  );
});
