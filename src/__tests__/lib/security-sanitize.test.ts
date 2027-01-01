// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { sanitizeHtml, SVG_SANITIZE_CONFIG } from '@/src/lib/security';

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

  it('strips foreignObject and arbitrary data-* attributes by default while allowing explicit data-lang', () => {
    const html = '<div data-lang="mermaid" data-evil="payload"><svg><foreignObject><p>x</p></foreignObject></svg></div>';
    const clean = sanitizeHtml(html);

    expect(clean).toContain('data-lang="mermaid"');
    expect(clean).not.toContain('data-evil');
    expect(clean.toLowerCase()).not.toContain('<foreignobject');
  });

  it('allows foreignObject and style under SVG_SANITIZE_CONFIG for Mermaid rendering', () => {
    const svg = '<svg><style>.a{fill:red;}</style><foreignObject><div><span>Label</span></div></foreignObject></svg>';
    const clean = sanitizeHtml(svg, SVG_SANITIZE_CONFIG);

    expect(clean.toLowerCase()).toContain('<foreignobject');
    expect(clean).toContain('<style>');
    expect(clean).toContain('Label');
  });
});
