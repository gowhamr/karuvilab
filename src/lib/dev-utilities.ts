/**
 * Pure zero-dependency Developer Security & Utility Engines:
 * - SemVer 2.0.0 parsing, precedence comparison, and range matching
 * - Unix chmod octal <-> symbolic conversion (including setuid/setgid/sticky)
 * - Client-side PII text redaction (Luhn-validated cards, secrets, emails, IPv4, best-effort phones)
 * - Unicode / Invisible / Bidi Trojan-Source inspector
 */

// ---------------------------------------------------------------------------
// 1. SemVer 2.0.0
// ---------------------------------------------------------------------------

export interface ParsedSemver {
  raw: string;
  major: number;
  minor: number;
  patch: number;
  prerelease: ReadonlyArray<string | number>;
  build: ReadonlyArray<string>;
}

const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

const NUMERIC_ID_RE = /^\d+$/;

/**
 * Parses a SemVer 2.0.0 string (accepting an optional single leading 'v').
 */
export function parseSemver(version: string): ParsedSemver {
  const trimmed = version.trim();
  const normalized = trimmed.startsWith('v') ? trimmed.slice(1) : trimmed;
  const match = SEMVER_RE.exec(normalized);
  if (!match) {
    throw new Error(`Invalid SemVer 2.0.0 version: "${version}".`);
  }

  const majorStr = match[1];
  const minorStr = match[2];
  const patchStr = match[3];
  if (majorStr === undefined || minorStr === undefined || patchStr === undefined) {
    throw new Error(`Invalid SemVer 2.0.0 version: "${version}".`);
  }

  const prereleaseRaw = match[4];
  const buildRaw = match[5];

  const prerelease: Array<string | number> =
    prereleaseRaw === undefined
      ? []
      : prereleaseRaw.split('.').map((part) => (NUMERIC_ID_RE.test(part) ? Number(part) : part));

  const build: string[] = buildRaw === undefined ? [] : buildRaw.split('.');

  return {
    raw: trimmed,
    major: Number(majorStr),
    minor: Number(minorStr),
    patch: Number(patchStr),
    prerelease,
    build,
  };
}

/**
 * Compares two SemVer 2.0.0 versions per §11 precedence rules.
 * Build metadata is ignored. Returns -1 (a < b), 0 (a == b), or 1 (a > b).
 */
export function compareSemver(a: string | ParsedSemver, b: string | ParsedSemver): -1 | 0 | 1 {
  const va = typeof a === 'string' ? parseSemver(a) : a;
  const vb = typeof b === 'string' ? parseSemver(b) : b;

  if (va.major !== vb.major) return va.major < vb.major ? -1 : 1;
  if (va.minor !== vb.minor) return va.minor < vb.minor ? -1 : 1;
  if (va.patch !== vb.patch) return va.patch < vb.patch ? -1 : 1;

  const preA = va.prerelease;
  const preB = vb.prerelease;
  if (preA.length === 0 && preB.length === 0) return 0;
  if (preA.length === 0) return 1;
  if (preB.length === 0) return -1;

  const sharedLen = Math.min(preA.length, preB.length);
  for (let i = 0; i < sharedLen; i++) {
    const idA = preA[i];
    const idB = preB[i];
    if (idA === undefined || idB === undefined) break;
    if (idA === idB) continue;

    const aNum = typeof idA === 'number';
    const bNum = typeof idB === 'number';
    if (aNum && bNum) return idA < idB ? -1 : 1;
    if (aNum) return -1; // Numeric identifiers always have lower precedence than non-numeric.
    if (bNum) return 1;
    return idA < idB ? -1 : 1;
  }

  if (preA.length === preB.length) return 0;
  return preA.length < preB.length ? -1 : 1;
}

function makeLowerBound(major: number, minor: number, patch: number): ParsedSemver {
  return {
    raw: `${major}.${minor}.${patch}-0`,
    major,
    minor,
    patch,
    prerelease: [0],
    build: [],
  };
}

function matchesComparator(version: ParsedSemver, token: string): boolean {
  if (token === '*' || token === 'x' || token === 'X') {
    return true;
  }

  if (token.startsWith('^')) {
    const base = parseSemver(token.slice(1));
    if (compareSemver(version, base) < 0) return false;
    const upper =
      base.major > 0
        ? makeLowerBound(base.major + 1, 0, 0)
        : base.minor > 0
          ? makeLowerBound(0, base.minor + 1, 0)
          : makeLowerBound(0, 0, base.patch + 1);
    return compareSemver(version, upper) < 0;
  }

  if (token.startsWith('~')) {
    const base = parseSemver(token.slice(1));
    if (compareSemver(version, base) < 0) return false;
    const upper = makeLowerBound(base.major, base.minor + 1, 0);
    return compareSemver(version, upper) < 0;
  }

  if (token.startsWith('>=')) {
    return compareSemver(version, parseSemver(token.slice(2))) >= 0;
  }
  if (token.startsWith('<=')) {
    return compareSemver(version, parseSemver(token.slice(2))) <= 0;
  }
  if (token.startsWith('>')) {
    return compareSemver(version, parseSemver(token.slice(1))) > 0;
  }
  if (token.startsWith('<')) {
    return compareSemver(version, parseSemver(token.slice(1))) < 0;
  }
  if (token.startsWith('=')) {
    return compareSemver(version, parseSemver(token.slice(1))) === 0;
  }

  return compareSemver(version, parseSemver(token)) === 0;
}

/**
 * Evaluates whether a SemVer 2.0.0 version satisfies a range expression.
 * Supports `*`, exact, `=`, `^`, `~`, `>=`, `>`, `<=`, `<`, space-AND, and `||`-OR.
 */
export function satisfiesSemverRange(version: string, range: string): boolean {
  const parsed = parseSemver(version);
  const trimmedRange = range.trim();
  if (trimmedRange.length === 0) {
    throw new Error('SemVer range must not be empty.');
  }

  const orClauses = trimmedRange.split('||');
  for (const clause of orClauses) {
    const normalized = clause.trim().replace(/(>=|<=|>|<|\^|~|=)\s+/g, '$1');
    if (normalized.length === 0) {
      throw new Error(`Invalid empty clause in SemVer range: "${range}".`);
    }
    const tokens = normalized.split(/\s+/);
    let allMatch = true;
    for (const token of tokens) {
      if (!matchesComparator(parsed, token)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      return true;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// 2. Unix chmod
// ---------------------------------------------------------------------------

export interface ChmodPermissionTriad {
  read: boolean;
  write: boolean;
  execute: boolean;
}

export interface ChmodInfo {
  mode: number;
  octal: string;
  octalShort: string;
  symbolic: string;
  special: {
    setuid: boolean;
    setgid: boolean;
    sticky: boolean;
  };
  owner: ChmodPermissionTriad;
  group: ChmodPermissionTriad;
  others: ChmodPermissionTriad;
}

function assertValidChmodMode(mode: number): void {
  if (!Number.isInteger(mode) || mode < 0 || mode > 0o7777) {
    throw new Error(`chmod mode must be an integer between 0o0000 and 0o7777; received ${mode}.`);
  }
}

/**
 * Formats a numeric Unix permission mode (0..0o7777) as a 9-character symbolic string
 * including setuid ('s'/'S'), setgid ('s'/'S'), and sticky ('t'/'T') bits.
 */
export function formatChmodSymbolic(mode: number): string {
  assertValidChmodMode(mode);
  const setuid = (mode & 0o4000) !== 0;
  const setgid = (mode & 0o2000) !== 0;
  const sticky = (mode & 0o1000) !== 0;

  const ownerExec = setuid
    ? (mode & 0o100) !== 0 ? 's' : 'S'
    : (mode & 0o100) !== 0 ? 'x' : '-';
  const groupExec = setgid
    ? (mode & 0o010) !== 0 ? 's' : 'S'
    : (mode & 0o010) !== 0 ? 'x' : '-';
  const othersExec = sticky
    ? (mode & 0o001) !== 0 ? 't' : 'T'
    : (mode & 0o001) !== 0 ? 'x' : '-';

  return (
    ((mode & 0o400) !== 0 ? 'r' : '-') +
    ((mode & 0o200) !== 0 ? 'w' : '-') +
    ownerExec +
    ((mode & 0o040) !== 0 ? 'r' : '-') +
    ((mode & 0o020) !== 0 ? 'w' : '-') +
    groupExec +
    ((mode & 0o004) !== 0 ? 'r' : '-') +
    ((mode & 0o002) !== 0 ? 'w' : '-') +
    othersExec
  );
}

function buildChmodInfo(mode: number): ChmodInfo {
  assertValidChmodMode(mode);
  const octal = mode.toString(8).padStart(4, '0');
  const octalShort = mode > 0o777 ? octal : mode.toString(8).padStart(3, '0');
  return {
    mode,
    octal,
    octalShort,
    symbolic: formatChmodSymbolic(mode),
    special: {
      setuid: (mode & 0o4000) !== 0,
      setgid: (mode & 0o2000) !== 0,
      sticky: (mode & 0o1000) !== 0,
    },
    owner: {
      read: (mode & 0o400) !== 0,
      write: (mode & 0o200) !== 0,
      execute: (mode & 0o100) !== 0,
    },
    group: {
      read: (mode & 0o040) !== 0,
      write: (mode & 0o020) !== 0,
      execute: (mode & 0o010) !== 0,
    },
    others: {
      read: (mode & 0o004) !== 0,
      write: (mode & 0o002) !== 0,
      execute: (mode & 0o001) !== 0,
    },
  };
}

/**
 * Parses a 3-digit or 4-digit octal chmod string (e.g. '755', '0755', '4755', '1777').
 */
export function parseChmodOctal(octal: string): ChmodInfo {
  const cleaned = octal.trim();
  if (!/^[0-7]{3,4}$/.test(cleaned)) {
    throw new Error(`Invalid chmod octal mode "${octal}": expected 3 or 4 octal digits (0-7).`);
  }
  return buildChmodInfo(Number.parseInt(cleaned, 8));
}

/**
 * Parses a 9-character symbolic permission string (e.g. 'rwxr-xr-x', 'rwsr-xr-t')
 * or a 10-character `ls -l` mode string (leading file type char ignored).
 */
export function parseChmodSymbolic(sym: string): ChmodInfo {
  const cleaned = sym.trim();
  let perms = cleaned;
  if (cleaned.length === 10 && /^[-dlbcps]/.test(cleaned)) {
    perms = cleaned.slice(1);
  }
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(perms)) {
    throw new Error(
      `Invalid chmod symbolic mode "${sym}": expected 9 chars like "rwxr-xr-x" (or 10-char ls -l form).`
    );
  }

  let mode = 0;
  if (perms[0] === 'r') mode |= 0o400;
  if (perms[1] === 'w') mode |= 0o200;
  if (perms[2] === 'x') mode |= 0o100;
  else if (perms[2] === 's') mode |= 0o4100;
  else if (perms[2] === 'S') mode |= 0o4000;

  if (perms[3] === 'r') mode |= 0o040;
  if (perms[4] === 'w') mode |= 0o020;
  if (perms[5] === 'x') mode |= 0o010;
  else if (perms[5] === 's') mode |= 0o2010;
  else if (perms[5] === 'S') mode |= 0o2000;

  if (perms[6] === 'r') mode |= 0o004;
  if (perms[7] === 'w') mode |= 0o002;
  if (perms[8] === 'x') mode |= 0o001;
  else if (perms[8] === 't') mode |= 0o1001;
  else if (perms[8] === 'T') mode |= 0o1000;

  return buildChmodInfo(mode);
}

// ---------------------------------------------------------------------------
// 3. PII Text Redactor
// ---------------------------------------------------------------------------

export type PiiCategory = 'email' | 'ipv4' | 'card' | 'secret' | 'phone';

export interface PiiRedactionOptions {
  categories?: Readonly<Partial<Record<PiiCategory, boolean>>>;
  /** Optional custom placeholder factory. Defaults to `[REDACTED:<CATEGORY>]`. */
  placeholder?: (category: PiiCategory) => string;
}

export interface PiiRedactionResult {
  redactedText: string;
  totalRedactions: number;
  counts: Record<PiiCategory, number>;
  /** Phone number detection is regex best-effort and may produce false positives or misses. */
  phoneBestEffort: boolean;
}

const SECRET_RE =
  /(?<![A-Za-z0-9_])(?:ghp_[A-Za-z0-9]{16,}|gho_[A-Za-z0-9]{16,}|sk_live_[A-Za-z0-9]{16,}|sk_test_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})(?![A-Za-z0-9_])/g;

const EMAIL_RE =
  /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?![A-Za-z0-9.-])/g;

const CARD_CANDIDATE_RE = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;

const IPV4_RE =
  /(?<!\d)(?<!\d\.)(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?!\d)(?!\.\d)/g;

// Best-effort international/North American phone matcher; avoids bare dates like 2026-12-25.
const PHONE_BEST_EFFORT_RE =
  /(?<![A-Za-z0-9+.-])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{2,4}[\s.-])\d{3,4}[\s.-]\d{4}(?!\d)(?![.-]\d)/g;

/**
 * Validates a numeric string (13..19 digits) using the Luhn checksum algorithm.
 */
export function passesLuhnCheck(candidate: string): boolean {
  if (!/^\d{13,19}$/.test(candidate)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = candidate.length - 1; i >= 0; i--) {
    const ch = candidate[i];
    if (ch === undefined) return false;
    let digit = ch.charCodeAt(0) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Redacts common PII and secret token patterns in text client-side.
 * Payment card numbers are only redacted when they pass the Luhn checksum.
 * Note: phone number matching is best-effort (`phoneBestEffort: true` when enabled).
 */
export function redactPiiText(
  text: string,
  options: PiiRedactionOptions = {}
): PiiRedactionResult {
  const cats = options.categories;
  const enabled: Record<PiiCategory, boolean> = {
    secret: cats?.secret ?? true,
    email: cats?.email ?? true,
    card: cats?.card ?? true,
    ipv4: cats?.ipv4 ?? true,
    phone: cats?.phone ?? true,
  };
  const makePlaceholder =
    options.placeholder ?? ((category: PiiCategory) => `[REDACTED:${category.toUpperCase()}]`);

  const counts: Record<PiiCategory, number> = {
    email: 0,
    ipv4: 0,
    card: 0,
    secret: 0,
    phone: 0,
  };

  let output = text;

  if (enabled.secret) {
    output = output.replace(SECRET_RE, () => {
      counts.secret += 1;
      return makePlaceholder('secret');
    });
  }

  if (enabled.email) {
    output = output.replace(EMAIL_RE, () => {
      counts.email += 1;
      return makePlaceholder('email');
    });
  }

  if (enabled.card) {
    output = output.replace(CARD_CANDIDATE_RE, (match) => {
      const hasSpace = match.includes(' ');
      const hasHyphen = match.includes('-');
      if (hasSpace && hasHyphen) {
        return match;
      }
      const digits = match.replace(/[ -]/g, '');
      if (!passesLuhnCheck(digits)) {
        return match;
      }
      counts.card += 1;
      return makePlaceholder('card');
    });
  }

  if (enabled.ipv4) {
    output = output.replace(IPV4_RE, () => {
      counts.ipv4 += 1;
      return makePlaceholder('ipv4');
    });
  }

  if (enabled.phone) {
    const preservedCardRanges: Array<[number, number]> = [];
    if (enabled.card) {
      const scanRe = new RegExp(CARD_CANDIDATE_RE.source, 'g');
      let m: RegExpExecArray | null;
      while ((m = scanRe.exec(output)) !== null) {
        const candidate = m[0];
        const hasSpace = candidate.includes(' ');
        const hasHyphen = candidate.includes('-');
        if (!hasSpace || !hasHyphen) {
          const digits = candidate.replace(/[ -]/g, '');
          if (digits.length >= 13 && digits.length <= 19 && !passesLuhnCheck(digits)) {
            preservedCardRanges.push([m.index, m.index + candidate.length]);
          }
        }
      }
    }

    output = output.replace(PHONE_BEST_EFFORT_RE, (match, offset: number) => {
      const end = offset + match.length;
      const overlapsPreservedCard = preservedCardRanges.some(
        ([start, rangeEnd]) => offset < rangeEnd && end > start
      );
      if (overlapsPreservedCard) {
        return match;
      }
      counts.phone += 1;
      return makePlaceholder('phone');
    });
  }

  const totalRedactions =
    counts.email + counts.ipv4 + counts.card + counts.secret + counts.phone;

  return {
    redactedText: output,
    totalRedactions,
    counts,
    phoneBestEffort: enabled.phone,
  };
}

// ---------------------------------------------------------------------------
// 4. Unicode / Invisible / Bidi Inspector
// ---------------------------------------------------------------------------

export type UnicodeFlagCategory =
  | 'bidi-control'
  | 'zero-width'
  | 'nbsp'
  | 'control'
  | 'non-ascii';

export interface UnicodeCodePointEntry {
  index: number;
  utf16Offset: number;
  char: string;
  codePoint: number;
  hex: string;
  name: string;
  flags: ReadonlyArray<UnicodeFlagCategory>;
}

export interface UnicodeInspectionResult {
  utf16Length: number;
  utf8Bytes: number;
  codePointCount: number;
  hasBidiTrojanSource: boolean;
  hasZeroWidth: boolean;
  hasNbsp: boolean;
  hasControlChars: boolean;
  counts: Record<UnicodeFlagCategory, number>;
  flagged: ReadonlyArray<UnicodeCodePointEntry>;
  codePoints: ReadonlyArray<UnicodeCodePointEntry>;
}

const KNOWN_CODEPOINT_NAMES: Readonly<Record<number, string>> = {
  0x0000: 'Null (NUL)',
  0x0007: 'Bell (BEL)',
  0x0008: 'Backspace (BS)',
  0x0009: 'Character Tabulation (TAB)',
  0x000a: 'Line Feed (LF)',
  0x000b: 'Line Tabulation (VT)',
  0x000c: 'Form Feed (FF)',
  0x000d: 'Carriage Return (CR)',
  0x001b: 'Escape (ESC)',
  0x0020: 'Space',
  0x007f: 'Delete (DEL)',
  0x0085: 'Next Line (NEL)',
  0x00a0: 'No-Break Space (NBSP)',
  0x200b: 'Zero Width Space (ZWSP)',
  0x200c: 'Zero Width Non-Joiner (ZWNJ)',
  0x200d: 'Zero Width Joiner (ZWJ)',
  0x200e: 'Left-to-Right Mark (LRM)',
  0x200f: 'Right-to-Left Mark (RLM)',
  0x202a: 'Left-to-Right Embedding (LRE)',
  0x202b: 'Right-to-Left Embedding (RLE)',
  0x202c: 'Pop Directional Formatting (PDF)',
  0x202d: 'Left-to-Right Override (LRO)',
  0x202e: 'Right-to-Left Override (RLO)',
  0x202f: 'Narrow No-Break Space (NNBSP)',
  0x2066: 'Left-to-Right Isolate (LRI)',
  0x2067: 'Right-to-Left Isolate (RLI)',
  0x2068: 'First Strong Isolate (FSI)',
  0x2069: 'Pop Directional Isolate (PDI)',
  0xfeff: 'Byte Order Mark / ZWNBSP (BOM)',
};

function isBidiControl(cp: number): boolean {
  return (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);
}

function isZeroWidth(cp: number): boolean {
  return (cp >= 0x200b && cp <= 0x200f) || cp === 0xfeff;
}

function isNbsp(cp: number): boolean {
  return cp === 0x00a0 || cp === 0x202f;
}

function isControlChar(cp: number): boolean {
  return (
    (cp >= 0x0000 && cp <= 0x001f && cp !== 0x0009 && cp !== 0x000a && cp !== 0x000d) ||
    (cp >= 0x007f && cp <= 0x009f)
  );
}

function describeCodePoint(cp: number): string {
  const known = KNOWN_CODEPOINT_NAMES[cp];
  if (known !== undefined) return known;
  if (cp >= 0x21 && cp <= 0x7e) return `ASCII Printable (${String.fromCodePoint(cp)})`;
  if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) return 'Control Character';
  if (cp > 0xffff) return 'Supplementary Plane Character';
  return 'Unicode Character';
}

const UTF8_ENCODER = new TextEncoder();

/**
 * Inspects Unicode text for zero-width characters, Bidi Trojan-Source override/isolate
 * controls (U+202A..U+202E, U+2066..U+2069), NBSP, non-whitespace control characters,
 * and reports UTF-8 byte length vs JavaScript UTF-16 `.length`.
 */
export function inspectUnicodeText(text: string): UnicodeInspectionResult {
  const counts: Record<UnicodeFlagCategory, number> = {
    'bidi-control': 0,
    'zero-width': 0,
    nbsp: 0,
    control: 0,
    'non-ascii': 0,
  };

  const codePoints: UnicodeCodePointEntry[] = [];
  const flagged: UnicodeCodePointEntry[] = [];

  let index = 0;
  let utf16Offset = 0;

  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) break;

    const flags: UnicodeFlagCategory[] = [];
    if (isBidiControl(cp)) {
      flags.push('bidi-control');
      counts['bidi-control'] += 1;
    }
    if (isZeroWidth(cp)) {
      flags.push('zero-width');
      counts['zero-width'] += 1;
    }
    if (isNbsp(cp)) {
      flags.push('nbsp');
      counts.nbsp += 1;
    }
    if (isControlChar(cp)) {
      flags.push('control');
      counts.control += 1;
    }
    if (cp > 0x7f) {
      flags.push('non-ascii');
      counts['non-ascii'] += 1;
    }

    const entry: UnicodeCodePointEntry = {
      index,
      utf16Offset,
      char: ch,
      codePoint: cp,
      hex: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
      name: describeCodePoint(cp),
      flags,
    };

    codePoints.push(entry);
    if (flags.some((f) => f !== 'non-ascii')) {
      flagged.push(entry);
    }

    index += 1;
    utf16Offset += ch.length;
  }

  return {
    utf16Length: text.length,
    utf8Bytes: UTF8_ENCODER.encode(text).byteLength,
    codePointCount: codePoints.length,
    hasBidiTrojanSource: counts['bidi-control'] > 0,
    hasZeroWidth: counts['zero-width'] > 0,
    hasNbsp: counts.nbsp > 0,
    hasControlChars: counts.control > 0,
    counts,
    flagged,
    codePoints,
  };
}
