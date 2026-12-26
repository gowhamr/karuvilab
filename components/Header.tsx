"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Menu } from "lucide-react";
import { useSearchStore } from "@/src/store/useSearchStore";
import { usePathname } from "next/navigation";
import { cn } from "@/src/lib/utils";
import React, { useState, useEffect } from "react";

import { useFullscreenContext } from '@/src/contexts/FullscreenContext';
import { useSettingsStore } from '@/src/store/settings/store';
import { OfflineSyncIndicator } from "./system/OfflineSyncIndicator";

export function Header() {
  const { isFullscreen } = useFullscreenContext();
  const setIsSidebarOpen = useSearchStore(state => state.setIsSidebarOpen);
  const isMobileSidebarOpen = useSearchStore(state => state.isSidebarOpen);
  const desktopSidebarOpen = useSettingsStore(s => s.appearance.desktopSidebarOpen !== false);
  const toggleDesktopSidebar = useSettingsStore(s => s.toggleDesktopSidebar);

  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname() || "";
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const handler = () => {
      const next = window.scrollY > 10;
      setScrolled(prev => (prev === next ? prev : next));
    };
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  if (isFullscreen) return null;

  return (
    <header 
      className={cn(
        "sticky top-0 z-header w-full min-h-15 md:min-h-18 bg-bg pt-[env(safe-area-inset-top,0px)] transition-colors duration-200",
        scrolled ? "border-b border-border" : "border-b border-border/60"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8 h-15 md:h-18 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-3 md:gap-8 flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isMobile) {
                setIsSidebarOpen(true);
              } else {
                toggleDesktopSidebar();
              }
            }}
            className={cn(
              "min-w-11 min-h-11 -ml-2 text-text-2 hov:text-text hov:bg-surface rounded-lg transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
              desktopSidebarOpen ? "lg:hidden" : "flex"
            )}
            aria-label="Toggle sidebar menu"
            aria-expanded={isMobile ? isMobileSidebarOpen : desktopSidebarOpen}
            aria-controls={isMobile ? "mobile-sidebar" : (desktopSidebarOpen ? "desktop-sidebar" : undefined)}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          <Link
            href="/"
            className={cn(
              "min-h-11 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
              desktopSidebarOpen ? "flex lg:hidden" : "flex"
            )}
          >
            <span className="brand-wordmark text-xl tracking-tight text-text">
              KaruviLab
            </span>
          </Link>

          {!desktopSidebarOpen && (
            <nav 
              className="hidden lg:flex items-center gap-6"
              aria-label="Header navigation"
            >
              {[
                { label: "Home", href: "/" },
                { label: "All Tools", href: "/all-tools/" },
                { label: "Workbench", href: "/workbench/" },
                { label: "Settings", href: "/settings/" },
              ].map((link) => {
                const isActive = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href.replace(/\/$/, ""));

                return (
                  <Link 
                    key={link.label}
                    href={link.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "relative inline-flex items-center justify-center min-w-11 h-11 px-2 -mx-2 text-[15px] font-medium transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
                      "after:content-[''] after:absolute after:left-2 after:right-2 after:bottom-2 after:h-[2px] after:transition-transform after:duration-150 after:origin-left",
                      isActive
                        ? "text-text after:bg-primary after:scale-x-100"
                        : "text-text-2 hov:text-text after:bg-text after:scale-x-0 hov:after:scale-x-100"
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 md:gap-3 flex-shrink-0 justify-end">
          <OfflineSyncIndicator />
          <div className="flex">
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}


