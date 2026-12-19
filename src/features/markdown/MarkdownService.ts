import { sanitizeHtml } from '@/src/lib/security';
import { logger } from '@/src/lib/logger';
import { TipTapDoc } from './transformer/types';

export type MarkdownParseStatus = 'initializing' | 'parsing' | 'ready' | 'empty' | 'error';

export interface MarkdownParseResult {
  status: 'ready' | 'empty' | 'error';
  html: string;
  error?: string;
}

/**
 * MarkdownService handles parsing and exporting of Markdown content.
 */
export class MarkdownService {
  private static escapeHtml(unsafe: string): string {
    return unsafe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  public static async parseDocument(md: string, signal?: AbortSignal): Promise<MarkdownParseResult> {
    if (signal?.aborted) {
      throw new DOMException('Markdown parse aborted', 'AbortError');
    }

    if (!md.trim()) {
      return { status: 'empty', html: '' };
    }

    try {
      const { workerManager } = await import('@/src/workers/manager');
      const rawHtml = await workerManager.parseMarkdown(md, signal);
      if (signal?.aborted) {
        throw new DOMException('Markdown parse aborted', 'AbortError');
      }
      return {
        status: 'ready',
        html: sanitizeHtml(rawHtml),
      };
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        throw e;
      }
      logger.error('Markdown parse error', { error: e });
      const msg = e instanceof Error ? e.message : 'Unknown error';
      return {
        status: 'error',
        html: '',
        error: msg,
      };
    }
  }

  public static async parse(md: string, signal?: AbortSignal): Promise<string> {
    const result = await this.parseDocument(md, signal);
    if (result.status === 'error') {
      return `<p class="text-error">Parse error: ${this.escapeHtml(result.error || 'Unknown error')}</p>`;
    }
    return result.html;
  }

  public static async parseToTipTap(md: string): Promise<TipTapDoc> {
    // For small documents (<100KB), run instant synchronous path (<5ms)
    if (md.length < 100 * 1024) {
      const { markdownToTipTap } = await import('./transformer/markdown-tiptap');
      return markdownToTipTap(md);
    }
    // For large documents (>=100KB), offload AST generation to Web Worker via WorkerOrchestrator (P-04 / PERF-01)
    try {
      const { workerManager } = await import('@/src/workers/manager');
      return (await workerManager.parseMarkdownToTipTap(md)) as TipTapDoc;
    } catch (e) {
      logger.error('Worker TipTap parse error, falling back to sync', { error: e });
      const { markdownToTipTap } = await import('./transformer/markdown-tiptap');
      return markdownToTipTap(md);
    }
  }

  public static getStats(md: string) {
    if (!md) return { lines: 0, words: 0, chars: 0, readMin: 1 };
    let lines = 1;
    let words = 0;
    let inWord = false;
    const len = md.length;

    for (let i = 0; i < len; i++) {
      const code = md.charCodeAt(i);
      if (code === 10) { // '\n'
        lines++;
      }
      if (code <= 32) { // whitespace
        if (inWord) {
          words++;
          inWord = false;
        }
      } else {
        inWord = true;
      }
    }
    if (inWord) words++;

    const readMin = Math.max(1, Math.ceil(words / 200));
    return { lines, words, chars: len, readMin };
  }
}
