"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Braces,
  Check,
  Copy,
  Download,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { blobManager } from "@/src/lib/blob-manager";
import { copyToClipboard } from "@/src/lib/clipboard";
import {
  JSONPATH_LIMITS,
  evaluateJsonPath,
  type JsonPathResult,
} from "@/src/lib/jsonpath";

const GOESSNER_SAMPLE = {
  store: {
    book: [
      {
        category: "reference",
        author: "Nigel Rees",
        title: "Sayings of the Century",
        price: 8.95,
      },
      {
        category: "fiction",
        author: "Evelyn Waugh",
        title: "Sword of Honour",
        price: 12.99,
      },
      {
        category: "fiction",
        author: "Herman Melville",
        title: "Moby Dick",
        isbn: "0-553-21311-3",
        price: 8.99,
      },
      {
        category: "fiction",
        author: "J. R. R. Tolkien",
        title: "The Lord of the Rings",
        isbn: "0-395-19395-8",
        price: 22.99,
      },
    ],
    bicycle: {
      color: "red",
      price: 19.95,
    },
  },
  expensive: 10,
};

const DEFAULT_JSON = JSON.stringify(GOESSNER_SAMPLE, null, 2);
const DEFAULT_QUERY = "$.store.book[*].author";
const MAX_DISPLAY_ROWS = 200;
const MAX_JSON_PREVIEW_CHARS = 200_000;
const MAX_CELL_PREVIEW_CHARS = 160;
const UNSAFE_KEY_PATTERN = /(?:__proto__|constructor|prototype)/;

interface QueryPreset {
  query: string;
  label: string;
  isSafetyDemo?: boolean;
}

const QUERY_PRESETS: readonly QueryPreset[] = [
  { query: "$.store.book[*].author", label: "Book authors" },
  { query: "$..price", label: "All prices" },
  { query: "$..book[-1]", label: "Last book" },
  { query: "$..book[?(@.isbn)]", label: "With ISBN" },
  { query: "$..book[?(@.price < 10)]", label: "Under $10" },
  { query: "$..book[1:4:2]", label: "Slice step 2" },
  { query: "$.__proto__", label: "Safety demo", isSafetyDemo: true },
];

type OutputView = "values" | "paths";

type ParsedJsonState =
  | { kind: "empty" }
  | { kind: "ok"; value: unknown }
  | { kind: "error"; message: string };

type EvaluationState =
  | { kind: "idle" }
  | { kind: "ok"; result: JsonPathResult }
  | { kind: "error"; message: string };

type FeedbackTarget = "values" | "paths" | "format" | "download" | null;

function formatPreviewValue(value: unknown): string {
  if (value === undefined) return "undefined";
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    serialized = String(value);
  }
  if (serialized.length <= MAX_CELL_PREVIEW_CHARS) {
    return serialized;
  }
  return `${serialized.slice(0, MAX_CELL_PREVIEW_CHARS)}…`;
}

export default function JsonPathTesterClient() {
  const [jsonInput, setJsonInput] = useState<string>(DEFAULT_JSON);
  const [query, setQuery] = useState<string>(DEFAULT_QUERY);
  const [outputView, setOutputView] = useState<OutputView>("values");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [feedbackTarget, setFeedbackTarget] = useState<FeedbackTarget>(null);
  const [copyError, setCopyError] = useState<string>("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showFeedback = (target: FeedbackTarget, message: string) => {
    setFeedbackTarget(target);
    setStatusMessage(message);
    setCopyError("");
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setFeedbackTarget(null);
      timerRef.current = null;
    }, 2000);
  };

  const parsedJson = useMemo<ParsedJsonState>(() => {
    if (jsonInput.trim().length === 0) {
      return { kind: "empty" };
    }
    try {
      return { kind: "ok", value: JSON.parse(jsonInput) as unknown };
    } catch (err: unknown) {
      return {
        kind: "error",
        message: err instanceof Error ? err.message : "Invalid JSON input",
      };
    }
  }, [jsonInput]);

  const evaluation = useMemo<EvaluationState>(() => {
    if (parsedJson.kind !== "ok") {
      return { kind: "idle" };
    }
    try {
      return {
        kind: "ok",
        result: evaluateJsonPath(parsedJson.value, query),
      };
    } catch (err: unknown) {
      return {
        kind: "error",
        message: err instanceof Error ? err.message : "Invalid JSONPath query",
      };
    }
  }, [parsedJson, query]);

  const valuesJson = useMemo<string>(() => {
    if (evaluation.kind !== "ok") return "";
    return JSON.stringify(evaluation.result.values, null, 2);
  }, [evaluation]);

  const isPreviewTruncated = valuesJson.length > MAX_JSON_PREVIEW_CHARS;
  const displayedValuesJson = isPreviewTruncated
    ? valuesJson.slice(0, MAX_JSON_PREVIEW_CHARS)
    : valuesJson;

  const displayedMatches = useMemo(() => {
    if (evaluation.kind !== "ok") return [];
    return evaluation.result.matches.slice(0, MAX_DISPLAY_ROWS);
  }, [evaluation]);

  const touchesUnsafeKey = UNSAFE_KEY_PATTERN.test(query);

  const handleLoadSample = () => {
    setJsonInput(DEFAULT_JSON);
    setQuery(DEFAULT_QUERY);
    setCopyError("");
    setStatusMessage("Loaded Goessner bookstore sample JSON.");
  };

  const handleFormatJson = () => {
    if (parsedJson.kind !== "ok") {
      setStatusMessage("Fix JSON syntax errors before formatting.");
      return;
    }
    setJsonInput(JSON.stringify(parsedJson.value, null, 2));
    showFeedback("format", "Formatted JSON with 2-space indentation.");
  };

  const handleClear = () => {
    setJsonInput("");
    setCopyError("");
    setStatusMessage("Cleared JSON input.");
  };

  const handleCopyValues = async () => {
    if (evaluation.kind !== "ok") return;
    const ok = await copyToClipboard(valuesJson);
    if (ok) {
      showFeedback("values", "Copied matched values JSON to clipboard.");
    } else {
      setCopyError("Unable to copy automatically. Select the output text and copy manually.");
    }
  };

  const handleCopyPaths = async () => {
    if (evaluation.kind !== "ok") return;
    const ok = await copyToClipboard(evaluation.result.paths.join("\n"));
    if (ok) {
      showFeedback("paths", "Copied normalized paths to clipboard.");
    } else {
      setCopyError("Unable to copy automatically. Select the paths from the table to copy manually.");
    }
  };

  const handleDownloadJson = () => {
    if (evaluation.kind !== "ok") return;
    const blob = new Blob([valuesJson], {
      type: "application/json;charset=utf-8",
    });
    blobManager.download(blob, "jsonpath-results.json");
    showFeedback("download", "Downloaded matched values as jsonpath-results.json.");
  };

  const queryTooLong = query.length > JSONPATH_LIMITS.MAX_QUERY_LENGTH;

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Safety & Bounds Disclosure */}
      <div className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 flex items-start gap-3 min-w-0 max-w-full">
        <ShieldCheck
          className="w-5 h-5 text-success shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="space-y-1.5 min-w-0 text-xs sm:text-sm text-text-2 leading-relaxed">
          <p className="font-semibold text-text">
            Pure recursive-descent AST evaluator — zero{" "}
            <code className="font-mono text-[13px] bg-surface-elevated px-1 py-0.5 rounded">
              eval()
            </code>{" "}
            or{" "}
            <code className="font-mono text-[13px] bg-surface-elevated px-1 py-0.5 rounded">
              new Function()
            </code>
          </p>
          <p>
            Queries execute locally in your browser with explicit prototype-key
            blocking (
            <code className="font-mono text-[13px]">__proto__</code>,{" "}
            <code className="font-mono text-[13px]">constructor</code>,{" "}
            <code className="font-mono text-[13px]">prototype</code>) and hard
            safety bounds from{" "}
            <code className="font-mono text-[13px]">JSONPATH_LIMITS</code>: max{" "}
            <span className="font-mono font-semibold text-text tabular-nums">
              {JSONPATH_LIMITS.MAX_QUERY_LENGTH}
            </span>{" "}
            chars query,{" "}
            <span className="font-mono font-semibold text-text tabular-nums">
              {JSONPATH_LIMITS.MAX_PARSE_DEPTH}
            </span>{" "}
            nesting depth,{" "}
            <span className="font-mono font-semibold text-text tabular-nums">
              {JSONPATH_LIMITS.MAX_VISIT_NODES.toLocaleString()}
            </span>{" "}
            visited nodes, and{" "}
            <span className="font-mono font-semibold text-text tabular-nums">
              {JSONPATH_LIMITS.MAX_MATCHES.toLocaleString()}
            </span>{" "}
            matches. Evaluation runs synchronously on the main thread inside
            these bounds with no server uploads.
          </p>
        </div>
      </div>

      {/* Query Input & Presets */}
      <section
        aria-label="JSONPath query controls"
        className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 space-y-4 min-w-0 max-w-full"
      >
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="jsonpath-query-input"
              className="text-sm font-semibold text-text inline-flex items-center gap-2"
            >
              <Search className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
              <span>JSONPath Expression</span>
            </label>
            <span
              className={`text-[13px] font-mono tabular-nums ${
                queryTooLong ? "text-danger-text font-semibold" : "text-text-muted"
              }`}
            >
              {query.length} / {JSONPATH_LIMITS.MAX_QUERY_LENGTH}
            </span>
          </div>

          <input
            id="jsonpath-query-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="$.store.book[*].author"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={evaluation.kind === "error"}
            aria-describedby={
              evaluation.kind === "error"
                ? "jsonpath-query-error"
                : touchesUnsafeKey
                  ? "jsonpath-safety-demo-note"
                  : undefined
            }
            className="w-full min-w-0 min-h-11 px-3.5 py-2.5 rounded-xl bg-bg border border-border font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />

          {evaluation.kind === "error" && (
            <div
              id="jsonpath-query-error"
              role="alert"
              className="flex items-start gap-2 p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger-text text-xs sm:text-sm font-medium min-w-0"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words min-w-0">{evaluation.message}</span>
            </div>
          )}

          {touchesUnsafeKey && evaluation.kind === "ok" && (
            <div
              id="jsonpath-safety-demo-note"
              role="status"
              className="flex items-start gap-2 p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning-text text-xs sm:text-sm min-w-0"
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="min-w-0">
                Prototype-chain keys (<code>__proto__</code>,{" "}
                <code>constructor</code>, <code>prototype</code>) are explicitly
                blocked by the evaluator and resolve safely with zero matches.
              </span>
            </div>
          )}
        </div>

        <div className="space-y-2 min-w-0">
          <p className="text-[13px] font-medium text-text-2">Quick presets</p>
          <div className="flex flex-wrap gap-2 min-w-0">
            {QUERY_PRESETS.map((preset) => {
              const isActive = query.trim() === preset.query;
              return (
                <button
                  key={preset.query}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setQuery(preset.query);
                    setCopyError("");
                    setStatusMessage(`Applied preset ${preset.query}`);
                  }}
                  className={`min-h-11 px-3 py-2 rounded-xl border text-left transition-colors inline-flex flex-wrap items-center gap-2 max-w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    isActive
                      ? "bg-primary text-white border-primary"
                      : preset.isSafetyDemo
                        ? "bg-warning/10 text-warning-text border-warning/30 hover:bg-warning/20"
                        : "bg-bg text-text-2 border-border hover:border-border-strong hover:text-text"
                  }`}
                >
                  <code className="font-mono text-xs sm:text-[13px] break-all">
                    {preset.query}
                  </code>
                  <span
                    className={`text-[13px] ${
                      isActive ? "text-white/90" : "text-text-muted"
                    }`}
                  >
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 min-w-0 max-w-full">
        {/* Left: JSON Input */}
        <section
          aria-label="JSON input document"
          className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 space-y-4 min-w-0 max-w-full flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <label
              htmlFor="jsonpath-json-input"
              className="text-sm font-semibold text-text inline-flex items-center gap-2"
            >
              <Braces className="w-4 h-4 text-accent-text shrink-0" aria-hidden="true" />
              <span>JSON Document</span>
            </label>
            <div className="flex flex-wrap gap-2 min-w-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleLoadSample}
                className="px-3"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Load Sample</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleFormatJson}
                disabled={parsedJson.kind !== "ok"}
                className="px-3"
              >
                {feedbackTarget === "format" ? (
                  <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                ) : (
                  <Braces className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedbackTarget === "format" ? "Formatted" : "Format JSON"}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClear}
                disabled={jsonInput.length === 0}
                className="px-3"
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Clear</span>
              </Button>
            </div>
          </div>

          <textarea
            id="jsonpath-json-input"
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='{"store": {"book": []}}'
            spellCheck={false}
            rows={18}
            aria-invalid={parsedJson.kind === "error"}
            aria-describedby={
              parsedJson.kind === "error" ? "jsonpath-json-error" : undefined
            }
            className="w-full min-w-0 flex-1 min-h-[320px] p-3.5 rounded-xl bg-bg border border-border font-mono text-xs sm:text-[13px] leading-relaxed text-text resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />

          {parsedJson.kind === "error" && (
            <div
              id="jsonpath-json-error"
              role="alert"
              className="flex items-start gap-2 p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger-text text-xs sm:text-sm font-medium min-w-0"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words min-w-0">
                JSON syntax error: {parsedJson.message}
              </span>
            </div>
          )}

          {parsedJson.kind === "empty" && (
            <p className="text-xs sm:text-sm text-text-muted">
              Paste valid JSON above or click <strong>Load Sample</strong> to
              restore the Goessner bookstore fixture.
            </p>
          )}
        </section>

        {/* Right: Results */}
        <section
          aria-label="JSONPath evaluation results"
          className="bg-surface border border-border rounded-2xl p-3.5 sm:p-6 space-y-4 min-w-0 max-w-full flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0" aria-live="polite">
              <h2 className="text-sm font-semibold text-text">Results</h2>
              {evaluation.kind === "ok" && (
                <Badge
                  variant={evaluation.result.count > 0 ? "success" : "neutral"}
                  size="sm"
                  className="tabular-nums"
                >
                  {evaluation.result.count.toLocaleString()}{" "}
                  {evaluation.result.count === 1 ? "match" : "matches"}
                </Badge>
              )}
              {evaluation.kind === "ok" && evaluation.result.truncated && (
                <Badge variant="warning" size="sm">
                  <AlertTriangle className="w-3.5 h-3.5 mr-1 shrink-0" aria-hidden="true" />
                  Truncated
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap gap-2 min-w-0">
              {outputView === "values" ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyValues}
                  disabled={evaluation.kind !== "ok"}
                  className="px-3"
                >
                  {feedbackTarget === "values" ? (
                    <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{feedbackTarget === "values" ? "Copied" : "Copy JSON"}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyPaths}
                  disabled={evaluation.kind !== "ok" || evaluation.result.paths.length === 0}
                  className="px-3"
                >
                  {feedbackTarget === "paths" ? (
                    <Check className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{feedbackTarget === "paths" ? "Copied" : "Copy Paths"}</span>
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={handleDownloadJson}
                disabled={evaluation.kind !== "ok"}
                className="px-3"
              >
                {feedbackTarget === "download" ? (
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>Download JSON</span>
              </Button>
            </div>
          </div>

          {copyError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-danger-text text-xs sm:text-sm"
            >
              {copyError}
            </div>
          )}

          {evaluation.kind === "ok" && evaluation.result.truncated && (
            <div
              role="status"
              className="flex items-start gap-2 p-3 rounded-xl bg-warning/10 border border-warning/30 text-warning-text text-xs sm:text-sm min-w-0"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="min-w-0">
                Traversal reached a safety bound (max{" "}
                <strong className="tabular-nums">
                  {JSONPATH_LIMITS.MAX_MATCHES.toLocaleString()}
                </strong>{" "}
                matches or{" "}
                <strong className="tabular-nums">
                  {JSONPATH_LIMITS.MAX_VISIT_NODES.toLocaleString()}
                </strong>{" "}
                visited nodes). Narrow your query to inspect the full dataset.
              </span>
            </div>
          )}

          {/* Output View Toggle */}
          <div
            role="tablist"
            aria-label="Output view format"
            className="flex flex-wrap gap-1.5 bg-bg border border-border p-1.5 rounded-xl w-full sm:w-fit"
          >
            <button
              type="button"
              role="tab"
              id="jsonpath-tab-values"
              aria-selected={outputView === "values"}
              aria-controls="jsonpath-panel-values"
              onClick={() => setOutputView("values")}
              className={`min-h-11 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                outputView === "values"
                  ? "bg-primary text-white"
                  : "text-text-2 hover:text-text hover:bg-surface"
              }`}
            >
              <Braces className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Values JSON</span>
            </button>
            <button
              type="button"
              role="tab"
              id="jsonpath-tab-paths"
              aria-selected={outputView === "paths"}
              aria-controls="jsonpath-panel-paths"
              onClick={() => setOutputView("paths")}
              className={`min-h-11 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                outputView === "paths"
                  ? "bg-primary text-white"
                  : "text-text-2 hover:text-text hover:bg-surface"
              }`}
            >
              <Table2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Normalized Paths Table</span>
            </button>
          </div>

          {evaluation.kind === "idle" && (
            <div className="flex-1 min-h-[260px] rounded-xl border border-dashed border-border bg-bg flex items-center justify-center p-6 text-center text-sm text-text-muted">
              Enter valid JSON to evaluate{" "}
              <code className="font-mono text-text-2 ml-1.5 break-all">
                {query.trim() || "$"}
              </code>
            </div>
          )}

          {evaluation.kind === "error" && (
            <div className="flex-1 min-h-[260px] rounded-xl border border-danger/30 bg-danger/10 flex items-center justify-center p-6 text-center text-sm text-danger-text">
              Fix the JSONPath syntax error above to see matched values and
              normalized paths.
            </div>
          )}

          {evaluation.kind === "ok" && outputView === "values" && (
            <div
              role="tabpanel"
              id="jsonpath-panel-values"
              aria-labelledby="jsonpath-tab-values"
              className="space-y-2 min-w-0 max-w-full flex-1 flex flex-col"
            >
              {isPreviewTruncated && (
                <p className="text-xs sm:text-[13px] text-warning-text">
                  Preview capped at first{" "}
                  {MAX_JSON_PREVIEW_CHARS.toLocaleString()} characters for DOM
                  responsiveness. Copy JSON and Download JSON export the full
                  matched output ({valuesJson.length.toLocaleString()} chars).
                </p>
              )}
              <pre
                tabIndex={0}
                aria-label="Matched values formatted as JSON"
                className="flex-1 min-h-[260px] max-h-[440px] w-full max-w-full min-w-0 overflow-auto p-3.5 rounded-xl bg-bg border border-border font-mono text-xs sm:text-[13px] leading-relaxed text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {displayedValuesJson}
              </pre>
            </div>
          )}

          {evaluation.kind === "ok" && outputView === "paths" && (
            <div
              role="tabpanel"
              id="jsonpath-panel-paths"
              aria-labelledby="jsonpath-tab-paths"
              className="space-y-2 min-w-0 max-w-full flex-1 flex flex-col"
            >
              <p className="text-xs sm:text-[13px] text-text-muted tabular-nums">
                {evaluation.result.matches.length > MAX_DISPLAY_ROWS
                  ? `Showing first ${MAX_DISPLAY_ROWS.toLocaleString()} of ${evaluation.result.matches.length.toLocaleString()} matched paths. Switch to Values JSON to copy or download all matched values.`
                  : `Showing ${evaluation.result.matches.length.toLocaleString()} of ${evaluation.result.matches.length.toLocaleString()} matched ${
                      evaluation.result.matches.length === 1 ? "path" : "paths"
                    }.`}
              </p>

              <div className="w-full max-w-full min-w-0 overflow-x-auto overflow-y-auto max-h-[440px] rounded-xl border border-border bg-bg">
                {displayedMatches.length === 0 ? (
                  <p className="p-6 text-center text-sm text-text-muted">
                    No nodes matched this query.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                    <caption className="sr-only">
                      Matched RFC 9535-style normalized JSONPath addresses and
                      serialized value previews
                    </caption>
                    <thead className="bg-surface-elevated border-b border-border">
                      <tr>
                        <th
                          scope="col"
                          className="px-3 py-2.5 font-semibold text-text-2 whitespace-nowrap"
                        >
                          #
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 font-semibold text-text-2 whitespace-nowrap"
                        >
                          Normalized Path
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 font-semibold text-text-2 whitespace-nowrap"
                        >
                          Value Preview
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {displayedMatches.map((match, idx) => (
                        <tr key={`${idx}-${match.path}`}>
                          <td className="px-3 py-2.5 font-mono text-text-muted tabular-nums whitespace-nowrap align-top">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-accent-text break-all min-w-[180px] align-top">
                            {match.path}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-text-2 break-all min-w-[160px] align-top">
                            {formatPreviewValue(match.value)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Screen-reader live status */}
      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>
    </div>
  );
}
