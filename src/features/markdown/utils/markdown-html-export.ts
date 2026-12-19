import { sanitizeHtml } from '@/src/lib/security';

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]+/g;

/**
 * Escapes HTML special characters so user-controlled text cannot break out of tags or attributes.
 */
export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitizes a user-supplied filename stem for safe cross-platform downloads.
 */
export function sanitizeExportBaseName(rawName: string, fallback = 'document'): string {
  const withoutExt = rawName.replace(/\.(md|markdown|txt|html|pdf|docx)$/i, '');
  const cleaned = withoutExt
    .trim()
    .replace(INVALID_FILENAME_CHARS, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return cleaned || fallback;
}

/**
 * Sanitizes HTML body output for standalone export using the shared sanitizer plus defense-in-depth checks.
 */
export function sanitizeExportBodyHtml(rawHtml: string): string {
  if (!rawHtml) return '';

  const firstPass = sanitizeHtml(rawHtml);

  // Defense-in-depth for non-DOM environments (SSR / Node tests) and strict export guarantees
  return firstPass
    .replace(/<\s*(script|iframe|object|embed|base)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|base)\b[^>]*\/?>/gi, '')
    .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /\b(href|src|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml))[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml))[^']*'|(?:javascript|vbscript):[^\s>]+)/gi,
      '$1="#"'
    );
}

/**
 * Replaces unrendered `.mermaid-placeholder` nodes in HTML with locally rendered, sanitized inline SVGs
 * (or safe code-block fallbacks) so exported HTML works offline without external CDNs.
 */
export async function resolveMermaidPlaceholdersInHtml(
  rawHtml: string,
  renderBlock: (source: string, index: number) => Promise<{ svg?: string; error?: string }>
): Promise<string> {
  if (!rawHtml || typeof DOMParser === 'undefined') {
    return rawHtml;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div id="kv-export-root">${rawHtml}</div>`, 'text/html');
  const root = doc.getElementById('kv-export-root');
  if (!root) return rawHtml;

  const placeholders = Array.from(root.querySelectorAll<HTMLElement>('.mermaid-placeholder'));
  if (placeholders.length === 0) {
    return root.innerHTML;
  }

  await Promise.all(
    placeholders.map(async (placeholder, index) => {
      const encodedSource = placeholder.getAttribute('data-src') || '';
      let source = '';
      try {
        source = decodeURIComponent(encodedSource);
      } catch {
        source = encodedSource;
      }

      const container = doc.createElement('div');
      container.className = 'mermaid-box';

      try {
        const rendered = await renderBlock(source, index);
        if (rendered.svg) {
          const safeSvg = sanitizeExportBodyHtml(rendered.svg);
          container.innerHTML = safeSvg;
        } else {
          const pre = doc.createElement('pre');
          const code = doc.createElement('code');
          code.textContent = source;
          pre.appendChild(code);
          container.appendChild(pre);
        }
      } catch {
        const pre = doc.createElement('pre');
        const code = doc.createElement('code');
        code.textContent = source;
        pre.appendChild(code);
        container.appendChild(pre);
      }

      placeholder.replaceWith(container);
    })
  );

  return root.innerHTML;
}

export interface BuildExportHtmlOptions {
  title: string;
  bodyHtml: string;
  theme?: 'dark' | 'light';
}

/**
 * Builds a complete, offline-capable, XSS-safe standalone HTML5 document for Markdown export.
 * Never loads external CDN scripts and never embeds unescaped user strings.
 */
export function buildExportHtmlDocument({
  title,
  bodyHtml,
  theme,
}: BuildExportHtmlOptions): string {
  const safeTitle = escapeHtml(title.trim() || 'Document');
  const safeBody = sanitizeExportBodyHtml(bodyHtml);
  const colorSchemeAttr = theme === 'dark' ? ' data-theme="dark"' : theme === 'light' ? ' data-theme="light"' : '';

  return `<!DOCTYPE html>
<html lang="en"${colorSchemeAttr}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #ffffff;
      --text: #1f2328;
      --border: #d0d7de;
      --code-bg: #f6f8fa;
      --header-bg: #f6f8fa;
      --link: #0969da;
    }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --bg: #0d1117;
        --text: #e6edf3;
        --border: #30363d;
        --code-bg: #161b22;
        --header-bg: #161b22;
        --link: #4493f8;
      }
    }
    :root[data-theme="dark"] {
      --bg: #0d1117;
      --text: #e6edf3;
      --border: #30363d;
      --code-bg: #161b22;
      --header-bg: #161b22;
      --link: #4493f8;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif;
      line-height: 1.6;
      color: var(--text);
      background-color: var(--bg);
      max-width: 860px;
      margin: 40px auto;
      padding: 0 24px;
    }
    h1, h2, h3, h4, h5, h6 { margin-top: 24px; margin-bottom: 16px; font-weight: 600; line-height: 1.25; }
    h1 { font-size: 2em; border-bottom: 1px solid var(--border); padding-bottom: 0.3em; }
    h2 { font-size: 1.5em; border-bottom: 1px solid var(--border); padding-bottom: 0.3em; }
    a { color: var(--link); text-decoration: none; }
    a:hover { text-decoration: underline; }
    pre {
      position: relative;
      background: var(--code-bg);
      padding: 16px;
      border-radius: 8px;
      border: 1px solid var(--border);
      overflow-x: auto;
      font-size: 85%;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
      background: var(--code-bg);
      padding: 0.2em 0.4em;
      border-radius: 4px;
      font-size: 85%;
    }
    pre code { background: transparent; padding: 0; }
    blockquote {
      border-left: 4px solid var(--border);
      margin: 16px 0;
      padding: 0 16px;
      color: #656d76;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin: 16px 0;
      display: block;
      overflow-x: auto;
    }
    th, td {
      border: 1px solid var(--border);
      padding: 8px 14px;
      text-align: left;
    }
    th {
      background-color: var(--header-bg);
      font-weight: 600;
    }
    img, svg { max-width: 100%; height: auto; border-radius: 8px; }
    hr { height: 1px; background-color: var(--border); border: 0; margin: 24px 0; }
    .mermaid-box {
      margin: 20px 0;
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--code-bg);
      display: flex;
      justify-content: center;
      overflow-x: auto;
    }
    .mermaid-box svg { max-width: 100%; height: auto; display: block; }
    .copy-btn {
      position: absolute;
      top: 8px;
      right: 8px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 600;
      color: var(--text);
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      cursor: pointer;
      opacity: 0.85;
    }
    .copy-btn:hover { opacity: 1; border-color: var(--link); color: var(--link); }
  </style>
</head>
<body>
  ${safeBody}
  <script>
    document.addEventListener("DOMContentLoaded", function() {
      document.querySelectorAll("pre").forEach(function(pre) {
        if (pre.closest(".mermaid-box")) return;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "copy-btn";
        btn.textContent = "Copy";
        btn.addEventListener("click", function() {
          var codeEl = pre.querySelector("code");
          var codeText = codeEl ? codeEl.textContent || "" : pre.textContent || "";
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(codeText).then(function() {
              btn.textContent = "Copied!";
              setTimeout(function() { btn.textContent = "Copy"; }, 2000);
            }).catch(function() {
              btn.textContent = "Failed";
              setTimeout(function() { btn.textContent = "Copy"; }, 2000);
            });
          }
        });
        pre.appendChild(btn);
      });
    });
  </script>
</body>
</html>`;
}
