/**
 * Safe, zero-dependency recursive-descent JSONPath evaluator.
 * Eliminates eval() and new Function() (GEMINI.md P-16) with strict
 * character-by-character parsing, AST-based filter evaluation, explicit
 * prototype-key blocking, and bounded query length, depth, visits, and matches.
 */

export const JSONPATH_LIMITS = {
  MAX_QUERY_LENGTH: 500,
  MAX_PARSE_DEPTH: 32,
  MAX_MATCHES: 5000,
  MAX_VISIT_NODES: 50_000,
} as const;

export type JsonPathMatch = {
  path: string;
  value: unknown;
};

export type JsonPathResult = {
  query: string;
  matches: JsonPathMatch[];
  values: unknown[];
  paths: string[];
  count: number;
  truncated: boolean;
};

type PathSegmentKey = string | number;

type Node = {
  value: unknown;
  path: PathSegmentKey[];
};

type PathQuery = {
  root: "$" | "@";
  segments: Segment[];
};

type Segment = {
  descendant: boolean;
  selectors: Selector[];
};

type Selector =
  | { kind: "name"; name: string }
  | { kind: "wildcard" }
  | { kind: "index"; index: number }
  | { kind: "slice"; start: number | null; end: number | null; step: number }
  | { kind: "filter"; expr: FilterExpr };

type FilterLiteral = string | number | boolean | null;

type FilterCmpOp = "==" | "!=" | "<" | "<=" | ">" | ">=";

type FilterValue =
  | { kind: "literal"; value: FilterLiteral }
  | { kind: "query"; query: PathQuery };

type FilterExpr =
  | { kind: "logical"; op: "||" | "&&"; left: FilterExpr; right: FilterExpr }
  | { kind: "not"; operand: FilterExpr }
  | { kind: "cmp"; op: FilterCmpOp; left: FilterValue; right: FilterValue }
  | { kind: "exists"; query: PathQuery }
  | { kind: "literal"; value: FilterLiteral };

type EvalContext = {
  visits: number;
  visitLimitReached: boolean;
  matchLimitReached: boolean;
  truncated: boolean;
  root: Node;
};

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MISSING = Symbol("JSONPATH_MISSING");

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(obj: object, key: string | number): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function getOwnSafeProperty(
  obj: unknown,
  key: string,
): { exists: boolean; value: unknown } {
  if (UNSAFE_KEYS.has(key) || !isPlainRecord(obj) || !hasOwn(obj, key)) {
    return { exists: false, value: undefined };
  }
  return { exists: true, value: obj[key] };
}

function isWhitespace(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

function isDigit(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return c >= 0x30 && c <= 0x39;
}

function isHexDigit(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (
    (c >= 0x30 && c <= 0x39) ||
    (c >= 0x41 && c <= 0x46) ||
    (c >= 0x61 && c <= 0x66)
  );
}

function isIdentChar(ch: string): boolean {
  if (ch.length === 0) return false;
  const c = ch.charCodeAt(0);
  return (
    (c >= 0x61 && c <= 0x7a) ||
    (c >= 0x41 && c <= 0x5a) ||
    (c >= 0x30 && c <= 0x39) ||
    ch === "_" ||
    ch === "-" ||
    ch === "$" ||
    c >= 0x80
  );
}

function escapeNormalizedKey(key: string): string {
  let out = "";
  for (let i = 0; i < key.length; i++) {
    const ch = key.charAt(i);
    const code = ch.charCodeAt(0);
    if (ch === "\\") {
      out += "\\\\";
    } else if (ch === "'") {
      out += "\\'";
    } else if (ch === "\b") {
      out += "\\b";
    } else if (ch === "\f") {
      out += "\\f";
    } else if (ch === "\n") {
      out += "\\n";
    } else if (ch === "\r") {
      out += "\\r";
    } else if (ch === "\t") {
      out += "\\t";
    } else if (code < 0x20) {
      out += `\\u${code.toString(16).padStart(4, "0")}`;
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Formats a sequence of path segments into an RFC 9535-style normalized path,
 * e.g., `$['store']['book'][0]['title']`.
 */
export function formatNormalizedPath(
  segments: ReadonlyArray<string | number>,
): string {
  let path = "$";
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (typeof seg === "number") {
      path += `[${seg}]`;
    } else if (typeof seg === "string") {
      path += `['${escapeNormalizedKey(seg)}']`;
    }
  }
  return path;
}

class JsonPathParser {
  private readonly input: string;
  private pos = 0;
  private depth = 0;

  constructor(input: string) {
    this.input = input;
  }

  private peek(offset = 0): string {
    return this.input.charAt(this.pos + offset);
  }

  private eof(): boolean {
    return this.pos >= this.input.length;
  }

  private skipWhitespace(): void {
    while (!this.eof() && isWhitespace(this.peek())) {
      this.pos++;
    }
  }

  private enterDepth(): void {
    this.depth++;
    if (this.depth > JSONPATH_LIMITS.MAX_PARSE_DEPTH) {
      throw new Error(
        `JSONPath query nesting exceeds maximum depth of ${JSONPATH_LIMITS.MAX_PARSE_DEPTH}`,
      );
    }
  }

  private exitDepth(): void {
    this.depth--;
  }

  parseRootQuery(): PathQuery {
    if (this.peek() !== "$") {
      throw new Error("JSONPath query must start with '$'");
    }
    const query = this.parsePathQuery(false);
    if (!this.eof()) {
      throw new Error(
        `Unexpected character '${this.peek()}' at position ${this.pos}`,
      );
    }
    return query;
  }

  private parsePathQuery(allowRelative: boolean): PathQuery {
    const ch = this.peek();
    if (ch !== "$" && !(allowRelative && ch === "@")) {
      throw new Error(
        `Expected '$'${allowRelative ? " or '@'" : ""} at position ${this.pos}`,
      );
    }
    const root: "$" | "@" = ch === "$" ? "$" : "@";
    this.pos++;

    const segments: Segment[] = [];
    while (!this.eof()) {
      const next = this.peek();
      if (next === ".") {
        if (this.peek(1) === ".") {
          this.pos += 2;
          segments.push(this.parseDescendantSegment());
        } else {
          this.pos++;
          segments.push(this.parseDotSegment());
        }
      } else if (next === "[") {
        segments.push({
          descendant: false,
          selectors: this.parseBracketSelectors(),
        });
      } else {
        break;
      }
    }

    return { root, segments };
  }

  private parseDotSegment(): Segment {
    const ch = this.peek();
    if (ch === "*") {
      this.pos++;
      return { descendant: false, selectors: [{ kind: "wildcard" }] };
    }
    if (isIdentChar(ch)) {
      return {
        descendant: false,
        selectors: [{ kind: "name", name: this.parseIdentifier() }],
      };
    }
    throw new Error(
      `Expected property name or '*' after '.' at position ${this.pos}`,
    );
  }

  private parseDescendantSegment(): Segment {
    const ch = this.peek();
    if (ch === "*") {
      this.pos++;
      return { descendant: true, selectors: [{ kind: "wildcard" }] };
    }
    if (ch === "[") {
      return { descendant: true, selectors: this.parseBracketSelectors() };
    }
    if (isIdentChar(ch)) {
      return {
        descendant: true,
        selectors: [{ kind: "name", name: this.parseIdentifier() }],
      };
    }
    throw new Error(`Expected selector after '..' at position ${this.pos}`);
  }

  private parseIdentifier(): string {
    const start = this.pos;
    while (!this.eof() && isIdentChar(this.peek())) {
      this.pos++;
    }
    return this.input.slice(start, this.pos);
  }

  private parseBracketSelectors(): Selector[] {
    this.pos++; // consume '['
    this.enterDepth();

    const selectors: Selector[] = [];
    this.skipWhitespace();
    if (this.eof()) {
      throw new Error("Unclosed '[' bracket selector");
    }
    if (this.peek() === "]") {
      throw new Error(`Empty bracket selector at position ${this.pos}`);
    }

    while (true) {
      this.skipWhitespace();
      if (this.eof()) {
        throw new Error("Unclosed '[' bracket selector");
      }

      selectors.push(this.parseSingleSelector());
      this.skipWhitespace();

      const sep = this.peek();
      if (sep === ",") {
        this.pos++;
        this.skipWhitespace();
        if (this.peek() === "]") {
          throw new Error(
            `Trailing comma in bracket selector at position ${this.pos}`,
          );
        }
        continue;
      }
      if (sep === "]") {
        this.pos++;
        this.exitDepth();
        return selectors;
      }
      if (this.eof()) {
        throw new Error("Unclosed '[' bracket selector");
      }
      throw new Error(
        `Expected ',' or ']' in bracket selector at position ${this.pos}`,
      );
    }
  }

  private parseSingleSelector(): Selector {
    const ch = this.peek();
    if (ch === "*") {
      this.pos++;
      return { kind: "wildcard" };
    }
    if (ch === "'" || ch === '"') {
      return { kind: "name", name: this.parseQuotedString() };
    }
    if (ch === "?") {
      this.pos++;
      this.skipWhitespace();
      if (this.peek() !== "(") {
        throw new Error(
          `Expected '(' after '?' in filter selector at position ${this.pos}`,
        );
      }
      this.pos++; // consume '('
      this.enterDepth();
      const expr = this.parseFilterOr();
      this.skipWhitespace();
      if (this.peek() !== ")") {
        throw new Error("Unclosed '(' in filter expression");
      }
      this.pos++; // consume ')'
      this.exitDepth();
      return { kind: "filter", expr };
    }
    if (ch === "-" || ch === ":" || isDigit(ch)) {
      return this.parseIndexOrSlice();
    }
    throw new Error(
      `Unexpected character '${ch}' in bracket selector at position ${this.pos}`,
    );
  }

  private parseIndexOrSlice(): Selector {
    let start: number | null = null;
    if (this.peek() === "-" || isDigit(this.peek())) {
      start = this.parseInteger();
    }

    this.skipWhitespace();
    if (this.peek() !== ":") {
      if (start === null) {
        throw new Error(`Expected index or slice at position ${this.pos}`);
      }
      return { kind: "index", index: start };
    }

    this.pos++; // consume first ':'
    this.skipWhitespace();
    let end: number | null = null;
    if (this.peek() === "-" || isDigit(this.peek())) {
      end = this.parseInteger();
    }

    this.skipWhitespace();
    let step = 1;
    if (this.peek() === ":") {
      this.pos++; // consume second ':'
      this.skipWhitespace();
      if (this.peek() === "-" || isDigit(this.peek())) {
        step = this.parseInteger();
      }
    }

    if (step === 0) {
      throw new Error("Slice step cannot be 0");
    }

    return { kind: "slice", start, end, step };
  }

  private parseInteger(): number {
    const start = this.pos;
    if (this.peek() === "-") {
      this.pos++;
    }
    const digitStart = this.pos;
    while (!this.eof() && isDigit(this.peek())) {
      this.pos++;
    }
    if (this.pos === digitStart) {
      throw new Error(`Expected integer digit at position ${this.pos}`);
    }
    const num = Number(this.input.slice(start, this.pos));
    if (!Number.isSafeInteger(num)) {
      throw new Error(`Integer out of safe range at position ${start}`);
    }
    return num === 0 ? 0 : num;
  }

  private parseQuotedString(): string {
    const quote = this.peek();
    this.pos++; // consume opening quote
    let result = "";

    while (!this.eof()) {
      const ch = this.peek();
      this.pos++;
      if (ch === quote) {
        return result;
      }
      if (ch === "\\") {
        if (this.eof()) {
          throw new Error("Unclosed escape sequence in string literal");
        }
        const esc = this.peek();
        this.pos++;
        switch (esc) {
          case "\\":
            result += "\\";
            break;
          case "'":
            result += "'";
            break;
          case '"':
            result += '"';
            break;
          case "/":
            result += "/";
            break;
          case "b":
            result += "\b";
            break;
          case "f":
            result += "\f";
            break;
          case "n":
            result += "\n";
            break;
          case "r":
            result += "\r";
            break;
          case "t":
            result += "\t";
            break;
          case "u": {
            let hex = "";
            for (let k = 0; k < 4; k++) {
              const h = this.peek();
              if (!isHexDigit(h)) {
                throw new Error(
                  `Invalid unicode escape at position ${this.pos}`,
                );
              }
              hex += h;
              this.pos++;
            }
            result += String.fromCharCode(Number.parseInt(hex, 16));
            break;
          }
          default:
            throw new Error(
              `Invalid escape '\\${esc}' in string literal at position ${this.pos - 1}`,
            );
        }
      } else {
        result += ch;
      }
    }

    throw new Error("Unclosed string literal");
  }

  private parseFilterOr(): FilterExpr {
    let left = this.parseFilterAnd();
    while (true) {
      this.skipWhitespace();
      if (this.peek() === "|" && this.peek(1) === "|") {
        this.pos += 2;
        const right = this.parseFilterAnd();
        left = { kind: "logical", op: "||", left, right };
      } else {
        return left;
      }
    }
  }

  private parseFilterAnd(): FilterExpr {
    let left = this.parseFilterNot();
    while (true) {
      this.skipWhitespace();
      if (this.peek() === "&" && this.peek(1) === "&") {
        this.pos += 2;
        const right = this.parseFilterNot();
        left = { kind: "logical", op: "&&", left, right };
      } else {
        return left;
      }
    }
  }

  private parseFilterNot(): FilterExpr {
    this.skipWhitespace();
    if (this.peek() === "!") {
      this.pos++;
      this.enterDepth();
      const operand = this.parseFilterNot();
      this.exitDepth();
      return { kind: "not", operand };
    }
    if (this.peek() === "(") {
      this.pos++;
      this.enterDepth();
      const expr = this.parseFilterOr();
      this.skipWhitespace();
      if (this.peek() !== ")") {
        throw new Error("Unclosed '(' in filter expression");
      }
      this.pos++;
      this.exitDepth();
      return expr;
    }

    const left = this.parseFilterValue();
    this.skipWhitespace();
    const op = this.tryParseComparisonOp();
    if (op !== null) {
      this.skipWhitespace();
      const right = this.parseFilterValue();
      return { kind: "cmp", op, left, right };
    }

    if (left.kind === "query") {
      return { kind: "exists", query: left.query };
    }
    return { kind: "literal", value: left.value };
  }

  private tryParseComparisonOp(): FilterCmpOp | null {
    const ch = this.peek();
    const next = this.peek(1);
    if (ch === "=" && next === "=") {
      this.pos += 2;
      return "==";
    }
    if (ch === "!" && next === "=") {
      this.pos += 2;
      return "!=";
    }
    if (ch === "<" && next === "=") {
      this.pos += 2;
      return "<=";
    }
    if (ch === ">" && next === "=") {
      this.pos += 2;
      return ">=";
    }
    if (ch === "<") {
      this.pos++;
      return "<";
    }
    if (ch === ">") {
      this.pos++;
      return ">";
    }
    return null;
  }

  private parseFilterValue(): FilterValue {
    this.skipWhitespace();
    const ch = this.peek();
    if (ch === "$" || ch === "@") {
      return { kind: "query", query: this.parsePathQuery(true) };
    }
    if (ch === "'" || ch === '"') {
      return { kind: "literal", value: this.parseQuotedString() };
    }
    if (ch === "-" || isDigit(ch)) {
      return { kind: "literal", value: this.parseNumberLiteral() };
    }
    if (this.matchKeyword("true")) {
      return { kind: "literal", value: true };
    }
    if (this.matchKeyword("false")) {
      return { kind: "literal", value: false };
    }
    if (this.matchKeyword("null")) {
      return { kind: "literal", value: null };
    }
    if (this.eof()) {
      throw new Error("Unexpected end of filter expression");
    }
    throw new Error(
      `Unexpected character '${ch}' in filter expression at position ${this.pos}`,
    );
  }

  private matchKeyword(keyword: string): boolean {
    if (!this.input.startsWith(keyword, this.pos)) return false;
    const after = this.input.charAt(this.pos + keyword.length);
    if (isIdentChar(after)) return false;
    this.pos += keyword.length;
    return true;
  }

  private parseNumberLiteral(): number {
    const start = this.pos;
    if (this.peek() === "-") {
      this.pos++;
    }
    const intStart = this.pos;
    while (!this.eof() && isDigit(this.peek())) {
      this.pos++;
    }
    if (this.pos === intStart) {
      throw new Error(`Expected digit in number at position ${this.pos}`);
    }
    if (this.peek() === ".") {
      this.pos++;
      const fracStart = this.pos;
      while (!this.eof() && isDigit(this.peek())) {
        this.pos++;
      }
      if (this.pos === fracStart) {
        throw new Error(
          `Expected digit after decimal point at position ${this.pos}`,
        );
      }
    }
    if (this.peek() === "e" || this.peek() === "E") {
      this.pos++;
      if (this.peek() === "+" || this.peek() === "-") {
        this.pos++;
      }
      const expStart = this.pos;
      while (!this.eof() && isDigit(this.peek())) {
        this.pos++;
      }
      if (this.pos === expStart) {
        throw new Error(`Expected digit in exponent at position ${this.pos}`);
      }
    }
    if (isIdentChar(this.peek())) {
      throw new Error(
        `Unexpected character '${this.peek()}' after number at position ${this.pos}`,
      );
    }
    const num = Number(this.input.slice(start, this.pos));
    if (!Number.isFinite(num)) {
      throw new Error(`Number literal is not finite at position ${start}`);
    }
    return num === 0 ? 0 : num;
  }
}

function consumeVisit(ctx: EvalContext): boolean {
  if (ctx.visits >= JSONPATH_LIMITS.MAX_VISIT_NODES) {
    ctx.visitLimitReached = true;
    ctx.truncated = true;
    return false;
  }
  ctx.visits++;
  return true;
}

function emitNode(
  out: Node[],
  node: Node,
  maxMatches: number | null,
  markMatchLimit: boolean,
  skipUndefined: boolean,
  ctx: EvalContext,
): boolean {
  if (skipUndefined && node.value === undefined) {
    return true;
  }
  if (maxMatches !== null && out.length >= maxMatches) {
    if (markMatchLimit) {
      ctx.matchLimitReached = true;
      ctx.truncated = true;
    }
    return false;
  }
  out.push(node);
  return true;
}

function normalizeSliceIndex(index: number, len: number): number {
  return index >= 0 ? index : len + index;
}

function applySelectors(
  node: Node,
  selectors: readonly Selector[],
  ctx: EvalContext,
  out: Node[],
  maxMatches: number | null,
  markMatchLimit: boolean,
  skipUndefined: boolean,
): boolean {
  const val = node.value;

  for (let s = 0; s < selectors.length; s++) {
    const sel = selectors[s];
    if (sel === undefined) continue;

    switch (sel.kind) {
      case "name": {
        const prop = getOwnSafeProperty(val, sel.name);
        if (prop.exists) {
          const ok = emitNode(
            out,
            { value: prop.value, path: [...node.path, sel.name] },
            maxMatches,
            markMatchLimit,
            skipUndefined,
            ctx,
          );
          if (!ok) return false;
        }
        break;
      }

      case "wildcard": {
        if (Array.isArray(val)) {
          for (let i = 0; i < val.length; i++) {
            if (!hasOwn(val, i)) continue;
            if (!consumeVisit(ctx)) return false;
            const ok = emitNode(
              out,
              { value: val[i], path: [...node.path, i] },
              maxMatches,
              markMatchLimit,
              skipUndefined,
              ctx,
            );
            if (!ok) return false;
          }
        } else if (isPlainRecord(val)) {
          const keys = Object.keys(val);
          for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            if (key === undefined || UNSAFE_KEYS.has(key)) continue;
            if (!consumeVisit(ctx)) return false;
            const ok = emitNode(
              out,
              { value: val[key], path: [...node.path, key] },
              maxMatches,
              markMatchLimit,
              skipUndefined,
              ctx,
            );
            if (!ok) return false;
          }
        }
        break;
      }

      case "index": {
        if (Array.isArray(val)) {
          const idx = sel.index < 0 ? val.length + sel.index : sel.index;
          if (idx >= 0 && idx < val.length && hasOwn(val, idx)) {
            const ok = emitNode(
              out,
              { value: val[idx], path: [...node.path, idx] },
              maxMatches,
              markMatchLimit,
              skipUndefined,
              ctx,
            );
            if (!ok) return false;
          }
        }
        break;
      }

      case "slice": {
        if (Array.isArray(val)) {
          const len = val.length;
          if (sel.step > 0) {
            const nStart = normalizeSliceIndex(sel.start ?? 0, len);
            const nEnd = normalizeSliceIndex(sel.end ?? len, len);
            const lower = Math.min(Math.max(nStart, 0), len);
            const upper = Math.min(Math.max(nEnd, 0), len);
            for (let i = lower; i < upper; i += sel.step) {
              if (!hasOwn(val, i)) continue;
              if (!consumeVisit(ctx)) return false;
              const ok = emitNode(
                out,
                { value: val[i], path: [...node.path, i] },
                maxMatches,
                markMatchLimit,
                skipUndefined,
                ctx,
              );
              if (!ok) return false;
            }
          } else {
            const nStart = normalizeSliceIndex(sel.start ?? len - 1, len);
            const nEnd = normalizeSliceIndex(sel.end ?? -len - 1, len);
            const upper = Math.min(Math.max(nStart, -1), len - 1);
            const lower = Math.min(Math.max(nEnd, -1), len - 1);
            for (let i = upper; i > lower; i += sel.step) {
              if (!hasOwn(val, i)) continue;
              if (!consumeVisit(ctx)) return false;
              const ok = emitNode(
                out,
                { value: val[i], path: [...node.path, i] },
                maxMatches,
                markMatchLimit,
                skipUndefined,
                ctx,
              );
              if (!ok) return false;
            }
          }
        }
        break;
      }

      case "filter": {
        if (Array.isArray(val)) {
          for (let i = 0; i < val.length; i++) {
            if (!hasOwn(val, i)) continue;
            if (!consumeVisit(ctx)) return false;
            const child: Node = { value: val[i], path: [...node.path, i] };
            const matched = evalFilterExpr(sel.expr, child, ctx);
            if (ctx.visitLimitReached) return false;
            if (matched) {
              const ok = emitNode(
                out,
                child,
                maxMatches,
                markMatchLimit,
                skipUndefined,
                ctx,
              );
              if (!ok) return false;
            }
          }
        } else if (isPlainRecord(val)) {
          const keys = Object.keys(val);
          for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            if (key === undefined || UNSAFE_KEYS.has(key)) continue;
            if (!consumeVisit(ctx)) return false;
            const child: Node = { value: val[key], path: [...node.path, key] };
            const matched = evalFilterExpr(sel.expr, child, ctx);
            if (ctx.visitLimitReached) return false;
            if (matched) {
              const ok = emitNode(
                out,
                child,
                maxMatches,
                markMatchLimit,
                skipUndefined,
                ctx,
              );
              if (!ok) return false;
            }
          }
        }
        break;
      }
    }
  }

  return true;
}

function applyDescendantSegment(
  startNode: Node,
  selectors: readonly Selector[],
  ctx: EvalContext,
  out: Node[],
  maxMatches: number | null,
  markMatchLimit: boolean,
  skipUndefined: boolean,
): boolean {
  const stack: Node[] = [startNode];
  const seen = new WeakSet<object>();
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) break;
    const val = current.value;
    if (typeof val === "object" && val !== null) {
      if (seen.has(val)) {
        ctx.truncated = true;
        continue;
      }
      seen.add(val);
    }
    if (!consumeVisit(ctx)) return false;

    const ok = applySelectors(
      current,
      selectors,
      ctx,
      out,
      maxMatches,
      markMatchLimit,
      skipUndefined,
    );
    if (!ok || ctx.visitLimitReached) return false;

    if (Array.isArray(val)) {
      for (let i = val.length - 1; i >= 0; i--) {
        if (!hasOwn(val, i)) continue;
        stack.push({ value: val[i], path: [...current.path, i] });
      }
    } else if (isPlainRecord(val)) {
      const keys = Object.keys(val);
      for (let i = keys.length - 1; i >= 0; i--) {
        const key = keys[i];
        if (key === undefined || UNSAFE_KEYS.has(key)) continue;
        stack.push({ value: val[key], path: [...current.path, key] });
      }
    }
  }
  return true;
}

function executeSegments(
  initialNodes: Node[],
  segments: readonly Segment[],
  ctx: EvalContext,
  finalMaxMatches: number | null,
  markMatchLimit: boolean,
  skipUndefined: boolean,
): Node[] {
  let currentNodes = initialNodes;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg === undefined) continue;

    const isFinal = i === segments.length - 1;
    const maxMatches = isFinal ? finalMaxMatches : null;
    const nextNodes: Node[] = [];

    for (let n = 0; n < currentNodes.length; n++) {
      const node = currentNodes[n];
      if (node === undefined) continue;

      const ok = seg.descendant
        ? applyDescendantSegment(
            node,
            seg.selectors,
            ctx,
            nextNodes,
            maxMatches,
            isFinal && markMatchLimit,
            isFinal && skipUndefined,
          )
        : applySelectors(
            node,
            seg.selectors,
            ctx,
            nextNodes,
            maxMatches,
            isFinal && markMatchLimit,
            isFinal && skipUndefined,
          );

      if (!ok || ctx.visitLimitReached) {
        return nextNodes;
      }
    }

    currentNodes = nextNodes;
    if (currentNodes.length === 0) break;
  }

  return currentNodes;
}

function evalFilterQuery(
  query: PathQuery,
  currentNode: Node,
  ctx: EvalContext,
  maxMatches: number,
  skipUndefined: boolean,
): Node[] {
  const start = query.root === "$" ? ctx.root : currentNode;
  if (query.segments.length === 0) {
    if (skipUndefined && start.value === undefined) return [];
    return [start];
  }
  return executeSegments(
    [start],
    query.segments,
    ctx,
    maxMatches,
    false,
    skipUndefined,
  );
}

function evalFilterValue(
  operand: FilterValue,
  currentNode: Node,
  ctx: EvalContext,
): unknown {
  if (operand.kind === "literal") return operand.value;
  const nodes = evalFilterQuery(operand.query, currentNode, ctx, 2, false);
  if (nodes.length !== 1) return MISSING;
  const single = nodes[0];
  if (single === undefined || single.value === undefined) return MISSING;
  return single.value;
}

function evalComparison(
  op: FilterCmpOp,
  left: unknown,
  right: unknown,
): boolean {
  if (left === MISSING || right === MISSING) return false;
  switch (op) {
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case "<":
      if (typeof left === "number" && typeof right === "number") {
        return left < right;
      }
      if (typeof left === "string" && typeof right === "string") {
        return left < right;
      }
      return false;
    case "<=":
      if (typeof left === "number" && typeof right === "number") {
        return left <= right;
      }
      if (typeof left === "string" && typeof right === "string") {
        return left <= right;
      }
      return false;
    case ">":
      if (typeof left === "number" && typeof right === "number") {
        return left > right;
      }
      if (typeof left === "string" && typeof right === "string") {
        return left > right;
      }
      return false;
    case ">=":
      if (typeof left === "number" && typeof right === "number") {
        return left >= right;
      }
      if (typeof left === "string" && typeof right === "string") {
        return left >= right;
      }
      return false;
  }
}

function evalFilterExpr(
  expr: FilterExpr,
  currentNode: Node,
  ctx: EvalContext,
): boolean {
  switch (expr.kind) {
    case "logical": {
      if (expr.op === "||") {
        const l = evalFilterExpr(expr.left, currentNode, ctx);
        if (l || ctx.visitLimitReached) return l;
        return evalFilterExpr(expr.right, currentNode, ctx);
      }
      const l = evalFilterExpr(expr.left, currentNode, ctx);
      if (!l || ctx.visitLimitReached) return false;
      return evalFilterExpr(expr.right, currentNode, ctx);
    }
    case "not":
      return !evalFilterExpr(expr.operand, currentNode, ctx);
    case "cmp": {
      const left = evalFilterValue(expr.left, currentNode, ctx);
      if (ctx.visitLimitReached) return false;
      const right = evalFilterValue(expr.right, currentNode, ctx);
      if (ctx.visitLimitReached) return false;
      return evalComparison(expr.op, left, right);
    }
    case "exists": {
      const nodes = evalFilterQuery(expr.query, currentNode, ctx, 1, true);
      return nodes.length > 0;
    }
    case "literal":
      return Boolean(expr.value);
  }
}

/**
 * Evaluates a JSONPath query against an arbitrary JavaScript/JSON value using
 * a safe, eval-free recursive-descent parser and bounded tree evaluator.
 */
export function evaluateJsonPath(data: unknown, query: string): JsonPathResult {
  if (query.length > JSONPATH_LIMITS.MAX_QUERY_LENGTH) {
    throw new Error(
      `JSONPath query exceeds maximum length of ${JSONPATH_LIMITS.MAX_QUERY_LENGTH}`,
    );
  }

  const trimmed = query.trim();
  if (trimmed.length === 0) {
    throw new Error("JSONPath query cannot be empty");
  }

  const parsed = new JsonPathParser(trimmed).parseRootQuery();
  const root: Node = { value: data, path: [] };
  const ctx: EvalContext = {
    visits: 0,
    visitLimitReached: false,
    matchLimitReached: false,
    truncated: false,
    root,
  };

  const matchedNodes =
    parsed.segments.length === 0
      ? [root]
      : executeSegments(
          [root],
          parsed.segments,
          ctx,
          JSONPATH_LIMITS.MAX_MATCHES,
          true,
          false,
        );

  const matches: JsonPathMatch[] = [];
  const values: unknown[] = [];
  const paths: string[] = [];

  for (let i = 0; i < matchedNodes.length; i++) {
    const node = matchedNodes[i];
    if (node === undefined) continue;
    const normalized = formatNormalizedPath(node.path);
    matches.push({ path: normalized, value: node.value });
    values.push(node.value);
    paths.push(normalized);
  }

  return {
    query: trimmed,
    matches,
    values,
    paths,
    count: matches.length,
    truncated: ctx.truncated,
  };
}
