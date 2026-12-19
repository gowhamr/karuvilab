// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import {
  escapeHtml,
  sanitizeExportBaseName,
  sanitizeExportBodyHtml,
  resolveMermaidPlaceholdersInHtml,
  buildExportHtmlDocument,
} from '@/src/features/markdown/utils/markdown-html-export';

describe('Markdown HTML Export Security', () => {
  it('escapes HTML special characters in titles and attributes', () => {
    const raw = '<script>alert("xss")</script> & \'test\'';
    const escaped = escapeHtml(raw);
    expect(escaped).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;');
  });

  it('sanitizes malicious download filenames safely', () => {
    expect(sanitizeExportBaseName('../../evil<script>alert(1)</script>.md')).toBe('..-..-evil-script-alert(1)-script');
    expect(sanitizeExportBaseName('report: Q1/Q2*?"<>|.markdown')).toBe('report-Q1-Q2');
    expect(sanitizeExportBaseName('   ///   ')).toBe('document');
  });

  it('escapes malicious titles and strips script, iframe, event handlers, and unsafe URLs', () => {
    const maliciousTitle = '</title><script>alert(1)</script><img src=x onerror=alert(1)>';
    const maliciousBody = `
      <h1>Legitimate Heading</h1>
      <p>Safe <a href="https://karuvilab.com" target="_blank" rel="noopener noreferrer">link</a></p>
      <script>alert("pwn")</script>
      <iframe src="https://evil.example/frame"></iframe>
      <object data="evil.swf"></object>
      <embed src="evil.swf" />
      <img src="x" onerror="alert(1)" />
      <svg onload=alert(2)><circle cx="5" cy="5" r="4" /></svg>
      <a href="javascript:alert(3)">bad js link</a>
      <a href="vbscript:msgbox(4)">bad vbs link</a>
      <a href="data:text/html,<script>alert(5)</script>">bad data html</a>
      <img src="data:image/png;base64,iVBORw0KGgo=" alt="safe screenshot" />
    `;

    const doc = buildExportHtmlDocument({
      title: maliciousTitle,
      bodyHtml: maliciousBody,
      theme: 'light',
    });

    // Title must remain escaped inside <title>
    expect(doc).toContain('<title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;</title>');

    // No external Mermaid CDN or securityLevel: "loose"
    expect(doc).not.toContain('cdn.jsdelivr.net');
    expect(doc).not.toContain('securityLevel');
    expect(doc).not.toContain('loose');

    const bodySection = doc.split('<body>')[1] ?? '';

    // Dangerous elements/attributes/URLs must not survive in body
    expect(bodySection).not.toContain('alert("pwn")');
    expect(bodySection).not.toContain('<iframe');
    expect(bodySection).not.toContain('<object');
    expect(bodySection).not.toContain('<embed');
    expect(bodySection).not.toContain('onerror=');
    expect(bodySection).not.toContain('onload=');
    expect(bodySection).not.toContain('javascript:');
    expect(bodySection).not.toContain('vbscript:');
    expect(bodySection).not.toContain('data:text/html');

    // Legitimate HTML & safe base64 PNG images must be preserved
    expect(bodySection).toContain('<h1>Legitimate Heading</h1>');
    expect(bodySection).toContain('href="https://karuvilab.com"');
    expect(bodySection).toContain('data:image/png;base64,iVBORw0KGgo=');
  });

  it('resolves Mermaid placeholders offline with sanitized SVG and falls back safely on error', async () => {
    const htmlWithMermaid = `
      <p>Before diagram</p>
      <div class="mermaid-placeholder" data-src="flowchart%20TD%0A%20%20A--%3EB"></div>
      <div class="mermaid-placeholder" data-src="invalid%20diagram"></div>
    `;

    const resolved = await resolveMermaidPlaceholdersInHtml(htmlWithMermaid, async (src) => {
      if (src.includes('invalid')) {
        return { error: 'Syntax error' };
      }
      return {
        svg: '<svg viewBox="0 0 100 50" onload="alert(1)"><g><rect width="10" height="10"/><script>alert(2)</script></g></svg>',
      };
    });

    expect(resolved).toContain('class="mermaid-box"');
    expect(resolved).toContain('<svg');
    expect(resolved).not.toContain('onload=');
    expect(resolved).not.toContain('<script>');
    // Failed diagram falls back cleanly to <pre><code> text
    expect(resolved).toContain('<pre><code>invalid diagram</code></pre>');
  });

  it('handles sanitizeExportBodyHtml empty input gracefully', () => {
    expect(sanitizeExportBodyHtml('')).toBe('');
  });
});
