"use client";

import { useState, useMemo, useCallback, useRef } from "react";
import { Download, Table2, Sparkles, FileWarning, Search, ArrowUpDown, Database, Upload, Trash2 } from "lucide-react";
import { CopyButton } from "@/components/ui/CopyButton";
import { useObjectUrlManager } from "@/src/lib/hooks";
import {
  cleanCsvRows,
  parseCsv,
  profileCsvColumns,
  rowsToSqlInserts,
  type CsvParseResult,
} from "@/src/lib/data-engine";

type StudioTab = "table" | "profile" | "clean" | "export";

const DELIMITERS: { value: string; label: string; ext: string }[] = [
  { value: ",", label: "Comma (,)", ext: "csv" },
  { value: "\t", label: "Tab (TSV)", ext: "tsv" },
  { value: ";", label: "Semicolon (;)", ext: "csv" },
  { value: "|", label: "Pipe (|)", ext: "psv" },
];

const SAMPLE_CSV = `id,name,email,score,active,joined
1,Alice,alice@example.com,94.5,true,2026-01-12
2,Bob,bob@example.com,,true,2026-02-03
2,Bob,bob@example.com,,true,2026-02-03
3,Carol,,81.0,false,2026-04-19
4,Dan,dan@example.com,76.25,true,2026-05-01`;

function serializeDelimited(parsed: CsvParseResult, delimiter: string): string {
  const quote = (val: string) => {
    if (val.includes(delimiter) || val.includes('"') || val.includes("\n") || val.includes("\r")) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const lines = [
    parsed.headers.map(quote).join(delimiter),
    ...parsed.rows.map((r) => parsed.headers.map((_, i) => quote(r[i] ?? "")).join(delimiter)),
  ];
  return lines.join("\n");
}

export default function CsvStudioClient() {
  const [rawInput, setRawInput] = useState(SAMPLE_CSV);
  const [delimiter, setDelimiter] = useState(",");
  const [outDelimiter, setOutDelimiter] = useState("\t");
  const [tab, setTab] = useState<StudioTab>("table");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [trimCells, setTrimCells] = useState(true);
  const [dropEmptyRows, setDropEmptyRows] = useState(true);
  const [dedupeCols, setDedupeCols] = useState<number[]>([]);
  const [sqlTable, setSqlTable] = useState("records");
  const [cleanNotice, setCleanNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { createUrl, revokeUrl } = useObjectUrlManager();

  const parsed = useMemo(() => parseCsv(rawInput, delimiter), [rawInput, delimiter]);
  const profiles = useMemo(() => profileCsvColumns(parsed), [parsed]);

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = parsed.rows.map((row, idx) => ({ row, idx }));
    if (q) {
      list = list.filter(({ row }) => row.some((cell) => cell.toLowerCase().includes(q)));
    }
    if (sortCol !== null) {
      list = [...list].sort((a, b) => {
        const av = a.row[sortCol] ?? "";
        const bv = b.row[sortCol] ?? "";
        const an = Number(av);
        const bn = Number(bv);
        let cmp = 0;
        if (av !== "" && bv !== "" && Number.isFinite(an) && Number.isFinite(bn)) {
          cmp = an - bn;
        } else {
          cmp = av.localeCompare(bv);
        }
        return sortAsc ? cmp : -cmp;
      });
    }
    return list;
  }, [parsed.rows, searchQuery, sortAsc, sortCol]);

  const convertedDelimited = useMemo(() => serializeDelimited(parsed, outDelimiter), [outDelimiter, parsed]);
  const convertedJson = useMemo(() => {
    const objs = parsed.rows.map((r) => {
      const obj: Record<string, string> = {};
      parsed.headers.forEach((h, i) => {
        obj[h || `col_${i + 1}`] = r[i] ?? "";
      });
      return obj;
    });
    return JSON.stringify(objs, null, 2);
  }, [parsed]);
  const convertedSql = useMemo(
    () => rowsToSqlInserts(sqlTable, parsed.headers, parsed.rows),
    [parsed.headers, parsed.rows, sqlTable]
  );

  const handleSort = useCallback(
    (colIdx: number) => {
      if (sortCol === colIdx) {
        setSortAsc((prev) => !prev);
      } else {
        setSortCol(colIdx);
        setSortAsc(true);
      }
    },
    [sortCol]
  );

  const toggleDedupeCol = useCallback((colIdx: number) => {
    setDedupeCols((prev) => (prev.includes(colIdx) ? prev.filter((c) => c !== colIdx) : [...prev, colIdx]));
  }, []);

  const handleApplyClean = useCallback(() => {
    const cleaned = cleanCsvRows(parsed, {
      trim: trimCells,
      dropEmptyRows,
      dedupeKeyIndices: dedupeCols,
    });
    const removed = parsed.rows.length - cleaned.rows.length;
    setRawInput(serializeDelimited(cleaned, delimiter));
    setCleanNotice(`Cleaned: ${cleaned.rows.length} row(s) kept, ${removed} removed.`);
  }, [dedupeCols, delimiter, dropEmptyRows, parsed, trimCells]);

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!f) return;
    const text = await f.text();
    setRawInput(text);
    setCleanNotice("");
    if (/\.tsv$/i.test(f.name)) setDelimiter("\t");
  }, []);

  const downloadText = useCallback(
    (content: string, fileName: string, mime: string) => {
      const blob = new Blob([content], { type: mime });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => revokeUrl(url), 1000);
    },
    [createUrl, revokeUrl]
  );

  const outExt = DELIMITERS.find((d) => d.value === outDelimiter)?.ext ?? "csv";

  const TABS: { id: StudioTab; label: string }[] = [
    { id: "table", label: "Table / Sort & Filter" },
    { id: "profile", label: "Profile & Missing" },
    { id: "clean", label: "Clean & Dedupe" },
    { id: "export", label: "Convert & SQL" },
  ];

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Input Panel */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="csv-in-delim" className="text-xs font-semibold text-text-2">
              Input Delimiter
            </label>
            <select
              id="csv-in-delim"
              value={delimiter}
              onChange={(e) => setDelimiter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl bg-bg border border-border text-text text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              {DELIMITERS.map((d) => (
                <option key={d.label} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 rounded-xl bg-bg border border-border text-text text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open CSV/TSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRawInput("");
                setCleanNotice("");
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-bg border border-border text-text-3 hover:text-error text-xs font-semibold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        <label htmlFor="csv-raw-input" className="sr-only">
          CSV or delimited text input
        </label>
        <textarea
          id="csv-raw-input"
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          rows={6}
          spellCheck={false}
          placeholder="Paste CSV, TSV, semicolon, or pipe-delimited data here..."
          className="w-full p-3 rounded-xl bg-bg border border-border text-text font-mono text-xs leading-relaxed resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        />

        <div className="flex flex-wrap items-center gap-4 text-xs text-text-3 font-mono">
          <span>{parsed.headers.length} column(s)</span>
          <span>{parsed.rows.length} row(s)</span>
          <span className={parsed.warnings.length > 0 ? "text-warning font-semibold" : "text-success"}>
            {parsed.warnings.length} warning(s)
          </span>
        </div>

        {parsed.warnings.length > 0 && (
          <div role="status" className="p-3 rounded-xl bg-warning/10 border border-warning/20 text-xs text-text space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <FileWarning className="w-4 h-4 text-warning" aria-hidden="true" />
              <span>RFC 4180 Validation Diagnostics</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-text-2">
              {parsed.warnings.slice(0, 10).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
              {parsed.warnings.length > 10 && <li>…and {parsed.warnings.length - 10} more warning(s)</li>}
            </ul>
          </div>
        )}
      </div>

      {/* Mode Tabs */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-5 min-w-0 max-w-full">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="CSV Studio panels">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                tab === t.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-bg text-text-2 border-border hover:bg-surface-elevated"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "table" && (
          <div className="space-y-4 min-w-0">
            <div className="relative">
              <Search className="w-4 h-4 text-text-3 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <label htmlFor="csv-filter" className="sr-only">
                Filter rows
              </label>
              <input
                id="csv-filter"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter rows across all columns..."
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-bg border border-border text-text text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>

            {parsed.headers.length === 0 ? (
              <p className="text-xs text-text-3 flex items-center gap-2 py-4">
                <Table2 className="w-4 h-4" aria-hidden="true" />
                <span>Enter or upload delimited data to inspect rows.</span>
              </p>
            ) : (
              <>
                <div className="overflow-x-auto border border-border rounded-xl bg-bg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface border-b border-border">
                      <tr>
                        {parsed.headers.map((h, colIdx) => (
                          <th key={`${h}-${colIdx}`} className="p-0 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleSort(colIdx)}
                              className="w-full min-h-[40px] px-3 py-2 flex items-center gap-1 font-bold text-text hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                            >
                              <span>{h || `(col ${colIdx + 1})`}</span>
                              <ArrowUpDown className="w-3 h-3 text-text-3" aria-hidden="true" />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.slice(0, 100).map(({ row, idx }) => (
                        <tr key={idx} className="border-b border-border/50 last:border-0 hover:bg-surface/60">
                          {parsed.headers.map((_, colIdx) => (
                            <td key={colIdx} className="px-3 py-2 font-mono whitespace-nowrap text-text-2">
                              {row[colIdx] ?? ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visibleRows.length > 100 && (
                  <p className="text-xs text-text-3">
                    Showing first 100 of {visibleRows.length} matching rows. Exports include all rows.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {tab === "profile" && (
          <div className="overflow-x-auto border border-border rounded-xl bg-bg">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface border-b border-border text-text-3">
                <tr>
                  <th className="p-3">Column</th>
                  <th className="p-3">Inferred Type</th>
                  <th className="p-3">Missing</th>
                  <th className="p-3">Missing %</th>
                  <th className="p-3">Unique</th>
                  <th className="p-3">Range</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p, i) => (
                  <tr key={`${p.name}-${i}`} className="border-b border-border/50 last:border-0">
                    <td className="p-3 font-bold text-text">{p.name || `(col ${i + 1})`}</td>
                    <td className="p-3 font-mono text-primary">{p.inferredType}</td>
                    <td className="p-3 font-mono tabular-nums">{p.nullCount}</td>
                    <td className="p-3 font-mono tabular-nums">{p.nullPercent}%</td>
                    <td className="p-3 font-mono tabular-nums">{p.uniqueCount}</td>
                    <td className="p-3 font-mono tabular-nums">
                      {p.min !== undefined && p.max !== undefined ? `${p.min} – ${p.max}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "clean" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-text-2 min-h-[36px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={trimCells}
                  onChange={(e) => setTrimCells(e.target.checked)}
                  className="rounded border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <span>Trim leading/trailing whitespace</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-text-2 min-h-[36px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dropEmptyRows}
                  onChange={(e) => setDropEmptyRows(e.target.checked)}
                  className="rounded border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <span>Drop completely empty rows</span>
              </label>
            </div>

            {parsed.headers.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-text-2">
                  Deduplicate by selected key columns (leave empty to skip deduplication):
                </p>
                <div className="flex flex-wrap gap-2">
                  {parsed.headers.map((h, colIdx) => (
                    <button
                      key={`${h}-${colIdx}`}
                      type="button"
                      aria-pressed={dedupeCols.includes(colIdx)}
                      onClick={() => toggleDedupeCol(colIdx)}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                        dedupeCols.includes(colIdx)
                          ? "bg-primary/15 border-primary text-text"
                          : "bg-bg border-border text-text-3 hover:text-text"
                      }`}
                    >
                      {h || `col_${colIdx + 1}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleApplyClean}
                className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Apply Cleanup to Input</span>
              </button>
              {cleanNotice && (
                <span role="status" className="text-xs font-semibold text-success">
                  {cleanNotice}
                </span>
              )}
            </div>
          </div>
        )}

        {tab === "export" && (
          <div className="space-y-5">
            {/* Delimiter / TSV */}
            <div className="bg-bg border border-border rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label htmlFor="csv-out-delim" className="text-xs font-bold text-text">
                    Convert Delimiter
                  </label>
                  <select
                    id="csv-out-delim"
                    value={outDelimiter}
                    onChange={(e) => setOutDelimiter(e.target.value)}
                    className="min-h-[40px] px-2.5 rounded-lg bg-surface border border-border text-xs text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {DELIMITERS.map((d) => (
                      <option key={d.label} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <CopyButton text={convertedDelimited} />
                  <button
                    type="button"
                    onClick={() => downloadText(convertedDelimited, `data.${outExt}`, "text/plain;charset=utf-8")}
                    className="min-h-[40px] px-3 rounded-lg bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.{outExt.toUpperCase()}</span>
                  </button>
                </div>
              </div>
              <pre className="p-3 rounded-lg bg-surface border border-border text-xs font-mono overflow-x-auto max-h-40 text-text-2">
                {convertedDelimited}
              </pre>
            </div>

            {/* JSON Export */}
            <div className="bg-bg border border-border rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-text">JSON Array Output</span>
                <div className="flex items-center gap-2">
                  <CopyButton text={convertedJson} />
                  <button
                    type="button"
                    onClick={() => downloadText(convertedJson, "data.json", "application/json;charset=utf-8")}
                    className="min-h-[40px] px-3 rounded-lg bg-surface border border-border text-text text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.JSON</span>
                  </button>
                </div>
              </div>
              <pre className="p-3 rounded-lg bg-surface border border-border text-xs font-mono overflow-x-auto max-h-40 text-text-2">
                {convertedJson}
              </pre>
            </div>

            {/* SQL INSERT Export */}
            <div className="bg-bg border border-border rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-primary" aria-hidden="true" />
                  <label htmlFor="csv-sql-table" className="text-xs font-bold text-text">
                    SQL INSERT Table
                  </label>
                  <input
                    id="csv-sql-table"
                    value={sqlTable}
                    onChange={(e) => setSqlTable(e.target.value)}
                    className="min-h-[40px] w-36 px-2.5 rounded-lg bg-surface border border-border text-xs font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <CopyButton text={convertedSql} />
                  <button
                    type="button"
                    onClick={() => downloadText(convertedSql, `${sqlTable || "records"}.sql`, "text/sql;charset=utf-8")}
                    className="min-h-[40px] px-3 rounded-lg bg-surface border border-border text-text text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.SQL</span>
                  </button>
                </div>
              </div>
              <p className="text-xs text-warning">
                Uses ANSI double-quoted identifiers and single-quoted literals. Review types and target SQL dialect (MySQL/Postgres/SQLite) before running against a database.
              </p>
              <pre className="p-3 rounded-lg bg-surface border border-border text-xs font-mono overflow-x-auto max-h-48 text-text-2">
                {convertedSql}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
