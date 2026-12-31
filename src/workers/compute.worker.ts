import * as Comlink from "comlink";
import { EmiInputs, EmiResult, DiffLine } from "./types";

// Compute functions only
const api = {
  async minifyCode(code: string, lang: "css" | "js" | "html", onProgress: any) {
    if (lang === 'js') {
      try {
        const { minify } = await import("terser");
        const result = await minify(code, { compress: true, mangle: true, module: true });
        return { code: result.code || code, error: null };
      } catch (err: any) {
        return { 
          code, 
          error: { 
            type: 'premium_engine_unavailable', 
            message: 'Premium JS minification engine (Terser) is currently unavailable.' 
          } 
        };
      }
    }
    let minified = code;
    if (lang === "css") minified = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s*([{}:;,>~+])\s*/g, "$1").replace(/;\s*}/g, "}").replace(/\s+/g, " ").trim();
    if (lang === "html") minified = code.replace(/<!--[\s\S]*?-->/g, "").replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
    
    return { code: minified, error: null };
  },

  async computeDiff(textA: string, textB: string, ignoreWs: boolean = false, onProgress?: any) {
    const linesA = textA.split(/\r?\n/);
    const linesB = textB.split(/\r?\n/);
    const normA = ignoreWs ? linesA.map((l) => l.trim()) : linesA;
    const normB = ignoreWs ? linesB.map((l) => l.trim()) : linesB;

    // Trim common prefix & suffix so largely unchanged files run in near-linear time and memory
    let prefix = 0;
    const minLen = Math.min(linesA.length, linesB.length);
    while (prefix < minLen && normA[prefix] === normB[prefix]) {
      prefix++;
    }

    let suffix = 0;
    while (
      suffix < minLen - prefix &&
      normA[linesA.length - 1 - suffix] === normB[linesB.length - 1 - suffix]
    ) {
      suffix++;
    }

    const m = linesA.length - prefix - suffix;
    const n = linesB.length - prefix - suffix;
    const result: DiffLine[] = [];

    for (let p = 0; p < prefix; p++) {
      result.push({ type: "equal", text: linesA[p]!, lineA: p + 1, lineB: p + 1 });
    }

    if (m * n > 10000000) {
      for (let i = 0; i < m; i++) {
        result.push({ type: 'removed', text: linesA[prefix + i]!, lineA: prefix + i + 1 });
      }
      for (let j = 0; j < n; j++) {
        result.push({ type: 'added', text: linesB[prefix + j]!, lineB: prefix + j + 1 });
      }
    } else if (m > 0 || n > 0) {
      const stride = n + 1;
      // Flat Int32Array avoids boxed JS nested arrays (PERF-05)
      const dp = new Int32Array((m + 1) * stride);
      for (let i = m - 1; i >= 0; i--) {
        const aLine = normA[prefix + i]!;
        const rowOff = i * stride;
        const nextRowOff = (i + 1) * stride;
        for (let j = n - 1; j >= 0; j--) {
          if (aLine === normB[prefix + j]!) {
            dp[rowOff + j] = dp[nextRowOff + j + 1]! + 1;
          } else {
            const down = dp[nextRowOff + j]!;
            const right = dp[rowOff + j + 1]!;
            dp[rowOff + j] = down >= right ? down : right;
          }
        }
      }

      let i = 0;
      let j = 0;
      while (i < m && j < n) {
        if (normA[prefix + i] === normB[prefix + j]) {
          result.push({ type: "equal", text: linesA[prefix + i]!, lineA: prefix + i + 1, lineB: prefix + j + 1 });
          i++; j++;
        } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + j + 1]!) {
          result.push({ type: "removed", text: linesA[prefix + i]!, lineA: prefix + i + 1 });
          i++;
        } else {
          result.push({ type: "added", text: linesB[prefix + j]!, lineB: prefix + j + 1 });
          j++;
        }
      }
      while (i < m) { result.push({ type: "removed", text: linesA[prefix + i]!, lineA: prefix + i + 1 }); i++; }
      while (j < n) { result.push({ type: "added", text: linesB[prefix + j]!, lineB: prefix + j + 1 }); j++; }
    }

    for (let s = 0; s < suffix; s++) {
      const aIdx = linesA.length - suffix + s;
      const bIdx = linesB.length - suffix + s;
      result.push({ type: "equal", text: linesA[aIdx]!, lineA: aIdx + 1, lineB: bIdx + 1 });
    }

    return result;
  },

  async createZip(files: any, onProgress: any): Promise<Uint8Array> {
    const fflate = await import("fflate");
    return new Promise((resolve, reject) => {
      fflate.zip(files, (err, data) => {
        if (err) reject(err);
        else resolve(data);
      });
    });
  },

  

  async processYaml(input: string, action: 'validate' | 'json_to_yaml' | 'yaml_to_json') {
    const YAML = await import("yaml");
    try {
      if (action === 'validate') {
        YAML.parse(input);
        return { result: 'Valid YAML' };
      }
      if (action === 'yaml_to_json') {
        const doc = YAML.parse(input);
        return { result: JSON.stringify(doc, null, 2) };
      }
      if (action === 'json_to_yaml') {
        const doc = JSON.parse(input);
        return { result: YAML.stringify(doc) };
      }
      return { error: 'Invalid action' };
    } catch (e: any) {
      return { error: e.message || 'An unknown error occurred' };
    }
  },

  async processJson(input: string, mode: "beautify" | "minify", indent: number | "tab") {
    try {
      const obj = JSON.parse(input);
      let out = "";
      if (mode === "minify") {
        out = JSON.stringify(obj);
      } else {
        const spaces = indent === "tab" ? "\t" : indent;
        out = JSON.stringify(obj, null, spaces);
      }
      return { output: out, parsed: obj, error: null };
    } catch (e: any) {
      return { output: "", parsed: null, error: { message: e.message } };
    }
  },

  async processCsv(input: string, action: 'csv_to_json' | 'json_to_csv', options: any) {
    function detectDelimiter(csv: string): string {
      const firstLine = csv.split('\\n')[0] || '';
      const commaCount = (firstLine.match(/,/g) || []).length;
      const semiCount = (firstLine.match(/;/g) || []).length;
      const tabCount = (firstLine.match(/\\t/g) || []).length;
      const pipeCount = (firstLine.match(/\\|/g) || []).length;
      const max = Math.max(commaCount, semiCount, tabCount, pipeCount);
      if (max === 0) return ',';
      if (max === commaCount) return ',';
      if (max === semiCount) return ';';
      if (max === tabCount) return '\\t';
      return '|';
    }

    function inferType(value: string, opts: any): unknown {
      if (opts.trimValues) value = value.trim();
      if (value === '') return null;
      if (opts.parseNumbers && !isNaN(Number(value))) return Number(value);
      if (opts.parseBooleans) {
        const v = value.toLowerCase();
        if (v === 'true' || v === 'yes') return true;
        if (v === 'false' || v === 'no') return false;
      }
      return value;
    }

    if (action === 'csv_to_json') {
      if (!input.trim()) return { data: [], headers: [], rowCount: 0, colCount: 0, errors: [], preview: [] };
      const actualDelimiter = options.delimiter === 'auto' ? detectDelimiter(input) : options.delimiter;
      const rows = input.split('\\n');
      const result: Record<string, unknown>[] = [];
      const errors: { row: number; message: string }[] = [];
      let headers: string[] = [];
      let startIndex = 0;

      if (options.hasHeader && rows.length > 0) {
        headers = (rows[0] || '').split(actualDelimiter).map((h: string) => options.trimValues ? h.trim() : h);
        startIndex = 1;
      }

      for (let i = startIndex; i < rows.length; i++) {
        const line = rows[i] || '';
        if (options.skipEmptyRows && !line.trim()) continue;
        const values = line.split(actualDelimiter);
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
      return { data: result, headers, rowCount: result.length, colCount: headers.length, errors, preview: result.slice(0, 5) };
    } else {
      try {
        const data = JSON.parse(input);
        if (!Array.isArray(data)) return 'Error: JSON must be an array of objects';
        if (data.length === 0) return '';
        const actualDelimiter = options.delimiter === 'auto' ? ',' : options.delimiter;
        const headers = Array.from(new Set(data.flatMap(Object.keys)));
        let csv = '';
        if (options.hasHeader) {
          csv += headers.join(actualDelimiter) + '\\n';
        }
        data.forEach(row => {
          const values = headers.map(h => {
            const val = row[h];
            if (val === null || val === undefined) return '';
            const str = String(val);
            if (str.includes(actualDelimiter) || str.includes('\\n') || str.includes('"')) {
              return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
          });
          csv += values.join(actualDelimiter) + '\\n';
        });
        return csv;
      } catch (err: any) {
        return `Error parsing JSON: ${err.message || 'Unknown error'}`;
      }
    }
  },

  async evaluateMath(expr: string) {
    const { evaluateMathExpression } = await import("../lib/safe-math");
    return evaluateMathExpression(expr);
  },

  async calculateEmiSchedule(inputs: EmiInputs): Promise<EmiResult> {
    const { generateSchedule } = await import("../lib/emi-calculations");
    return generateSchedule(inputs);
  },

  async convertNumeral(input: string, inputFormat: string, targetFormat: string, extraOptions?: any) {
    const { decodeToBytes, encodeFromBytes, detectFormat } = await import("../features/numeral-converter/utils/conversion-helpers");
    try {
      const detected = inputFormat === 'auto' ? detectFormat(input).format : inputFormat;
      const bytes = decodeToBytes(input, detected);
      const value = encodeFromBytes(bytes, targetFormat, extraOptions);
      return { value, error: "" };
    } catch (e: any) {
      return { value: "", error: e.message || "Conversion failed" };
    }
  },

  async detectNumeralFormat(input: string) {
    const { detectFormat } = await import("../features/numeral-converter/utils/conversion-helpers");
    return detectFormat(input);
  }
};

Comlink.expose(api);
export type ComputeWorkerAPI = typeof api;
