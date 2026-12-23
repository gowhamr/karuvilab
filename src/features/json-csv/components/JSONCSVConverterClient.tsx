"use client";
import { useState, useMemo, useEffect, useId } from "react";
import { Download } from "lucide-react";
import { CopyButton } from "@/components/ui/CopyButton";
import { blobManager } from "@/src/lib/blob-manager";
import { useWorkflowIntegration } from "@/src/lib/workflow-hook";
import { useWorkflowStore } from "@/src/store/useWorkflowStore";
import { DataType } from "@/src/tool-registry";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";

function flattenRecord(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (val !== null && typeof val === "object" && !Array.isArray(val)) {
      Object.assign(result, flattenRecord(val as Record<string, unknown>, nextKey));
    } else if (Array.isArray(val)) {
      result[nextKey] = JSON.stringify(val);
    } else {
      result[nextKey] = val;
    }
  }
  return result;
}

function jsonToCSV(json: string): string {
  const data = JSON.parse(json);
  if (!Array.isArray(data)) throw new Error("Input must be a JSON array of objects");
  if (data.length === 0) return "";
  const flattened: Record<string, unknown>[] = data.map(row =>
    row && typeof row === "object" && !Array.isArray(row)
      ? flattenRecord(row as Record<string, unknown>)
      : { value: row }
  );
  const headers = Array.from(new Set(flattened.flatMap(row => Object.keys(row))));
  const escape = (v: unknown) => {
    let str = v == null ? "" : String(v);
    // Guard spreadsheet formula execution (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = "'" + str;
    }
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  };
  const rows = flattened.map(row => headers.map(h => escape(row[h])).join(","));
  return [headers.map(h => escape(h)).join(","), ...rows].join("\n");
}

function parseCSVRecords(csv: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let current = "";
  let inQuotes = false;
  const normalized = csv.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      if (inQuotes && normalized[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      row.push(current);
      current = "";
    } else if (ch === "\n" && !inQuotes) {
      row.push(current);
      records.push(row);
      row = [];
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || row.length > 0) {
    row.push(current);
    records.push(row);
  }
  return records.filter(r => r.some(cell => cell !== ""));
}

function csvToJSON(csv: string): string {
  const records = parseCSVRecords(csv.trim());
  if (records.length < 2) throw new Error("CSV must have at least a header row and one data row");
  const headers = records[0]!;
  const rows = records.slice(1).map(values =>
    Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""]))
  );
  return JSON.stringify(rows, null, 2);
}

const toolId = "json-csv";

export default function JSONCSVConverterClient() {
  const inputId = useId();
  const outputId = useId();
  const [tab, setTab] = useState<"json-csv" | "csv-json">("json-csv");
  const [input, setInput] = useState("");

  const { suggestedText } = useWorkflowIntegration(toolId);
  const setActiveItems = useWorkflowStore(state => state.setActiveItems);
  const addToChain = useWorkflowStore(state => state.addToChain);

  useEffect(() => {
    if (suggestedText) {
      Promise.resolve().then(() => {
        setInput(suggestedText);
      });
    }
  }, [suggestedText]);

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: "", error: "" };
    try {
      const res = tab === "json-csv" ? jsonToCSV(input) : csvToJSON(input);
      return { output: res, error: "" };
    } catch (e) {
      return { output: "", error: (e as Error).message };
    }
  }, [input, tab]);

  // Update workflow store when output changes
  useEffect(() => {
    if (output && !error) {
      const outType = tab === "json-csv" ? "csv" : "json";
      setActiveItems([{
        text: output,
        name: `converted-${Date.now()}.${outType}`,
        type: outType as DataType
      }]);
      addToChain(toolId);
    }
  }, [output, error, tab, setActiveItems, addToChain]);


  const placeholders = {
    "json-csv": '[{"name":"Alice","age":30},{"name":"Bob","age":25}]',
    "csv-json": "name,age\nAlice,30\nBob,25",
  };

  const handleDownload = () => {
    if (!output) return;
    const ext = tab === "json-csv" ? "csv" : "json";
    const mime = tab === "json-csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
    const blob = new Blob([output], { type: mime });
    const url = blobManager.create(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `converted.${ext}`;
    a.click();
    setTimeout(() => blobManager.revoke(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm space-y-5">
        <div className="flex gap-2" role="group" aria-label="Conversion direction">
          {(["json-csv", "csv-json"] as const).map(t => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => { setTab(t); setInput(""); }}
              className={`min-h-11 px-5 py-2 rounded-xl text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${tab === t ? "bg-primary text-primary-foreground" : "bg-bg border border-border text-text-2 hover:border-primary"}`}
            >
              {t === "json-csv" ? "JSON → CSV" : "CSV → JSON"}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <label htmlFor={inputId} className="text-sm font-bold text-text-2">
            {tab === "json-csv" ? "JSON Input" : "CSV Input"}
          </label>
          <textarea
            id={inputId}
            className="w-full px-4 py-3 bg-bg border border-border rounded-xl font-mono text-sm focus:ring-2 focus:ring-border-focus outline-none transition-colors resize-none"
            rows={8}
            placeholder={placeholders[tab]}
            value={input}
            onChange={e => setInput(e.target.value)}
          />
        </div>

        {error && (
          <div role="alert" className="bg-error/10 border border-error/20 rounded-xl p-3 text-sm text-error">{error}</div>
        )}
      </div>

      {output && !error && (
        <div className="bg-surface border border-border p-5 rounded-2xl space-y-3" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={outputId} className="text-sm font-bold text-text-2">
              {tab === "json-csv" ? "CSV Output" : "JSON Output"}
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 bg-bg border border-border rounded-lg text-xs font-bold text-text hover:border-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
              <CopyButton text={output} />
            </div>
          </div>
          <textarea
            id={outputId}
            readOnly
            className="w-full px-4 py-3 bg-bg border border-border rounded-xl font-mono text-sm text-text resize-none outline-none"
            rows={10}
            value={output}
          />
        </div>
      )}

      {output && !error && (
        <WorkflowSuggestions />
      )}
    </div>
  );
}
