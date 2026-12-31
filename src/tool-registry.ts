/* ===== tool-registry.ts — KaruviLab Core Engine =====
 *
 * The single source of truth for the KaruviLab platform.
 * Defines metadata, SEO, UI hints, and relationships for every tool.
 */

import { CORE_TOOLS } from './registry/core-registry';
import { toolRelationships } from './registry/tool-relationships';
import {
  CATEGORIES,
  SUBCATEGORY_COLORS,
  RECENT_PATH_KEY,
  TOOL_COUNT,
  matchesToolCategory,
  getToolColor,
  normalizeToolPath,
  getRecentPathCache,
  recordRecentToolPath,
} from './shell-registry';

import type {
  Category,
  Difficulty,
  DataType,
  SEOContent,
  ToolEntry,
  ShellToolEntry,
  CategoryEntry
} from './registry/types';

export type {
  Category,
  Difficulty,
  DataType,
  SEOContent,
  ToolEntry,
  ShellToolEntry,
  CategoryEntry
};

export {
  CATEGORIES,
  SUBCATEGORY_COLORS,
  RECENT_PATH_KEY,
  TOOL_COUNT,
  matchesToolCategory,
  getToolColor,
};

export function isNewTool(tool: ToolEntry): boolean {
  if (!tool.lastAdded) return false;
  const cutoff = Date.now() - (14 * 24 * 60 * 60 * 1000);
  // 14 days — stricter than 30 days
  return new Date(tool.lastAdded).getTime() > cutoff;
}

export const ALL_TOOLS = CORE_TOOLS;
export const TOOL_RELATIONSHIPS = toolRelationships;

const TOOL_BY_ID = new Map<string, ToolEntry>();
const TOOL_BY_NORM_HREF = new Map<string, ToolEntry>();
for (const tool of ALL_TOOLS) {
  TOOL_BY_ID.set(tool.id, tool);
  TOOL_BY_NORM_HREF.set(normalizeToolPath(tool.href), tool);
}

export function recordRecentTool(pathOrId: string): void {
  if (typeof window === 'undefined' || !pathOrId) return;
  const matched = findToolById(pathOrId) ?? findToolByPath(pathOrId);
  if (!matched) return;
  recordRecentToolPath(matched.href);
}

export function findToolById(id: string): ToolEntry | undefined {
  return TOOL_BY_ID.get(id);
}

export function findToolByPath(pathname: string): ToolEntry | undefined {
  const norm = normalizeToolPath(pathname);
  const direct = TOOL_BY_NORM_HREF.get(norm);
  if (direct) return direct;
  // Fallback for basePath-prefixed routes (e.g., /karuvilab/pdf-tools/merge-pdf)
  for (const [href, tool] of TOOL_BY_NORM_HREF.entries()) {
    if (norm.endsWith(href)) return tool;
  }
  return undefined;
}

export function getRecentTools(): ToolEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const seen = new Set<string>();
    const out: ToolEntry[] = [];
    for (const p of getRecentPathCache()) {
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
