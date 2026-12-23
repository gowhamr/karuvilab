"use client";
import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { Upload, AlignJustify, Columns, Eye, EyeOff } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { logger } from "@/src/lib/logger";
import { computeDiff } from "@/src/lib/diff-utils";

type DiffLine = { type: "added" | "removed" | "equal"; text: string; lineA?: number; lineB?: number };

// Character-level diff for a pair of changed lines
type CharPart = { text: string; changed: boolean };
function charDiff(a: string, b: string): { a: CharPart[]; b: CharPart[] } {
  const la = a.split("");
  const lb = b.split("");
  const m = la.length;
  const n = lb.length;
  if (m * n > 100000) {
    return {
      a: [{ text: a, changed: a !== b }],
      b: [{ text: b, changed: a !== b }],
    };
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--)
    for (let j = n - 1; j >= 0; j--)
      dp[i]![j] = la[i] === lb[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);

  const partsA: CharPart[] = [];
  const partsB: CharPart[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (la[i] === lb[j]) {
      partsA.push({ text: la[i]!, changed: false });
      partsB.push({ text: lb[j]!, changed: false });
      i++; j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      partsA.push({ text: la[i]!, changed: true }); i++;
    } else {
      partsB.push({ text: lb[j]!, changed: true }); j++;
    }
  }
  while (i < m) { partsA.push({ text: la[i++]!, changed: true }); }
  while (j < n) { partsB.push({ text: lb[j++]!, changed: true }); }
  return { a: partsA, b: partsB };
}

function toUnifiedDiff(diff: DiffLine[]): string {
  return diff.map(l =>
    l.type === "added" ? `+ ${l.text}` :
    l.type === "removed" ? `- ${l.text}` :
    `  ${l.text}`
  ).join("\n");
}

function CharDiffLine({ text, type, otherText }: { text: string; type: "added" | "removed"; otherText: string }) {
  const parts = useMemo(() => {
    const r = charDiff(type === "removed" ? text : otherText, type === "removed" ? otherText : text);
    return type === "removed" ? r.a : r.b;
  }, [text, otherText, type]);

  const isChanged = parts.some(p => p.changed);
  if (!isChanged) return <span className="whitespace-pre">{text}</span>;

  return (
    <span className="whitespace-pre">
      {parts.map((p, i) =>
        p.changed
          ? <mark key={i} className={cn("rounded-sm text-text", type === "removed" ? "bg-error/30" : "bg-success/30")}>{p.text}</mark>
          : <span key={i}>{p.text}</span>
      )}
    </span>
  );
}

const MAX_DIFF_CHARS = 500000;

function DropArea({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { toast } = useToast();

  const handleChange = useCallback((v: string) => {
    if (v.length > MAX_DIFF_CHARS) {
      toast("Text exceeds maximum 500KB limit for diffing", "error");
      onChange(v.slice(0, MAX_DIFF_CHARS));
    } else {
      onChange(v);
    }
  }, [onChange, toast]);

  const readFile = useCallback((file: File) => {
    const slice = file.size > MAX_DIFF_CHARS ? file.slice(0, MAX_DIFF_CHARS) : file;
    if (file.size > MAX_DIFF_CHARS) {
      toast("File exceeds maximum 500KB limit; loaded first 500KB", "error");
    }
    const reader = new FileReader();
    reader.onload = ev => onChange(typeof ev.target?.result === "string" ? ev.target.result : "");
    reader.readAsText(slice);
  }, [onChange, toast]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    readFile(file);
  }, [readFile]);

  return (
    <div
      className={cn("bg-surface border rounded-2xl p-5 space-y-3 transition-colors", dragging ? "border-blue bg-blue/5" : "border-border")}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-bold text-text-2">{label}</label>
        <div className="flex items-center gap-2">
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-lg border border-border bg-bg text-text-4 hover:text-error hover:border-error/40 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              aria-label={`Clear ${label}`}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex items-center gap-1.5 min-h-11 px-3 py-1 rounded-lg border border-border bg-bg text-text-4 hover:text-blue hover:border-blue/40 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            aria-label={`Upload file for ${label}`}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Upload File
          </button>
        </div>
        <input ref={inputRef} type="file" accept="text/*,.json,.ts,.js,.md,.yaml,.yml,.csv,.xml,.html,.css" className="hidden" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          readFile(file);
        }} />
      </div>
      <textarea
        id={id}
        aria-label={label}
        className={cn(
          "w-full px-4 py-3 bg-bg border border-border rounded-xl font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-all resize-none",
          dragging && "ring-2 ring-blue"
        )}
        rows={20}
        placeholder={dragging ? "Drop to load file..." : `Paste ${label.toLowerCase()} text or drop a file…`}
        value={value}
        onChange={e => handleChange(e.target.value)}
      />
    </div>
  );
}

export default function DiffCheckerClient() {
  const [textA, setTextA] = useState("");
  const [textB, setTextB] = useState("");
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [viewMode, setViewMode] = useState<"split" | "unified">("split");
  const [showEqual, setShowEqual] = useState(true);
  const [charLevel, setCharLevel] = useState(true);

  const [diff, setDiff] = useState<DiffLine[] | null>(null);
  const [isDiffing, setIsDiffing] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!textA && !textB) {
      setDiff(null);
      return;
    }
    
    abortControllerRef.current?.abort();
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    
    setIsDiffing(true);
    
    computeDiff(textA, textB, ignoreWs, undefined, abortController.signal)
      .then((res: DiffLine[]) => {
        setDiff(res);
      })
      .catch((err: unknown) => {
        const errName = err instanceof Error ? err.name : '';
        const errMsg = err instanceof Error ? err.message : '';
        if (errName !== 'AbortError' && errMsg !== 'Task cancelled') {
          logger.error('Diff computation failed', {
            toolId: 'diff-checker',
            error: errMsg || String(err),
          });
          toast("Failed to compute diff", "error");
        }
      })
      .finally(() => {
        if (abortControllerRef.current === abortController) {
          setIsDiffing(false);
        }
      });
      
    return () => {
      abortController.abort();
    };
  }, [textA, textB, ignoreWs, toast]);

  const stats = useMemo(() => {
    if (!diff) return null;
    return {
      added: diff.filter(l => l.type === "added").length,
      removed: diff.filter(l => l.type === "removed").length,
      equal: diff.filter(l => l.type === "equal").length,
    };
  }, [diff]);

  // Build paired lines for char-level diff (removed immediately followed by added)
  const pairedDiff = useMemo(() => {
    if (!diff) return null;
    const pairs: Array<{ line: DiffLine; partner?: string }> = [];
    for (let i = 0; i < diff.length; i++) {
      const cur = diff[i]!;
      const next = diff[i + 1];
      if (cur.type === "removed" && next?.type === "added") {
        pairs.push({ line: cur, partner: next.text });
        pairs.push({ line: next, partner: cur.text });
        i++;
      } else {
        pairs.push({ line: cur });
      }
    }
    return pairs;
  }, [diff]);

  const filteredDiff = useMemo(() => {
    if (!pairedDiff) return null;
    return showEqual ? pairedDiff : pairedDiff.filter(p => p.line.type !== "equal");
  }, [pairedDiff, showEqual]);

  return (
    <div className="space-y-6">
      {/* Inputs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DropArea id="diff-original" label="Original" value={textA} onChange={setTextA} />
        <DropArea id="diff-modified" label="Modified" value={textB} onChange={setTextB} />
      </div>

      {/* Toolbar */}
      {isDiffing && !diff && (
        <div role="status" aria-live="polite" className="text-xs font-bold text-text-muted px-2">
          Computing diff...
        </div>
      )}
      {diff && stats && (
        <div className="bg-surface border border-border rounded-2xl p-4 space-y-4">
          {/* Stats */}
          <div className="flex flex-wrap items-center gap-3" aria-live="polite">
            <div className="flex items-center gap-2 text-sm">
              <span className="w-3 h-3 rounded-sm bg-success/20 border border-success/30 inline-block" aria-hidden="true" />
              <span className="text-success font-bold tabular-nums">+{stats.added} added</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="w-3 h-3 rounded-sm bg-error/20 border border-error/30 inline-block" aria-hidden="true" />
              <span className="text-error font-bold tabular-nums">−{stats.removed} removed</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-text-4">
              <span className="font-bold tabular-nums">{stats.equal} unchanged</span>
            </div>
            {isDiffing && (
              <span role="status" className="text-xs font-medium text-text-muted">Updating...</span>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              <CopyButton text={toUnifiedDiff(diff)} label="Copy Unified Diff" />
            </div>
          </div>

          {/* Options row */}
          <div className="flex flex-wrap gap-2 border-t border-border/40 pt-3">
            {/* View mode */}
            <div className="flex rounded-xl border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={cn("min-h-11 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer", viewMode === "split" ? "bg-blue text-white" : "bg-bg text-text-3 hover:bg-surface")}
                aria-pressed={viewMode === "split"}
              >
                <Columns className="w-3.5 h-3.5" aria-hidden="true" /> Split
              </button>
              <button
                type="button"
                onClick={() => setViewMode("unified")}
                className={cn("min-h-11 px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer", viewMode === "unified" ? "bg-blue text-white" : "bg-bg text-text-3 hover:bg-surface")}
                aria-pressed={viewMode === "unified"}
              >
                <AlignJustify className="w-3.5 h-3.5" aria-hidden="true" /> Unified
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIgnoreWs(v => !v)}
              aria-pressed={ignoreWs}
              className={cn("min-h-11 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer", ignoreWs ? "bg-blue/10 border-blue text-blue" : "bg-bg border-border text-text-3 hover:border-blue/40")}
            >
              Ignore Whitespace
            </button>

            <button
              type="button"
              onClick={() => setCharLevel(v => !v)}
              aria-pressed={charLevel}
              className={cn("min-h-11 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer", charLevel ? "bg-blue/10 border-blue text-blue" : "bg-bg border-border text-text-3 hover:border-blue/40")}
            >
              Char-level Diff
            </button>

            <button
              type="button"
              onClick={() => setShowEqual(v => !v)}
              className="min-h-11 px-3 py-1.5 rounded-xl border border-border bg-bg text-text-3 hover:border-blue/40 text-xs font-bold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              aria-pressed={showEqual}
            >
              {showEqual ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
              {showEqual ? "Hide" : "Show"} Unchanged
            </button>
          </div>
        </div>
      )}

      {/* Diff Table */}
      {filteredDiff && (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden">
          <div className="overflow-auto max-h-[65vh] custom-scrollbar">
            {viewMode === "unified" ? (
              <table className="w-full text-sm font-mono">
                <tbody>
                  {filteredDiff.map(({ line }, i) => (
                    <tr
                      key={i}
                      className={line.type === "added" ? "bg-success/10" : line.type === "removed" ? "bg-error/10" : ""}
                    >
                      <td className="w-10 px-2 py-0.5 text-right text-text-4 text-xs border-r border-border select-none tabular-nums">{line.lineA ?? ""}</td>
                      <td className="w-10 px-2 py-0.5 text-right text-text-4 text-xs border-r border-border select-none tabular-nums">{line.lineB ?? ""}</td>
                      <td className={`px-3 py-0.5 w-4 border-r border-border font-bold ${line.type === "added" ? "text-success" : line.type === "removed" ? "text-error" : "text-text-4"}`}>
                        {line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}
                      </td>
                      <td className={`px-3 py-0.5 ${line.type === "added" ? "text-success" : line.type === "removed" ? "text-error" : "text-text"}`}>
                        {charLevel && (line.type === "added" || line.type === "removed") && filteredDiff[i]
                          ? <CharDiffLine text={line.text} type={line.type} otherText={filteredDiff[i]!.partner ?? line.text} />
                          : <span className="whitespace-pre">{line.text}</span>
                        }
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              /* Split view */
              <div className="grid grid-cols-2 divide-x divide-border">
                {/* Left (original / removed / equal) */}
                <table className="w-full text-sm font-mono">
                  <tbody>
                    {filteredDiff.map(({ line, partner }, i) => {
                      if (line.type === "added") return (
                        <tr key={i} className="h-[1.5rem]">
                          <td className="w-10 px-2 py-0.5 text-right text-text-4 text-xs border-r border-border select-none" />
                          <td className="px-3 py-0.5 bg-success/5" />
                        </tr>
                      );
                      return (
                        <tr key={i} className={line.type === "removed" ? "bg-error/10" : ""}>
                          <td className="w-10 px-2 py-0.5 text-right text-text-4 text-xs border-r border-border select-none tabular-nums">{line.lineA ?? ""}</td>
                          <td className={`px-3 py-0.5 ${line.type === "removed" ? "text-error" : "text-text"}`}>
                            {charLevel && line.type === "removed" && partner
                              ? <CharDiffLine text={line.text} type="removed" otherText={partner} />
                              : <span className="whitespace-pre">{line.text}</span>
                            }
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {/* Right (modified / added / equal) */}
                <table className="w-full text-sm font-mono">
                  <tbody>
                    {filteredDiff.map(({ line, partner }, i) => {
                      if (line.type === "removed") return (
                        <tr key={i} className="h-[1.5rem]">
                          <td className="w-10 px-2 py-0.5 text-right text-text-4 text-xs border-r border-border select-none" />
                          <td className="px-3 py-0.5 bg-error/5" />
                        </tr>
                      );
                      return (
                        <tr key={i} className={line.type === "added" ? "bg-success/10" : ""}>
                          <td className="w-10 px-2 py-0.5 text-right text-text-4 text-xs border-r border-border select-none tabular-nums">{line.lineB ?? ""}</td>
                          <td className={`px-3 py-0.5 ${line.type === "added" ? "text-success" : "text-text"}`}>
                            {charLevel && line.type === "added" && partner
                              ? <CharDiffLine text={line.text} type="added" otherText={partner} />
                              : <span className="whitespace-pre">{line.text}</span>
                            }
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
