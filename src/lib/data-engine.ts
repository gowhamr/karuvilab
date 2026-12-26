/**
 * Reusable Data Engine (CSV Studio + JSON Studio core)
 * Zero eval / new Function; pure deterministic TypeScript.
 */

export interface CsvParseResult {
  headers: string[];
  rows: string[][];
  warnings: string[];
}

export interface CsvColumnProfile {
  name: string;
  totalRows: number;
  nullCount: number;
  nullPercent: number;
  uniqueCount: number;
  inferredType: 'number' | 'boolean' | 'date' | 'string' | 'empty';
  min?: number;
  max?: number;
}

export interface JsonDiffChange {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  before?: unknown;
  after?: unknown;
}

export function parseCsv(raw: string, delimiter: string = ','): CsvParseResult {
  const warnings: string[] = [];
  if (!raw.trim()) {
    return { headers: [], rows: [], warnings };
  }

  const allRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (raw[i + 1] === '\n') i++;
      row.push(field);
      allRows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      allRows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    warnings.push('Unclosed quoted field detected at end of input.');
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    allRows.push(row);
  }

  const headers = allRows[0] ?? [];
  const rows = allRows.slice(1);
  rows.forEach((r, idx) => {
    if (r.length !== headers.length) {
      warnings.push(`Row ${idx + 2} has ${r.length} column(s); header has ${headers.length}.`);
    }
  });

  return { headers, rows, warnings };
}

export function profileCsvColumns(parsed: CsvParseResult): CsvColumnProfile[] {
  return parsed.headers.map((name, colIdx) => {
    let nullCount = 0;
    let numCount = 0;
    let boolCount = 0;
    let dateCount = 0;
    let nonEmpty = 0;
    let min: number | undefined;
    let max: number | undefined;
    const uniques = new Set<string>();

    for (const row of parsed.rows) {
      const raw = (row[colIdx] ?? '').trim();
      if (!raw) {
        nullCount++;
        continue;
      }
      nonEmpty++;
      uniques.add(raw);
      const asNum = Number(raw);
      if (Number.isFinite(asNum)) {
        numCount++;
        if (min === undefined || asNum < min) min = asNum;
        if (max === undefined || asNum > max) max = asNum;
      } else if (/^(true|false)$/i.test(raw)) {
        boolCount++;
      } else if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?/.test(raw) && !Number.isNaN(Date.parse(raw))) {
        dateCount++;
      }
    }

    let inferredType: CsvColumnProfile['inferredType'] = 'string';
    if (nonEmpty === 0) inferredType = 'empty';
    else if (numCount === nonEmpty) inferredType = 'number';
    else if (boolCount === nonEmpty) inferredType = 'boolean';
    else if (dateCount === nonEmpty) inferredType = 'date';

    const totalRows = parsed.rows.length;
    const profile: CsvColumnProfile = {
      name,
      totalRows,
      nullCount,
      nullPercent: totalRows === 0 ? 0 : Math.round((nullCount / totalRows) * 1000) / 10,
      uniqueCount: uniques.size,
      inferredType,
    };
    if (inferredType === 'number' && min !== undefined && max !== undefined) {
      profile.min = min;
      profile.max = max;
    }
    return profile;
  });
}

export function cleanCsvRows(
  parsed: CsvParseResult,
  options: { trim?: boolean; dropEmptyRows?: boolean; dedupeKeyIndices?: number[] } = {}
): CsvParseResult {
  const trim = options.trim ?? true;
  const dropEmpty = options.dropEmptyRows ?? true;
  const keyIndices = options.dedupeKeyIndices ?? [];
  const seen = new Set<string>();
  const rows: string[][] = [];

  for (const r of parsed.rows) {
    const cleaned = trim ? r.map((c) => c.trim()) : [...r];
    if (dropEmpty && cleaned.every((c) => c === '')) continue;

    if (keyIndices.length > 0) {
      const key = JSON.stringify(keyIndices.map((idx) => cleaned[idx] ?? ''));
      if (seen.has(key)) continue;
      seen.add(key);
    }
    rows.push(cleaned);
  }

  return {
    headers: trim ? parsed.headers.map((h) => h.trim()) : [...parsed.headers],
    rows,
    warnings: [...parsed.warnings],
  };
}

function escapeSqlIdentifier(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

function escapeSqlValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

export function rowsToSqlInserts(
  tableName: string,
  headers: string[],
  rows: unknown[][]
): string {
  if (!tableName.trim() || headers.length === 0) return '';
  const table = escapeSqlIdentifier(tableName.trim());
  const cols = headers.map(escapeSqlIdentifier).join(', ');
  return rows
    .map((r) => `INSERT INTO ${table} (${cols}) VALUES (${headers.map((_, i) => escapeSqlValue(r[i])).join(', ')});`)
    .join('\n');
}

export function flattenJson(
  value: unknown,
  prefix: string = '',
  out: Record<string, unknown> = {}
): Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    if (prefix) out[prefix] = value;
    return out;
  }

  if (Array.isArray(value)) {
    if (value.length === 0 && prefix) {
      out[prefix] = [];
      return out;
    }
    value.forEach((item, idx) => {
      const nextKey = prefix ? `${prefix}[${idx}]` : `[${idx}]`;
      flattenJson(item, nextKey, out);
    });
    return out;
  }

  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0 && prefix) {
    out[prefix] = {};
    return out;
  }
  for (const [k, v] of entries) {
    const nextKey = prefix ? `${prefix}.${k}` : k;
    flattenJson(v, nextKey, out);
  }
  return out;
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function unflattenJson(flat: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [path, val] of Object.entries(flat)) {
    const segments = path
      .replace(/\[(\d+)\]/g, '.$1')
      .split('.')
      .filter(Boolean);
    if (segments.some((s) => UNSAFE_KEYS.has(s))) continue;

    let cursor: Record<string, unknown> = result;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      const isLast = i === segments.length - 1;
      if (isLast) {
        cursor[seg] = val;
      } else {
        const nextIsIndex = /^\d+$/.test(segments[i + 1]!);
        if (cursor[seg] === undefined || typeof cursor[seg] !== 'object' || cursor[seg] === null) {
          cursor[seg] = nextIsIndex ? [] : {};
        }
        cursor = cursor[seg] as Record<string, unknown>;
      }
    }
  }
  return result;
}

export function inferJsonSchema(value: unknown, isRoot: boolean = true): Record<string, unknown> {
  const schema: Record<string, unknown> = isRoot
    ? { $schema: 'https://json-schema.org/draft/2020-12/schema' }
    : {};

  if (value === null) {
    schema.type = 'null';
    return schema;
  }
  if (Array.isArray(value)) {
    schema.type = 'array';
    if (value.length > 0) {
      schema.items = inferJsonSchema(value[0], false);
    }
    return schema;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [k, v] of entries) {
      properties[k] = inferJsonSchema(v, false);
      if (v !== undefined) required.push(k);
    }
    schema.type = 'object';
    schema.properties = properties;
    if (required.length > 0) schema.required = required;
    return schema;
  }
  if (typeof value === 'number') {
    schema.type = Number.isInteger(value) ? 'integer' : 'number';
    return schema;
  }
  schema.type = typeof value;
  return schema;
}

export function structuralJsonDiff(
  before: unknown,
  after: unknown,
  basePath: string = '$'
): JsonDiffChange[] {
  if (Object.is(before, after)) return [];
  const beforeObj = before !== null && typeof before === 'object';
  const afterObj = after !== null && typeof after === 'object';

  if (!beforeObj || !afterObj || Array.isArray(before) !== Array.isArray(after)) {
    return [{ path: basePath, kind: 'changed', before, after }];
  }

  const changes: JsonDiffChange[] = [];
  if (Array.isArray(before) && Array.isArray(after)) {
    const maxLen = Math.max(before.length, after.length);
    for (let i = 0; i < maxLen; i++) {
      const p = `${basePath}[${i}]`;
      if (i >= before.length) changes.push({ path: p, kind: 'added', after: after[i] });
      else if (i >= after.length) changes.push({ path: p, kind: 'removed', before: before[i] });
      else changes.push(...structuralJsonDiff(before[i], after[i], p));
    }
    return changes;
  }

  const bRec = before as Record<string, unknown>;
  const aRec = after as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.keys(bRec), ...Object.keys(aRec)])).sort();

  for (const k of keys) {
    const p = `${basePath}.${k}`;
    const inB = Object.prototype.hasOwnProperty.call(bRec, k);
    const inA = Object.prototype.hasOwnProperty.call(aRec, k);
    if (!inB && inA) changes.push({ path: p, kind: 'added', after: aRec[k] });
    else if (inB && !inA) changes.push({ path: p, kind: 'removed', before: bRec[k] });
    else changes.push(...structuralJsonDiff(bRec[k], aRec[k], p));
  }

  return changes;
}
