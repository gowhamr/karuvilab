"use client";

import { useEffect } from "react";
import { Moon, Sun } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { flushSync } from "react-dom";

import { useSettingsStore, useIsHydrated } from "@/src/store/settings/store";

function resolveThemeMode(theme: string): "dark" | "light" {
  if (theme === "dark" || theme === "light") return theme;
  if (typeof window === "undefined") return "dark";
  try {
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {}
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark" || attr === "light") return attr;
  return "light";
}

export function ThemeToggle() {
  const isHydrated = useIsHydrated();
  const theme = useSettingsStore(state => state.appearance.theme);
  const updateAppearance = useSettingsStore(state => state.updateAppearance);

  useEffect(() => {
    if (!isHydrated) return;
    const resolved = resolveThemeMode(theme);
    document.documentElement.setAttribute("data-theme", resolved);
    document.documentElement.classList.toggle("dark", resolved === "dark");
  }, [theme, isHydrated]);

  const toggleTheme = (e: React.MouseEvent) => {
    const currentResolved = resolveThemeMode(theme);
    const nextTheme = currentResolved === "light" ? "dark" : "light";
    
    const applyTheme = () => {
      flushSync(() => {
        updateAppearance({ theme: nextTheme });
      });
      document.documentElement.setAttribute("data-theme", nextTheme);
      document.documentElement.classList.toggle("dark", nextTheme === "dark");
      try {
        document.cookie = `kv-theme=${encodeURIComponent(nextTheme)}; path=/; max-age=31536000; SameSite=Lax`;
      } catch {}
    };

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || prefersReducedMotion) {
      applyTheme();
      return;
    }

    const x = e.clientX;
    const y = e.clientY;
    const endRadius = Math.hypot(
      Math.max(x, innerWidth - x),
      Math.max(y, innerHeight - y)
    );

    document.documentElement.classList.add("is-view-transitioning");
    const transition = document.startViewTransition(applyTheme);

    transition.ready.then(() => {
      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`,
      ];
      document.documentElement.animate(
        {
          clipPath: nextTheme === "dark" ? [...clipPath].reverse() : clipPath,
        },
        {
          duration: 400,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          pseudoElement: nextTheme === "dark" ? "::view-transition-old(root)" : "::view-transition-new(root)",
        }
      );
    });

    transition.finished.finally(() => {
      document.documentElement.classList.remove("is-view-transitioning");
    });
  };

  if (!isHydrated) {
    return <div className="w-11 h-11 rounded-xl bg-surface border border-border shimmer-wrapper opacity-50" />;
  }

  const resolvedTheme = resolveThemeMode(theme);

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="w-11 h-11 flex items-center justify-center rounded-xl bg-surface border border-border text-text-2 hov:border-border-strong hov:bg-surface-elevated hov:text-text active:scale-[0.985] transition-colors duration-150 relative overflow-hidden shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg cursor-pointer"
      aria-label={`Switch to ${resolvedTheme === "light" ? "dark" : "light"} theme`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={resolvedTheme}
          initial={{ y: 6, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -6, opacity: 0 }}
          transition={{ duration: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {resolvedTheme === "light" ? (
            <Moon className="w-4 h-4 md:w-5 md:h-5" aria-hidden="true" />
          ) : (
            <Sun className="w-4 h-4 md:w-5 md:h-5" aria-hidden="true" />
          )}
        </m.div>
      </AnimatePresence>
    </button>
  );
}
