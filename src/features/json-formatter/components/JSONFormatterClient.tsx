"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { ToolInput } from "@/components/ui/ToolInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { usePersistentState } from "@/src/lib/hooks";
import {
  Code,
  Network,
  Info,
  FileJson,
  Layers,
  Sparkles,
  ChevronRight,
  ChevronDown,
  ArrowRightLeft,
  Braces,
  Minimize2,
  FileCode,
  GitCompare,
  CheckCircle2,
  X,
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { workerManager } from "@/src/workers/manager";
import { StatusBadge } from "@/components/system/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { useAnalyticsStore } from "@/src/store/analyticsStore";
import { formatError } from "@/src/lib/formatError";
import { useFocusModeIntegration } from '@/src/contexts/FocusModeControlsContext';
import { useWorkflowIntegration } from "@/src/lib/workflow-hook";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";

import {
  flattenJson,
  unflattenJson,
  inferJsonSchema,
  structuralJsonDiff,
  type JsonDiffChange,
} from "@/src/lib/data-engine";

type Indent = 2 | 4 | "tab";
type OutputView = "raw" | "tree" | "typescript" | "yaml" | "flatten" | "schema" | "diff";

const VALID_OUTPUT_VIEWS: readonly OutputView[] = [
  "raw",
  "tree",
  "typescript",
  "yaml",
  "flatten",
  "schema",
  "diff",
];

const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const UNSAFE_UNFLATTEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

function getJsonParseError(raw: string, err: unknown): { message: string; line?: number } {
  const msg = err instanceof Error ? err.message : formatError(err);
  const lineMatch = msg.match(/position (\d+)/);
  if (lineMatch) {
    const pos = Number(lineMatch[1]);
    const line = raw.slice(0, pos).split("\n").length;
    return { message: msg, line };
  }
  return { message: msg };
}

function countUnsafeUnflattenKeys(flat: Record<string, unknown>): number {
  let skipped = 0;
  for (const path of Object.keys(flat)) {
    const segments = path
      .replace(/\[(\d+)\]/g, ".$1")
      .split(".")
      .filter(Boolean);
    if (segments.some(seg => UNSAFE_UNFLATTEN_KEYS.has(seg))) {
      skipped += 1;
    }
  }
  return skipped;
}

function formatDiffPreview(val: unknown): string {
  if (val === undefined) return "—";
  return JSON.stringify(val, null, 2);
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val !== null && typeof val === "object") {
    return Object.fromEntries(
      Object.keys(val as Record<string, unknown>)
        .sort()
        .map(k => [k, sortKeysDeep((val as Record<string, unknown>)[k])])
    );
  }
  return val;
}

function jsonToTs(val: unknown, depth = 0): string {
  const indent = "  ".repeat(depth);
  const innerIndent = "  ".repeat(depth + 1);
  if (val === null) return "null";
  if (Array.isArray(val)) {
    if (val.length === 0) return "never[]";
    const itemType = jsonToTs(val[0], depth);
    return `Array<${itemType}>`;
  }
  if (typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>);
    if (entries.length === 0) return "Record<string, never>";
    const lines = entries.map(([k, v]) => `${innerIndent}${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${jsonToTs(v, depth + 1)};`);
    return `{\n${lines.join("\n")}\n${indent}}`;
  }
  if (typeof val === "string") return "string";
  if (typeof val === "number") return "number";
  if (typeof val === "boolean") return "boolean";
  return "unknown";
}

function jsonToYaml(val: unknown, depth = 0): string {
  const indent = "  ".repeat(depth);
  if (val === null) return "null";
  if (typeof val === "boolean" || typeof val === "number") return String(val);
  if (typeof val === "string") {
    if (val.includes("\n") || val.includes(":") || val.startsWith("{") || val.startsWith("[")) {
      return `|\n${val.split("\n").map(l => `${indent}  ${l}`).join("\n")}`;
    }
    return val;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return "[]";
    return val.map(item => `\n${indent}- ${jsonToYaml(item, depth + 1)}`).join("");
  }
  if (typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>);
    if (entries.length === 0) return "{}";
    return entries.map(([k, v]) => {
      const valStr = jsonToYaml(v, depth + 1);
      const isBlock = typeof v === "object" && v !== null;
      return `\n${indent}${k}:${isBlock ? valStr : ` ${valStr}`}`;
    }).join("");
  }
  return String(val);
}

interface TreeNodeProps {
  value: unknown;
  depth?: number;
  maxAutoExpandDepth?: number;
}

const MAX_ITEMS = 100;

function TreeNode({ value, depth = 0, maxAutoExpandDepth = 10 }: TreeNodeProps) {
  const [collapsed, setCollapsed] = useState(depth >= maxAutoExpandDepth);
  const [showAll, setShowAll] = useState(false);

  if (value === null) return <span className="text-text-4">null</span>;
  if (typeof value === "boolean") return <span className="text-primary font-bold">{String(value)}</span>;
  if (typeof value === "number") return <span className="text-success font-mono">{value}</span>;
  if (typeof value === "string") return <span className="text-warning">&quot;{value}&quot;</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-text-3">[]</span>;
    const items = showAll ? value : value.slice(0, MAX_ITEMS);
    const hasMore = value.length > MAX_ITEMS && !showAll;

    return (
      <span className="font-mono">
        <button 
          type="button"
          onClick={() => setCollapsed(c => !c)} 
          aria-label={collapsed ? "Expand array" : "Collapse array"}
          aria-expanded={!collapsed}
          className="text-text-4 hover:text-primary transition-colors text-xs mr-1 inline-flex items-center justify-center w-6 h-6 rounded hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          {collapsed ? <ChevronRight size={10} aria-hidden="true" /> : <ChevronDown size={10} aria-hidden="true" />}
        </button>
        <span className="text-text-3">{"["}</span>
        {collapsed
          ? <button 
              type="button"
              className="text-text-4 hover:text-text transition-colors italic text-xs px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded" 
              onClick={() => setCollapsed(false)}
              aria-label={`Show ${value.length} items`}
            > 
              {value.length} items 
            </button>
          : (
            <div className="ml-4 border-l border-border/30 pl-4 my-1">
              {items.map((item, i) => (
                <div key={i} className="flex items-start gap-1">
                   <TreeNode value={item} depth={depth + 1} maxAutoExpandDepth={maxAutoExpandDepth} />
                   {i < value.length - 1 ? <span className="text-text-4">,</span> : null}
                </div>
              ))}
              {hasMore && (
                <button 
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="text-primary hover:underline text-tiny font-bold uppercase tracking-widest-sm mt-2 block min-h-11 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                >
                  + Show all {value.length} items
                </button>
              )}
            </div>
          )
        }
        <span className="text-text-3">{"]"}</span>
      </span>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return <span className="text-text-3">{"{}"}</span>;
    
    const items = showAll ? entries : entries.slice(0, MAX_ITEMS);
    const hasMore = entries.length > MAX_ITEMS && !showAll;

    return (
      <span className="font-mono">
        <button 
          type="button"
          onClick={() => setCollapsed(c => !c)} 
          aria-label={collapsed ? "Expand object" : "Collapse object"}
          aria-expanded={!collapsed}
          className="text-text-4 hover:text-primary transition-colors text-xs mr-1 inline-flex items-center justify-center w-6 h-6 rounded hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          {collapsed ? <ChevronRight size={10} aria-hidden="true" /> : <ChevronDown size={10} aria-hidden="true" />}
        </button>
        <span className="text-text-3">{"{"}</span>
        {collapsed
          ? <button 
              type="button"
              className="text-text-4 hover:text-text transition-colors italic text-xs px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded" 
              onClick={() => setCollapsed(false)}
              aria-label={`Show ${entries.length} keys`}
            > 
              {entries.length} keys 
            </button>
          : (
            <div className="ml-4 border-l border-border/30 pl-4 my-1">
              {items.map(([k, v], i) => (
                <div key={k} className="flex items-start gap-1">
                  <span className="text-primary font-bold flex-shrink-0">&quot;{k}&quot;</span>
                  <span className="text-text-3 flex-shrink-0">: </span>
                  <TreeNode value={v} depth={depth + 1} maxAutoExpandDepth={maxAutoExpandDepth} />
                  {i < entries.length - 1 ? <span className="text-text-4">,</span> : null}
                </div>
              ))}
              {hasMore && (
                <button 
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="text-primary hover:underline text-tiny font-bold uppercase tracking-widest-sm mt-2 block min-h-11 px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded"
                >
                  + Show all {entries.length} keys
                </button>
              )}
            </div>
          )
        }
        <span className="text-text-3">{"}"}</span>
      </span>
    );
  }

  return <span>{String(value)}</span>;
}

export default function JSONFormatterClient() {
  const recordConversion = useAnalyticsStore(s => s.recordConversion);
  const [state, setState, isLoaded] = usePersistentState("json-formatter", {
    mode: "beautify" as "beautify" | "minify",
    input: "",
    indent: 2 as Indent,
    view: "raw" as OutputView,
    sortKeys: false,
  });

  const [fontSize, setFontSize] = useState(13);
  const [wordWrap, setWordWrap] = useState(false);
  const [unflattenMode, setUnflattenMode] = useState(false);
  const [compareInput, setCompareInput] = useState("");
  const [showAllDiffs, setShowAllDiffs] = useState(false);

  const { mode, input, indent, sortKeys } = state;
  const view: OutputView = VALID_OUTPUT_VIEWS.includes(state.view) ? state.view : "raw";
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState<{ output: string; error: any; parsed: any }>({ 
    output: "", error: null, parsed: null 
  });
  const [dragState, setDragState] = useState<'idle' | 'hover' | 'over' | 'rejected'>('idle');

  const setMode = useCallback((m: "beautify" | "minify") => setState(prev => ({ ...prev, mode: m, view: "raw" })), [setState]);
  const setInput = useCallback((i: string) => setState(prev => ({ ...prev, input: i })), [setState]);
  const setIndent = useCallback((v: Indent) => setState(prev => ({ ...prev, indent: v })), [setState]);
  const setView = useCallback((v: OutputView) => setState(prev => ({ ...prev, view: v })), [setState]);
  const setSortKeys = useCallback((v: boolean) => setState(prev => ({ ...prev, sortKeys: v })), [setState]);
  const toggleUnflattenMode = useCallback(() => setUnflattenMode(prev => !prev), []);
  const clearCompareInput = useCallback(() => setCompareInput(""), []);
  const handleShowAllDiffs = useCallback(() => setShowAllDiffs(true), []);

  const { suggestedText } = useWorkflowIntegration("json-formatter");
  useEffect(() => {
    if (suggestedText) {
      Promise.resolve().then(() => {
        setInput(suggestedText);
      });
    }
  }, [suggestedText, setInput]);

  useEffect(() => {
    if (!input.trim()) {
      Promise.resolve().then(() => {
        setResult({ output: "", error: null, parsed: null });
        setIsProcessing(false);
      });
      return;
    }

    const abortController = new AbortController();

    const run = async () => {
      if (input.length > 5 * 1024 * 1024) {
        setResult({ output: "", error: { message: "Input text exceeds 5MB limit" }, parsed: null });
        setIsProcessing(false);
        return;
      }
      
      if (input.length < 500 * 1024) {
        setIsProcessing(false);
        try {
          const obj = JSON.parse(input);
          let out = "";
          if (mode === "minify") {
            out = JSON.stringify(obj);
            setResult({ output: out, error: null, parsed: obj });
            recordConversion("jsonFormatter");
          } else {
            const spaces = indent === "tab" ? "\t" : indent;
            out = JSON.stringify(obj, null, spaces);
            setResult({ output: out, error: null, parsed: obj });
            recordConversion("jsonFormatter");
          }
        } catch (e) {
            const msg = (e as Error).message;
          const lineMatch = msg.match(/position (\d+)/);
          let errorData: { message: string; line?: number } = { message: msg };
          if (lineMatch) {
            const pos = Number(lineMatch[1]);
            const line = input.slice(0, pos).split("\n").length;
            errorData = { message: msg, line };
          }
          setResult({ output: "", error: errorData, parsed: null });
        }
      } else {
        setIsProcessing(true);
        try {
          const res = (await workerManager.processJson(
            input,
            mode,
            indent,
            abortController.signal
          )) as { output: string; parsed: any; error: any };
          if (!abortController.signal.aborted) {
            if (res.error) {
              const msg = res.error.message;
              const lineMatch = msg.match(/position (\d+)/);
              if (lineMatch) {
                const pos = Number(lineMatch[1]);
                res.error.line = input.slice(0, pos).split("\n").length;
              }
            }
            setResult(res);
            if (!res.error) recordConversion("jsonFormatter");
            setIsProcessing(false);
          }
        } catch (err: any) {
          if (!abortController.signal.aborted) {
            setResult({ output: "", error: { message: formatError(err) }, parsed: null });
            setIsProcessing(false);
          }
        }
      }
    };

    run();
    return () => abortController.abort();
  }, [input, mode, indent, recordConversion]);

  // Derived: TypeScript interface and YAML outputs
  const tsOutput = useMemo(() => {
    if (result.parsed === null || result.parsed === undefined) return "";
    const sorted = sortKeys ? sortKeysDeep(result.parsed) : result.parsed;
    if (typeof sorted === "object" && !Array.isArray(sorted)) {
      return `interface Root ${jsonToTs(sorted, 0)}`;
    }
    return `type Root = ${jsonToTs(sorted, 0)};`;
  }, [result.parsed, sortKeys]);

  const yamlOutput = useMemo(() => {
    if (!result.parsed) return "";
    const sorted = sortKeys ? sortKeysDeep(result.parsed) : result.parsed;
    return jsonToYaml(sorted).trim();
  }, [result.parsed, sortKeys]);

  // The output shown to the user (raw view — also respects sortKeys)
  const displayOutput = useMemo(() => {
    if (!result.parsed || !result.output) return result.output;
    if (!sortKeys) return result.output;
    const sorted = sortKeysDeep(result.parsed);
    const spaces = indent === "tab" ? "\t" : indent;
    return mode === "minify" ? JSON.stringify(sorted) : JSON.stringify(sorted, null, spaces);
  }, [result, sortKeys, indent, mode]);

  const hasParsed = !result.error && Boolean(result.output);
  const spaces = indent === "tab" ? "\t" : indent;

  const sortedParsed = useMemo<unknown>(() => {
    if (!hasParsed) return undefined;
    return sortKeys ? sortKeysDeep(result.parsed) : result.parsed;
  }, [hasParsed, result.parsed, sortKeys]);

  const flattenResult = useMemo<{
    output: string;
    error: string | null;
    skippedUnsafeCount: number;
  }>(() => {
    if (!hasParsed) return { output: "", error: null, skippedUnsafeCount: 0 };
    if (unflattenMode) {
      if (!isPlainObject(sortedParsed)) {
        return {
          output: "",
          error: 'Unflatten requires a JSON object with flat dot or bracket keys (e.g. {"user.name": "Ada"}).',
          skippedUnsafeCount: 0,
        };
      }
      const skippedUnsafeCount = countUnsafeUnflattenKeys(sortedParsed);
      const unflattened = unflattenJson(sortedParsed);
      return {
        output: JSON.stringify(unflattened, null, spaces),
        error: null,
        skippedUnsafeCount,
      };
    }
    return {
      output: JSON.stringify(flattenJson(sortedParsed), null, spaces),
      error: null,
      skippedUnsafeCount: 0,
    };
  }, [hasParsed, sortedParsed, unflattenMode, spaces]);

  const schemaOutput = useMemo(() => {
    if (!hasParsed) return "";
    return JSON.stringify(inferJsonSchema(sortedParsed), null, spaces);
  }, [hasParsed, sortedParsed, spaces]);

  const diffState = useMemo<{
    changes: JsonDiffChange[];
    error: { message: string; line?: number } | null;
    summary: { added: number; removed: number; changed: number };
    hasComparison: boolean;
    output: string;
  }>(() => {
    const emptySummary = { added: 0, removed: 0, changed: 0 };
    if (!compareInput.trim()) {
      return { changes: [], error: null, summary: emptySummary, hasComparison: false, output: "" };
    }
    if (compareInput.length > MAX_INPUT_BYTES) {
      return {
        changes: [],
        error: { message: "Comparison JSON exceeds 5MB limit" },
        summary: emptySummary,
        hasComparison: false,
        output: "",
      };
    }
    let compareParsed: unknown;
    try {
      compareParsed = JSON.parse(compareInput);
    } catch (err: unknown) {
      return {
        changes: [],
        error: getJsonParseError(compareInput, err),
        summary: emptySummary,
        hasComparison: false,
        output: "",
      };
    }
    if (!hasParsed) {
      return { changes: [], error: null, summary: emptySummary, hasComparison: false, output: "" };
    }
    const changes = structuralJsonDiff(sortedParsed, compareParsed);
    const summary = { added: 0, removed: 0, changed: 0 };
    for (const change of changes) {
      summary[change.kind] += 1;
    }
    return {
      changes,
      error: null,
      summary,
      hasComparison: true,
      output: JSON.stringify(changes, null, spaces),
    };
  }, [compareInput, hasParsed, sortedParsed, spaces]);

  const activeOutput =
    view === "typescript"
      ? tsOutput
      : view === "yaml"
        ? yamlOutput
        : view === "flatten"
          ? flattenResult.output
          : view === "schema"
            ? schemaOutput
            : view === "diff"
              ? diffState.output
              : displayOutput;

  useFocusModeIntegration({
    charCount: displayOutput.length,
    lineCount: displayOutput ? displayOutput.split('\n').length : 0,
    language: "json",
    onFontSizeChange: setFontSize,
    onWrapToggle: () => setWordWrap(v => !v)
  });

  const { error, parsed } = result;

  if (!isLoaded) return <div className="animate-pulse h-full bg-surface/50 rounded-4xl border border-border" />;

  return (
    <div className="w-full">
      <div className="space-y-12 w-full">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start min-w-0">
        <div className="lg:col-span-2 space-y-8 min-w-0">
          <div className="bg-surface border border-border rounded-4xl p-6 sm:p-8 shadow-sm space-y-8 relative overflow-hidden">
            {isProcessing && (
              <div className="absolute top-0 left-0 w-full h-1 bg-blue/10 overflow-hidden">
                <div className="h-full bg-blue animate-progress w-full" />
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-border/50">
              <h2 className="text-sm font-black uppercase tracking-widest text-text flex items-center gap-3">
                <FileJson className="w-4 h-4 text-blue" />
                Source JSON
              </h2>
              <SegmentedControl
                aria-label="Format Mode"
                options={[
                  { id: "beautify", label: "Beautify", icon: <Sparkles className="w-3 h-3" /> },
                  { id: "minify", label: "Minify", icon: <Layers className="w-3 h-3" /> }
                ]}
                activeId={mode}
                onChange={setMode}
              />
            </div>
            <ToolInput
              label="Input Data"
              value={input}
              onChange={setInput}
              placeholder='Paste JSON here, e.g. {"name":"KaruviLab"}'
              rows={12}
              mono
              style={{ fontSize: `${fontSize}px` }}
              error={error?.message}
              description={error?.line ? `Error on line ${error.line}` : undefined}
              loading={isProcessing}
            />
          </div>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-8">
          <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-text-4 px-2">Settings</h2>
          <div className="bg-surface border border-border rounded-4xl p-6 space-y-6 shadow-sm">
            {mode === "beautify" && (
              <div className="space-y-4">
                <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-3">Indentation</p>
                <div className="flex flex-wrap gap-2">
                  {([2, 4, "tab"] as Indent[]).map(v => (
                    <button
                      key={String(v)}
                      type="button"
                      onClick={() => setIndent(v)}
                      aria-pressed={indent === v}
                      className={cn(
                        "min-h-11 min-w-11 px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                        indent === v 
                          ? "bg-blue border-blue text-white shadow-lg" 
                          : "bg-mat-hover border-border text-text-2 hover:border-blue/30"
                      )}
                    >
                      {v === "tab" ? "Tab" : `${v} Spc`}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {/* Sort Keys */}
            <div className="space-y-2">
              <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-3">Transform</p>
              <button
                type="button"
                onClick={() => setSortKeys(!sortKeys)}
                aria-pressed={sortKeys}
                className={cn(
                  "w-full min-h-11 flex items-center justify-between px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                  sortKeys ? "bg-blue/10 border-blue text-blue" : "bg-bg border-border text-text-2 hover:border-blue/30"
                )}
              >
                Sort Keys A–Z
                <span className={cn("w-8 h-4 rounded-full transition-colors relative", sortKeys ? "bg-blue" : "bg-border")}>
                  <span className={cn("absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform", sortKeys ? "left-[18px]" : "left-0.5")} />
                </span>
              </button>
            </div>
            <div className="p-4 bg-blue/5 border border-blue/10 rounded-2xl space-y-3">
              <div className="flex items-center gap-2 text-blue">
                <Info className="w-3 h-3" />
                <span className="text-tiny font-black uppercase tracking-widest text-blue-dark">Pro Tip</span>
              </div>
              <p className="text-xs text-text-3 leading-relaxed font-medium">
                Switch to <span className="text-blue font-bold">Tree View</span> in the results area to explore complex nested objects.
              </p>
            </div>
          </div>
        </aside>
      </div>

      <div className="space-y-8 transition-opacity duration-300 min-w-0" aria-live="polite">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            <h2 className="text-sm font-black uppercase tracking-widest-lg text-blue flex items-center gap-3">
              <Code className="w-4 h-4" />
              Output
            </h2>
            <StatusBadge status={isProcessing ? "processing" : error ? "error" : result.output ? "complete" : "idle"} />
            <PrivacyBadge message="Local processing" className="hidden sm:inline-flex" />
          </div>
          <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full">
            <SegmentedControl
              aria-label="Output View"
              options={[
                { id: "raw", label: "Raw", icon: <FileJson className="w-3 h-3" /> },
                { id: "tree", label: "Tree", icon: <Network className="w-3 h-3" /> },
                { id: "typescript", label: "TS", icon: <Braces className="w-3 h-3" /> },
                { id: "yaml", label: "YAML", icon: <ArrowRightLeft className="w-3 h-3" /> },
                { id: "flatten", label: "Flatten", icon: <Minimize2 className="w-3 h-3" /> },
                { id: "schema", label: "Schema", icon: <FileCode className="w-3 h-3" /> },
                { id: "diff", label: "Diff", icon: <GitCompare className="w-3 h-3" /> },
              ]}
              activeId={view}
              onChange={setView}
              disabled={isProcessing}
            />
            <div className="w-px h-6 bg-border hidden sm:block" />
            <CopyButton text={activeOutput} disabled={isProcessing || !activeOutput} />
          </div>
        </div>

        <div className="bg-surface border border-border rounded-4xl p-2 shadow-sm min-h-96 relative min-w-0 max-w-full overflow-hidden">
          {view === "diff" && !isProcessing ? (
            <div className="p-4 sm:p-6 space-y-6 min-w-0 max-w-full">
              <div className="space-y-3 min-w-0 max-w-full">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-3">
                    Key-order-independent structural diff
                  </p>
                  {compareInput.length > 0 && (
                    <button
                      type="button"
                      onClick={clearCompareInput}
                      className="min-h-11 px-3 py-2 rounded-xl border border-border bg-bg text-xs font-bold text-text-2 hover:text-text hover:border-blue/30 transition-colors cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <ToolInput
                  label="Compare With JSON"
                  value={compareInput}
                  onChange={setCompareInput}
                  placeholder='Paste JSON to compare against Source JSON, e.g. {"name":"KaruviLab","v":2}'
                  rows={8}
                  mono
                  style={{ fontSize: `${fontSize}px` }}
                  error={diffState.error?.message}
                  description={diffState.error?.line ? `Error on line ${diffState.error.line}` : undefined}
                />
              </div>

              {!hasParsed ? (
                <div className="p-4 rounded-2xl bg-bg border border-border text-xs font-medium text-text-3">
                  {error
                    ? "Fix the Source JSON error above to run a structural diff."
                    : "Enter valid Source JSON above to compare against."}
                </div>
              ) : !compareInput.trim() ? (
                <div className="p-4 rounded-2xl bg-bg border border-border text-xs font-medium text-text-3">
                  Paste JSON into Compare With JSON above to inspect added, removed, and changed paths.
                </div>
              ) : diffState.hasComparison ? (
                <div className="space-y-4 min-w-0 max-w-full">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="px-3 py-1 rounded-full text-xs font-bold border bg-success/10 text-success border-success/30">
                      +{diffState.summary.added} Added
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-bold border bg-error/10 text-danger-text border-danger/30">
                      -{diffState.summary.removed} Removed
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-bold border bg-warning/10 text-warning-text border-warning/30">
                      ~{diffState.summary.changed} Changed
                    </span>
                  </div>

                  {diffState.changes.length === 0 ? (
                    <div className="flex items-center gap-2.5 p-4 rounded-2xl bg-success/10 border border-success/30 text-success text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      No structural differences found (object key order is ignored).
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[55vh] overflow-y-auto custom-scrollbar min-w-0 max-w-full">
                      <ul className="space-y-3 min-w-0 max-w-full" aria-label="Structural JSON differences">
                        {(showAllDiffs ? diffState.changes : diffState.changes.slice(0, MAX_ITEMS)).map((change, idx) => {
                          const badgeClass =
                            change.kind === "added"
                              ? "bg-success/10 text-success border-success/30"
                              : change.kind === "removed"
                                ? "bg-error/10 text-danger-text border-danger/30"
                                : "bg-warning/10 text-warning-text border-warning/30";
                          return (
                            <li
                              key={`${change.kind}-${change.path}-${idx}`}
                              className="p-3.5 sm:p-4 rounded-2xl bg-bg border border-border space-y-3 min-w-0 max-w-full"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className={cn("px-2.5 py-0.5 rounded-full text-tiny font-black uppercase tracking-widest-sm border shrink-0", badgeClass)}>
                                  {change.kind}
                                </span>
                                <code className="font-mono text-xs font-bold text-text break-all min-w-0">
                                  {change.path}
                                </code>
                              </div>
                              <div className={cn(
                                "grid gap-3 min-w-0 max-w-full",
                                change.kind === "changed" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
                              )}>
                                {change.kind !== "added" && (
                                  <div className="space-y-1 min-w-0 max-w-full">
                                    <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-4">
                                      Before
                                    </p>
                                    <pre className="p-3 rounded-xl bg-surface border border-border font-mono text-xs text-text-2 overflow-x-auto max-w-full min-w-0 whitespace-pre custom-scrollbar">
                                      {formatDiffPreview(change.before)}
                                    </pre>
                                  </div>
                                )}
                                {change.kind !== "removed" && (
                                  <div className="space-y-1 min-w-0 max-w-full">
                                    <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-4">
                                      After
                                    </p>
                                    <pre className="p-3 rounded-xl bg-surface border border-border font-mono text-xs text-text-2 overflow-x-auto max-w-full min-w-0 whitespace-pre custom-scrollbar">
                                      {formatDiffPreview(change.after)}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      {diffState.changes.length > MAX_ITEMS && !showAllDiffs && (
                        <button
                          type="button"
                          onClick={handleShowAllDiffs}
                          className="min-h-11 px-4 py-2 rounded-xl border border-border bg-bg text-primary hover:border-blue/30 text-tiny font-bold uppercase tracking-widest-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                        >
                          + Show all {diffState.changes.length} changes
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : (!displayOutput && !isProcessing && !error) ? (
            <EmptyState 
              toolId="jsonFormatter"
              icon={Code}
              headline="Paste JSON here"
              toolType="text"
              onDrop={(files) => {
                const reader = new FileReader();
                reader.onload = (e) => setInput(e.target?.result as string);
                if (files[0]) reader.readAsText(files[0]);
              }}
              dragState={dragState}
              onDragOver={() => setDragState('over')}
              onDragLeave={() => setDragState('idle')}
              outcomeText="Result: Format and validate JSON instantly"
              sampleCTA={{ label: "Try Sample JSON" }}
            />
          ) : isProcessing ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-12 text-center space-y-4 text-blue">
              <div className="w-12 h-12 bg-blue/10 rounded-full flex items-center justify-center animate-pulse">
                <FileJson size={24} />
              </div>
              <p className="text-sm font-black uppercase tracking-widest text-text">Processing Data...</p>
            </div>
          ) : view === "tree" && parsed !== null ? (
            <div className="p-4 sm:p-6 w-full overflow-hidden">
              <div className="w-full px-4 sm:px-6 py-4 bg-bg border border-border rounded-2xl overflow-x-auto overflow-y-auto max-h-[50vh] custom-scrollbar">
                <div className="min-w-max">
                  <TreeNode value={sortKeys ? sortKeysDeep(parsed) : parsed} depth={0} maxAutoExpandDepth={10} />
                </div>
              </div>
            </div>
          ) : view === "flatten" && hasParsed ? (
            <div className="p-4 sm:p-6 space-y-4 min-w-0 max-w-full">
              <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-3 min-w-0">
                  {unflattenMode
                    ? "Showing unflattened object (__proto__-safe)"
                    : "Showing flattened dot/bracket keys"}
                </p>
                <button
                  type="button"
                  onClick={toggleUnflattenMode}
                  aria-pressed={unflattenMode}
                  className={cn(
                    "min-h-11 px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    unflattenMode
                      ? "bg-blue border-blue text-white"
                      : "bg-bg border-border text-text-2 hover:border-blue/30 hover:text-text"
                  )}
                >
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Unflatten
                </button>
              </div>
              {flattenResult.error ? (
                <p
                  role="alert"
                  className="p-4 rounded-2xl bg-error/10 border border-danger/30 text-danger-text text-xs font-bold"
                >
                  {flattenResult.error}
                </p>
              ) : (
                <>
                  {flattenResult.skippedUnsafeCount > 0 && (
                    <p
                      role="status"
                      className="p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning-text text-xs font-bold"
                    >
                      {flattenResult.skippedUnsafeCount} unsafe key{flattenResult.skippedUnsafeCount === 1 ? "" : "s"} skipped (__proto__, constructor, prototype).
                    </p>
                  )}
                  <textarea
                    readOnly
                    aria-label={unflattenMode ? "Unflattened JSON output" : "Flattened JSON output"}
                    className={`w-full min-h-80 p-4 sm:p-6 bg-bg border border-border rounded-2xl font-mono text-text-2 resize-none outline-none custom-scrollbar ${wordWrap ? "whitespace-pre-wrap" : "whitespace-pre overflow-x-auto"}`}
                    style={{ fontSize: `${fontSize}px` }}
                    value={flattenResult.output}
                    placeholder="Results will appear here..."
                  />
                </>
              )}
            </div>
          ) : view === "schema" && hasParsed ? (
            <div className="p-4 sm:p-6 space-y-4 min-w-0 max-w-full">
              <p className="text-tiny font-bold uppercase tracking-widest-sm text-text-3">
                Inferred JSON Schema · Draft 2020-12
              </p>
              <textarea
                readOnly
                aria-label="Inferred JSON Schema output"
                className={`w-full min-h-80 p-4 sm:p-6 bg-bg border border-border rounded-2xl font-mono text-text-2 resize-none outline-none custom-scrollbar ${wordWrap ? "whitespace-pre-wrap" : "whitespace-pre overflow-x-auto"}`}
                style={{ fontSize: `${fontSize}px` }}
                value={schemaOutput}
                placeholder="Results will appear here..."
              />
            </div>
          ) : (view === "typescript" || view === "yaml") && parsed !== null ? (
            <textarea
              readOnly
              aria-label={view === "typescript" ? "TypeScript interface output" : "YAML output"}
              className={`w-full min-h-96 p-6 sm:p-8 bg-transparent font-mono text-text-2 resize-none outline-none custom-scrollbar whitespace-pre overflow-x-auto`}
              style={{ fontSize: `${fontSize}px` }}
              value={activeOutput}
              placeholder="Results will appear here..."
            />
          ) : (
            <textarea
              readOnly
              aria-label="Formatted JSON output"
              className={`w-full min-h-96 p-6 sm:p-8 bg-transparent font-mono text-text-2 resize-none outline-none custom-scrollbar ${wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'}`}
              style={{ fontSize: `${fontSize}px` }}
              value={displayOutput}
              placeholder="Results will appear here..."
            />
          )}
        </div>
        <WorkflowSuggestions />
      </div>
      </div>
    </div>
  );
}
