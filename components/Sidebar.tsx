"use client";

import React, { memo, useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CATEGORIES, getRecentShellTools, ShellToolEntry, SHELL_TOOLS } from "@/src/shell-registry";
import { ToolIcon } from "@/components/ui/Icons";
import { useSearchStore } from "@/src/store/useSearchStore";
import { useFavoriteStore } from "@/src/store/useFavoriteStore";
import { useShallow } from "zustand/react/shallow";
import { m, AnimatePresence } from "framer-motion";
import { useI18n } from "@/src/lib/i18n/store";
import { KVLogo } from "@/components/ui/KVLogo";
import { MobileSidebar } from "./layout/MobileSidebar";
import {
  Home, Info, HelpCircle, Settings, Shield, FileWarning,
  X, Clock, Search, Command, LayoutGrid, Heart, LucideIcon,
  PanelLeftClose, Newspaper
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useFullscreenContext } from "@/src/contexts/FullscreenContext";
import { useSettingsStore } from "@/src/store/settings/store";


// ── Support links ─────────────────────────────────────────────────────────────

const SUPPORT_LINKS = [
  { href: "/about/",      label: "About",      icon: Info,        key: "common.about"      },
  { href: "/blog/",       label: "Blog",       icon: Newspaper,   key: "common.blog"       },
  { href: "/help/",       label: "Help",        icon: HelpCircle,  key: "common.help"       },
  { href: "/settings/",   label: "Settings",    icon: Settings,    key: "common.settings"   },
  { href: "/privacy/",    label: "Privacy",     icon: Shield,      key: "common.privacy"    },
  { href: "/disclaimer/", label: "Disclaimer",  icon: FileWarning, key: "common.disclaimer" },
];

// ── Sidebar Nav Item ──────────────────────────────────────────────────────────

interface SidebarItemProps {
  href?: string;
  isActive: boolean;
  onClick: () => void;
  icon?: LucideIcon;
  label: string;
  category?: string;
  toolId?: string;
  /** compact = small tool links in favorites/recent */
  compact?: boolean;
}

const SidebarItem = memo(function SidebarItem({
  href, isActive, onClick, icon: Icon, label,
  category, toolId, compact = false,
}: SidebarItemProps) {

  const commonClasses = cn(
    "group relative flex items-center gap-3 w-full text-left rounded-lg transition-colors duration-150 outline-none",
    "focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
    compact
      ? "min-h-11 px-3 py-1.5 text-sm font-medium"
      : "min-h-11 px-3 py-1.5 text-[15px] font-medium",
    isActive
      ? "bg-primary/10 text-accent-text"
      : "text-text-2 hover:text-text hover:bg-surface-elevated"
  );

  const innerContent = (
    <>
      {/* Active indicator bar */}
      {isActive && (
        <span
          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-primary"
          aria-hidden="true"
        />
      )}

      {/* Icon container */}
      <div
        className={cn(
          "flex items-center justify-center shrink-0 rounded-md transition-colors duration-150",
          compact ? "w-7 h-7" : "w-8 h-8",
          isActive
            ? "bg-primary/15 text-accent-text"
            : "bg-surface-elevated text-text-2 group-hover:text-text"
        )}
        aria-hidden="true"
      >
        {Icon
          ? <Icon className={compact ? "w-4 h-4" : "w-4 h-4"} />
          : <ToolIcon category={category} toolId={toolId} className="w-4 h-4" />
        }
      </div>

      <span className="flex-1 truncate leading-snug">{label}</span>
    </>
  );

  return href ? (
    <Link
      href={href}
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className={commonClasses}
    >
      {innerContent}
    </Link>
  ) : (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? "page" : undefined}
      className={commonClasses}
    >
      {innerContent}
    </button>
  );
});

// ── Section Label ─────────────────────────────────────────────────────────────

function SectionLabel({ icon: Icon, children }: { icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <p
      role="group"
      aria-label={typeof children === 'string' ? children : undefined}
      className="px-3 mb-2 flex items-center gap-2 text-[13px] font-medium text-text-muted"
    >
      {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </p>
  );
}

// ── Core Links (Home) ─────────────────────────────────────────────────────────

const CATEGORY_CLUSTERS: { label: string; ids: string[] }[] = [
  { label: "Code & Security", ids: ["developer", "security"] },
  { label: "Documents & Media", ids: ["pdf", "image", "media", "file-tools"] },
  { label: "Everyday & Planning", ids: ["calculators", "productivity", "utilities", "break-time"] },
];

const CoreLinks = memo(function CoreLinks({
  pathname, setIsOpen, favoriteCount,
}: { pathname: string; setIsOpen: () => void; favoriteCount: number }) {
  const t = useI18n(s => s.t);
  return (
    <>
      <SidebarItem
        href="/"
        isActive={pathname === "/"}
        onClick={setIsOpen}
        label={t("common.home")}
        icon={Home}
      />
      <SidebarItem
        href="/favorites/"
        isActive={pathname.startsWith("/favorites")}
        onClick={setIsOpen}
        label={favoriteCount > 0 ? `Favorites (${favoriteCount})` : "Favorites"}
        icon={Heart}
      />
      <SidebarItem
        href="/workbench/"
        isActive={pathname.startsWith("/workbench")}
        onClick={setIsOpen}
        label="Workbench"
        icon={LayoutGrid}
      />
    </>
  );
});

// ── Categories ────────────────────────────────────────────────────────────────

const CategoriesList = memo(function CategoriesList({
  pathname, setIsOpen,
}: { pathname: string; setIsOpen: () => void }) {
  return (
    <div className="space-y-4">
      {CATEGORY_CLUSTERS.map((cluster) => (
        <div key={cluster.label} className="space-y-0.5">
          <SectionLabel>{cluster.label}</SectionLabel>
          {cluster.ids.map((id) => {
            const cat = CATEGORIES.find((c) => c.id === id);
            if (!cat) return null;
            return (
              <SidebarItem
                key={cat.id}
                href={cat.href}
                isActive={pathname.startsWith(cat.href.replace(/\/$/, ""))}
                onClick={setIsOpen}
                label={cat.label}
                category={cat.id}
              />
            );
          })}
        </div>
      ))}
      <div className="space-y-0.5">
        <SidebarItem
          href="/all-tools/"
          isActive={pathname.startsWith("/all-tools")}
          onClick={setIsOpen}
          label="All Tools"
          icon={LayoutGrid}
        />
      </div>
    </div>
  );
});

// ── Support Links ─────────────────────────────────────────────────────────────

const SupportLinks = memo(function SupportLinks({
  pathname, setIsOpen,
}: { pathname: string; setIsOpen: () => void }) {
  const t = useI18n(s => s.t);
  return (
    <div className="space-y-0.5 pt-6 mt-4 border-t border-border/60">
      <SectionLabel>More</SectionLabel>
      {SUPPORT_LINKS.map(link => (
        <SidebarItem
          key={link.href}
          href={link.href}
          isActive={pathname === link.href}
          onClick={setIsOpen}
          label={(() => {
            const translated = t(link.key);
            return (!translated || translated === link.key) ? link.label : translated;
          })()}
          icon={link.icon}
          compact
        />
      ))}
    </div>
  );
});

// ── Sidebar Content (shared between desktop and mobile) ───────────────────────

const SidebarContent = memo(function SidebarContent({
  pathname, recent, favorites, setIsOpen, navLabel = "Main navigation",
}: {
  pathname: string;
  recent: ShellToolEntry[];
  favorites: ShellToolEntry[];
  setIsOpen: () => void;
  navLabel?: string;
}) {
  const t = useI18n(s => s.t);
  const [showAllFavorites, setShowAllFavorites] = useState(false);

  const handleSearchClick = useCallback(() => {
    setIsOpen();
    useSearchStore.getState().setIsPaletteOpen(true);
  }, [setIsOpen]);

  const visibleFavorites = showAllFavorites ? favorites : favorites.slice(0, 5);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* ── Search shortcut (always visible) ── */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={handleSearchClick}
          aria-label="Search tools (⌘K)"
          aria-haspopup="dialog"
          className={cn(
            "w-full min-h-11 flex items-center gap-2.5 px-3 rounded-lg cursor-pointer",
            "bg-bg border border-border text-text-muted text-sm font-normal",
            "hover:border-border-strong hover:text-text transition-colors duration-150",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          )}
        >
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="flex-1 text-left truncate">{t("common.search").split("...")[0]}…</span>
          <kbd className="hidden md:flex items-center gap-0.5 px-1.5 py-0.5 bg-surface border border-border rounded text-[13px] font-mono text-text-muted">
            <Command className="w-3 h-3" aria-hidden="true" />K
          </kbd>
        </button>
      </div>

      {/* ── Scrollable nav area ── */}
      <nav
        className="flex-1 overflow-y-auto px-2 pb-24 lg:pb-6 space-y-5 no-scrollbar"
        aria-label={navLabel}
        style={{ contain: "layout style" }}
      >
        {/* Home */}
        <div className="space-y-0.5 pt-1">
          <CoreLinks pathname={pathname} setIsOpen={setIsOpen} favoriteCount={favorites.length} />
        </div>

        {/* Categories */}
        <CategoriesList pathname={pathname} setIsOpen={setIsOpen} />

        {/* Favorites */}
        <AnimatePresence initial={false}>
          {favorites.length > 0 && (
            <m.div
              key="favorites"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-0.5"
            >
              <SectionLabel icon={Heart}>{t("common.favorites")}</SectionLabel>
              {visibleFavorites.map(tool => (
                <SidebarItem
                  key={tool.id}
                  href={tool.href}
                  isActive={pathname === tool.href || pathname.startsWith(`${tool.href}/`.replace(/\/\//g, '/'))}
                  onClick={setIsOpen}
                  label={tool.name}
                  toolId={tool.id}
                  category={tool.category}
                  compact
                />
              ))}
              {favorites.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllFavorites(prev => !prev)}
                  className="group relative flex items-center justify-center gap-2 w-full min-h-11 mt-1 rounded-lg text-[13px] font-medium text-text-muted hover:text-text hover:bg-surface-elevated transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  {showAllFavorites ? "Show less" : `Show all (${favorites.length})`}
                </button>
              )}
            </m.div>
          )}
        </AnimatePresence>

        {/* Recently Used */}
        <AnimatePresence initial={false}>
          {recent.length > 0 && (
            <m.div
              key="recent"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="space-y-0.5"
            >
              <SectionLabel icon={Clock}>{t("common.recent")}</SectionLabel>
              {recent.map(tool => (
                <SidebarItem
                  key={tool.id}
                  href={tool.href}
                  isActive={pathname === tool.href || pathname.startsWith(`${tool.href}/`.replace(/\/\//g, '/'))}
                  onClick={setIsOpen}
                  label={tool.name}
                  toolId={tool.id}
                  category={tool.category}
                  compact
                />
              ))}
            </m.div>
          )}
        </AnimatePresence>

        {/* Support / utility links */}
        <SupportLinks pathname={pathname} setIsOpen={setIsOpen} />
      </nav>
    </div>
  );
});

// ── Sidebar Root ──────────────────────────────────────────────────────────────

export function Sidebar() {
  const { isFullscreen } = useFullscreenContext();
  const pathname          = usePathname() ?? "";
  const setIsSidebarOpen  = useSearchStore(s => s.setIsSidebarOpen);
  const desktopSidebarOpen = useSettingsStore(s => s.appearance.desktopSidebarOpen !== false);
  const toggleDesktopSidebar = useSettingsStore(s => s.toggleDesktopSidebar);
  const favoriteIds       = useFavoriteStore(useShallow(s => s.favorites));
  const [recent,   setRecent]   = useState<ShellToolEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const closeSidebar = useCallback(() => setIsSidebarOpen(false), [setIsSidebarOpen]);

  useEffect(() => {
    Promise.resolve().then(() => {
      setHydrated(true);
    });
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const syncRecent = () => setRecent(getRecentShellTools().slice(0, 5));
    syncRecent();
    window.addEventListener("kv-recent-updated", syncRecent);
    return () => window.removeEventListener("kv-recent-updated", syncRecent);
  }, [pathname, hydrated]);

  const favorites = useMemo(() => {
    if (!hydrated || favoriteIds.length === 0) return [];
    const favSet = new Set(favoriteIds);
    return SHELL_TOOLS.filter(t => favSet.has(t.id));
  }, [favoriteIds, hydrated]);

  if (isFullscreen) return null;

  const mobileSidebarContent = (
    <SidebarContent
      pathname={pathname}
      recent={recent}
      favorites={favorites}
      setIsOpen={closeSidebar}
      navLabel="Mobile navigation menu"
    />
  );

  const desktopSidebarContent = (
    <SidebarContent
      pathname={pathname}
      recent={recent}
      favorites={favorites}
      setIsOpen={closeSidebar}
      navLabel="Main navigation"
    />
  );

  return (
    <>
      {/* ── Mobile drawer ── */}
      <MobileSidebar>
        {/* Header */}
        <div className="h-16 shrink-0 flex items-center justify-between px-4 border-b border-border bg-surface">
          <Link
            href="/"
            onClick={closeSidebar}
            className="min-h-11 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg"
            aria-label="KaruviLab home"
          >
            <KVLogo withText size="sm" loading="eager" />
          </Link>
          <button
            type="button"
            className={cn(
              "w-11 h-11 shrink-0 flex items-center justify-center rounded-xl mr-1 cursor-pointer",
              "text-text-muted hover:text-text hover:bg-surface-elevated",
              "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            )}
            onClick={closeSidebar}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {mobileSidebarContent}
      </MobileSidebar>

      {/* ── Desktop fixed sidebar ── */}
      {desktopSidebarOpen && (
        <aside
          id="desktop-sidebar"
          className={cn(
            "hidden lg:flex fixed top-0 left-0 bottom-0 w-sidebar z-sidebar",
            "flex-col overflow-hidden",
            "bg-surface border-r border-border",
          )}
          style={{ contain: "layout style" }}
          aria-label="Main sidebar navigation"
        >
          {/* Logo header */}
          <div className="h-18 shrink-0 flex items-center justify-between px-5 border-b border-border">
            <Link
              href="/"
              className="min-h-11 inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-lg"
              aria-label="KaruviLab home"
            >
              <KVLogo withText size="md" loading="eager" />
            </Link>
            <button
              type="button"
              className={cn(
                "w-11 h-11 shrink-0 flex items-center justify-center rounded-lg -mr-2 cursor-pointer",
                "text-text-muted hover:text-text hover:bg-surface-elevated",
                "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              )}
              onClick={toggleDesktopSidebar}
              aria-label="Close sidebar"
            >
              <PanelLeftClose className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {desktopSidebarContent}

        </aside>
      )}
    </>
  );
}
