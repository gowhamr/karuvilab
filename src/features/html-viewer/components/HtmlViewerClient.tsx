"use client";

import React, { useState, useEffect, useRef, useCallback, useId } from "react";
import dynamic from "next/dynamic";
import { configureMonacoLoader, initMonacoEngine } from "@/src/core/monaco/MonacoLoader";
configureMonacoLoader();
const Editor = dynamic(() => import("@monaco-editor/react"), { ssr: false });
import LZString from "lz-string";
import { 
  Download, Share2, Plus, X, Laptop, Tablet, Smartphone, 
  Terminal, Trash2, Copy, Check, Upload, ChevronDown, ChevronUp, 
  Maximize2, Minimize2
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/src/lib/utils";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useToast } from "@/components/ui/Toast";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EngineLoader } from "@/components/system/EngineLoader";
import { sanitizeHtml } from "@/src/lib/security";
import { DropZone } from "@/components/ui/DropZone";
import { logger } from "@/src/lib/logger";

import { CdnOverlay } from "./CdnOverlay";
import { ConsoleDrawer } from "./ConsoleDrawer";

// ── Types & Constants ────────────────────────────────────────────────────────

type Tab = "html" | "css" | "js";
type Device = "desktop" | "tablet" | "mobile" | "mobile-xs";

interface LogEntry {
  type: "log" | "error" | "warn" | "info";
  content: string;
  id: number;
}

const DEFAULT_CODE = {
  html: `<!-- Professional HTML Online Viewer -->\n<div class="container">\n  <h1>Hello, KaruviLab!</h1>\n  <p>Start editing to see real-time changes.</p>\n  <button id="action-btn">Click Me</button>\n</div>`,
  css: `/* Add your styles here */\n.container {\n  padding: 2rem;\n  text-align: center;\n  font-family: system-ui, -apple-system, sans-serif;\n  background: #f0f4ff;\n  border-radius: 20px;\n  box-shadow: 0 10px 30px rgba(0,0,0,0.1);\n}\n\nh1 { color: #4F46E5; margin-bottom: 1rem; }\n\nbutton {\n  padding: 0.8rem 1.5rem;\n  background: #4F46E5;\n  color: white;\n  border: none;\n  border-radius: 10px;\n  cursor: pointer;\n  font-weight: bold;\n  transition: transform 0.2s;\n}\n\nbutton:hover { transform: scale(1.05); }`,
  js: `// Add your interactivity here\nconst btn = document.getElementById('action-btn');\n\nbtn.addEventListener('click', () => {\n  btn.textContent = 'Clicked!';\n  btn.style.background = '#059669';\n});`
};

const DEVICE_SIZES = {
  desktop: "100%",
  tablet: "768px",
  mobile: "375px",
  "mobile-xs": "320px"
};

// ── Main Component ───────────────────────────────────────────────────────────

export default function HtmlViewerClient() {
  const cdnInputId = useId();
  const searchParams = useSearchParams();
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();
  
  // State
  const [html, setHtml] = useState(DEFAULT_CODE.html);
  const [css, setCss] = useState(DEFAULT_CODE.css);
  const [js, setJs] = useState(DEFAULT_CODE.js);
  const [activeTab, setActiveTab] = useState<Tab>("html");
  const [device, setDevice] = useState<Device>("desktop");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [cdns, setCdns] = useState<string[]>([]);
  const [newCdn, setNewCdn] = useState("");
  const [isConsoleOpen, setIsConsoleOpen] = useState(false);
  const [isCdnOpen, setIsCdnOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const debouncedHtml = useDebounce(html, 500);
  const debouncedCss = useDebounce(css, 500);
  const debouncedJs = useDebounce(js, 500);
  const debouncedCdns = useDebounce(cdns, 500);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const logIdRef = useRef(0);

  // Initialize Monaco Engine lazily on desktop so EngineLoader's checkMonaco resolves
  useEffect(() => {
    if (typeof window === "undefined" || window.innerWidth < 768) return;
    configureMonacoLoader();
    initMonacoEngine().catch((err) => {
      if ((err as { type?: string })?.type !== "cancelation") {
        logger.error("Failed to initialize Monaco engine", { error: err });
      }
    });
  }, []);

  // Load from URL or LocalStorage
  useEffect(() => {
    const codeParam = searchParams.get("code");
    if (codeParam) {
      try {
        const decoded = JSON.parse(LZString.decompressFromEncodedURIComponent(codeParam));
        Promise.resolve().then(() => {
          setHtml(decoded.html || "");
          setCss(decoded.css || "");
          setJs(decoded.js || "");
          if (decoded.cdns) setCdns(decoded.cdns);
        });
      } catch (e) {
        logger.error("Failed to parse code from URL", { error: e });
      }
    } else {
      const saved = localStorage.getItem("karuvi-html-viewer");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          Promise.resolve().then(() => {
            setHtml(parsed.html || DEFAULT_CODE.html);
            setCss(parsed.css || DEFAULT_CODE.css);
            setJs(parsed.js || DEFAULT_CODE.js);
            if (parsed.cdns) setCdns(parsed.cdns);
          });
        } catch {}
      }
    }
  }, [searchParams]);

  // Auto-save
  useEffect(() => {
    const timeout = setTimeout(() => {
      localStorage.setItem("karuvi-html-viewer", JSON.stringify({ html, css, js, cdns }));
    }, 1000);
    return () => clearTimeout(timeout);
  }, [html, css, js, cdns]);

  // Handle Logs from Iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin && event.origin !== "null") return;
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data as { source?: unknown; type?: unknown; payload?: unknown } | null;
      if (data && typeof data === "object" && data.source === "karuvi-sandbox" && Array.isArray(data.payload)) {
        const payload = data.payload;
        const logType: LogEntry["type"] =
          data.type === "error" || data.type === "warn" || data.type === "info" ? data.type : "log";
        setLogs(prev => [...prev, { 
          type: logType, 
          content: payload.map((p: unknown) => {
            if (typeof p === 'object' && p !== null) {
              try { return JSON.stringify(p); } catch { return '[Unserializable Object]'; }
            }
            return String(p);
          }).join(" "),
          id: ++logIdRef.current 
        }].slice(-50));
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const getCompiledDoc = useCallback(() => {
    const safeCdns = cdns.filter(url => {
      try {
        const parsed = new URL(url);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    });
    const escapeAttr = (val: string) =>
      val.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const cssLinks = safeCdns.filter(url => url.endsWith(".css")).map(url => `<link rel="stylesheet" href="${escapeAttr(url)}">`).join("\n");
    const jsLinks = safeCdns.filter(url => !url.endsWith(".css")).map(url => `<script src="${escapeAttr(url)}"></script>`).join("\n");
    const sanitizedHtml = sanitizeHtml(html);
    const safeCss = css.replace(/<\/style/gi, '<\\/style');
    const safeJs = js.replace(/<\/script/gi, '<\\/script');

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          ${cssLinks}
          <style>${safeCss}</style>
          <script>
            const originalLog = console.log;
            const originalError = console.error;
            const originalWarn = console.warn;
            const originalInfo = console.info;
            const sendToParent = (type, args) => {
              window.parent.postMessage({ source: 'karuvi-sandbox', type, payload: Array.from(args) }, '${typeof window !== "undefined" ? window.location.origin : "*"}');
            };
            console.log = (...args) => { sendToParent('log', args); originalLog(...args); };
            console.error = (...args) => { sendToParent('error', args); originalError(...args); };
            console.warn = (...args) => { sendToParent('warn', args); originalWarn(...args); };
            console.info = (...args) => { sendToParent('info', args); originalInfo(...args); };
            window.onerror = (msg, url, line, col, error) => { sendToParent('error', [msg + ' (line ' + line + ')']); return false; };
          </script>
        </head>
        <body>
          ${sanitizedHtml}
          ${jsLinks}
          <script>${safeJs}</script>
        </body>
      </html>
    `;
  }, [html, css, js, cdns]);

  const updatePreview = useCallback(() => {
    if (iframeRef.current) {
      setLogs([]);
      iframeRef.current.srcdoc = getCompiledDoc();
    }
  }, [getCompiledDoc]);

  useEffect(() => {
    updatePreview();
  }, [debouncedHtml, debouncedCss, debouncedJs, debouncedCdns, updatePreview]);

  const handleShare = () => {
    const code = LZString.compressToEncodedURIComponent(JSON.stringify({ html, css, js, cdns }));
    const url = `${window.location.origin}${window.location.pathname}?code=${code}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyCode = () => {
    const code = activeTab === "html" ? html : activeTab === "css" ? css : js;
    navigator.clipboard.writeText(code);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };

  const handleClear = () => {
    if (activeTab === "html") setHtml("");
    else if (activeTab === "css") setCss("");
    else setJs("");
  };

  const handleDownload = () => {
    const blob = new Blob([getCompiledDoc()], { type: "text/html" });
    const url = createUrl(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "karuvilab-project.html";
    a.click();
    setTimeout(() => revokeUrl(url), 1000);
  };

  const addCdn = () => {
    const trimmed = newCdn.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") {
        toast("Only https:// CDN URLs are allowed in the sandbox.", "error");
        return;
      }
    } catch {
      toast("Enter a valid https:// CDN URL.", "error");
      return;
    }
    if (!cdns.includes(trimmed)) {
      setCdns([...cdns, trimmed]);
    }
    setNewCdn("");
  };

  const removeCdn = (url: string) => {
    setCdns(cdns.filter(c => c !== url));
  };

  const handleFiles = (files: FileList | File[]) => {
    const file = files instanceof FileList ? files[0] : files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast("File exceeds 5MB limit.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (file.name.endsWith(".html")) { setHtml(content); setActiveTab("html"); }
      else if (file.name.endsWith(".css")) { setCss(content); setActiveTab("css"); }
      else if (file.name.endsWith(".js")) { setJs(content); setActiveTab("js"); }
    };
    reader.readAsText(file);
  };

  const checkMonaco = useCallback(() => !!(window as any).monaco, []);

  return (
    <div className={cn(
      "relative flex flex-col lg:flex-row h-tool-viewport min-h-full border border-border dark:border-white/5 rounded-3xl overflow-hidden bg-surface dark:bg-black/20 premium-card-shadow transition-colors duration-300",
      isFullscreen && "fixed inset-0 z-modal h-screen w-screen rounded-none m-0"
    )}>
      <div className="flex-1 flex flex-col min-w-0 border-r border-border dark:border-white/5">
        <div className="h-14 flex items-center justify-between px-4 bg-bg dark:bg-white/5 border-b border-border dark:border-white/5">
          <div className="flex gap-1" role="tablist" aria-label="Code panes">
            {(["html", "css", "js"] as Tab[]).map(t => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={activeTab === t}
                onClick={() => setActiveTab(t)}
                aria-label={`Switch to ${t.toUpperCase()} editor`}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                  activeTab === t ? "bg-primary text-primary-foreground neon-glow" : "text-text-4 hover:bg-primary/5 hover:text-primary"
                )}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <DropZone onFilesSelected={handleFiles} accept=".html,.css,.js" title="Import" description="" className="p-1 border-none bg-transparent hover:bg-primary/5 rounded-lg" icon={<Upload className="w-4 h-4 text-text-4" aria-hidden="true" />} />
            <button type="button" onClick={handleCopyCode} aria-label="Copy code" className="min-h-11 min-w-11 inline-flex items-center justify-center p-2 text-text-4 hover:bg-primary/5 hover:text-primary rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus" title="Copy Code">
              {codeCopied ? <Check className="w-4 h-4 text-success" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button type="button" onClick={handleClear} aria-label="Clear code" className="min-h-11 min-w-11 inline-flex items-center justify-center p-2 text-text-4 hover:bg-primary/5 hover:text-error rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus" title="Clear Editor">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="w-px h-4 bg-border mx-1" />
            <button type="button" onClick={() => setIsCdnOpen(!isCdnOpen)} aria-label="Open libraries" aria-expanded={isCdnOpen} className={cn("min-h-11 min-w-11 inline-flex items-center justify-center p-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus", isCdnOpen ? "text-primary bg-primary/10" : "text-text-4 hover:bg-primary/5 hover:text-primary")} title="External Libraries">
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={handleShare} aria-label="Share project" className="min-h-11 min-w-11 inline-flex items-center justify-center p-2 text-text-4 hover:bg-primary/5 hover:text-primary rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus" title="Copy Share Link">
              {copied ? <Check className="w-4 h-4 text-success" aria-hidden="true" /> : <Share2 className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden relative">
          {isMobile ? (
            <textarea
              className="w-full h-full p-6 bg-mat-base text-text-2 font-mono text-sm outline-none resize-none"
              value={activeTab === "html" ? html : activeTab === "css" ? css : js}
              onChange={(e) => {
                const v = e.target.value;
                if (activeTab === "html") setHtml(v);
                else if (activeTab === "css") setCss(v);
                else setJs(v);
              }}
              placeholder={`Enter ${activeTab.toUpperCase()} code...`}
            />
          ) : (
            <EngineLoader checkInit={checkMonaco} loadingMessage="Initializing Monaco Editor..." errorMessage="Failed to load editor engine. Check your connection or retry.">
              <Editor
                theme="karuvi-dark"
                path={`kv://html/main.${activeTab}`}
                language={activeTab === "js" ? "javascript" : activeTab}
                value={activeTab === "html" ? html : activeTab === "css" ? css : js}
                onChange={(v) => {
                  if (activeTab === "html") setHtml(v || "");
                  else if (activeTab === "css") setCss(v || "");
                  else setJs(v || "");
                }}
                options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: "JetBrains Mono, monospace", padding: { top: 20 }, lineNumbers: "on", roundedSelection: true, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 2 }}
              />
            </EngineLoader>
          )}
          <CdnOverlay isOpen={isCdnOpen} onClose={() => setIsCdnOpen(false)} inputId={cdnInputId} newCdn={newCdn} setNewCdn={setNewCdn} onAddCdn={addCdn} cdns={cdns} onRemoveCdn={removeCdn} onAddPreset={(url) => !cdns.includes(url) && setCdns([...cdns, url])} />
        </div>
      </div>

      <div className="flex-1 flex flex-col min-w-0 bg-bg dark:bg-white/[0.02]">
        <div className="h-14 flex items-center justify-between px-4 bg-bg dark:bg-white/5 border-b border-border dark:border-white/5 overflow-x-auto no-scrollbar">
            <SegmentedControl activeId={device} onChange={(id) => setDevice(id as Device)} options={[{ id: "desktop", label: "Desktop", icon: <Laptop size={14} /> }, { id: "tablet", label: "Tablet", icon: <Tablet size={14} /> }, { id: "mobile", label: "Mobile", icon: <Smartphone size={14} /> }, { id: "mobile-xs", label: "Mobile XS", icon: <Smartphone size={14} /> }]} />
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleDownload} aria-label="Download project" className="flex items-center gap-2 min-h-11 px-3 py-1.5 bg-surface border border-border rounded-lg text-tiny font-bold uppercase tracking-widest-sm text-text-4 hover:border-primary/30 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button type="button" onClick={() => setIsFullscreen(!isFullscreen)} aria-label={isFullscreen ? "Exit fullscreen" : "Toggle fullscreen"} className="min-h-11 min-w-11 inline-flex items-center justify-center p-2 text-text-4 hover:text-primary rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">
              {isFullscreen ? <Minimize2 className="w-4 h-4" aria-hidden="true" /> : <Maximize2 className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden p-4 md:p-8 flex items-center justify-center relative">
            <div className="h-full bg-surface rounded-xl shadow-2xl overflow-hidden relative" style={{ width: DEVICE_SIZES[device] }}>
              <iframe ref={iframeRef} title="Sandbox Preview" className="w-full h-full border-none" sandbox="allow-scripts" />
            </div>
            <button type="button" onClick={() => setIsConsoleOpen(!isConsoleOpen)} aria-label="Toggle console" aria-expanded={isConsoleOpen} className={cn("absolute bottom-6 right-6 min-h-11 p-3 rounded-2xl shadow-xl transition-colors flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus", isConsoleOpen ? "bg-error text-white" : "bg-surface border border-border text-text-2 hover:border-primary")}>
              <Terminal className="w-4 h-4" aria-hidden="true" />
              <span className="text-tiny font-bold uppercase tracking-widest-sm tabular-nums">Console {logs.length > 0 && `(${logs.length})`}</span>
              {isConsoleOpen ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronUp className="w-3 h-3" aria-hidden="true" />}
            </button>
            <ConsoleDrawer isOpen={isConsoleOpen} logs={logs} onClear={() => setLogs([])} />
        </div>
      </div>
    </div>
  );
}
