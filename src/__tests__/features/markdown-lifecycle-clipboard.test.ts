import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MarkdownService } from '@/src/features/markdown/MarkdownService';
import { workerManager } from '@/src/workers/manager';
import { copyToClipboard } from '@/src/lib/clipboard';

describe('Markdown Preview Parse States & Lifecycle', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns empty status immediately for blank documents without invoking worker', async () => {
    const spy = vi.spyOn(workerManager, 'parseMarkdown');
    const res = await MarkdownService.parseDocument('   \n  ');
    expect(res).toEqual({ status: 'empty', html: '' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('returns ready status with sanitized HTML when parsing succeeds', async () => {
    vi.spyOn(workerManager, 'parseMarkdown').mockResolvedValue('<h1>Hello</h1><script>alert(1)</script>');
    const res = await MarkdownService.parseDocument('# Hello');
    expect(res.status).toBe('ready');
    expect(res.html).toContain('<h1>Hello</h1>');
    expect(res.html).not.toContain('<script>');
  });

  it('returns explicit error status when worker parsing fails', async () => {
    vi.spyOn(workerManager, 'parseMarkdown').mockRejectedValue(new Error('Worker crashed'));
    const res = await MarkdownService.parseDocument('# Broken');
    expect(res.status).toBe('error');
    expect(res.html).toBe('');
    expect(res.error).toBe('Worker crashed');
  });

  it('aborts cleanly when AbortSignal is triggered before or during parsing', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(MarkdownService.parseDocument('# Test', ac.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    const acMid = new AbortController();
    vi.spyOn(workerManager, 'parseMarkdown').mockImplementation(async () => {
      acMid.abort();
      return '<p>stale</p>';
    });
    await expect(MarkdownService.parseDocument('# Test', acMid.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('enforces listener, AbortController, and clipboard hygiene across Markdown Editor files', () => {
    const root = path.resolve(__dirname, '../../features/markdown');
    const editorSrc = fs.readFileSync(path.join(root, 'components/MarkdownEditor.tsx'), 'utf8');
    const previewSrc = fs.readFileSync(path.join(root, 'components/MarkdownPreview.tsx'), 'utf8');
    const gallerySrc = fs.readFileSync(path.join(root, 'components/DiagramTemplateGallery.tsx'), 'utf8');

    // No raw navigator.clipboard.writeText in React components
    expect(editorSrc).not.toContain('navigator.clipboard.writeText');
    expect(previewSrc).not.toContain('navigator.clipboard.writeText');
    expect(gallerySrc).not.toContain('navigator.clipboard.writeText');

    // Paste listener must be paired with removeEventListener cleanup
    expect(editorSrc).toContain('domNode.addEventListener("paste"');
    expect(editorSrc).toContain('domNode.removeEventListener("paste"');

    // Spell-check & parse AbortControllers must abort on cleanup
    expect(editorSrc).toContain('abortController.abort()');
    // No duplicate configureMonacoLoader in MarkdownEditor.tsx
    expect(editorSrc).not.toContain('configureMonacoLoader()');
  });
});

describe('Shared copyToClipboard Behavior', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses navigator.clipboard.writeText when permitted', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    const ok = await copyToClipboard('hello markdown');
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello markdown');
  });

  it('falls back to execCommand when Clipboard API rejects or is unsupported, and returns false if blocked', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    const appendChild = vi.fn();
    const removeChild = vi.fn();
    const textareaMock = {
      value: '',
      className: '',
      tabIndex: 0,
      parentNode: { removeChild },
      setAttribute: vi.fn(),
      focus: vi.fn(),
      select: vi.fn(),
      setSelectionRange: vi.fn(),
    };

    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('document', {
      body: { appendChild },
      createElement: vi.fn(() => textareaMock),
      execCommand: vi.fn(() => true),
    });

    const okFallback = await copyToClipboard('fallback text');
    expect(okFallback).toBe(true);
    expect(appendChild).toHaveBeenCalledTimes(1);
    expect(removeChild).toHaveBeenCalledTimes(1);

    // When both API and execCommand fail
    vi.stubGlobal('document', {
      body: { appendChild },
      createElement: vi.fn(() => textareaMock),
      execCommand: vi.fn(() => false),
    });
    const blocked = await copyToClipboard('blocked text');
    expect(blocked).toBe(false);
  });
});
