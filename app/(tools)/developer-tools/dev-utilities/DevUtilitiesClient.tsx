"use client";

import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import {
  Copy,
  Check,
  GitBranch,
  ShieldCheck,
  EyeOff,
  ScanText,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  compareSemver,
  formatChmodSymbolic,
  inspectUnicodeText,
  parseChmodOctal,
  parseChmodSymbolic,
  parseSemver,
  passesLuhnCheck,
  redactPiiText,
  satisfiesSemverRange,
  type PiiCategory,
  type UnicodeFlagCategory,
} from "@/src/lib/dev-utilities";
import { copyToClipboard } from "@/src/lib/clipboard";

type SuiteTab = "semver" | "chmod" | "pii" | "unicode";

const TAB_ITEMS: ReadonlyArray<{ id: SuiteTab; label: string; icon: React.ElementType }> = [
  { id: "semver", label: "SemVer 2.0.0", icon: GitBranch },
  { id: "chmod", label: "Unix chmod", icon: ShieldCheck },
  { id: "pii", label: "PII Redactor", icon: EyeOff },
  { id: "unicode", label: "Unicode & Bidi", icon: ScanText },
];

const CHMOD_PRESETS = [
  { label: "0644 (File)", mode: 0o644 },
  { label: "0755 (Exec/Dir)", mode: 0o755 },
  { label: "0600 (Private)", mode: 0o600 },
  { label: "4755 (setuid)", mode: 0o4755 },
  { label: "2755 (setgid)", mode: 0o2755 },
  { label: "1777 (sticky)", mode: 0o1777 },
];

const PII_SAMPLE = [
  "Ticket #4821 — customer: alice@example.com from 192.168.10.25",
  "Test Luhn card: 4111-1111-1111-1111 | Non-Luhn ref: 4111-1111-1111-1112",
  "Example leaked tokens: ghp_1234567890abcdef1234567890 AKIAIOSFODNN7EXAMPLE",
  "Phone (best-effort): +1 (555) 123-4567 | Date (preserved): 2026-12-26",
].join("\n");

const MAX_DISPLAY_CODEPOINTS = 500;

export default function DevUtilitiesClient() {
  const [activeTab, setActiveTab] = useState<SuiteTab>("semver");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = useCallback(async (key: string, text: string, label: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setStatusMessage(`Copied ${label} to clipboard.`);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 2000);
    } else {
      setStatusMessage("Clipboard access was blocked. Copy the value manually.");
    }
  }, []);

  // ── SemVer State ──────────────────────────────────────────────────────────
  const [semverA, setSemverA] = useState("v1.2.3-alpha.1+build.42");
  const [semverB, setSemverB] = useState("1.2.3");
  const [semverRange, setSemverRange] = useState(">=1.2.0 <2.0.0 || ^3.0.0");

  const semverResult = useMemo(() => {
    let parsedA: ReturnType<typeof parseSemver> | null = null;
    let errorA: string | null = null;
    try {
      parsedA = parseSemver(semverA);
    } catch (err) {
      errorA = err instanceof Error ? err.message : "Invalid Version A";
    }

    let parsedB: ReturnType<typeof parseSemver> | null = null;
    let errorB: string | null = null;
    try {
      parsedB = parseSemver(semverB);
    } catch (err) {
      errorB = err instanceof Error ? err.message : "Invalid Version B";
    }

    let comparison: -1 | 0 | 1 | null = null;
    if (parsedA && parsedB) {
      comparison = compareSemver(parsedA, parsedB);
    }

    let rangeMatchA: boolean | null = null;
    let rangeMatchB: boolean | null = null;
    let rangeError: string | null = null;
    if (semverRange.trim()) {
      try {
        if (parsedA) rangeMatchA = satisfiesSemverRange(semverA, semverRange);
        if (parsedB) rangeMatchB = satisfiesSemverRange(semverB, semverRange);
      } catch (err) {
        rangeError = err instanceof Error ? err.message : "Invalid range expression";
      }
    }

    return { parsedA, errorA, parsedB, errorB, comparison, rangeMatchA, rangeMatchB, rangeError };
  }, [semverA, semverB, semverRange]);

  // ── chmod State ───────────────────────────────────────────────────────────
  const [chmodMode, setChmodMode] = useState<number>(0o755);
  const [octalInput, setOctalInput] = useState<string>("0755");
  const [symbolicInput, setSymbolicInput] = useState<string>("rwxr-xr-x");
  const [chmodError, setChmodError] = useState<string | null>(null);

  const chmodInfo = useMemo(() => parseChmodOctal(chmodMode.toString(8).padStart(4, "0")), [chmodMode]);

  const applyMode = useCallback((nextMode: number) => {
    const octal = nextMode.toString(8).padStart(4, "0");
    setChmodMode(nextMode);
    setOctalInput(octal);
    setSymbolicInput(formatChmodSymbolic(nextMode));
    setChmodError(null);
  }, []);

  const handleOctalChange = useCallback((raw: string) => {
    setOctalInput(raw);
    try {
      const info = parseChmodOctal(raw);
      setChmodMode(info.mode);
      setSymbolicInput(info.symbolic);
      setChmodError(null);
    } catch (err) {
      setChmodError(err instanceof Error ? err.message : "Invalid octal mode");
    }
  }, []);

  const handleSymbolicChange = useCallback((raw: string) => {
    setSymbolicInput(raw);
    try {
      const info = parseChmodSymbolic(raw);
      setChmodMode(info.mode);
      setOctalInput(info.octal);
      setChmodError(null);
    } catch (err) {
      setChmodError(err instanceof Error ? err.message : "Invalid symbolic mode");
    }
  }, []);

  const toggleBit = useCallback(
    (bit: number) => {
      applyMode(chmodMode ^ bit);
    },
    [applyMode, chmodMode]
  );

  // ── PII Redactor State ────────────────────────────────────────────────────
  const [piiInput, setPiiInput] = useState<string>("");
  const [piiCats, setPiiCats] = useState<Record<PiiCategory, boolean>>({
    secret: true,
    email: true,
    card: true,
    ipv4: true,
    phone: true,
  });
  const [luhnInput, setLuhnInput] = useState<string>("");

  const piiResult = useMemo(
    () => redactPiiText(piiInput, { categories: piiCats }),
    [piiInput, piiCats]
  );

  const luhnStatus = useMemo(() => {
    const digits = luhnInput.replace(/[ -]/g, "");
    if (!digits) return null;
    if (!/^\d{13,19}$/.test(digits)) {
      return { valid: false, message: "Enter 13 to 19 digits (spaces or hyphens allowed)." };
    }
    const ok = passesLuhnCheck(digits);
    return {
      valid: ok,
      message: ok ? "Passes Luhn Mod-10 checksum." : "Fails Luhn Mod-10 checksum.",
    };
  }, [luhnInput]);

  const togglePiiCat = useCallback((cat: PiiCategory) => {
    setPiiCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  }, []);

  // ── Unicode / Bidi Inspector State ────────────────────────────────────────
  const [unicodeInput, setUnicodeInput] = useState<string>("");
  const [showAllCodePoints, setShowAllCodePoints] = useState<boolean>(false);
  const [replaceNbspOnStrip, setReplaceNbspOnStrip] = useState<boolean>(true);

  const unicodeResult = useMemo(() => inspectUnicodeText(unicodeInput), [unicodeInput]);

  const displayedPoints = useMemo(() => {
    const source = showAllCodePoints ? unicodeResult.codePoints : unicodeResult.flagged;
    return source.slice(0, MAX_DISPLAY_CODEPOINTS);
  }, [showAllCodePoints, unicodeResult]);

  const sourceTotalCount = showAllCodePoints
    ? unicodeResult.codePoints.length
    : unicodeResult.flagged.length;

  const strippedUnicodeText = useMemo(() => {
    let out = "";
    for (const entry of unicodeResult.codePoints) {
      const drop = entry.flags.some(
        (f: UnicodeFlagCategory) => f === "bidi-control" || f === "zero-width" || f === "control"
      );
      if (drop) continue;
      if (replaceNbspOnStrip && entry.flags.includes("nbsp")) {
        out += " ";
      } else {
        out += entry.char;
      }
    }
    return out;
  }, [unicodeResult, replaceNbspOnStrip]);

  const handleTabKeyDown = useCallback((e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % TAB_ITEMS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TAB_ITEMS.length - 1;
    else return;
    e.preventDefault();
    const target = TAB_ITEMS[next];
    if (target) {
      setActiveTab(target.id);
      document.getElementById(`dev-tab-${target.id}`)?.focus();
    }
  }, []);

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Developer utility engine"
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5 min-w-0 max-w-full"
      >
        {TAB_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`dev-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`dev-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setActiveTab(item.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`min-h-11 px-3.5 rounded-lg inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                active
                  ? "bg-primary text-white"
                  : "text-text-2 hov:text-text hov:bg-surface-elevated"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Global status line */}
      {statusMessage && (
        <p role="status" aria-live="polite" className="text-xs text-text-muted">
          {statusMessage}
        </p>
      )}

      {/* ── Tab 1: SemVer 2.0.0 ── */}
      {activeTab === "semver" && (
        <Card
          id="dev-panel-semver"
          role="tabpanel"
          aria-labelledby="dev-tab-semver"
          padding="md"
          className="p-3.5 sm:p-6 space-y-6 min-w-0 max-w-full"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0 max-w-full">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="semver-a" className="block text-sm font-medium text-text">
                Version A
              </label>
              <input
                id="semver-a"
                type="text"
                value={semverA}
                onChange={(e) => setSemverA(e.target.value)}
                spellCheck={false}
                className="w-full min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              {semverResult.errorA ? (
                <p role="alert" className="text-xs text-danger">
                  {semverResult.errorA}
                </p>
              ) : (
                semverResult.parsedA && (
                  <p className="text-xs text-text-muted font-mono break-all">
                    major={semverResult.parsedA.major} minor={semverResult.parsedA.minor} patch=
                    {semverResult.parsedA.patch} pre=
                    {semverResult.parsedA.prerelease.length
                      ? semverResult.parsedA.prerelease.join(".")
                      : "none"}{" "}
                    build=
                    {semverResult.parsedA.build.length
                      ? semverResult.parsedA.build.join(".")
                      : "none"}
                  </p>
                )
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="semver-b" className="block text-sm font-medium text-text">
                Version B
              </label>
              <input
                id="semver-b"
                type="text"
                value={semverB}
                onChange={(e) => setSemverB(e.target.value)}
                spellCheck={false}
                className="w-full min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              {semverResult.errorB ? (
                <p role="alert" className="text-xs text-danger">
                  {semverResult.errorB}
                </p>
              ) : (
                semverResult.parsedB && (
                  <p className="text-xs text-text-muted font-mono break-all">
                    major={semverResult.parsedB.major} minor={semverResult.parsedB.minor} patch=
                    {semverResult.parsedB.patch} pre=
                    {semverResult.parsedB.prerelease.length
                      ? semverResult.parsedB.prerelease.join(".")
                      : "none"}{" "}
                    build=
                    {semverResult.parsedB.build.length
                      ? semverResult.parsedB.build.join(".")
                      : "none"}
                  </p>
                )
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-elevated p-4 flex flex-wrap items-center justify-between gap-3 min-w-0">
            <span className="text-sm font-medium text-text">Precedence (build metadata ignored)</span>
            {semverResult.comparison !== null ? (
              <Badge variant="primary" size="sm">
                {semverA.trim()}{" "}
                {semverResult.comparison < 0
                  ? "<"
                  : semverResult.comparison > 0
                    ? ">"
                    : "="}{" "}
                {semverB.trim()}
              </Badge>
            ) : (
              <span className="text-xs text-text-muted">Enter two valid SemVer 2.0.0 versions.</span>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-border min-w-0">
            <label htmlFor="semver-range" className="block text-sm font-medium text-text">
              Range Expression (<code>*</code>, <code>^</code>, <code>~</code>, <code>&gt;=</code>,{" "}
              <code>&lt;</code>, space-AND, <code>||</code>-OR)
            </label>
            <input
              id="semver-range"
              type="text"
              value={semverRange}
              onChange={(e) => setSemverRange(e.target.value)}
              spellCheck={false}
              className="w-full min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            {semverResult.rangeError && (
              <p role="alert" className="text-xs text-danger">
                {semverResult.rangeError}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="rounded-xl border border-border bg-bg p-3 flex items-center justify-between gap-2 min-w-0">
                <span className="text-xs font-mono text-text-2 truncate">A: {semverA.trim() || "—"}</span>
                {semverResult.rangeMatchA !== null ? (
                  <Badge variant={semverResult.rangeMatchA ? "success" : "danger"} size="sm">
                    {semverResult.rangeMatchA ? "Matches" : "No match"}
                  </Badge>
                ) : (
                  <span className="text-xs text-text-muted">—</span>
                )}
              </div>
              <div className="rounded-xl border border-border bg-bg p-3 flex items-center justify-between gap-2 min-w-0">
                <span className="text-xs font-mono text-text-2 truncate">B: {semverB.trim() || "—"}</span>
                {semverResult.rangeMatchB !== null ? (
                  <Badge variant={semverResult.rangeMatchB ? "success" : "danger"} size="sm">
                    {semverResult.rangeMatchB ? "Matches" : "No match"}
                  </Badge>
                ) : (
                  <span className="text-xs text-text-muted">—</span>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ── Tab 2: Unix chmod ── */}
      {activeTab === "chmod" && (
        <Card
          id="dev-panel-chmod"
          role="tabpanel"
          aria-labelledby="dev-tab-chmod"
          padding="md"
          className="p-3.5 sm:p-6 space-y-6 min-w-0 max-w-full"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="chmod-octal" className="block text-sm font-medium text-text">
                Octal Mode (3 or 4 digits)
              </label>
              <input
                id="chmod-octal"
                type="text"
                value={octalInput}
                onChange={(e) => handleOctalChange(e.target.value)}
                spellCheck={false}
                className="w-full min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="chmod-sym" className="block text-sm font-medium text-text">
                Symbolic Mode (9-char or 10-char <code>ls -l</code>)
              </label>
              <input
                id="chmod-sym"
                type="text"
                value={symbolicInput}
                onChange={(e) => handleSymbolicChange(e.target.value)}
                spellCheck={false}
                className="w-full min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>
          </div>

          {chmodError && (
            <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
              {chmodError}
            </div>
          )}

          {/* Presets */}
          <div className="flex flex-wrap gap-2">
            {CHMOD_PRESETS.map((p) => (
              <Button
                key={p.label}
                variant={chmodMode === p.mode ? "primary" : "secondary"}
                size="sm"
                onClick={() => applyMode(p.mode)}
                className="min-h-11"
              >
                {p.label}
              </Button>
            ))}
          </div>

          {/* Matrix */}
          <div className="overflow-x-auto w-full max-w-full min-w-0 rounded-xl border border-border">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="bg-surface-elevated text-text-2">
                <tr>
                  <th className="p-3 font-medium whitespace-nowrap">Scope</th>
                  <th className="p-3 font-medium text-center whitespace-nowrap">Read (4)</th>
                  <th className="p-3 font-medium text-center whitespace-nowrap">Write (2)</th>
                  <th className="p-3 font-medium text-center whitespace-nowrap">Execute (1)</th>
                  <th className="p-3 font-medium text-center whitespace-nowrap">Special</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-bg">
                {(
                  [
                    {
                      scope: "Owner",
                      rBit: 0o400,
                      wBit: 0o200,
                      xBit: 0o100,
                      sBit: 0o4000,
                      sLabel: "setuid (4000)",
                    },
                    {
                      scope: "Group",
                      rBit: 0o040,
                      wBit: 0o020,
                      xBit: 0o010,
                      sBit: 0o2000,
                      sLabel: "setgid (2000)",
                    },
                    {
                      scope: "Others",
                      rBit: 0o004,
                      wBit: 0o002,
                      xBit: 0o001,
                      sBit: 0o1000,
                      sLabel: "sticky (1000)",
                    },
                  ] as const
                ).map((row) => (
                  <tr key={row.scope}>
                    <th className="p-3 font-medium text-text whitespace-nowrap">{row.scope}</th>
                    {(
                      [
                        { bit: row.rBit, name: "read" },
                        { bit: row.wBit, name: "write" },
                        { bit: row.xBit, name: "execute" },
                      ] as const
                    ).map((col) => (
                      <td key={col.name} className="p-3 text-center">
                        <label className="inline-flex items-center justify-center min-h-11 min-w-11 cursor-pointer">
                          <input
                            type="checkbox"
                            aria-label={`${row.scope} ${col.name}`}
                            checked={(chmodMode & col.bit) !== 0}
                            onChange={() => toggleBit(col.bit)}
                            className="w-4 h-4 accent-primary rounded"
                          />
                        </label>
                      </td>
                    ))}
                    <td className="p-3 text-center whitespace-nowrap">
                      <label className="inline-flex items-center gap-2 min-h-11 cursor-pointer text-xs text-text-2">
                        <input
                          type="checkbox"
                          checked={(chmodMode & row.sBit) !== 0}
                          onChange={() => toggleBit(row.sBit)}
                          className="w-4 h-4 accent-primary rounded"
                        />
                        <span>{row.sLabel}</span>
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl border border-border bg-surface-elevated p-4 flex flex-wrap items-center justify-between gap-3 min-w-0">
            <code className="text-sm font-mono text-text break-all">
              chmod {chmodInfo.octal} target_file &nbsp;·&nbsp; {chmodInfo.symbolic} (short:{" "}
              {chmodInfo.octalShort})
            </code>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void handleCopy("chmod-cmd", `chmod ${chmodInfo.octal} `, "chmod command")
                }
                className="min-h-11"
              >
                {copiedKey === "chmod-cmd" ? (
                  <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                )}
                Copy Command
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopy("chmod-sym", chmodInfo.symbolic, "symbolic mode")}
                className="min-h-11"
              >
                {copiedKey === "chmod-sym" ? (
                  <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                )}
                Copy Symbolic
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* ── Tab 3: PII Text Redactor ── */}
      {activeTab === "pii" && (
        <Card
          id="dev-panel-pii"
          role="tabpanel"
          aria-labelledby="dev-tab-pii"
          padding="md"
          className="p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full"
        >
          <div className="rounded-xl border border-warning/40 bg-warning/5 p-3 text-xs sm:text-sm text-text-2 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Pattern-based redaction runs locally in your browser. Payment cards are only redacted
              when they pass the <strong>Luhn Mod-10 checksum</strong>. Phone matching is{" "}
              <strong>best-effort regex</strong> and may miss unusual formats or match similar digit
              sequences — always review output before sharing sensitive logs.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <fieldset className="flex flex-wrap gap-3 min-w-0">
              <legend className="sr-only">Redaction categories</legend>
              {(
                [
                  { id: "secret", label: "API Secrets" },
                  { id: "email", label: "Emails" },
                  { id: "card", label: "Cards (Luhn)" },
                  { id: "ipv4", label: "IPv4" },
                  { id: "phone", label: "Phones (best-effort)" },
                ] as const
              ).map((cat) => (
                <label
                  key={cat.id}
                  className="inline-flex items-center gap-2 min-h-11 px-3 rounded-lg border border-border bg-bg text-sm text-text cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={piiCats[cat.id]}
                    onChange={() => togglePiiCat(cat.id)}
                    className="w-4 h-4 accent-primary rounded"
                  />
                  <span>{cat.label}</span>
                </label>
              ))}
            </fieldset>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPiiInput(PII_SAMPLE)}
                className="min-h-11"
              >
                Load Sample
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPiiInput("")}
                disabled={!piiInput}
                className="min-h-11"
              >
                <Trash2 className="w-4 h-4 mr-1.5" aria-hidden="true" />
                Clear
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0 max-w-full">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="pii-input" className="block text-sm font-medium text-text">
                Input Text / Logs
              </label>
              <textarea
                id="pii-input"
                rows={7}
                value={piiInput}
                onChange={(e) => setPiiInput(e.target.value)}
                placeholder="Paste logs, support tickets, or snippets to redact locally..."
                className="w-full rounded-xl border border-border bg-bg p-3 text-xs sm:text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pii-output" className="text-sm font-medium text-text">
                  Redacted Output
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopy("pii-out", piiResult.redactedText, "redacted text")}
                  disabled={!piiResult.redactedText}
                  className="min-h-11"
                >
                  {copiedKey === "pii-out" ? (
                    <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  )}
                  Copy
                </Button>
              </div>
              <textarea
                id="pii-output"
                rows={7}
                readOnly
                value={piiResult.redactedText}
                placeholder="Redacted output appears here..."
                className="w-full rounded-xl border border-border bg-surface-elevated p-3 text-xs sm:text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="primary" size="sm">
              Total: {piiResult.totalRedactions}
            </Badge>
            <Badge variant="neutral" size="sm">
              Secrets: {piiResult.counts.secret}
            </Badge>
            <Badge variant="neutral" size="sm">
              Emails: {piiResult.counts.email}
            </Badge>
            <Badge variant="neutral" size="sm">
              Cards: {piiResult.counts.card}
            </Badge>
            <Badge variant="neutral" size="sm">
              IPv4: {piiResult.counts.ipv4}
            </Badge>
            <Badge variant="neutral" size="sm">
              Phones: {piiResult.counts.phone}
              {piiResult.phoneBestEffort ? " (best-effort)" : ""}
            </Badge>
          </div>

          {/* Standalone Luhn helper */}
          <div className="pt-4 border-t border-border space-y-2 min-w-0">
            <label htmlFor="pii-luhn" className="block text-sm font-medium text-text">
              Quick Luhn Mod-10 Check
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
              <input
                id="pii-luhn"
                type="text"
                value={luhnInput}
                onChange={(e) => setLuhnInput(e.target.value)}
                placeholder="e.g. 4111-1111-1111-1111"
                spellCheck={false}
                className="flex-1 min-w-0 min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              {luhnStatus && (
                <Badge variant={luhnStatus.valid ? "success" : "danger"} size="sm">
                  {luhnStatus.message}
                </Badge>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* ── Tab 4: Unicode / Invisible / Bidi Inspector ── */}
      {activeTab === "unicode" && (
        <Card
          id="dev-panel-unicode"
          role="tabpanel"
          aria-labelledby="dev-tab-unicode"
          padding="md"
          className="p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setUnicodeInput("const access = '\u202Eresu\u2066// admin\u2069';")}
                className="min-h-11"
              >
                Load Bidi RLO Sample
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setUnicodeInput("a\u200Bb\uFEFFc\u00A0d\u0007😀")}
                className="min-h-11"
              >
                Load Invisible + Emoji Sample
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setUnicodeInput("")}
                disabled={!unicodeInput}
                className="min-h-11"
              >
                <Trash2 className="w-4 h-4 mr-1.5" aria-hidden="true" />
                Clear
              </Button>
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <label htmlFor="unicode-input" className="block text-sm font-medium text-text">
              Text or Code Snippet to Inspect
            </label>
            <textarea
              id="unicode-input"
              rows={5}
              value={unicodeInput}
              onChange={(e) => setUnicodeInput(e.target.value)}
              placeholder="Paste source code, usernames, or copied text to check for hidden Bidi Trojan-Source, zero-width, NBSP, or control characters..."
              spellCheck={false}
              className="w-full rounded-xl border border-border bg-bg p-3 text-xs sm:text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs min-w-0">
            <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
              <p className="text-text-muted">UTF-16 Length</p>
              <p className="font-mono text-base font-semibold text-text mt-0.5">
                {unicodeResult.utf16Length}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
              <p className="text-text-muted">UTF-8 Bytes</p>
              <p className="font-mono text-base font-semibold text-text mt-0.5">
                {unicodeResult.utf8Bytes}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
              <p className="text-text-muted">Code Points</p>
              <p className="font-mono text-base font-semibold text-text mt-0.5">
                {unicodeResult.codePointCount}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
              <p className="text-text-muted">Bidi Controls</p>
              <p
                className={`font-mono text-base font-semibold mt-0.5 ${
                  unicodeResult.hasBidiTrojanSource ? "text-danger" : "text-text"
                }`}
              >
                {unicodeResult.counts["bidi-control"]}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
              <p className="text-text-muted">Zero-Width</p>
              <p
                className={`font-mono text-base font-semibold mt-0.5 ${
                  unicodeResult.hasZeroWidth ? "text-warning" : "text-text"
                }`}
              >
                {unicodeResult.counts["zero-width"]}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
              <p className="text-text-muted">NBSP / Control</p>
              <p className="font-mono text-base font-semibold text-text mt-0.5">
                {unicodeResult.counts.nbsp} / {unicodeResult.counts.control}
              </p>
            </div>
          </div>

          {unicodeResult.hasBidiTrojanSource && (
            <div
              role="alert"
              className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Bidi override/isolate control characters detected (Trojan-Source risk: visually
                reordered text may differ from logical execution order).
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 min-h-11 cursor-pointer text-sm text-text">
                <input
                  type="checkbox"
                  checked={showAllCodePoints}
                  onChange={(e) => setShowAllCodePoints(e.target.checked)}
                  className="w-4 h-4 accent-primary rounded"
                />
                <span>Show all code points ({unicodeResult.codePointCount})</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-11 cursor-pointer text-sm text-text">
                <input
                  type="checkbox"
                  checked={replaceNbspOnStrip}
                  onChange={(e) => setReplaceNbspOnStrip(e.target.checked)}
                  className="w-4 h-4 accent-primary rounded"
                />
                <span>Convert NBSP to ASCII space when copying cleaned text</span>
              </label>
            </div>

            <Button
              variant="secondary"
              size="sm"
              disabled={!unicodeInput}
              onClick={() =>
                void handleCopy("unicode-clean", strippedUnicodeText, "cleaned text")
              }
              className="min-h-11"
            >
              {copiedKey === "unicode-clean" ? (
                <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
              )}
              Copy Cleaned Text
            </Button>
          </div>

          <div className="overflow-x-auto w-full max-w-full min-w-0 rounded-xl border border-border">
            <table className="w-full text-xs sm:text-sm text-left border-collapse">
              <thead className="bg-surface-elevated text-text-2">
                <tr>
                  <th className="p-3 font-medium whitespace-nowrap">#</th>
                  <th className="p-3 font-medium whitespace-nowrap">UTF-16</th>
                  <th className="p-3 font-medium whitespace-nowrap">Hex</th>
                  <th className="p-3 font-medium whitespace-nowrap">Name</th>
                  <th className="p-3 font-medium whitespace-nowrap">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-bg">
                {displayedPoints.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-text-muted">
                      {unicodeInput
                        ? "No Bidi, zero-width, NBSP, or control characters detected."
                        : "Enter text above to inspect code points."}
                    </td>
                  </tr>
                ) : (
                  displayedPoints.map((entry) => (
                    <tr key={`${entry.index}-${entry.hex}`}>
                      <td className="p-3 font-mono text-text-muted whitespace-nowrap">
                        {entry.index}
                      </td>
                      <td className="p-3 font-mono text-text-muted whitespace-nowrap">
                        {entry.utf16Offset}
                      </td>
                      <td className="p-3 font-mono font-medium text-text whitespace-nowrap">
                        {entry.hex}
                      </td>
                      <td className="p-3 text-text-2 whitespace-nowrap">{entry.name}</td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1">
                          {entry.flags.length ? (
                            entry.flags.map((f) => (
                              <Badge
                                key={f}
                                variant={
                                  f === "bidi-control"
                                    ? "danger"
                                    : f === "zero-width" || f === "control"
                                      ? "warning"
                                      : "neutral"
                                }
                                size="sm"
                              >
                                {f}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-text-muted">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {sourceTotalCount > MAX_DISPLAY_CODEPOINTS && (
            <p className="text-xs text-text-muted">
              Showing first {MAX_DISPLAY_CODEPOINTS} of {sourceTotalCount} entries to keep the page
              responsive. Summary counts above reflect the full input.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
