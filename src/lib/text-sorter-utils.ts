import { isTauri, invokeCommand } from '@/src/platform';

export interface LineStats {
  total: number;
  unique: number;
  duplicates: number;
}

export interface DedupeResult {
  text: string;
  removedCount: number;
}

/**
 * Normalizes line endings to Unix-style LF.
 */
export function normalizeLineEndings(input: string): string {
  return input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

/**
 * Pure TypeScript implementation of line sorting (A-Z).
 */
export function sortLinesAZSync(input: string): string {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  lines.sort();
  return lines.join('\n');
}

/**
 * Pure TypeScript implementation of reverse line sorting (Z-A).
 */
export function sortLinesZASync(input: string): string {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  lines.sort().reverse();
  return lines.join('\n');
}

/**
 * Pure TypeScript implementation of line sorting by length.
 */
export function sortLinesByLengthSync(input: string): string {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  lines.sort((a, b) => a.length - b.length);
  return lines.join('\n');
}

/**
 * Pure TypeScript implementation of reversing line order.
 */
export function reverseLinesSync(input: string): string {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  lines.reverse();
  return lines.join('\n');
}

/**
 * Pure TypeScript implementation of trimming line whitespace.
 */
export function trimLinesSync(input: string): string {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').map((l) => l.trim());
  return lines.join('\n');
}

/**
 * Pure TypeScript implementation of deduplicating lines while preserving first appearance order.
 */
export function dedupeLinesSync(input: string): DedupeResult {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  const initialCount = lines.length;
  const seen = new Set<string>();
  const deduped: string[] = [];

  for (const line of lines) {
    if (!seen.has(line)) {
      seen.add(line);
      deduped.push(line);
    }
  }

  return {
    text: deduped.join('\n'),
    removedCount: initialCount - deduped.length,
  };
}

/**
 * Pure TypeScript implementation of computing line statistics.
 */
export function getLineStatsSync(input: string): LineStats {
  const normalized = normalizeLineEndings(input);
  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  const total = lines.length;
  const unique = new Set(lines).size;

  return {
    total,
    unique,
    duplicates: Math.max(0, total - unique),
  };
}

/**
 * Sorts non-empty lines A-Z using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function sortLinesAZ(input: string): Promise<string> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<string>('text_sort_az', { input });
      if (typeof res === 'string') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return sortLinesAZSync(input);
}

/**
 * Sorts non-empty lines Z-A using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function sortLinesZA(input: string): Promise<string> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<string>('text_sort_za', { input });
      if (typeof res === 'string') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return sortLinesZASync(input);
}

/**
 * Sorts non-empty lines by length using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function sortLinesByLength(input: string): Promise<string> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<string>('text_sort_length', { input });
      if (typeof res === 'string') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return sortLinesByLengthSync(input);
}

/**
 * Reverses line order using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function reverseLines(input: string): Promise<string> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<string>('text_reverse', { input });
      if (typeof res === 'string') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return reverseLinesSync(input);
}

/**
 * Trims line whitespace using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function trimLines(input: string): Promise<string> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<string>('text_trim', { input });
      if (typeof res === 'string') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return trimLinesSync(input);
}

/**
 * Deduplicates lines using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function dedupeLines(input: string): Promise<DedupeResult> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<DedupeResult>('text_dedupe', { input });
      if (res && typeof res.text === 'string') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return dedupeLinesSync(input);
}

/**
 * Computes line statistics using native Rust when running in Tauri, falling back to TypeScript.
 */
export async function getLineStats(input: string): Promise<LineStats> {
  if (isTauri()) {
    try {
      const res = await invokeCommand<LineStats>('text_line_stats', { input });
      if (res && typeof res.total === 'number') return res;
    } catch {
      // Fallback to JS implementation
    }
  }
  return getLineStatsSync(input);
}
