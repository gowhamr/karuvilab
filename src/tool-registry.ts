/* ===== tool-registry.ts — KaruviLab Core Engine =====
 *
 * The single source of truth for the KaruviLab platform.
 * Defines metadata, SEO, UI hints, and relationships for every tool.
 */

import { CORE_TOOLS } from './registry/core-registry';
import { toolRelationships } from './registry/tool-relationships';

import type {
  Category,
  Difficulty,
  DataType,
  SEOContent,
  ToolEntry,
  CategoryEntry
} from './registry/types';

export type {
  Category,
  Difficulty,
  DataType,
  SEOContent,
  ToolEntry,
  CategoryEntry
};

export function isNewTool(tool: ToolEntry): boolean {
  if (!tool.lastAdded) return false;
  const cutoff = Date.now() - (14 * 24 * 60 * 60 * 1000);
  // 14 days — stricter than 30 days
  return new Date(tool.lastAdded).getTime() > cutoff;
}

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

export function matchesToolCategory(tool: ToolEntry, categoryId: Category | string): boolean {
  if (categoryId === 'file-tools') {
    return tool.category === 'file-tools' || tool.href.startsWith('/file-tools/');
  }
  return tool.category === categoryId;
}

export const SUBCATEGORY_COLORS: Record<string, string> = {
  'Financial': '#047857',
  'Date & Time': '#0369A1',
  'Math & Units': '#1D4ED8',
};

export function getToolColor(tool: ToolEntry): string {
  if (tool.color) return tool.color;
  const subCatColor = tool.subCategory ? SUBCATEGORY_COLORS[tool.subCategory] : undefined;
  if (subCatColor) return subCatColor;
  return CATEGORIES.find(c => c.id === tool.category)?.color || '#1D4ED8';
}

export const ALL_TOOLS = CORE_TOOLS;
export const TOOL_COUNT = CORE_TOOLS.length;
export const TOOL_RELATIONSHIPS = toolRelationships;

import { idbStorage } from "./store/idb-storage";

export const RECENT_PATH_KEY = 'karuvi.recent.paths';
const MAX_RECENT_PATHS = 10;

let recentPathsCache: string[] = [];
let recentHydrated = false;
let recentInitPromise: Promise<void> | null = null;

function ensureRecentLoaded(): Promise<void> {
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
  void ensureRecentLoaded();
}

export function recordRecentTool(pathOrId: string): void {
  if (typeof window === 'undefined' || !pathOrId) return;
  const matched = findToolById(pathOrId) ?? findToolByPath(pathOrId);
  if (!matched) return;
  const normalizedHref = matched.href;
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

export function findToolById(id: string): ToolEntry | undefined {
  return ALL_TOOLS.find(t => t.id === id);
}

export function findToolByPath(pathname: string): ToolEntry | undefined {
  const norm = '/' + pathname.replace(/^\/+/, '').replace(/index\.html$/, '').replace(/\/+$/, '');
  return ALL_TOOLS.find(t => {
    const h = '/' + t.href.replace(/^\/+/, '').replace(/\/+$/, '');
    return norm === h || norm.endsWith(h);
  });
}

export function getRecentTools(): ToolEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const seen = new Set<string>();
    const out: ToolEntry[] = [];
    for (const p of recentPathsCache) {
      if (typeof p !== 'string') continue;
      const t = findToolByPath(p);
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
