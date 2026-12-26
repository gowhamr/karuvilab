export type ManifestFormat = "json" | "csv" | "sha256sum";
export type DigestEncoding = "hex" | "base64";
export type IntegrityStatus = "match" | "mismatch" | "missing" | "extra";

export interface ManifestEntry {
  path: string;
  size?: number;
  hash: string;
}

export interface ParsedManifestResult {
  format: ManifestFormat;
  entries: ManifestEntry[];
  errors: string[];
}

export interface IntegrityItemResult {
  path: string;
  status: IntegrityStatus;
  expectedHash?: string;
  actualHash?: string;
  expectedSize?: number;
  actualSize?: number;
  sizeMismatch?: boolean;
}

export interface IntegrityVerificationResult {
  items: IntegrityItemResult[];
  summary: {
    match: number;
    mismatch: number;
    missing: number;
    extra: number;
    totalExpected: number;
    totalActual: number;
  };
}

/**
 * Normalizes manifest file paths across OS separators and redundant prefixes
 * so verification matches reliably regardless of ./ or backslash formatting.
 */
export function normalizeManifestPath(rawPath: string): string {
  const cleaned = rawPath
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/{2,}/g, "/");
  return cleaned;
}

/**
 * Compares two digests. Hex comparisons are case-insensitive; Base64 comparisons are exact.
 */
export function compareDigests(a: string, b: string, encoding: DigestEncoding = "hex"): boolean {
  const left = a.trim();
  const right = b.trim();
  if (!left || !right) return false;
  return encoding === "hex"
    ? left.toLowerCase() === right.toLowerCase()
    : left === right;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function detectManifestFormat(trimmed: string): ManifestFormat {
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) return "json";
  const firstLine = trimmed.split(/\r?\n/, 1)[0]?.toLowerCase() ?? "";
  if (firstLine.includes("path") && firstLine.includes("hash") && firstLine.includes(",")) {
    return "csv";
  }
  return "sha256sum";
}

function stripCsvFormulaPrefix(value: string): string {
  // Reverses KaruviLab's CSV formula-injection guard only when prefixed with "'" before [=+\-@\t\r].
  if (value.length >= 2 && value[0] === "'" && /^[=+\-@\t\r]/.test(value[1]!)) {
    return value.slice(1);
  }
  return value;
}

/**
 * Parses a checksum manifest exported as JSON, CSV, or sha256sum/BSD-style text.
 */
export function parseManifest(
  rawText: string,
  formatHint: ManifestFormat | "auto" = "auto"
): ParsedManifestResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      format: formatHint === "auto" ? "sha256sum" : formatHint,
      entries: [],
      errors: ["Manifest content is empty."],
    };
  }

  const format = formatHint === "auto" ? detectManifestFormat(trimmed) : formatHint;
  const entries: ManifestEntry[] = [];
  const errors: string[] = [];

  if (format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      return {
        format,
        entries: [],
        errors: [`Invalid JSON manifest: ${err instanceof Error ? err.message : "Parse error"}`],
      };
    }

    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).files)
        ? ((parsed as Record<string, unknown>).files as unknown[])
        : null;

    if (!list) {
      return {
        format,
        entries: [],
        errors: ["JSON manifest must be an array of { path, hash, size? } entries or { files: [...] }."],
      };
    }

    list.forEach((item, index) => {
      if (!item || typeof item !== "object") {
        errors.push(`Entry ${index + 1}: expected an object.`);
        return;
      }
      const rec = item as Record<string, unknown>;
      const rawPath = typeof rec.path === "string" ? rec.path : "";
      const rawHash = typeof rec.hash === "string" ? rec.hash : "";
      const path = normalizeManifestPath(rawPath);
      const hash = rawHash.trim();

      if (!path || !hash) {
        errors.push(`Entry ${index + 1}: missing required "path" or "hash" field.`);
        return;
      }

      const size =
        typeof rec.size === "number" && Number.isFinite(rec.size) && rec.size >= 0
          ? rec.size
          : undefined;
      entries.push(size !== undefined ? { path, size, hash } : { path, hash });
    });

    return { format, entries, errors };
  }

  if (format === "csv") {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      return { format, entries: [], errors: ["CSV manifest is empty."] };
    }

    const headerCells = parseCsvLine(lines[0]!).map((h) => h.trim().toLowerCase());
    const pathIdx = headerCells.findIndex((h) => h === "path" || h === "file" || h === "filename");
    const hashIdx = headerCells.findIndex((h) => h === "hash" || h === "checksum" || h === "digest" || h === "sha256");
    const sizeIdx = headerCells.findIndex((h) => h.startsWith("size"));

    if (pathIdx === -1 || hashIdx === -1) {
      return {
        format,
        entries: [],
        errors: ['CSV manifest header must include "Path" and "Hash" columns.'],
      };
    }

    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvLine(lines[i]!);
      const path = normalizeManifestPath(stripCsvFormulaPrefix(cells[pathIdx] ?? ""));
      const hash = stripCsvFormulaPrefix(cells[hashIdx] ?? "").trim();

      if (!path || !hash) {
        errors.push(`Line ${i + 1}: missing path or hash value.`);
        continue;
      }

      const rawSize = sizeIdx >= 0 ? (cells[sizeIdx] ?? "").trim() : "";
      const parsedSize = rawSize !== "" ? Number(rawSize) : NaN;
      const size = Number.isFinite(parsedSize) && parsedSize >= 0 ? parsedSize : undefined;
      entries.push(size !== undefined ? { path, size, hash } : { path, hash });
    }

    return { format, entries, errors };
  }

  // sha256sum / GNU / BSD style
  const gnuRegex = /^([A-Fa-f0-9]{32,128}|[A-Za-z0-9+/=]{22,172})\s+([ *])(.+)$/;
  const bsdRegex = /^(?:MD5|SHA1|SHA-?224|SHA-?256|SHA-?384|SHA-?512|SHA3-?\d+|BLAKE3)\s*\((.+)\)\s*=\s*([A-Fa-f0-9]+)$/i;
  const lines = trimmed.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) return;

    const gnuMatch = gnuRegex.exec(line);
    if (gnuMatch) {
      const hash = gnuMatch[1]!.trim();
      const path = normalizeManifestPath(gnuMatch[3]!);
      if (path && hash) {
        entries.push({ path, hash });
        return;
      }
    }

    const bsdMatch = bsdRegex.exec(line);
    if (bsdMatch) {
      const path = normalizeManifestPath(bsdMatch[1]!);
      const hash = bsdMatch[2]!.trim();
      if (path && hash) {
        entries.push({ path, hash });
        return;
      }
    }

    errors.push(`Line ${idx + 1}: unrecognized checksum format.`);
  });

  return { format, entries, errors };
}

/**
 * Compares expected manifest entries against actually hashed files and reports
 * MATCH, MISMATCH, MISSING, and EXTRA files with summary counts.
 */
export function verifyManifestEntries(
  expected: ManifestEntry[],
  actual: ManifestEntry[],
  encoding: DigestEncoding = "hex"
): IntegrityVerificationResult {
  const expectedMap = new Map<string, ManifestEntry>();
  for (const entry of expected) {
    expectedMap.set(normalizeManifestPath(entry.path), entry);
  }

  const actualMap = new Map<string, ManifestEntry>();
  for (const entry of actual) {
    actualMap.set(normalizeManifestPath(entry.path), entry);
  }

  const items: IntegrityItemResult[] = [];
  let match = 0;
  let mismatch = 0;
  let missing = 0;
  let extra = 0;

  for (const [path, exp] of expectedMap.entries()) {
    const act = actualMap.get(path);
    if (!act) {
      missing++;
      const item: IntegrityItemResult = {
        path,
        status: "missing",
        expectedHash: exp.hash,
        ...(exp.size !== undefined ? { expectedSize: exp.size } : {}),
      };
      items.push(item);
      continue;
    }

    const isMatch = compareDigests(exp.hash, act.hash, encoding);
    const sizeMismatch =
      exp.size !== undefined && act.size !== undefined && exp.size !== act.size;

    if (isMatch && !sizeMismatch) {
      match++;
      const item: IntegrityItemResult = {
        path,
        status: "match",
        expectedHash: exp.hash,
        actualHash: act.hash,
        ...(exp.size !== undefined ? { expectedSize: exp.size } : {}),
        ...(act.size !== undefined ? { actualSize: act.size } : {}),
      };
      items.push(item);
    } else {
      mismatch++;
      const item: IntegrityItemResult = {
        path,
        status: "mismatch",
        expectedHash: exp.hash,
        actualHash: act.hash,
        ...(exp.size !== undefined ? { expectedSize: exp.size } : {}),
        ...(act.size !== undefined ? { actualSize: act.size } : {}),
        ...(sizeMismatch ? { sizeMismatch: true } : {}),
      };
      items.push(item);
    }
  }

  for (const [path, act] of actualMap.entries()) {
    if (!expectedMap.has(path)) {
      extra++;
      const item: IntegrityItemResult = {
        path,
        status: "extra",
        actualHash: act.hash,
        ...(act.size !== undefined ? { actualSize: act.size } : {}),
      };
      items.push(item);
    }
  }

  items.sort((a, b) => a.path.localeCompare(b.path));

  return {
    items,
    summary: {
      match,
      mismatch,
      missing,
      extra,
      totalExpected: expectedMap.size,
      totalActual: actualMap.size,
    },
  };
}
