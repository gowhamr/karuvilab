/* ===== shell-registry.ts — Lightweight Global Shell Registry =====
 *
 * Avoids bundling the full 185 KB core-registry metadata (descriptions, keywords,
 * related arrays, SEO fields) into always-mounted shell components such as
 * Sidebar, Header/OfflineSyncIndicator, Footer, HomeHero, and ToolMoreMenu.
 */

import { SHELL_TOOLS } from './registry/shell-registry';
import type { Category, CategoryEntry, ShellToolEntry } from './registry/types';
import { idbStorage } from './store/idb-storage';

export type { Category, CategoryEntry, ShellToolEntry };
export { SHELL_TOOLS };

export const TOOL_COUNT = SHELL_TOOLS.length;

export const CATEGORIES: CategoryEntry[] = [
  { id: 'calculators', label: 'Calculators',     href: '/calculators/',     emoji: '🧮', description: 'Precision tools for financial, date, and mathematical calculations.', color: '#1D4ED8' },
  { id: 'pdf',         label: 'PDF Tools',       href: '/pdf-tools/',       emoji: '📄', description: 'Fast, browser-side PDF merging, compression, and conversion.', color: '#B91C1C' },
  { id: 'image',       label: 'Image Tools',     href: '/image-tools/',     emoji: '🖼️', description: 'Optimize, convert, and resize images without uploading them.', color: '#BE123C' },
  { id: 'security',    label: 'Security',        href: '/security-tools/',  emoji: '🔒', description: 'Private password generators, encoders, and hash utilities.', color: '#B45309' },
  { id: 'developer',   label: 'Developer Tools', href: '/developer-tools/', emoji: '💻', description: 'Essential utilities for formatting, minifying, and debugging code.', color: '#2563EB' },
  { id: 'utilities',   label: 'Daily Utilities', href: '/utilities/',       emoji: '🛠️', description: 'Lightweight helpers for text, reminders, and daily productivity.', color: '#475569' },
  { id: 'productivity', label: 'Productivity',    href: '/productivity/',    emoji: '🚀', description: 'Professional tools to manage your time and workflow privately.', color: '#0369A1' },
  { id: 'media',        label: 'Media Tools',     href: '/media-tools/',       emoji: '🎬', description: 'Professional browser-native tools for video, audio, and GIF editing.', color: '#0F766E' },
  { id: 'file-tools',   label: 'File Tools',      href: '/file-tools/',        emoji: '📁', description: 'ZIP archives, SHA-256 split & join, duplicate finder, and file diff.', color: '#334155' },
  { id: 'break-time',   label: 'Break Time',      href: '/break-time-tools/',  emoji: '🧩', description: 'Quick offline brain-training games and focus breaks — no sign-in, no ads.', color: '#047857' }
];

export const SUBCATEGORY_COLORS: Record<string, string> = {
  'Financial': '#047857',
  'Date & Time': '#0369A1',
  'Math & Units': '#1D4ED8',
};

export function matchesToolCategory<T extends { category: Category; href: string }>(
  tool: T,
  categoryId: Category | string
): boolean {
  if (categoryId === 'file-tools') {
    return tool.category === 'file-tools' || tool.href.startsWith('/file-tools/');
  }
  return tool.category === categoryId;
}

export function getToolColor<T extends { color?: string | null | undefined; subCategory?: string | null | undefined; category: Category }>(
  tool: T
): string {
  if (tool.color) return tool.color;
  const subCatColor = tool.subCategory ? SUBCATEGORY_COLORS[tool.subCategory] : undefined;
  if (subCatColor) return subCatColor;
  return CATEGORIES.find(c => c.id === tool.category)?.color || '#1D4ED8';
}

export function normalizeToolPath(raw: string): string {
  return '/' + raw.replace(/^\/+/, '').replace(/index\.html$/, '').replace(/\/+$/, '');
}

const SHELL_TOOL_BY_ID = new Map<string, ShellToolEntry>();
const SHELL_TOOL_BY_NORM_HREF = new Map<string, ShellToolEntry>();
for (const tool of SHELL_TOOLS) {
  SHELL_TOOL_BY_ID.set(tool.id, tool);
  SHELL_TOOL_BY_NORM_HREF.set(normalizeToolPath(tool.href), tool);
}

export function findShellToolById(id: string): ShellToolEntry | undefined {
  return SHELL_TOOL_BY_ID.get(id);
}

export function findShellToolByPath(pathname: string): ShellToolEntry | undefined {
  const norm = normalizeToolPath(pathname);
  const direct = SHELL_TOOL_BY_NORM_HREF.get(norm);
  if (direct) return direct;
  for (const [href, tool] of SHELL_TOOL_BY_NORM_HREF.entries()) {
    if (norm.endsWith(href)) return tool;
  }
  return undefined;
}

export const RECENT_PATH_KEY = 'karuvi.recent.paths';
const MAX_RECENT_PATHS = 10;

let recentPathsCache: string[] = [];
let recentHydrated = false;
let recentInitPromise: Promise<void> | null = null;

export function ensureRecentLoaded(): Promise<void> {
  if (typeof window === 'undefined' || recentHydrated) return Promise.resolve();
  if (recentInitPromise) return recentInitPromise;
  recentInitPromise = (async () => {
    try {
      const legacyVal = localStorage.getItem(RECENT_PATH_KEY);
      if (legacyVal) {
        try {
          const parsed = JSON.parse(legacyVal);
          if (Array.isArray(parsed)) {
            recentPathsCache = parsed.filter((x): x is string => typeof x === 'string');
          }
          await idbStorage.setItem(RECENT_PATH_KEY, JSON.stringify(recentPathsCache));
        } catch {}
        localStorage.removeItem(RECENT_PATH_KEY);
      } else {
        const idbVal = await idbStorage.getItem(RECENT_PATH_KEY);
        if (idbVal) {
          try {
            const parsed = JSON.parse(idbVal);
            if (Array.isArray(parsed)) {
              recentPathsCache = parsed.filter((x): x is string => typeof x === 'string');
            }
          } catch {}
        }
      }
    } catch {}
    recentHydrated = true;
    window.dispatchEvent(new CustomEvent('kv-recent-updated'));
  })();
  return recentInitPromise;
}

if (typeof window !== 'undefined') {
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(() => {
      void ensureRecentLoaded();
    }, { timeout: 2000 });
  } else {
    setTimeout(() => {
      void ensureRecentLoaded();
    }, 0);
  }
}

export function getRecentPathCache(): readonly string[] {
  return recentPathsCache;
}

export function recordRecentToolPath(normalizedHref: string): void {
  if (typeof window === 'undefined' || !normalizedHref) return;
  void (async () => {
    await ensureRecentLoaded();
    recentPathsCache = [
      normalizedHref,
      ...recentPathsCache.filter(p => p !== normalizedHref),
    ].slice(0, MAX_RECENT_PATHS);
    try {
      await idbStorage.setItem(RECENT_PATH_KEY, JSON.stringify(recentPathsCache));
    } catch {}
    window.dispatchEvent(new CustomEvent('kv-recent-updated'));
  })();
}

export function getRecentShellTools(): ShellToolEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const seen = new Set<string>();
    const out: ShellToolEntry[] = [];
    for (const p of recentPathsCache) {
      if (typeof p !== 'string') continue;
      const t = findShellToolByPath(p);
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    return out;
  } catch {
    return [];
  }
}
