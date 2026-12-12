"use client";

import { memo, useCallback, useEffect } from "react";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolIcon } from "./Icons";
import { useDragScroll } from "@/src/hooks/useDragScroll";

interface CategoryChipsProps {
  activeCategory: string | null;
  onCategoryChange: (id: string | null) => void;
}

export const CategoryChips = memo(function CategoryChips({ activeCategory, onCategoryChange }: CategoryChipsProps) {
  const { containerRef, events, dragged } = useDragScroll<HTMLDivElement>();
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent, currentIndex: number) => {
      const items = containerRef.current?.querySelectorAll('button[data-chip]');
      if (!items) return;

      let nextIndex = currentIndex;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        nextIndex = (currentIndex + 1) % items.length;
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        nextIndex = (currentIndex - 1 + items.length) % items.length;
      } else if (e.key === "Home") {
        e.preventDefault();
        nextIndex = 0;
      } else if (e.key === "End") {
        e.preventDefault();
        nextIndex = items.length - 1;
      }

      if (nextIndex !== currentIndex) {
        (items[nextIndex] as HTMLElement).focus();
      }
    },
    [containerRef]
  );

  // Center active category chip when activeCategory changes
  useEffect(() => {
    if (!activeCategory) return;
    const targetId = `tab-${activeCategory}`;
    const activeEl = containerRef.current?.querySelector(`[id="${targetId}"]`);
    if (activeEl) {
      const raf = requestAnimationFrame(() => {
        const container = containerRef.current;
        if (!container) return;
        const target = activeEl as HTMLElement;
        const scrollLeft = target.offsetLeft - (container.clientWidth / 2) + (target.clientWidth / 2);
        container.scrollTo({ left: scrollLeft, behavior: "smooth" });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeCategory, containerRef]);

  return (
    <div className="relative group/wrapper w-full overflow-hidden">
      <div 
        ref={containerRef}
        role="group"
        aria-label="Filter tools by category"
        {...events}
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-2 pr-10 snap-x snap-mandatory scroll-smooth w-full relative z-content select-none"
      >
        <button
          type="button"
          data-chip="all"
          id="tab-all"
          aria-pressed={!activeCategory}
          onClick={(e) => {
            if (dragged) {
              e.preventDefault();
              return;
            }
            onCategoryChange(null);
          }}
          onKeyDown={(e) => handleKeyDown(e, 0)}
          className={`
            relative flex-shrink-0 min-h-11 py-2 px-4 rounded-full text-sm font-medium transition-colors duration-150 snap-start flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-border-focus active:scale-[0.985] cursor-pointer border
            ${!activeCategory 
              ? "bg-primary text-white border-primary" 
              : "bg-surface text-text-2 border-border hov:text-text hov:border-border-strong hov:bg-surface-elevated"}
          `}
        >
          <span>All</span>
        </button>
        {CATEGORIES.map((cat, index) => (
          <button
            type="button"
            data-chip={cat.id}
            key={cat.id}
            id={`tab-${cat.id}`}
            aria-pressed={activeCategory === cat.id}
            onClick={(e) => {
              if (dragged) {
                e.preventDefault();
                return;
              }
              onCategoryChange(cat.id);
            }}
            onKeyDown={(e) => handleKeyDown(e, index + 1)}
            className={`
              relative flex-shrink-0 min-h-11 flex items-center gap-2 py-2 px-4 rounded-full text-sm font-medium transition-colors duration-150 snap-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus active:scale-[0.985] cursor-pointer border
              ${activeCategory === cat.id 
                ? "bg-primary text-white border-primary" 
                : "bg-surface text-text-2 border-border hov:text-text hov:border-border-strong hov:bg-surface-elevated"}
            `}
          >
            <ToolIcon category={cat.id} className={`w-4 h-4 ${activeCategory === cat.id ? "text-white" : "text-text-muted"}`} aria-hidden="true" />
            <span className="whitespace-nowrap">{cat.label}</span>
          </button>
        ))}
        {/* Right gutter spacer so last item clears the fade mask */}
        <div className="w-8 shrink-0 pointer-events-none" aria-hidden="true" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-10 z-above bg-gradient-to-l from-bg via-bg/80 to-transparent"
      />
    </div>
  );
});
