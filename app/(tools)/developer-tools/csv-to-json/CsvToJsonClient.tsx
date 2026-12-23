'use client';

import React, { useState, useMemo } from 'react';
import { Table as TableIcon, AlertTriangle } from 'lucide-react';
import { blobManager } from '@/src/lib/blob-manager';
import { useToast } from '@/components/ui/Toast';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { ToolInput } from '@/components/ui/ToolInput';
import { ToolResultArea } from '@/components/ui/ToolResultArea';

type ConversionMode = 'csv-to-json' | 'json-to-csv';
type Delimiter = ',' | ';' | '\t' | '|' | 'auto';

interface CSVParseOptions {
  delimiter: Delimiter;
  hasHeader: boolean;
  trimValues: boolean;
  skipEmptyRows: boolean;
  parseNumbers: boolean;
  parseBooleans: boolean;
}

interface ParseResult {
  data: Record<string, unknown>[];
  headers: string[];
  rowCount: number;
  colCount: number;
  errors: { row: number; message: string }[];
  preview: Record<string, unknown>[];
}

function detectDelimiter(csv: string): string {
  const firstLine = csv.split('\n')[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const pipeCount = (firstLine.match(/\|/g) || []).length;
  
  const max = Math.max(commaCount, semiCount, tabCount, pipeCount);
  if (max === 0) return ',';
  if (max === commaCount) return ',';
  if (max === semiCount) return ';';
  if (max === tabCount) return '\t';
  return '|';
}

function inferType(value: string, options: CSVParseOptions): unknown {
  if (options.trimValues) value = value.trim();
  if (value === '') return null;
  
  if (options.parseNumbers && !isNaN(Number(value))) {
    return Number(value);
  }
  
  if (options.parseBooleans) {
    const v = value.toLowerCase();
    if (v === 'true' || v === 'yes') return true;
    if (v === 'false' || v === 'no') return false;
  }
  
  return value;
}

function parseCSVRaw(csv: string, delimiter: string): string[][] {
  const result: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = '';
  let inQuotes = false;
  
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (char === '"') {
      if (inQuotes && csv[i + 1] === '"') {
        currentVal += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      currentRow.push(currentVal);
      currentVal = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && csv[i + 1] === '\n') i++;
      currentRow.push(currentVal);
      result.push(currentRow);
      currentRow = [];
      currentVal = '';
    } else {
      currentVal += char;
    }
  }
  
  currentRow.push(currentVal);
  if (currentRow.length > 1 || currentRow[0] !== '') {
    result.push(currentRow);
  }
  return result;
}

function parseCSV(csv: string, options: CSVParseOptions): ParseResult {
  if (!csv.trim()) return { data: [], headers: [], rowCount: 0, colCount: 0, errors: [], preview: [] };

  const actualDelimiter = options.delimiter === 'auto' ? detectDelimiter(csv) : options.delimiter;
  const rows = parseCSVRaw(csv, actualDelimiter);
  const result: Record<string, unknown>[] = [];
  const errors: { row: number; message: string }[] = [];
  
  let headers: string[] = [];
  let startIndex = 0;

  if (options.hasHeader && rows.length > 0) {
    headers = (rows[0] || []).map(h => options.trimValues ? h.trim() : h);
    startIndex = 1;
  }

  for (let i = startIndex; i < rows.length; i++) {
    const values = rows[i] || [];
    if (options.skipEmptyRows && values.every(v => !v.trim())) continue;
    
    if (!options.hasHeader && headers.length === 0) {
      headers = values.map((_, idx) => `Column${idx + 1}`);
    }

    if (values.length !== headers.length) {
      errors.push({ row: i + 1, message: `Expected ${headers.length} columns, found ${values.length}` });
    }

    const obj: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      obj[header] = inferType(values[idx] || '', options);
    });
    result.push(obj);
  }

  return {
    data: result,
    headers,
    rowCount: result.length,
    colCount: headers.length,
    errors,
    preview: result.slice(0, 5)
  };
}

function neutralizeCsvFormula(str: string): string {
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function escapeCsvCell(raw: string, delimiter: string): string {
  const safe = neutralizeCsvFormula(raw);
  if (safe.includes(delimiter) || safe.includes('\n') || safe.includes('\r') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function jsonToCSV(jsonStr: string, options: CSVParseOptions): { value: string; error?: string } {
  try {
    const data = JSON.parse(jsonStr);
    if (!Array.isArray(data)) return { value: '', error: 'Error: JSON must be an array of objects' };
    if (data.length === 0) return { value: '' };

    const actualDelimiter = options.delimiter === 'auto' ? ',' : options.delimiter;
    const headers = Array.from(new Set(data.flatMap(item => (item && typeof item === 'object' ? Object.keys(item) : []))));
    if (headers.length === 0) return { value: '', error: 'Error: JSON array items must be objects with keys' };
    
    let csv = '';
    if (options.hasHeader) {
      csv += headers.map(h => escapeCsvCell(h, actualDelimiter)).join(actualDelimiter) + '\n';
    }

    data.forEach(row => {
      const record = row && typeof row === 'object' ? (row as Record<string, unknown>) : {};
      const values = headers.map(h => {
        const val = record[h];
        if (val === null || val === undefined) return '';
        const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
        return escapeCsvCell(str, actualDelimiter);
      });
      csv += values.join(actualDelimiter) + '\n';
    });

    return { value: csv };
  } catch (err) {
    return { value: '', error: `Error parsing JSON: ${err instanceof Error ? err.message : 'Unknown error'}` };
  }
}

export default function CsvToJsonClient() {
  const { toast } = useToast();
  const [mode, setMode] = useState<ConversionMode>('csv-to-json');
  const [input, setInput] = useState<string>('');
  const [options, setOptions] = useState<CSVParseOptions>({
    delimiter: 'auto',
    hasHeader: true,
    trimValues: true,
    skipEmptyRows: true,
    parseNumbers: true,
    parseBooleans: true,
  });

  const parsedResult = useMemo(() => {
    if (mode === 'csv-to-json') {
      return parseCSV(input, options);
    }
    return null;
  }, [input, options, mode]);

  const outputResult = useMemo<{ value: string; error?: string }>(() => {
    if (mode === 'csv-to-json') {
      if (!parsedResult || !input.trim()) return { value: '' };
      return { value: JSON.stringify(parsedResult.data, null, 2) };
    } else {
      if (!input.trim()) return { value: '' };
      return jsonToCSV(input, options);
    }
  }, [mode, input, options, parsedResult]);

  const handleDownload = () => {
    if (!outputResult.value) return;
    const blob = new Blob([outputResult.value], { type: mode === 'csv-to-json' ? 'application/json' : 'text/csv' });
    const url = blobManager.create(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mode === 'csv-to-json' ? 'converted.json' : 'converted.csv';
    a.click();
    blobManager.revoke(url);
  };

  return (
    <ToolWorkspace
      tabs={{
        options: [
          { id: 'csv-to-json', label: 'CSV to JSON' },
          { id: 'json-to-csv', label: 'JSON to CSV' }
        ],
        activeId: mode,
        onChange: (id) => setMode(id as ConversionMode)
      }}
      input={
        <div className="space-y-4 flex flex-col h-full">
          <div className="flex justify-between items-center px-1">
            <label htmlFor="csv-json-input" className="text-sm font-bold text-text-2">
              Input {mode === 'csv-to-json' ? 'CSV' : 'JSON'}
            </label>
            {input && (
              <button 
                type="button"
                onClick={() => setInput('')}
                className="min-h-11 px-3 text-xs font-bold text-error hover:underline rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <ToolInput
            id="csv-json-input"
            value={input}
            onChange={(val) => {
              if (val.length > 5 * 1024 * 1024) {
                toast("Input text exceeds 5MB limit", "error");
              } else {
                setInput(val);
              }
            }}
            placeholder={mode === 'csv-to-json' ? "id,name,age\n1,John,30\n2,Jane,25" : "[\n  { \"id\": 1, \"name\": \"John\", \"age\": 30 }\n]"}
            mono
            rows={16}
            className="flex-1 min-h-[384px] resize-none"
          />
        </div>
      }
      optionsPanel={
        <div className="space-y-6">
          <h3 className="text-sm font-bold text-text-2">Parsing Options</h3>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="space-y-3">
              <label htmlFor="csv-delimiter-select" className="text-xs font-bold text-text-2">Delimiter</label>
              <select
                id="csv-delimiter-select"
                value={options.delimiter}
                onChange={(e) => setOptions({ ...options, delimiter: e.target.value as Delimiter })}
                className="w-full min-h-11 bg-bg border border-border rounded-xl p-2.5 text-sm font-medium text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-all"
              >
                <option value="auto">Auto-detect</option>
                <option value=",">Comma (,)</option>
                <option value=";">Semicolon (;)</option>
                <option value={'\t'}>Tab (\t)</option>
                <option value="|">Pipe (|)</option>
              </select>
            </div>

            <div className="space-y-3 flex flex-col justify-center">
              <label className="flex items-center gap-3 min-h-11 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={options.hasHeader}
                  onChange={(e) => setOptions({ ...options, hasHeader: e.target.checked })}
                  className="w-4 h-4 rounded text-blue focus-visible:ring-2 focus-visible:ring-border-focus border-border"
                />
                <span className="text-sm font-medium text-text-2 group-hover:text-text transition-colors">First row is header</span>
              </label>
              <label className="flex items-center gap-3 min-h-11 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={options.skipEmptyRows}
                  onChange={(e) => setOptions({ ...options, skipEmptyRows: e.target.checked })}
                  className="w-4 h-4 rounded text-blue focus-visible:ring-2 focus-visible:ring-border-focus border-border"
                />
                <span className="text-sm font-medium text-text-2 group-hover:text-text transition-colors">Skip empty rows</span>
              </label>
            </div>

            <div className="space-y-3 flex flex-col justify-center">
              <label className="flex items-center gap-3 min-h-11 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={options.parseNumbers}
                  onChange={(e) => setOptions({ ...options, parseNumbers: e.target.checked })}
                  className="w-4 h-4 rounded text-blue focus-visible:ring-2 focus-visible:ring-border-focus border-border"
                />
                <span className="text-sm font-medium text-text-2 group-hover:text-text transition-colors">Parse numbers</span>
              </label>
              <label className="flex items-center gap-3 min-h-11 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={options.parseBooleans}
                  onChange={(e) => setOptions({ ...options, parseBooleans: e.target.checked })}
                  className="w-4 h-4 rounded text-blue focus-visible:ring-2 focus-visible:ring-border-focus border-border"
                />
                <span className="text-sm font-medium text-text-2 group-hover:text-text transition-colors">Parse booleans</span>
              </label>
            </div>
          </div>
        </div>
      }
      output={
        <ToolResultArea
          label={`Output ${mode === 'csv-to-json' ? 'JSON' : 'CSV'}`}
          value={outputResult.value}
          onDownload={handleDownload}
          error={outputResult.error}
          language={mode === 'csv-to-json' ? "json" : "csv"}
          contentClassName="min-h-[384px]"
        />
      }
      infoPanel={
        mode === 'csv-to-json' && parsedResult && parsedResult.data.length > 0 && (
          <div className="bg-surface border border-border p-6 sm:p-8 rounded-4xl shadow-sm space-y-6" aria-live="polite">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2">
              <h3 className="text-sm font-bold text-text-2 flex items-center gap-2">
                <TableIcon className="w-4 h-4" aria-hidden="true" />
                Data Preview (First 5 Rows)
              </h3>
              <div className="flex items-center gap-4">
                {parsedResult.errors.length > 0 && (
                  <span className="flex items-center gap-1.5 text-warning px-2.5 py-1 bg-warning/10 rounded-lg text-xs font-bold tabular-nums">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {parsedResult.errors.length} Errors
                  </span>
                )}
                <span className="text-xs font-bold text-text-3 tabular-nums">
                  {parsedResult.rowCount} rows × {parsedResult.colCount} columns
                </span>
              </div>
            </div>
            
            <div className="bg-bg border border-border rounded-2xl overflow-hidden shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse whitespace-nowrap">
                <thead>
                  <tr className="bg-surface border-b border-border">
                    {parsedResult.headers.map((h, i) => (
                      <th key={i} className="px-4 py-3 text-xs font-bold uppercase tracking-widest text-text-muted border-r border-border last:border-r-0">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsedResult.preview.map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-border last:border-0 hover:bg-surface transition-colors">
                      {parsedResult.headers.map((h, colIndex) => (
                        <td key={colIndex} className="px-4 py-3 text-sm text-text-3 font-mono border-r border-border last:border-r-0">
                          {String(row[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      }
    />
  );
}
