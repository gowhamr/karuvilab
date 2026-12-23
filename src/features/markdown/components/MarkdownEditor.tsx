"use client";

import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { 
  FileText, Upload, Code2, Download, Search, 
  RefreshCw, X,
  FileCode, FileEdit, Type, Eye, Columns,
  Settings2, Copy, AlignLeft, Hash,
  Sparkles, Sun, Moon, Monitor, SpellCheck, Loader2,
  ListTree, Clock, History, Save
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { cn } from "@/src/lib/utils";
import { useFullscreenContext } from "@/src/contexts/FullscreenContext";
import { useFocusModeIntegration } from '@/src/contexts/FocusModeControlsContext';
import { useProgress } from "@/src/contexts/ProgressContext";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { DropZone } from "@/components/ui/DropZone";
import { useToast } from "@/components/ui/Toast";
import { ClipboardFallbackModal } from "@/components/ui/ClipboardFallbackModal";
import { blobManager } from "@/src/lib/blob-manager";
import { copyToClipboard } from "@/src/lib/clipboard";
import { logger } from "@/src/lib/logger";

import { MarkdownService, MarkdownParseStatus } from "../MarkdownService";
import { documentRevision } from "../DocumentRevision";
import { workerManager } from "@/src/workers/manager";
import { useGrammarStore } from "@/src/features/grammar-checker/store";
import { tokenizeMarkdownForSpellCheck } from "../utils/markdown-spell-tokenizer";
import { applySpellMarkers, clearSpellMarkers, SpellMarker, SpellError } from "../utils/markdown-spell-markers";
import { extractTableOfContents, TocHeading } from "../utils/toc-extractor";
import { extractImagesFromDataTransfer, isImageFile, optimizeImageToDataUrl } from "../utils/image-paste-handler";
import {
  buildExportHtmlDocument,
  resolveMermaidPlaceholdersInHtml,
  sanitizeExportBaseName,
} from "../utils/markdown-html-export";
import Editor, { type Monaco } from "@monaco-editor/react";
import type { editor as MonacoEditorNS } from "monaco-editor";
import { defineMonacoThemes } from "@/src/core/monaco/MonacoTheme";
import { StatBar } from "./StatBar";
import { Toolbar } from "./Toolbar";
import { FindBar } from "./FindBar";
import { MarkdownPreview } from "./MarkdownPreview";
import { MarkdownVisualEditor } from "./MarkdownVisualEditor";
import { DocumentOutline } from "./DocumentOutline";
import { DiagramTemplateGallery } from "./DiagramTemplateGallery";
import { SAMPLE_MARKDOWN } from "../constants";
import { MermaidExportBarrier } from "../mermaid/export-barrier";
import { waitForDocumentReady } from "../mermaid/utils/export-barrier";

type EditorTab = "split" | "write" | "visual" | "preview";
type EditorMode = "editor" | "upload";

type YieldingScheduler = {
  yield?: () => Promise<void>;
};

async function yieldToMain(): Promise<void> {
  if (typeof window !== "undefined") {
    const win = window as unknown as { scheduler?: YieldingScheduler };
    if (typeof win.scheduler?.yield === "function") {
      await win.scheduler.yield();
      return;
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 30));
}

export function MarkdownEditor() {
  const { toast } = useToast();
  const { startProcessing, setStage, setProgress, finishProcessing } = useProgress();
  const [exportingFormat, setExportingFormat] = useState<"html" | "pdf" | "word" | null>(null);
  const [mode, setMode] = useState<EditorMode>("editor");
  const [activeTab, setActiveTab] = useState<EditorTab>("write");
  const [md, setMd] = useState(SAMPLE_MARKDOWN);
  const [uploadMd, setUploadMd] = useState("");
  const [fileName, setFileName] = useState("");
  const [clipboardFallback, setClipboardFallback] = useState<{ title: string; text: string } | null>(null);
  const [fontSize, setFontSize] = useState(14);
  const [wordWrap, setWordWrap] = useState(true);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [scrollSync, setScrollSync] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showFind, setShowFind] = useState(false);
  const [showDiagramGallery, setShowDiagramGallery] = useState(false);
  const [findState, setFindState] = useState({ matches: [] as number[], index: 0, query: "" });
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [editorThemeMode, setEditorThemeMode] = useState<"auto" | "dark" | "light">("auto");
  const [systemIsDark, setSystemIsDark] = useState(true);

  // Word Count Goal State
  const [wordGoal, setWordGoal] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("kv-md-word-goal");
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (!isNaN(parsed) && parsed > 0) return parsed;
        }
      } catch {}
    }
    return 500;
  });

  const handleGoalChange = useCallback((newGoal: number) => {
    setWordGoal(newGoal);
    try {
      localStorage.setItem("kv-md-word-goal", String(newGoal));
    } catch {}
  }, []);

  // Spell Check State
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(false);
  const [spellMarkers, setSpellMarkers] = useState<SpellMarker[]>([]);
  const [hoveredSpellMarker, setHoveredSpellMarker] = useState<SpellMarker | null>(null);
  const [hoverPos, setHoverPos] = useState({ top: 0, left: 0 });
  const spellAbortRef = useRef<AbortController | null>(null);
  const ignoredWords = useGrammarStore((s) => s.ignoredWords);
  const addIgnoredWord = useGrammarStore((s) => s.addIgnoredWord);

  // Monitor DOM/system dark theme changes
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const checkTheme = () => {
      const dataTheme = document.documentElement.getAttribute('data-theme');
      const isDark =
        dataTheme === 'dark' ||
        (dataTheme !== 'light' && (
          document.documentElement.classList.contains('dark') ||
          (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
        ));
      setSystemIsDark(!!isDark);
    };
    checkTheme();
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => observer.disconnect();
  }, []);

  const activeEditorTheme = useMemo(() => {
    if (editorThemeMode === "light") return "karuvi-light";
    if (editorThemeMode === "dark") return "karuvi-dark";
    return systemIsDark ? "karuvi-dark" : "karuvi-light";
  }, [editorThemeMode, systemIsDark]);

  const { isFullscreen, activeToolId } = useFullscreenContext();
  const isThisToolFullscreen = isFullscreen && activeToolId === "markdown";

  const editorRef = useRef<MonacoEditorNS.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const uploadPreviewRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef<"textarea" | "preview" | null>(null);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorCleanupRef = useRef<(() => void) | null>(null);
  const parseSeqRef = useRef(0);
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  // Clean up scroll timer and Monaco listeners on unmount
  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = null;
      }
      if (editorCleanupRef.current) {
        editorCleanupRef.current();
        editorCleanupRef.current = null;
      }
    };
  }, []);

  // Re-layout Monaco editor when fullscreen state, active tab, or mode changes
  useEffect(() => {
    const triggerLayout = () => {
      if (editorRef.current) {
        editorRef.current.layout();
      }
    };
    triggerLayout();
    const rafId = requestAnimationFrame(triggerLayout);
    const timerId = setTimeout(triggerLayout, 200);

    const handleFullscreenEvent = () => {
      setTimeout(triggerLayout, 100);
      setTimeout(triggerLayout, 300);
    };

    window.addEventListener('resize', triggerLayout);
    window.addEventListener('kv-fullscreen-enter', handleFullscreenEvent);
    window.addEventListener('kv-fullscreen-exit', handleFullscreenEvent);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('resize', triggerLayout);
      window.removeEventListener('kv-fullscreen-enter', handleFullscreenEvent);
      window.removeEventListener('kv-fullscreen-exit', handleFullscreenEvent);
    };
  }, [isThisToolFullscreen, activeTab, mode]);

  const activeMd = mode === "editor" ? md : uploadMd;
  const [html, setHtml] = useState("");
  const [parseStatus, setParseStatus] = useState<MarkdownParseStatus>("initializing");
  const [parseError, setParseError] = useState<string | null>(null);
  
  useEffect(() => {
    documentRevision.bump();
    const seq = ++parseSeqRef.current;
    const abortController = new AbortController();

    if (!activeMd.trim()) {
      setHtml("");
      setParseError(null);
      setParseStatus("empty");
      return () => {
        abortController.abort();
      };
    }

    setParseError(null);
    setParseStatus((prev) => (prev === "initializing" ? "initializing" : "parsing"));
    const debounceMs = activeMd.length > 50000 ? 150 : 0;
    
    const timer = setTimeout(async () => {
      try {
        const res = await MarkdownService.parseDocument(activeMd, abortController.signal);
        if (abortController.signal.aborted || parseSeqRef.current !== seq) return;
        if (res.status === "error") {
          setHtml("");
          setParseError(res.error || "Unknown parse error");
          setParseStatus("error");
        } else if (res.status === "empty") {
          setHtml("");
          setParseError(null);
          setParseStatus("empty");
        } else {
          setHtml(res.html);
          setParseError(null);
          setParseStatus("ready");
        }
      } catch (err) {
        if (abortController.signal.aborted || parseSeqRef.current !== seq) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setHtml("");
        setParseError(err instanceof Error ? err.message : "Failed to parse Markdown");
        setParseStatus("error");
      }
    }, debounceMs);

    return () => { 
      clearTimeout(timer);
      abortController.abort();
    };
  }, [activeMd]);

  // Spell check logic
  useEffect(() => {
    if (!spellCheckEnabled || !editorRef.current || mode !== "editor") {
      clearSpellMarkers(monacoRef.current, editorRef.current);
      setSpellMarkers([]);
      setHoveredSpellMarker(null);
      return;
    }

    if (activeMd.length > 500000) { // Limit to 500KB
      clearSpellMarkers(monacoRef.current, editorRef.current);
      return;
    }

    if (spellAbortRef.current) {
      spellAbortRef.current.abort();
    }
    const abortController = new AbortController();
    spellAbortRef.current = abortController;

    const rev = documentRevision.capture();
    
    const timer = setTimeout(async () => {
      try {
        const tokenized = tokenizeMarkdownForSpellCheck(activeMd);
        const res = await workerManager.checkGrammar(tokenized.plainText, ignoredWords, 'standard', undefined, abortController.signal);
        
        if (!documentRevision.isCurrent(rev)) return;
        if (abortController.signal.aborted) return;
        
        const spellingErrors = (res.errors as SpellError[]).filter((e) => e.type === 'spelling');
        const markers = applySpellMarkers(monacoRef.current, editorRef.current, spellingErrors, tokenized);
        setSpellMarkers(markers);
      } catch (err: unknown) {
        if (!(err instanceof Error && err.name === 'AbortError')) {
          logger.error("Spell check error:", { error: String(err) });
        }
      }
    }, 500);

    return () => {
      clearTimeout(timer);
      abortController.abort();
      if (spellAbortRef.current === abortController) {
        spellAbortRef.current = null;
      }
    };
  }, [activeMd, spellCheckEnabled, ignoredWords, mode]);

  const spellMarkersRef = useRef<SpellMarker[]>([]);
  useEffect(() => { spellMarkersRef.current = spellMarkers; }, [spellMarkers]);

  const handleApplySpellFix = useCallback((marker: SpellMarker, replacement: string) => {
    if (!editorRef.current || !monacoRef.current) return;
    const model = editorRef.current.getModel();
    if (!model) return;
    const monaco = monacoRef.current;

    editorRef.current.executeEdits("spell-check", [{
      range: new monaco.Range(marker.startLineNumber, marker.startColumn, marker.endLineNumber, marker.endColumn),
      text: replacement,
      forceMoveMarkers: true,
    }]);
    setHoveredSpellMarker(null);
  }, []);

  const handleIgnoreWord = useCallback((marker: SpellMarker) => {
    const word = activeMd.substring(marker.rawOffset, marker.rawOffset + marker.rawLength);
    addIgnoredWord(word.toLowerCase());
    setHoveredSpellMarker(null);
    setSpellMarkers(prev => prev.filter(m => m.errorId !== marker.errorId));
  }, [activeMd, addIgnoredWord]);

  // Document Outline State
  const [showOutline, setShowOutline] = useState(false);
  const headings = useMemo(() => extractTableOfContents(activeMd), [activeMd]);

  // Auto-Save & Draft Recovery State
  const [recoverableDraft, setRecoverableDraft] = useState<{ text: string; timestamp: number; wordCount: number } | null>(null);
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<number | null>(null);
  const [snapshots, setSnapshots] = useState<{ id: string; timestamp: number; wordCount: number; text: string }[]>([]);

  // Check for saved draft & snapshots on initial mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedDraft = localStorage.getItem("kv-markdown-draft");
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed && typeof parsed.text === "string" && parsed.text.trim().length > 0 && parsed.text !== SAMPLE_MARKDOWN) {
          setRecoverableDraft(parsed);
        }
      }
      const savedSnapshots = localStorage.getItem("kv-markdown-snapshots");
      if (savedSnapshots) {
        const parsedSnapshots = JSON.parse(savedSnapshots);
        if (Array.isArray(parsedSnapshots)) setSnapshots(parsedSnapshots);
      }
    } catch {}
  }, []);

  // Debounced auto-save of current document
  useEffect(() => {
    if (mode !== "editor" || typeof window === "undefined") return;
    if (!md.trim() || md === SAMPLE_MARKDOWN) return;

    const timer = setTimeout(() => {
      try {
        const draftData = {
          text: md,
          timestamp: Date.now(),
          wordCount: MarkdownService.getStats(md).words,
        };
        localStorage.setItem("kv-markdown-draft", JSON.stringify(draftData));
        setLastSavedTimestamp(Date.now());
      } catch {}
    }, 1200);

    return () => clearTimeout(timer);
  }, [md, mode]);

  const handleRestoreDraft = useCallback(() => {
    if (recoverableDraft) {
      setMd(recoverableDraft.text);
      setRecoverableDraft(null);
      toast(`Restored draft from ${new Date(recoverableDraft.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    }
  }, [recoverableDraft, toast]);

  const handleDiscardDraft = useCallback(() => {
    try {
      localStorage.removeItem("kv-markdown-draft");
    } catch {}
    setRecoverableDraft(null);
    toast("Draft discarded");
  }, [toast]);

  const handleCreateSnapshot = useCallback(() => {
    if (!activeMd.trim()) {
      toast("Cannot snapshot empty document", "error");
      return;
    }
    const snapWordCount = MarkdownService.getStats(activeMd).words;
    const newSnapshot = {
      id: `snap-${Date.now()}`,
      timestamp: Date.now(),
      wordCount: snapWordCount,
      text: activeMd,
    };
    const updated = [newSnapshot, ...snapshots.slice(0, 9)];
    setSnapshots(updated);
    try {
      localStorage.setItem("kv-markdown-snapshots", JSON.stringify(updated));
    } catch {}
    toast("Version snapshot created!");
  }, [activeMd, snapshots, toast]);

  const handleRestoreSnapshot = useCallback((snap: { id: string; timestamp: number; wordCount: number; text: string }) => {
    setMd(snap.text);
    toast(`Restored snapshot from ${new Date(snap.timestamp).toLocaleTimeString()}`);
  }, [toast]);

  const handleDeleteSnapshot = useCallback((id: string) => {
    const updated = snapshots.filter(s => s.id !== id);
    setSnapshots(updated);
    try {
      localStorage.setItem("kv-markdown-snapshots", JSON.stringify(updated));
    } catch {}
    toast("Snapshot deleted");
  }, [snapshots, toast]);

  const handleSelectHeading = useCallback((heading: TocHeading) => {
    if (editorRef.current) {
      editorRef.current.revealLineInCenter(heading.lineNumber);
      editorRef.current.setPosition({ lineNumber: heading.lineNumber, column: 1 });
      editorRef.current.focus();
    }
    if (previewRef.current) {
      const headingElements = Array.from(previewRef.current.querySelectorAll("h1, h2, h3, h4, h5, h6"));
      const match = headingElements.find(el => {
        const text = el.textContent?.trim() || "";
        return text === heading.text || el.id === heading.slug;
      });
      if (match) {
        match.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, []);

  const stats = useMemo(() => MarkdownService.getStats(activeMd), [activeMd]);

  useFocusModeIntegration({
    wordCount: stats.words,
    charCount: stats.chars,
    lineCount: stats.lines,
    language: "markdown",
    onFontSizeChange: setFontSize,
    onWrapToggle: () => setWordWrap(v => !v)
  });

  // Insert text / snippets at cursor — editorRef holds the Monaco editor instance
  const insertAtCursor = useCallback((before: string, after = "", insert = "") => {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    if (!model) return;

    const selection = editor.getSelection();
    const selectedText = selection ? model.getValueInRange(selection) : "";
    const text = insert || (before + selectedText + after);
    const monaco = monacoRef.current;
    const fallbackRange = monaco ? new monaco.Range(1, 1, 1, 1) : { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 };

    editor.executeEdits("insertAtCursor", [{
      range: selection || fallbackRange,
      text,
      forceMoveMarkers: true,
    }]);
    editor.focus();
  }, []);

  const insertAtCursorRef = useRef(insertAtCursor);
  useEffect(() => {
    insertAtCursorRef.current = insertAtCursor;
  }, [insertAtCursor]);

  // Download Markdown file (.md)
  const handleDownloadMd = useCallback(() => {
    const content = mode === "editor" ? md : uploadMd;
    if (!content.trim()) {
      toast("Nothing to download", "error");
      return;
    }
    const baseName = sanitizeExportBaseName(fileName || "document");
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    blobManager.download(blob, `${baseName}.md`);
    toast("Downloaded markdown file (.md)");
  }, [mode, md, uploadMd, fileName, toast]);

  const handleDownloadMdRef = useRef(handleDownloadMd);
  useEffect(() => {
    handleDownloadMdRef.current = handleDownloadMd;
  }, [handleDownloadMd]);

  // Copy raw Markdown
  const handleCopyMd = useCallback(async () => {
    const content = mode === "editor" ? md : uploadMd;
    if (!content.trim()) {
      toast("Nothing to copy", "error");
      return;
    }
    const ok = await copyToClipboard(content);
    if (ok) {
      toast("Markdown copied to clipboard!");
    } else {
      setClipboardFallback({ title: "Copy Markdown Source", text: content });
    }
  }, [mode, md, uploadMd, toast]);

  // Copy rendered HTML
  const handleCopyHtml = useCallback(async () => {
    if (!html.trim()) {
      toast("Nothing to copy", "error");
      return;
    }
    const ok = await copyToClipboard(html);
    if (ok) {
      toast("Rendered HTML copied to clipboard!");
    } else {
      setClipboardFallback({ title: "Copy Rendered HTML", text: html });
    }
  }, [html, toast]);

  // Copy formatted Rich Text (HTML / WYSIWYG) to clipboard for Google Docs, Notion, Slack, Word
  const handleCopyRichText = useCallback(async () => {
    const content = mode === "editor" ? md : uploadMd;
    if (!html.trim() || !content.trim()) {
      toast("Nothing to copy", "error");
      return;
    }
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const blobHtml = new Blob([html], { type: "text/html" });
        const blobText = new Blob([content], { type: "text/plain" });
        const item = new ClipboardItem({
          "text/html": blobHtml,
          "text/plain": blobText,
        });
        await navigator.clipboard.write([item]);
        toast("Rich text copied to clipboard!");
        return;
      }
      throw new Error("ClipboardItem not supported");
    } catch {
      try {
        const container = document.createElement("div");
        container.innerHTML = html;
        container.className = "fixed -left-[9999px] top-0 opacity-0 pointer-events-none";
        document.body.appendChild(container);
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(container);
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
          document.execCommand("copy");
          selection.removeAllRanges();
          toast("Rich text copied to clipboard!");
        }
        document.body.removeChild(container);
      } catch {
        setClipboardFallback({ title: "Copy Markdown Source", text: content });
      }
    }
  }, [mode, md, uploadMd, html, toast]);

  // Monaco handles Tab / indentation natively. Registers Ctrl shortcuts & cleans up listeners on remount/unmount.
  const handleEditorMount = useCallback((editor: MonacoEditorNS.IStandaloneCodeEditor, monaco: Monaco) => {
    if (editorCleanupRef.current) {
      editorCleanupRef.current();
      editorCleanupRef.current = null;
    }

    editorRef.current = editor;
    monacoRef.current = monaco;

    const disposables: Array<{ dispose: () => void }> = [];

    // Register Ctrl+B / Ctrl+I / Ctrl+K shortcuts inside Monaco
    disposables.push(editor.addAction({
      id: "kv-bold", label: "Bold", keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB],
      run: () => insertAtCursorRef.current("**", "**"),
    }));
    disposables.push(editor.addAction({
      id: "kv-italic", label: "Italic", keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI],
      run: () => insertAtCursorRef.current("*", "*"),
    }));
    disposables.push(editor.addAction({
      id: "kv-link", label: "Link", keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK],
      run: () => insertAtCursorRef.current("[", "](url)"),
    }));
    disposables.push(editor.addAction({
      id: "kv-find", label: "Find & Replace", keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyF],
      run: () => setShowFind(prev => !prev),
    }));
    disposables.push(editor.addAction({
      id: "kv-save", label: "Download Markdown", keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
      run: () => handleDownloadMdRef.current(),
    }));

    // Paste listener for clipboard images (Ctrl+V screenshot insertion)
    const domNode = editor.getDomNode();
    let removePasteListener: (() => void) | null = null;
    if (domNode) {
      const pasteListener = async (ev: Event) => {
        const clipEv = ev as ClipboardEvent;
        if (!clipEv.clipboardData) return;
        const images = extractImagesFromDataTransfer(clipEv.clipboardData);
        if (images.length > 0 && images[0]) {
          clipEv.preventDefault();
          clipEv.stopPropagation();
          try {
            const optimized = await optimizeImageToDataUrl(images[0]);
            insertAtCursorRef.current(`\n![${optimized.fileName}](${optimized.dataUrl})\n`);
            toastRef.current(`Pasted image (${optimized.fileName})`);
          } catch {
            toastRef.current("Failed to paste image", "error");
          }
        }
      };
      domNode.addEventListener("paste", pasteListener, true);
      removePasteListener = () => domNode.removeEventListener("paste", pasteListener, true);
    }

    // Scroll sync: editor → preview
    disposables.push(editor.onDidScrollChange((e) => {
      if (!scrollSync || activeTab !== "split" || isScrollingRef.current === "preview") return;
      isScrollingRef.current = "textarea";
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => { isScrollingRef.current = null; }, 50);

      if (previewRef.current) {
        const maxScrollEditor = editor.getScrollHeight() - editor.getLayoutInfo().height;
        const maxScrollPreview = previewRef.current.scrollHeight - previewRef.current.clientHeight;
        if (maxScrollEditor > 0) {
          previewRef.current.scrollTop = (e.scrollTop / maxScrollEditor) * maxScrollPreview;
        }
      }
    }));

    disposables.push(editor.onDidChangeCursorPosition((e) => {
      const pos = e.position;
      const marker = spellMarkersRef.current.find(m => 
        pos.lineNumber >= m.startLineNumber && pos.lineNumber <= m.endLineNumber &&
        pos.column >= m.startColumn && pos.column <= m.endColumn
      );
      if (marker) {
        const coords = editor.getScrolledVisiblePosition(pos);
        if (coords) {
          setHoverPos({ top: coords.top + 25, left: coords.left });
          setHoveredSpellMarker(marker);
        }
      } else {
        setHoveredSpellMarker(null);
      }
    }));

    editorCleanupRef.current = () => {
      removePasteListener?.();
      disposables.forEach((d) => d.dispose());
    };
  }, [scrollSync, activeTab]);

  // Find & Replace logic — uses Monaco model API
  const handleFind = useCallback((query: string, focusEditor = false) => {
    if (!query || !editorRef.current) {
      setFindState({ matches: [], index: 0, query: "" });
      return;
    }
    const model = editorRef.current.getModel();
    if (!model) return;
    const text = model.getValue();
    const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const matches: number[] = [];
    let matchResult;
    while ((matchResult = re.exec(text)) !== null) matches.push(matchResult.index);
    setFindState({ matches, index: 0, query });

    if (matches.length > 0 && matches[0] !== undefined) {
      const firstMatch = matches[0];
      const pos = model.getPositionAt(firstMatch);
      const endPos = model.getPositionAt(firstMatch + query.length);
      const monaco = monacoRef.current;
      if (monaco?.Range) {
        editorRef.current.setSelection(new monaco.Range(pos.lineNumber, pos.column, endPos.lineNumber, endPos.column));
      }
      editorRef.current.revealPositionInCenter(pos);
      if (focusEditor) {
        editorRef.current.focus();
      }
    }
  }, []);

  const navigateFindMatch = useCallback((nextIndex: number) => {
    const { matches, query } = findState;
    if (matches.length === 0 || !editorRef.current) return;
    const count = matches.length;
    const boundedIndex = ((nextIndex % count) + count) % count;
    setFindState(s => ({ ...s, index: boundedIndex }));
    const matchPos = matches[boundedIndex];
    if (matchPos === undefined) return;
    const model = editorRef.current.getModel();
    if (!model) return;
    const qLen = query ? query.length : 1;
    const pos = model.getPositionAt(matchPos);
    const endPos = model.getPositionAt(matchPos + qLen);
    const monaco = monacoRef.current;
    if (monaco?.Range) {
      editorRef.current.setSelection(new monaco.Range(pos.lineNumber, pos.column, endPos.lineNumber, endPos.column));
    }
    editorRef.current.revealPositionInCenter(pos);
  }, [findState]);

  const handleReplace = useCallback((query: string, replacement: string, all: boolean) => {
    if (!query || !editorRef.current) return;
    const model = editorRef.current.getModel();
    if (!model) return;
    const text = model.getValue();
    let nextText = "";
    if (all) {
      const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      nextText = text.replace(re, replacement);
      toast(`Replaced all occurrences of "${query}"`);
    } else {
      const { matches, index } = findState;
      const start = matches[index];
      if (start === undefined) return;
      nextText = text.slice(0, start) + replacement + text.slice(start + query.length);
      toast(`Replaced 1 occurrence of "${query}"`);
    }
    setMd(nextText);
    handleFind(query, false);
  }, [findState, handleFind, toast]);

  // Preview → Editor reverse scroll sync (Editor → Preview is handled in handleEditorMount via onDidScrollChange)
  const handlePreviewScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    if (!scrollSync || activeTab !== "split" || isScrollingRef.current === "textarea") return;

    const prev = e.currentTarget;
    isScrollingRef.current = "preview";
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);

    if (editorRef.current) {
      const pct = prev.scrollTop / (prev.scrollHeight - prev.clientHeight || 1);
      const maxScrollEditor = editorRef.current.getScrollHeight() - editorRef.current.getLayoutInfo().height;
      editorRef.current.setScrollTop(pct * maxScrollEditor);
    }

    scrollTimeoutRef.current = setTimeout(() => {
      isScrollingRef.current = null;
    }, 100);
  }, [scrollSync, activeTab]);

  // File Upload via DropZone or Drag & Drop
  const handleFileUpload = useCallback((files: File[] | FileList) => {
    const fileArray = Array.from(files);
    const file = fileArray[0];
    if (!file) return;
    if (!file.name.match(/\.(md|markdown|txt)$/i)) {
      toast("Only Markdown (.md) or text (.txt) files are supported", "error");
      return;
    }
    if (file.size > 5000000) {
      toast("File size exceeds 5MB limit", "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setUploadMd(content);
      setFileName(file.name);
      setMode("upload");
      toast(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  }, [toast]);

  // Direct editor drag & drop (Markdown files and Images)
  const handleEditorDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;

    // 1. If dropped file is an image, convert to optimized data URL and insert
    if (isImageFile(file)) {
      try {
        const optimized = await optimizeImageToDataUrl(file);
        insertAtCursor(`\n![${optimized.fileName}](${optimized.dataUrl})\n`);
        toast(`Inserted image (${optimized.fileName})`);
        return;
      } catch {
        toast("Failed to insert image", "error");
        return;
      }
    }

    // 2. If dropped file is a text/markdown document
    if (file.size > 5000000) {
      toast("File size exceeds 5MB limit", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = (ev.target?.result as string) || "";
      setMd(text);
      setFileName(file.name);
      toast(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  }, [insertAtCursor, toast]);

  // Export Logic (HTML, PDF, Word)
  const handleExport = async (format: "html" | "pdf" | "word") => {
    const content = mode === "editor" ? md : uploadMd;
    if (!content.trim()) {
      toast("Nothing to export", "error");
      return;
    }

    setExportingFormat(format);
    try {
      const capturedRev = documentRevision.capture();
      const baseName = sanitizeExportBaseName(fileName || "document");

      // Ensure latest parsed HTML is ready if user triggered export while parse debounce is pending
      let currentHtml = html;
      if (!currentHtml.trim() || parseStatus === "parsing" || parseStatus === "initializing") {
        const fresh = await MarkdownService.parseDocument(content);
        if (fresh.status === "error") {
          toast(fresh.error || "Cannot export document with parse errors.", "error");
          return;
        }
        currentHtml = fresh.html;
      }

      if (format === "html") {
        const { mermaidManager } = await import("../mermaid/MermaidRenderManager");
        const { MermaidPreflightAnalyzer } = await import("../mermaid/MermaidPreflight");
        const exportTheme = activeEditorTheme === "karuvi-dark" ? "dark" : "light";

        const resolvedBodyHtml = await resolveMermaidPlaceholdersInHtml(
          currentHtml,
          async (source, idx) => {
            const hash = MermaidPreflightAnalyzer.computeHash(source, exportTheme);
            const block = {
              id: `mmd-html-${hash.substring(0, 8)}-${idx}`,
              source,
              hash,
              index: idx,
              lang: "mermaid",
            };
            const res = await mermaidManager.renderDiagram(block, {
              priority: "immediate",
              theme: exportTheme,
            });
            return res.svg ? { svg: res.svg } : { error: res.error || "Render failed" };
          }
        );

        if (!documentRevision.isCurrent(capturedRev)) {
          toast("Document was modified during export preparation. Please try again.", "error");
          return;
        }

        const fullHtml = buildExportHtmlDocument({
          title: fileName ? fileName.replace(/\.(md|markdown|txt)$/i, "") : "Document",
          bodyHtml: resolvedBodyHtml,
          theme: exportTheme,
        });

        const blob = new Blob([fullHtml], { type: "text/html;charset=utf-8" });
        blobManager.download(blob, `${baseName}.html`);
        toast("HTML exported!");
      } else if (format === "pdf") {
        let tempContainer: HTMLDivElement | null = null;
        let exportContainer: HTMLDivElement | null = null;

        startProcessing("heavy");
        setStage("Preparing document for PDF export...");
        setProgress(15);
        await yieldToMain();

        try {
          // Build a complete, clean export clone from canonical HTML so ALL diagrams
          // (including below-the-fold diagrams in Split/Preview) render reliably.
          tempContainer = document.createElement("div");
          tempContainer.className = "markdown-body";
          tempContainer.style.position = "fixed";
          tempContainer.style.left = "-9999px";
          tempContainer.style.top = "0";
          tempContainer.style.width = "794px";
          tempContainer.style.visibility = "visible";
          tempContainer.innerHTML = currentHtml;
          document.body.appendChild(tempContainer);

          setStage("Rendering Mermaid diagrams & typography...");
          setProgress(35);
          await yieldToMain();

          const clone = tempContainer.cloneNode(true) as HTMLElement;
          clone.querySelectorAll(".copy-code-btn, .mmd-copy, button, .flex.items-center.justify-between").forEach((el) => el.remove());

          const unrenderedPlaceholders = Array.from(clone.querySelectorAll<HTMLElement>(".mermaid-placeholder"));
          if (unrenderedPlaceholders.length > 0) {
            const { mermaidManager } = await import("../mermaid/MermaidRenderManager");
            const { MermaidPreflightAnalyzer } = await import("../mermaid/MermaidPreflight");
            const theme = activeEditorTheme === "karuvi-dark" ? "dark" : "light";

            await Promise.all(
              unrenderedPlaceholders.map(async (ph, idx) => {
                const src = decodeURIComponent(ph.getAttribute("data-src") || "");
                const hash = MermaidPreflightAnalyzer.computeHash(src, theme);
                const block = {
                  id: `mmd-pdf-${hash.substring(0, 8)}-${idx}`,
                  source: src,
                  hash,
                  index: idx,
                  lang: ph.getAttribute("data-lang") || "mermaid",
                };
                const res = await mermaidManager.renderDiagram(block, { priority: "immediate", theme });
                if (res.svg) {
                  const wrapper = document.createElement("div");
                  wrapper.className = "mermaid-container";
                  wrapper.innerHTML = res.svg;
                  ph.replaceWith(wrapper);
                }
              })
            );
          }

          const readiness = await waitForDocumentReady(clone, 8000);
          if (readiness.revisionChanged || !documentRevision.isCurrent(capturedRev)) {
            finishProcessing(false);
            toast("Document modified during export preparation. Please retry.", "error");
            return;
          }

          setStage("Rasterizing vector diagrams & structure...");
          setProgress(55);
          await yieldToMain();

          await MermaidExportBarrier.adaptForPdf(clone, 2);
          await yieldToMain();

          const allElements = [clone, ...Array.from(clone.querySelectorAll("*"))];
          for (const el of allElements) {
            const cls = el.getAttribute("class");
            if (cls) {
              const cleaned = cls
                .replace(/\b(bg|text|border|shadow|ring|backdrop|from|to|via)-[^\s]+/g, "")
                .trim();
              el.setAttribute("class", cleaned);
            }
          }

          exportContainer = document.createElement("div");
          exportContainer.setAttribute("data-kv-pdf-root", "true");
          exportContainer.className = "markdown-body z-behind";
          exportContainer.style.position = "fixed";
          exportContainer.style.left = "-9999px";
          exportContainer.style.top = "0";
          exportContainer.style.width = "794px";
          exportContainer.style.padding = "20px";
          exportContainer.style.backgroundColor = "#ffffff";
          exportContainer.style.color = "#24292e";
          exportContainer.style.fontFamily = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
          exportContainer.style.visibility = "visible";

          const style = document.createElement("style");
          style.textContent = `
            * { box-sizing: border-box !important; color: #24292e !important; border-color: #d0d7de !important; }
            .markdown-body { font-size: 14px !important; line-height: 1.6 !important; background: #ffffff !important; padding: 0 !important; }
            .markdown-body h1 { font-size: 2em !important; margin-bottom: 16px !important; font-weight: 600 !important; border-bottom: 1px solid #eaecef !important; padding-bottom: 0.3em !important; }
            .markdown-body h2 { font-size: 1.5em !important; margin-top: 24px !important; margin-bottom: 16px !important; font-weight: 600 !important; border-bottom: 1px solid #eaecef !important; padding-bottom: 0.3em !important; }
            .markdown-body h3 { font-size: 1.25em !important; margin-top: 24px !important; margin-bottom: 16px !important; font-weight: 600 !important; }
            .markdown-body p { margin-top: 0 !important; margin-bottom: 16px !important; }
            .markdown-body pre { background-color: #f6f8fa !important; border: 1px solid #d0d7de !important; border-radius: 6px !important; padding: 16px !important; margin-bottom: 16px !important; white-space: pre-wrap !important; word-break: break-all !important; }
            .markdown-body code { font-family: "SFMono-Regular", Consolas, Menlo, monospace !important; background-color: #f1f3f5 !important; border-radius: 3px !important; padding: 0.2em 0.4em !important; font-size: 85% !important; }
            .markdown-body pre code { background-color: transparent !important; padding: 0 !important; font-size: 100% !important; }
            .markdown-body blockquote { border-left: 0.25em solid #dfe2e5 !important; color: #6a737d !important; padding: 0 1em !important; margin: 0 0 16px 0 !important; }
            .markdown-body table { border-collapse: collapse !important; width: 100% !important; margin-bottom: 16px !important; table-layout: fixed !important; word-break: break-word !important; }
            .markdown-body th, .markdown-body td { border: 1px solid #dfe2e5 !important; padding: 6px 13px !important; text-align: left !important; }
            .markdown-body th { background-color: #f6f8fa !important; font-weight: 600 !important; }
            .markdown-body img { max-width: 100% !important; background-color: #ffffff !important; }
            .markdown-body svg { max-width: 100% !important; height: auto !important; }
            .markdown-body ul, .markdown-body ol { padding-left: 2em !important; margin-bottom: 16px !important; }
          `;
          exportContainer.appendChild(style);
          exportContainer.appendChild(clone);
          document.body.appendChild(exportContainer);

          setStage("Generating PDF layout & pages...");
          setProgress(75);
          await yieldToMain();

          const html2pdf = (await import("html2pdf.js")).default;
          const activeExportEl = exportContainer;

          const opt = {
            margin: [10, 10, 10, 10] as [number, number, number, number],
            filename: `${baseName}.pdf`,
            image: { type: "jpeg" as const, quality: 0.95 },
            html2canvas: {
              scale: 1.5,
              useCORS: true,
              letterRendering: true,
              logging: false,
              scrollY: 0,
              windowWidth: 794,
              // Skip cloning Monaco Editor and host app chrome while preserving html2pdf's cloned overlay root
              ignoreElements: (el: Element) =>
                el.parentElement === document.body &&
                el !== activeExportEl &&
                !el.hasAttribute("data-kv-pdf-root") &&
                !el.querySelector('[data-kv-pdf-root="true"]'),
            },
            jsPDF: { unit: "mm" as const, format: "a4" as const, orientation: "portrait" as const },
            pagebreak: { mode: ["avoid-all", "css", "legacy"] }
          };

          setStage("Compiling PDF binary file...");
          setProgress(90);
          await yieldToMain();

          await html2pdf().set(opt).from(exportContainer).save();

          setProgress(100);
          finishProcessing(true);
          toast("PDF exported successfully!");
        } catch (err) {
          logger.error("Markdown PDF export failed", { error: err });
          finishProcessing(false);
          toast("PDF export failed", "error");
        } finally {
          if (exportContainer && exportContainer.parentNode) {
            exportContainer.parentNode.removeChild(exportContainer);
          }
          if (tempContainer && tempContainer.parentNode) {
            tempContainer.parentNode.removeChild(tempContainer);
          }
        }
      } else if (format === "word") {
        try {
          const { Packer } = await import("docx");
          const { convertMarkdownToDocx } = await import("../utils/markdown-docx");
          const doc = convertMarkdownToDocx(activeMd, baseName);
          const blob = await Packer.toBlob(doc);
          blobManager.download(blob, `${baseName}.docx`);
          toast("Word document exported!");
        } catch {
          toast("Word export failed", "error");
        }
      }
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className={cn(
      "w-full",
      isThisToolFullscreen 
        ? "h-full flex flex-col flex-1 min-h-0 gap-2 sm:gap-3" 
        : "space-y-3 sm:space-y-4"
    )}>
      {/* Header Controls */}
      <div className="flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between shrink-0 max-w-full min-w-0">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full xl:w-auto max-w-full min-w-0">
          {/* Main Mode Toggle */}
          <div className="flex items-center shrink-0 max-w-full min-w-0">
            <SegmentedControl
              aria-label="Workspace mode"
              options={[
                { id: "editor", label: "Editor", icon: <FileEdit className="w-4 h-4" /> },
                { id: "upload", label: "Upload", icon: <Upload className="w-4 h-4" /> },
              ]}
              activeId={mode}
              onChange={(id) => setMode(id as EditorMode)}
            />
          </div>

          {/* Quad Mode Segmented Control */}
          {mode === "editor" && (
            <div className="flex items-center shrink-0 max-w-full min-w-0 overflow-x-auto no-scrollbar">
              <SegmentedControl
                aria-label="Editor view mode"
                options={[
                  { id: "split", label: "Split", icon: <Columns className="w-4 h-4" />, className: "hidden md:flex" },
                  { id: "write", label: "Write", icon: <FileEdit className="w-4 h-4" /> },
                  { id: "visual", label: "Visual", icon: <Type className="w-4 h-4" /> },
                  { id: "preview", label: "Preview", icon: <Eye className="w-4 h-4" /> },
                ]}
                activeId={activeTab}
                onChange={(id) => setActiveTab(id as EditorTab)}
              />
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-start xl:justify-end w-full xl:w-auto gap-1.5 sm:gap-2 flex-wrap shrink-0">
          {/* Quick Theme Toggle */}
          <button
            type="button"
            onClick={() => {
              setEditorThemeMode(m => {
                const next = m === "dark" ? "light" : m === "light" ? "auto" : "dark";
                let target = next;
                if (next === "auto") {
                  try {
                    target = (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
                  } catch {
                    const attr = document.documentElement.getAttribute("data-theme");
                    target = (attr === "dark" || attr === "light") ? attr : "light";
                  }
                }
                document.documentElement.setAttribute("data-theme", target);
                document.documentElement.classList.toggle("dark", target === "dark");
                try {
                  document.cookie = `kv-theme=${encodeURIComponent(target)}; path=/; max-age=31536000; SameSite=Lax`;
                } catch {}
                return next;
              });
            }}
            className={cn(
              "min-h-11 min-w-11 flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer",
              editorThemeMode !== "auto" 
                ? "bg-blue/10 border-blue text-blue" 
                : "bg-surface border-border text-text-3 hover:border-blue hover:text-blue"
            )}
            title={`Editor Theme: ${editorThemeMode.toUpperCase()} (Click to toggle Dark/Light/Auto)`}
            aria-label="Toggle Editor Theme"
          >
            {activeEditorTheme === "karuvi-light" ? (
              <Sun className="w-4 h-4 text-warn" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          {/* Find & Replace Toggle */}
          <button
            type="button"
            onClick={() => setShowFind(!showFind)}
            className={cn(
              "min-h-11 min-w-11 flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer",
              showFind 
                ? "bg-blue text-white border-blue shadow-xs" 
                : "bg-surface border-border text-text-3 hover:border-blue hover:text-blue"
            )}
            title="Find & Replace (Ctrl+F)"
            aria-label="Find and Replace"
            aria-pressed={showFind}
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Document Outline Toggle */}
          <button
            type="button"
            onClick={() => setShowOutline(!showOutline)}
            className={cn(
              "min-h-11 min-w-11 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border transition-all cursor-pointer text-tiny font-bold uppercase tracking-widest-sm",
              showOutline 
                ? "bg-blue text-white border-blue shadow-xs" 
                : "bg-surface border-border text-text-3 hover:border-blue hover:text-blue"
            )}
            title="Toggle Document Outline / Table of Contents"
            aria-label="Document Outline"
            aria-expanded={showOutline}
          >
            <ListTree className="w-4 h-4" />
            <span className="hidden md:inline">Outline</span>
            {headings.length > 0 && (
              <span className={cn(
                "px-1 py-0.2 rounded-full text-[9px] font-mono font-bold",
                showOutline ? "bg-white/20 text-white" : "bg-blue/10 text-blue"
              )}>
                {headings.length}
              </span>
            )}
          </button>

          {/* Editor Settings Toggle */}
          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className={cn(
              "min-h-11 min-w-11 flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer",
              showSettings 
                ? "bg-blue text-white border-blue shadow-xs" 
                : "bg-surface border-border text-text-3 hover:border-blue hover:text-blue"
            )}
            title="Editor Settings & Config"
            aria-label="Editor Settings"
            aria-expanded={showSettings}
          >
            <Settings2 className="w-4 h-4" />
          </button>
          
          <div className="w-px h-6 bg-border mx-0.5 hidden sm:block" />

          {/* Quick Copy & Download Actions */}
          <button
            type="button"
            onClick={handleCopyMd}
            className="min-h-11 min-w-11 flex items-center justify-center gap-1.5 px-3 py-2 bg-surface border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:border-blue hover:text-blue hover:bg-blue/5 transition-all cursor-pointer"
            title="Copy Markdown Source"
            aria-label="Copy Markdown"
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Copy MD</span>
          </button>

          <button
            type="button"
            onClick={handleCopyRichText}
            className="min-h-11 min-w-11 flex items-center justify-center gap-1.5 px-3 py-2 bg-surface border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:border-blue hover:text-blue hover:bg-blue/5 transition-all cursor-pointer"
            title="Copy Formatted Rich Text (for Google Docs, Notion, Slack, Word)"
            aria-label="Copy Rich Text"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Rich Text</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadMd}
            className="min-h-11 min-w-11 flex items-center justify-center gap-1.5 px-3 py-2 bg-surface border border-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:border-blue hover:text-blue hover:bg-blue/5 transition-all cursor-pointer"
            title="Download .md file (Ctrl+S)"
            aria-label="Download Markdown File"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>

          {/* Export Menu */}
          <div role="group" aria-label="Export formats" className="flex bg-surface border border-border rounded-xl overflow-hidden shadow-xs shrink-0">
            <button
              type="button"
              onClick={() => handleExport("html")}
              disabled={exportingFormat !== null}
              className="min-h-11 flex items-center gap-1 px-2.5 sm:px-3 py-2 text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:bg-blue/10 hover:text-blue transition-all border-r border-border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export HTML"
              aria-label="Export HTML"
            >
              {exportingFormat === "html" ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue" /> : <Code2 className="w-3.5 h-3.5" />} HTML
            </button>
            <button
              type="button"
              onClick={() => handleExport("pdf")}
              disabled={exportingFormat !== null}
              className="min-h-11 flex items-center gap-1 px-2.5 sm:px-3 py-2 text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:bg-blue/10 hover:text-blue transition-all border-r border-border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export PDF"
              aria-label="Export PDF"
            >
              {exportingFormat === "pdf" ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue" /> : <FileText className="w-3.5 h-3.5" />} PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport("word")}
              disabled={exportingFormat !== null}
              className="min-h-11 flex items-center gap-1 px-2.5 sm:px-3 py-2 text-tiny font-bold uppercase tracking-widest-sm text-text-3 hover:bg-blue/10 hover:text-blue transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Export Word Document (.docx)"
              aria-label="Export Word Document"
            >
              {exportingFormat === "word" ? <Loader2 className="w-3.5 h-3.5 animate-spin text-blue" /> : <FileCode className="w-3.5 h-3.5" />} Word
            </button>
          </div>
        </div>
      </div>

      {/* Screen-reader live region for parse/export status */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {exportingFormat ? `Exporting ${exportingFormat.toUpperCase()} document...` : parseStatus === "error" ? `Parse error: ${parseError || "unknown"}` : ""}
      </div>

      {/* Collapsible Editor Settings Panel */}
      <AnimatePresence>
        {showSettings && mode === "editor" && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden shrink-0"
          >
            <div className="flex flex-wrap items-center gap-3 p-3 bg-surface border border-border rounded-2xl text-xs font-bold">
              {/* Editor Theme Option */}
              <div className="flex items-center gap-2">
                <span className="text-text-4 uppercase tracking-widest-sm text-tiny">Theme</span>
                <div className="flex items-center bg-bg rounded-xl border border-border overflow-hidden p-0.5">
                  <button
                    onClick={() => setEditorThemeMode("dark")}
                    className={cn(
                      "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                      editorThemeMode === "dark" ? "bg-surface text-blue shadow-xs" : "text-text-3 hover:text-text"
                    )}
                    title="Dark Theme"
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Dark</span>
                  </button>
                  <button
                    onClick={() => setEditorThemeMode("light")}
                    className={cn(
                      "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                      editorThemeMode === "light" ? "bg-surface text-blue shadow-xs" : "text-text-3 hover:text-text"
                    )}
                    title="Light Theme"
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>Light</span>
                  </button>
                  <button
                    onClick={() => setEditorThemeMode("auto")}
                    className={cn(
                      "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                      editorThemeMode === "auto" ? "bg-surface text-blue shadow-xs" : "text-text-3 hover:text-text"
                    )}
                    title="Auto (System Theme)"
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Auto</span>
                  </button>
                </div>
              </div>

              {/* Font Size Stepper */}
              <div className="flex items-center gap-2">
                <span className="text-text-4 uppercase tracking-widest-sm text-tiny">Font Size</span>
                <div className="flex items-center bg-bg rounded-xl border border-border overflow-hidden">
                  <button
                    onClick={() => setFontSize(v => Math.max(10, v - 2))}
                    disabled={fontSize <= 10}
                    className="px-2.5 py-1 text-text-3 hover:text-blue hover:bg-surface disabled:opacity-30 transition-all font-mono cursor-pointer"
                    aria-label="Decrease Font Size"
                  >
                    A-
                  </button>
                  <span className="px-2 text-text font-mono border-x border-border min-w-8 text-center">
                    {fontSize}px
                  </span>
                  <button
                    onClick={() => setFontSize(v => Math.min(24, v + 2))}
                    disabled={fontSize >= 24}
                    className="px-2.5 py-1 text-text-3 hover:text-blue hover:bg-surface disabled:opacity-30 transition-all font-mono cursor-pointer"
                    aria-label="Increase Font Size"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Word Wrap Toggle */}
              <button
                onClick={() => setWordWrap(!wordWrap)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all text-xs font-bold cursor-pointer",
                  wordWrap 
                    ? "bg-blue/10 border-blue text-blue" 
                    : "bg-bg border-border text-text-3 hover:border-blue/40"
                )}
                aria-pressed={wordWrap}
              >
                <AlignLeft className="w-3.5 h-3.5" />
                <span>Word Wrap: {wordWrap ? "ON" : "OFF"}</span>
              </button>

              {/* Line Numbers Toggle */}
              <button
                onClick={() => setShowLineNumbers(!showLineNumbers)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all text-xs font-bold cursor-pointer",
                  showLineNumbers 
                    ? "bg-blue/10 border-blue text-blue" 
                    : "bg-bg border-border text-text-3 hover:border-blue/40"
                )}
                aria-pressed={showLineNumbers}
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Line Numbers: {showLineNumbers ? "ON" : "OFF"}</span>
              </button>

              {/* Spell Check Toggle */}
              <button
                onClick={() => setSpellCheckEnabled(!spellCheckEnabled)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all text-xs font-bold cursor-pointer",
                  spellCheckEnabled 
                    ? "bg-blue/10 border-blue text-blue" 
                    : "bg-bg border-border text-text-3 hover:border-blue/40"
                )}
                aria-pressed={spellCheckEnabled}
              >
                <SpellCheck className="w-3.5 h-3.5" />
                <span>Spell Check: {spellCheckEnabled ? "ON" : "OFF"}</span>
              </button>

              {/* Scroll Sync Toggle (Split Mode) */}
              <button
                onClick={() => setScrollSync(!scrollSync)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all text-xs font-bold cursor-pointer",
                  scrollSync 
                    ? "bg-blue/10 border-blue text-blue" 
                    : "bg-bg border-border text-text-3 hover:border-blue/40"
                )}
                aria-pressed={scrollSync}
              >
                <RefreshCw className={cn("w-3.5 h-3.5", scrollSync && "animate-spin-slow")} />
                <span>Scroll Sync: {scrollSync ? "ON" : "OFF"}</span>
              </button>

              {/* Version Snapshot CTA */}
              <button
                type="button"
                onClick={handleCreateSnapshot}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg text-text-3 hover:border-blue hover:text-blue transition-all cursor-pointer"
                title="Save current document version snapshot to local storage"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Snapshot</span>
              </button>

              {/* Copy Rendered HTML */}
              <button
                onClick={handleCopyHtml}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-bg text-text-3 hover:border-blue hover:text-blue transition-all ml-auto cursor-pointer"
                title="Copy rendered HTML code"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Copy HTML</span>
              </button>

              {/* Snapshot List if any */}
              {snapshots.length > 0 && (
                <div className="w-full pt-2 border-t border-border flex flex-wrap items-center gap-2">
                  <span className="text-text-4 uppercase tracking-widest-sm text-[10px] flex items-center gap-1">
                    <History className="w-3 h-3" /> Snapshots ({snapshots.length}):
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="flex items-center gap-1 px-2 py-0.5 bg-bg border border-border rounded-lg text-[11px]"
                      >
                        <span className="font-mono text-text-3">
                          {new Date(snap.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({snap.wordCount}w)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRestoreSnapshot(snap)}
                          className="text-blue hover:underline font-semibold ml-1 cursor-pointer"
                          title="Restore this version"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSnapshot(snap.id)}
                          className="text-text-4 hover:text-error ml-0.5 cursor-pointer"
                          title="Delete snapshot"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Draft Recovery Banner */}
      <AnimatePresence>
        {recoverableDraft && mode === "editor" && (
          <m.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between gap-3 px-4 py-2.5 bg-blue/10 border border-blue/20 rounded-2xl text-xs shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-blue shrink-0" />
              <span className="text-text font-medium truncate">
                Found unsaved draft from{" "}
                <span className="font-bold text-blue font-mono">
                  {new Date(recoverableDraft.timestamp).toLocaleDateString()} {new Date(recoverableDraft.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>{" "}
                ({recoverableDraft.wordCount.toLocaleString()} words)
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="min-h-11 px-3 py-1.5 bg-blue text-white rounded-xl text-xs font-bold hover:bg-blue/90 transition-all cursor-pointer shadow-xs"
              >
                Restore Draft
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="min-h-11 px-3 py-1.5 bg-surface hover:bg-hover border border-border rounded-xl text-xs font-medium text-text-4 hover:text-text transition-all cursor-pointer"
              >
                Discard
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Editor Body */}
      {mode === "editor" ? (
        <div className={cn(
          "w-full flex-1 flex flex-col min-h-0",
          isThisToolFullscreen ? "h-full" : ""
        )}>
          <div
            onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={handleEditorDrop}
            className={cn(
              "flex flex-col bg-surface border rounded-2xl sm:rounded-3xl overflow-hidden shadow-xs w-full transition-colors",
              isDraggingOver ? "border-blue ring-2 ring-blue/30 bg-blue/5" : "border-border",
              isThisToolFullscreen 
                ? "h-full flex-1 min-h-[350px]" 
                : "min-h-[380px] sm:min-h-[520px] md:min-h-[640px] h-[calc(100dvh-220px)] sm:h-[calc(100dvh-260px)]"
            )}
          >
            {/* Toolbar (Active in Write & Split tabs) */}
            {(activeTab === "write" || activeTab === "split") && (
              <div className="shrink-0">
                <Toolbar 
                  onInsert={insertAtCursor} 
                  onClear={() => setMd("")}
                  onLoadSample={() => setMd(SAMPLE_MARKDOWN)}
                  scrollSync={scrollSync}
                  onToggleScrollSync={() => setScrollSync(!scrollSync)}
                  onOpenDiagramGallery={() => setShowDiagramGallery(true)}
                />
              </div>
            )}
            
            {/* Find & Replace Bar */}
            {showFind && (activeTab === "write" || activeTab === "split") && (
              <div className="shrink-0">
                <FindBar
                  onFind={(q) => handleFind(q, false)}
                  onReplace={handleReplace}
                  onClose={() => {
                    setShowFind(false);
                    editorRef.current?.focus();
                  }}
                  matchCount={findState.matches.length}
                  currentIndex={findState.index}
                  onNext={() => navigateFindMatch(findState.index + 1)}
                  onPrev={() => navigateFindMatch(findState.index - 1)}
                />
              </div>
            )}

            {/* Split / Write / Visual / Preview Workspace */}
            <div className="flex-1 flex flex-col md:flex-row min-h-0 min-w-0 max-w-full overflow-hidden relative">
              {/* Document Outline Side Panel (Collapsible) */}
              <AnimatePresence>
                {showOutline && (
                  <m.div
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: "auto", opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden h-full shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface z-content"
                  >
                    <DocumentOutline
                      headings={headings}
                      isOpen={showOutline}
                      onClose={() => setShowOutline(false)}
                      onSelectHeading={handleSelectHeading}
                      onInsertTocText={(toc) => insertAtCursor(toc)}
                    />
                  </m.div>
                )}
              </AnimatePresence>

              {/* Left Column: Markdown Source Editor (Visible in Write and Split tabs) */}
              {(activeTab === "write" || activeTab === "split") && (
                <div className={cn(
                  "flex flex-col min-w-0 h-full overflow-hidden relative",
                  activeTab === "split" ? "flex-1 border-b md:border-b-0 md:border-r border-border" : "w-full flex-1"
                )}>
                  <div className="flex flex-1 min-h-0 overflow-hidden relative font-mono bg-bg">
                    {/* Monaco Editor */}
                    <div className="flex-1 h-full relative min-w-0 touch-pan-y select-text">
                      {/* Spell Check Hover Tooltip */}
                      {hoveredSpellMarker && (
                        <div 
                          className="absolute z-dropdown p-3 bg-surface-2 border border-border shadow-lg rounded-xl flex flex-col gap-2 min-w-[200px]"
                          style={{ top: hoverPos.top, left: hoverPos.left }}
                        >
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-sm font-medium text-text">Spelling</span>
                            <button
                              type="button"
                              aria-label="Close spelling suggestion"
                              onClick={() => setHoveredSpellMarker(null)}
                              className="min-h-11 min-w-11 flex items-center justify-center text-text-muted hover:text-text cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="text-sm text-text-muted">
                            {hoveredSpellMarker.message}
                          </div>
                          {hoveredSpellMarker.replacements && hoveredSpellMarker.replacements.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {hoveredSpellMarker.replacements.map(rep => (
                                <button 
                                  key={rep}
                                  className="px-2 py-1 text-xs bg-primary/10 text-primary hover:bg-primary/20 rounded-md transition-colors cursor-pointer"
                                  onClick={() => handleApplySpellFix(hoveredSpellMarker, rep)}
                                >
                                  {rep}
                                </button>
                              ))}
                            </div>
                          )}
                          <button 
                            className="mt-2 text-xs text-text-muted hover:text-text text-left cursor-pointer"
                            onClick={() => handleIgnoreWord(hoveredSpellMarker)}
                          >
                            Ignore word
                          </button>
                        </div>
                      )}
                      <Editor
                        language="markdown"
                        theme={activeEditorTheme}
                        path="kv://markdown/doc.md"
                        value={md}
                        beforeMount={(monaco) => defineMonacoThemes(monaco)}
                        onChange={(val) => {
                          if (val && val.length > 5000000) {
                            toast("Text exceeds 5MB limit", "error");
                            setMd(val.slice(0, 5000000));
                          } else {
                            setMd(val || "");
                          }
                        }}
                        onMount={handleEditorMount}
                        options={{
                          ariaLabel: "Markdown Source Editor",
                          automaticLayout: true,
                          wordWrap: wordWrap ? "on" : "off",
                          minimap: { enabled: false },
                          fontSize: fontSize,
                          fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, monospace",
                          lineNumbers: showLineNumbers ? "on" : "off",
                          lineNumbersMinChars: 3,
                          padding: { top: 12, bottom: 12 },
                          scrollBeyondLastLine: false,
                          renderLineHighlight: "all",
                          overviewRulerBorder: false,
                          overviewRulerLanes: 0,
                          hideCursorInOverviewRuler: true,
                          tabSize: 2,
                          contextmenu: true,
                          selectOnLineNumbers: true,
                          selectionHighlight: true,
                          roundedSelection: true,
                          dragAndDrop: true,
                          links: true,
                          multiCursorModifier: "alt",
                          scrollbar: {
                            vertical: "visible",
                            horizontal: wordWrap ? "hidden" : "visible",
                            verticalScrollbarSize: 10,
                            horizontalScrollbarSize: 10,
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Visual WYSIWYG Editor (TipTap) */}
              {activeTab === "visual" && (
                <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-bg">
                  <MarkdownVisualEditor 
                    markdown={md} 
                    onChange={setMd} 
                    fontSize={fontSize} 
                  />
                </div>
              )}

              {/* Right Column / Live Preview (Visible in Split and Preview tabs) */}
              {(activeTab === "preview" || activeTab === "split") && (
                <div className={cn(
                  "flex flex-col min-w-0 h-full overflow-hidden bg-bg/40",
                  activeTab === "split" ? "hidden md:flex flex-1" : "w-full flex flex-1"
                )}>
                  <MarkdownPreview 
                    html={html} 
                    rawMarkdown={activeMd}
                    parseStatus={parseStatus}
                    parseError={parseError}
                    ref={previewRef}
                    hideHeader={activeTab === "split"}
                    onScroll={handlePreviewScroll}
                    onCopyRaw={handleCopyMd} 
                    theme={activeEditorTheme === "karuvi-dark" ? "dark" : "light"}
                  />
                </div>
              )}
            </div>

            {/* StatBar Footer */}
            <div className="shrink-0">
              <StatBar stats={stats} rawText={activeMd} goal={wordGoal} onGoalChange={handleGoalChange} lastSaved={lastSavedTimestamp} />
            </div>
          </div>
        </div>
      ) : (
        /* Upload Mode */
        <div className={cn("space-y-6", isThisToolFullscreen ? "flex-1 flex flex-col min-h-0 h-full" : "")}>
          <DropZone
            onFilesSelected={handleFileUpload}
            accept=".md,.markdown,.txt"
            description="Drop your Markdown (.md) file here or click to browse"
          />

          {fileName && (
            <div className={cn(
              "flex flex-col bg-surface border border-border rounded-3xl overflow-hidden shadow-sm",
              isThisToolFullscreen 
                ? "flex-1 min-h-0 h-full" 
                : "h-[60vh] min-h-96 max-h-tool-viewport-lg"
            )}>
              <div className="px-6 py-4 border-b border-border bg-bg/50 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue/10 rounded-2xl flex items-center justify-center shrink-0">
                    <FileCode className="w-5 h-5 text-blue" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-tiny font-bold uppercase tracking-widest-sm truncate">{fileName}</h4>
                    <p className="text-xs font-bold text-text-4 uppercase tracking-tighter truncate">
                      {stats.words} words • {stats.chars} characters • {stats.lines} lines
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMd(uploadMd);
                      setMode("editor");
                      toast(`Opened ${fileName} in Editor`);
                    }}
                    className="min-h-11 flex items-center gap-1.5 px-3.5 py-2 bg-blue text-white rounded-xl text-xs font-bold hover:bg-blue/90 transition-all shadow-xs cursor-pointer"
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    <span>Edit in Workspace</span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      setFileName("");
                      setUploadMd("");
                      setMode("editor");
                    }}
                    aria-label="Close uploaded file preview"
                    className="min-h-11 min-w-11 flex items-center justify-center p-2 hover:bg-surface rounded-xl text-text-4 transition-all shrink-0 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              <div className="flex-1 min-h-0 overflow-hidden bg-bg/30">
                <MarkdownPreview 
                  html={html} 
                  rawMarkdown={uploadMd}
                  parseStatus={parseStatus}
                  parseError={parseError}
                  ref={uploadPreviewRef}
                  theme={activeEditorTheme === "karuvi-dark" ? "dark" : "light"}
                  onCopyRaw={async () => {
                    const ok = await copyToClipboard(uploadMd);
                    if (ok) {
                      toast("Markdown copied!");
                    } else {
                      setClipboardFallback({ title: "Copy Uploaded Markdown", text: uploadMd });
                    }
                  }} 
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Diagram Template Gallery Modal */}
      <DiagramTemplateGallery
        isOpen={showDiagramGallery}
        onClose={() => setShowDiagramGallery(false)}
        onSelectTemplate={(snippet) => {
          insertAtCursor("", "", snippet);
          toast("Inserted diagram template");
        }}
      />

      <ClipboardFallbackModal
        isOpen={clipboardFallback !== null}
        text={clipboardFallback?.text ?? ""}
        title={clipboardFallback?.title ?? "Copy Text"}
        onClose={() => setClipboardFallback(null)}
      />
    </div>
  );
}

