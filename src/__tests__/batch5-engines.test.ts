import { describe, it, expect } from 'vitest';
import { findDuplicateFiles } from '@/src/lib/duplicate-finder';
import {
  HEX_MAX_WINDOW_BYTES,
  decodeHexToBytes,
  encodeBytesToHex,
  readBinaryWindow,
} from '@/src/lib/hex-binary';
import {
  cleanCsvRows,
  flattenJson,
  inferJsonSchema,
  parseCsv,
  profileCsvColumns,
  rowsToSqlInserts,
  structuralJsonDiff,
  unflattenJson,
} from '@/src/lib/data-engine';

describe('duplicate-finder engine', () => {
  it('skips unique-sized files and groups true binary duplicates by SHA-256', async () => {
    const result = await findDuplicateFiles([
      { id: '1', path: 'a/doc.txt', size: 5, blob: new Blob(['hello']) },
      { id: '2', path: 'b/copy.txt', size: 5, blob: new Blob(['hello']) },
      { id: '3', path: 'c/same-size-diff.txt', size: 5, blob: new Blob(['world']) },
      { id: '4', path: 'd/unique.txt', size: 12, blob: new Blob(['unique-bytes']) },
    ]);

    expect(result.uniqueSizeSkipped).toBe(1);
    expect(result.hashedFiles).toBe(3);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]!.files.map((f) => f.path)).toEqual(['a/doc.txt', 'b/copy.txt']);
    expect(result.totalWastedBytes).toBe(5);
  });

  it('honors AbortSignal', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(
      findDuplicateFiles([{ id: '1', path: 'a', size: 1, blob: new Blob(['a']) }], { signal: ac.signal })
    ).rejects.toThrow(/abort/i);
  });
});

describe('hex-binary engine', () => {
  it('encodes/decodes hex and bounds Binary Viewer windows', async () => {
    const bytes = new Uint8Array([0x00, 0x41, 0x42, 0x7f, 0xff]);
    const hex = encodeBytesToHex(bytes, { uppercase: true, separator: ' ' });
    expect(hex).toBe('00 41 42 7F FF');
    expect(decodeHexToBytes('0x00 41:42-7f,ff')).toEqual(bytes);
    expect(() => decodeHexToBytes('abc')).toThrow(/even/i);
    expect(() => decodeHexToBytes('zz')).toThrow(/invalid/i);

    const big = new Uint8Array(HEX_MAX_WINDOW_BYTES + 100);
    big[0] = 0x4b; // 'K'
    big[1] = 0x56; // 'V'
    const win = await readBinaryWindow(new Blob([big]), 0, HEX_MAX_WINDOW_BYTES + 500, 16);
    expect(win.length).toBe(HEX_MAX_WINDOW_BYTES);
    expect(win.hasNext).toBe(true);
    expect(win.rows[0]!.ascii.startsWith('KV')).toBe(true);
  });
});

describe('data-engine (CSV + JSON)', () => {
  it('parses quoted CSV, profiles columns, cleans duplicates, and escapes SQL inserts', () => {
    const csv = 'id,name,score\n1,"O""Brien, Alice",95\n2,Bob,88\n1,"O""Brien, Alice",95\n,,\n';
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(['id', 'name', 'score']);
    expect(parsed.warnings).toEqual([]);

    const cleaned = cleanCsvRows(parsed, { dedupeKeyIndices: [0] });
    expect(cleaned.rows).toHaveLength(2);

    const profiles = profileCsvColumns(cleaned);
    expect(profiles[0]!.inferredType).toBe('number');
    expect(profiles[2]!.min).toBe(88);
    expect(profiles[2]!.max).toBe(95);

    const sql = rowsToSqlInserts('users', ['id', 'name'], [['1', "O'Brien"]]);
    expect(sql).toBe('INSERT INTO "users" ("id", "name") VALUES (\'1\', \'O\'\'Brien\');');
  });

  it('flattens/unflattens JSON (blocking __proto__), infers Draft 2020-12 schema, and diffs ignoring key order', () => {
    const flat = flattenJson({ a: { b: [10, 20] }, empty: {} });
    expect(flat).toEqual({ 'a.b[0]': 10, 'a.b[1]': 20, empty: {} });

    const unflat = unflattenJson({ ...flat, '__proto__.polluted': true });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(unflat).toEqual({ a: { b: [10, 20] }, empty: {} });

    const schema = inferJsonSchema({ id: 1, name: 'Karuvi', active: true });
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect((schema.properties as Record<string, { type: string }>).id!.type).toBe('integer');

    const diffSame = structuralJsonDiff({ a: 1, b: 2 }, { b: 2, a: 1 });
    expect(diffSame).toEqual([]);

    const diffChanged = structuralJsonDiff({ a: 1, b: 2 }, { b: 3, c: 4 });
    expect(diffChanged).toEqual([
      { path: '$.a', kind: 'removed', before: 1 },
      { path: '$.b', kind: 'changed', before: 2, after: 3 },
      { path: '$.c', kind: 'added', after: 4 },
    ]);
  });
});
