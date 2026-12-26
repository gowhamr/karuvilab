/**
 * Safe, pure recursive-descent math expression evaluator.
 * Eliminates eval() and new Function() (GEMINI.md P-16, E-008) with strict
 * tokenizing, explicit function/constant allowlists, and bounded depth.
 */

const MAX_EXPRESSION_LENGTH = 500;
const MAX_PARSE_DEPTH = 64;

const MATH_CONSTANTS: Record<string, number> = {
  "Math.PI": Math.PI,
  "Math.E": Math.E,
  "Math.LN2": Math.LN2,
  "Math.LN10": Math.LN10,
  "Math.LOG2E": Math.LOG2E,
  "Math.LOG10E": Math.LOG10E,
  "Math.SQRT2": Math.SQRT2,
  "Math.SQRT1_2": Math.SQRT1_2,
};

function safeFactorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || n > 170) return NaN;
  const k = Math.floor(n);
  let res = 1;
  for (let i = 2; i <= k; i++) res *= i;
  return res;
}

const UNARY_FUNCTIONS: Record<string, (x: number) => number> = {
  factorial: safeFactorial,
  "Math.abs": Math.abs,
  "Math.acos": Math.acos,
  "Math.acosh": Math.acosh,
  "Math.asin": Math.asin,
  "Math.asinh": Math.asinh,
  "Math.atan": Math.atan,
  "Math.atanh": Math.atanh,
  "Math.cbrt": Math.cbrt,
  "Math.ceil": Math.ceil,
  "Math.cos": Math.cos,
  "Math.cosh": Math.cosh,
  "Math.exp": Math.exp,
  "Math.expm1": Math.expm1,
  "Math.floor": Math.floor,
  "Math.log": Math.log,
  "Math.log1p": Math.log1p,
  "Math.log2": Math.log2,
  "Math.log10": Math.log10,
  "Math.round": Math.round,
  "Math.sign": Math.sign,
  "Math.sin": Math.sin,
  "Math.sinh": Math.sinh,
  "Math.sqrt": Math.sqrt,
  "Math.tan": Math.tan,
  "Math.tanh": Math.tanh,
  "Math.trunc": Math.trunc,
};

const BINARY_FUNCTIONS: Record<string, (a: number, b: number) => number> = {
  "Math.pow": Math.pow,
  "Math.atan2": Math.atan2,
};

const VARIADIC_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  "Math.max": Math.max,
  "Math.min": Math.min,
  "Math.hypot": Math.hypot,
};

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "%" | "**" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i]!;

    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }

    if (ch === "*" && expr[i + 1] === "*") {
      tokens.push({ type: "op", value: "**" });
      i += 2;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "%") {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }

    // Number literal (supports decimals and scientific notation like 1e-5)
    if (
      (ch >= "0" && ch <= "9") ||
      (ch === "." && i + 1 < expr.length && expr[i + 1]! >= "0" && expr[i + 1]! <= "9")
    ) {
      const start = i;
      let hasDot = false;
      while (i < expr.length) {
        const c = expr[i]!;
        if (c >= "0" && c <= "9") {
          i++;
        } else if (c === "." && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      if (i < expr.length && (expr[i] === "e" || expr[i] === "E")) {
        let j = i + 1;
        if (expr[j] === "+" || expr[j] === "-") j++;
        if (j < expr.length && expr[j]! >= "0" && expr[j]! <= "9") {
          i = j;
          while (i < expr.length && expr[i]! >= "0" && expr[i]! <= "9") i++;
        }
      }
      const num = Number(expr.slice(start, i));
      if (!Number.isFinite(num)) {
        throw new Error("Result is not a finite number");
      }
      tokens.push({ type: "number", value: num });
      continue;
    }

    // Identifier (strictly Math.<name> or factorial)
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")) {
      const start = i;
      while (i < expr.length) {
        const c = expr[i]!;
        if (
          (c >= "a" && c <= "z") ||
          (c >= "A" && c <= "Z") ||
          (c >= "0" && c <= "9") ||
          c === "." ||
          c === "_"
        ) {
          i++;
        } else {
          break;
        }
      }
      const ident = expr.slice(start, i);
      const isAllowed =
        Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, ident) ||
        Object.prototype.hasOwnProperty.call(UNARY_FUNCTIONS, ident) ||
        Object.prototype.hasOwnProperty.call(BINARY_FUNCTIONS, ident) ||
        Object.prototype.hasOwnProperty.call(VARIADIC_FUNCTIONS, ident);
      if (!isAllowed) {
        throw new Error("Invalid characters in expression");
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }

    throw new Error("Invalid characters in expression");
  }

  return tokens;
}

class MathParser {
  private pos = 0;
  private depth = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const t = this.tokens[this.pos];
    if (!t) throw new Error("Unexpected end of expression");
    this.pos++;
    return t;
  }

  private enter(): void {
    this.depth++;
    if (this.depth > MAX_PARSE_DEPTH) {
      throw new Error("Expression nesting too deep");
    }
  }

  private leave(): void {
    this.depth--;
  }

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error("Expression cannot be empty");
    }
    const val = this.parseAdditive();
    if (this.pos !== this.tokens.length) {
      throw new Error("Unexpected token in expression");
    }
    return val;
  }

  private parseAdditive(): number {
    let left = this.parseMultiplicative();
    while (true) {
      const tok = this.peek();
      if (tok && tok.type === "op" && (tok.value === "+" || tok.value === "-")) {
        this.consume();
        const right = this.parseMultiplicative();
        left = tok.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMultiplicative(): number {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (
        tok &&
        tok.type === "op" &&
        (tok.value === "*" || tok.value === "/" || tok.value === "%")
      ) {
        this.consume();
        const right = this.parseUnary();
        if (tok.value === "*") left *= right;
        else if (tok.value === "/") left /= right;
        else left %= right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const tok = this.peek();
    if (tok && tok.type === "op" && (tok.value === "+" || tok.value === "-")) {
      this.enter();
      this.consume();
      const operand = this.parseUnary();
      this.leave();
      return tok.value === "-" ? -operand : operand;
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePrimary();
    const tok = this.peek();
    if (tok && tok.type === "op" && tok.value === "**") {
      this.enter();
      this.consume();
      // Right-associative exponent; allows unary sign (e.g. 2**-3)
      const exponent = this.parseUnary();
      this.leave();
      return Math.pow(base, exponent);
    }
    return base;
  }

  private parseArgs(): number[] {
    const lp = this.consume();
    if (lp.type !== "lparen") {
      throw new Error("Expected '(' after function name");
    }
    const args: number[] = [];
    if (this.peek()?.type !== "rparen") {
      args.push(this.parseAdditive());
      while (this.peek()?.type === "comma") {
        this.consume();
        args.push(this.parseAdditive());
      }
    }
    const rp = this.peek();
    if (!rp || rp.type !== "rparen") {
      throw new Error("Missing closing parenthesis");
    }
    this.consume();
    return args;
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) {
      throw new Error("Unexpected end of expression");
    }

    if (tok.type === "number") {
      this.consume();
      return tok.value;
    }

    if (tok.type === "lparen") {
      this.enter();
      this.consume();
      const val = this.parseAdditive();
      const close = this.peek();
      if (!close || close.type !== "rparen") {
        throw new Error("Missing closing parenthesis");
      }
      this.consume();
      this.leave();
      return val;
    }

    if (tok.type === "ident") {
      this.consume();
      const name = tok.value;

      if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, name)) {
        return MATH_CONSTANTS[name]!;
      }

      this.enter();
      const args = this.parseArgs();
      this.leave();

      if (Object.prototype.hasOwnProperty.call(UNARY_FUNCTIONS, name)) {
        if (args.length !== 1) {
          throw new Error(`${name} expects 1 argument`);
        }
        return UNARY_FUNCTIONS[name]!(args[0]!);
      }

      if (Object.prototype.hasOwnProperty.call(BINARY_FUNCTIONS, name)) {
        if (args.length !== 2) {
          throw new Error(`${name} expects 2 arguments`);
        }
        return BINARY_FUNCTIONS[name]!(args[0]!, args[1]!);
      }

      if (Object.prototype.hasOwnProperty.call(VARIADIC_FUNCTIONS, name)) {
        if (args.length < 1) {
          throw new Error(`${name} expects at least 1 argument`);
        }
        return VARIADIC_FUNCTIONS[name]!(...args);
      }

      throw new Error("Invalid characters in expression");
    }

    throw new Error("Unexpected token in expression");
  }
}

export function evaluateMathExpression(expr: string): number {
  if (typeof expr !== "string") {
    throw new Error("Invalid characters in expression");
  }
  const trimmed = expr.trim();
  if (!trimmed) {
    throw new Error("Expression cannot be empty");
  }
  if (trimmed.length > MAX_EXPRESSION_LENGTH) {
    throw new Error("Expression exceeds maximum allowed length");
  }
  const tokens = tokenize(trimmed);
  const result = new MathParser(tokens).parse();
  if (typeof result !== "number" || !Number.isFinite(result)) {
    throw new Error("Result is not a finite number");
  }
  return result;
}
