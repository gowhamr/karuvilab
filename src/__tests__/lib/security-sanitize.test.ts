// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { sanitizeHtml } from '@/src/lib/security';

describe('sanitizeHtml client DOMPurify configuration', () => {
  it('sanitizes XSS payloads cleanly without DOMPurify config conflict warnings', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const dirty = '<p>Safe</p><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">bad</a>';
      const clean = sanitizeHtml(dirty);

      expect(clean).toContain('<p>Safe</p>');
      expect(clean).not.toContain('<script>');
      expect(clean).not.toContain('onerror');
      expect(clean).not.toContain('javascript:');
      expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('USE_PROFILES overrides'));
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('preserves safe Mermaid SVG structures', () => {
    const svg = '<svg viewBox="0 0 100 100"><g><path d="M0 0 L10 10"></path><text x="5" y="5">Node</text></g></svg>';
    const clean = sanitizeHtml(svg);

    expect(clean).toContain('<svg');
    expect(clean).toContain('<path');
    expect(clean).toContain('Node');
  });
});
