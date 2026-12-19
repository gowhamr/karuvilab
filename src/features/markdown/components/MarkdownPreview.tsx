import React, { useEffect, useRef, useState, useMemo } from "react";
import { createRoot, Root } from "react-dom/client";
import { Copy, Loader2, AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { sanitizeHtml } from "@/src/lib/security";
import { copyToClipboard } from "@/src/lib/clipboard";
import { parseFrontmatter } from "../utils/frontmatter-parser";
import { MermaidDiagramBlock } from "../mermaid/components/MermaidDiagramBlock";
import { MermaidPreflightAnalyzer } from "../mermaid/MermaidPreflight";
import { MermaidBlock } from "../mermaid/types";
import { MarkdownParseStatus } from "../MarkdownService";

interface MarkdownPreviewProps {
  html: string;
  rawMarkdown?: string;
  parseStatus?: MarkdownParseStatus;
  parseError?: string | null;
  onCopyRaw: () => void;
  hideHeader?: boolean;
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void;
  className?: string;
  theme?: "dark" | "light";
}

export const MarkdownPreview = React.forwardRef<HTMLDivElement, MarkdownPreviewProps>(
  ({ html, rawMarkdown, parseStatus = "ready", parseError = null, onCopyRaw, hideHeader = false, onScroll, className, theme: propTheme }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [showRawFrontmatter, setShowRawFrontmatter] = useState(false);

    const frontmatterData = useMemo(() => {
      return rawMarkdown ? parseFrontmatter(rawMarkdown) : null;
    }, [rawMarkdown]);

    useEffect(() => {
      if (!containerRef.current) return;

      const win = window as unknown as {
        hljs?: { highlightElement: (el: Element) => void };
      };
      
      const cleanups: (() => void)[] = [];
      const mountedRoots: Root[] = [];

      // 1. Handle Syntax Highlighting
      const hljs = win.hljs;
      if (hljs) {
        containerRef.current.querySelectorAll('pre code').forEach((block) => {
          hljs.highlightElement(block);
        });
      }

      // Determine active diagram theme
      const dataTheme = document.documentElement.getAttribute('data-theme');
      const isDark =
        dataTheme === 'dark' ||
        (dataTheme !== 'light' && (
          document.documentElement.classList.contains('dark') ||
          (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
        ));
      const activeTheme = propTheme || (isDark ? 'dark' : 'light');

      // 2. Handle Mermaid Diagrams through isolated MermaidDiagramBlock lifecycle
      const placeholders = containerRef.current.querySelectorAll('.mermaid-placeholder');
      placeholders.forEach((ph, idx) => {
        const src = decodeURIComponent(ph.getAttribute('data-src') || '');
        const lang = ph.getAttribute('data-lang') || 'mermaid';
        const hash = MermaidPreflightAnalyzer.computeHash(src, activeTheme);

        const block: MermaidBlock = {
          id: `mmd-${hash.substring(0, 8)}-${idx}`,
          source: src,
          hash,
          index: idx,
          lang,
        };

        const mountPoint = document.createElement('div');
        mountPoint.className = 'mermaid-mount-container';
        ph.replaceWith(mountPoint);

        const root = createRoot(mountPoint);
        root.render(<MermaidDiagramBlock block={block} theme={activeTheme} />);
        mountedRoots.push(root);
      });

      cleanups.push(() => {
        mountedRoots.forEach(root => {
          try {
            root.unmount();
          } catch {
            // Ignore unmount race condition
          }
        });
      });

      // 3. Inject Copy buttons to standard code blocks
      containerRef.current.querySelectorAll('pre').forEach(pre => {
        if (pre.querySelector('.copy-code-btn') || pre.closest('.mermaid-container')) return;
        pre.className = (pre.className || '') + ' relative group';
        const btn = document.createElement('button');
        btn.className = 'copy-code-btn absolute right-2.5 top-2.5 flex items-center gap-1.5 px-2.5 py-1 bg-surface/90 backdrop-blur-sm border border-border rounded-lg text-text-3 hover:text-blue hover:border-blue text-xs font-semibold shadow-xs opacity-90 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer select-none';
        btn.innerHTML = sanitizeHtml('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg><span>Copy</span>', { ADD_TAGS: ['svg', 'rect', 'path', 'span'], ADD_ATTR: ['stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill', 'stroke', 'rx', 'ry'] });
        btn.setAttribute('aria-label', 'Copy code snippet');
        const clickHandler = async (e: MouseEvent) => {
          e.stopPropagation();
          const code = (pre.querySelector('code') as HTMLElement)?.innerText || '';
          const ok = await copyToClipboard(code);
          btn.innerHTML = ok
            ? sanitizeHtml('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg><span class="text-green-500 font-bold">Copied!</span>', { ADD_TAGS: ['svg', 'polyline', 'span'], ADD_ATTR: ['stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill', 'stroke', 'points', 'class'] })
            : sanitizeHtml('<span class="text-error font-bold">Blocked</span>', { ADD_TAGS: ['span'], ADD_ATTR: ['class'] });
          setTimeout(() => {
            btn.innerHTML = sanitizeHtml('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg><span>Copy</span>', { ADD_TAGS: ['svg', 'rect', 'path', 'span'], ADD_ATTR: ['stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill', 'stroke', 'rx', 'ry'] });
          }, 2000);
        };
        btn.addEventListener('click', clickHandler);
        cleanups.push(() => btn.removeEventListener('click', clickHandler));
        pre.appendChild(btn);
      });

      return () => {
        cleanups.forEach(fn => fn());
      };
    }, [html, propTheme]);

  return (
    <div className={`flex flex-col h-full bg-bg border border-border rounded-xl overflow-hidden shadow-sm ${className || ''}`}>
      {!hideHeader && (
        <div className="flex items-center justify-between px-4 py-2 bg-surface border-b border-border shrink-0">
          <span className="text-xs font-black text-text-4 uppercase tracking-widest-lg flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-blue" aria-hidden="true" />
            Live Preview
          </span>
          <button 
            type="button"
            onClick={onCopyRaw}
            aria-label="Copy raw markdown"
            className="min-h-11 flex items-center gap-1.5 px-3 py-1.5 text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:text-blue hover:bg-blue/5 rounded-lg transition-all cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            Copy MD
          </button>
        </div>
      )}
      <div 
        className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-5 scroll-smooth markdown-body custom-scrollbar min-w-0 max-w-full select-text" 
        ref={ref}
        onScroll={onScroll}
      >
        {/* Frontmatter Metadata Card */}
        {frontmatterData?.hasFrontmatter && (
          <div className="mb-6 p-3.5 sm:p-4 bg-surface/90 border border-border rounded-2xl shadow-xs space-y-3 not-prose">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded-md bg-blue/15 text-blue text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
                  {frontmatterData.type?.toUpperCase()} Metadata
                </span>
                {frontmatterData.attributes.title && (
                  <h3 className="text-xs sm:text-sm font-bold text-text truncate">
                    {String(frontmatterData.attributes.title)}
                  </h3>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowRawFrontmatter(!showRawFrontmatter)}
                className="text-[11px] text-text-4 hover:text-blue flex items-center gap-1 font-mono transition-colors cursor-pointer shrink-0 ml-2"
                title="Toggle raw frontmatter view"
              >
                <span>{showRawFrontmatter ? "Hide" : "Raw"}</span>
                {showRawFrontmatter ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              </button>
            </div>

            {/* Attributes Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {Object.entries(frontmatterData.attributes).map(([key, val]) => {
                if (key === "title" || (Array.isArray(val) && val.length === 0)) return null;
                if (key === "tags" || key === "categories") {
                  const tags = Array.isArray(val) ? val : [String(val)];
                  return (
                    <div key={key} className="sm:col-span-2 flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] text-text-4 font-mono uppercase font-bold mr-1">{key}:</span>
                      {tags.map((t, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-lg bg-border text-text-3 text-[11px] font-medium font-mono">
                          #{t}
                        </span>
                      ))}
                    </div>
                  );
                }
                return (
                  <div key={key} className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] text-text-4 font-mono uppercase font-bold shrink-0">{key}:</span>
                    <span className="text-text font-mono truncate text-[11px]">
                      {typeof val === "boolean" ? (val ? "true" : "false") : String(val)}
                    </span>
                  </div>
                );
              })}
            </div>

            {showRawFrontmatter && (
              <pre className="p-2.5 bg-bg border border-border rounded-xl text-[11px] font-mono text-text-3 overflow-x-auto custom-scrollbar">
                <code>{frontmatterData.rawFrontmatter}</code>
              </pre>
            )}
          </div>
        )}

        <div 
          key={`md-preview-${propTheme || 'auto'}`}
          ref={containerRef}
          dangerouslySetInnerHTML={{ __html: parseStatus === 'error' ? '' : html }}
        />
        {(parseStatus === 'initializing' || (parseStatus === 'parsing' && !html.trim())) && (
          <div
            role="status"
            aria-live="polite"
            className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12"
          >
            <div className="w-16 h-16 bg-surface rounded-4xl flex items-center justify-center border border-border">
              <Loader2 className="w-7 h-7 text-blue animate-spin" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h4 className="font-black text-xs uppercase tracking-widest text-text-2">
                {parseStatus === 'initializing' ? 'Initializing preview' : 'Parsing markdown'}
              </h4>
              <p className="text-xs font-bold text-text-4 uppercase max-w-56">
                Rendering document structure and diagrams...
              </p>
            </div>
          </div>
        )}
        {parseStatus === 'error' && (
          <div
            role="alert"
            className="h-full flex flex-col items-center justify-center text-center space-y-3 py-12 px-4"
          >
            <div className="w-14 h-14 bg-error/10 border border-error/30 rounded-3xl flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-error" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md">
              <h4 className="font-black text-xs uppercase tracking-widest text-error">
                Markdown parse error
              </h4>
              <p className="text-xs text-text-3 leading-relaxed">
                {parseError || 'Unable to render this Markdown document.'}
              </p>
            </div>
          </div>
        )}
        {parseStatus === 'empty' && !html.trim() && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
            <div className="w-16 h-16 bg-surface rounded-4xl flex items-center justify-center">
              <Loader2 className="w-8 h-8 text-text-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h4 className="font-black text-xs uppercase tracking-widest">Nothing to preview</h4>
              <p className="text-xs font-bold text-text-4 uppercase max-w-52">
                Start typing markdown in the editor to see it rendered here.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
    }
);

MarkdownPreview.displayName = "MarkdownPreview";
