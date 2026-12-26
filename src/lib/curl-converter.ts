/**
 * Safe Zero-Eval cURL Lexer, Code Generator & Secret-Redacted API Request Share (#33)
 * NEVER executes shell commands or eval().
 */

export interface ApiRequestDefinition {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
}

export interface RedactionReport {
  request: ApiRequestDefinition;
  redactedHeaders: string[];
  redactedQueryParams: string[];
}

const SENSITIVE_HEADER_RE = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-key|x-auth-token|x-access-token|x-csrf-token|x-secret|private-token)$/i;
const SENSITIVE_PARAM_RE = /^(api[_-]?key|token|access[_-]?token|refresh[_-]?token|secret|password|client[_-]?secret|signature|sig|key|auth)$/i;

export function tokenizeCurlCommand(input: string): string[] {
  const normalized = input.replace(/\\\r?\n/g, ' ').trim();
  const tokens: string[] = [];
  let cur = '';
  let quote: "'" | '"' | null = null;
  let inToken = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]!;
    if (quote === "'") {
      if (ch === "'") quote = null;
      else cur += ch;
      continue;
    }
    if (quote === '"') {
      if (ch === '\\' && i + 1 < normalized.length) {
        cur += normalized[++i]!;
      } else if (ch === '"') {
        quote = null;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '\\' && i + 1 < normalized.length) {
      cur += normalized[++i]!;
      inToken = true;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(cur);
        cur = '';
        inToken = false;
      }
      continue;
    }
    cur += ch;
    inToken = true;
  }

  if (quote !== null) {
    throw new Error('Unclosed quote in cURL command.');
  }
  if (inToken) tokens.push(cur);
  return tokens;
}

export function parseCurlCommand(raw: string): ApiRequestDefinition {
  const tokens = tokenizeCurlCommand(raw);
  if (tokens.length === 0) throw new Error('cURL command is empty.');
  const startIdx = tokens[0] === 'curl' ? 1 : 0;

  let method = '';
  let url = '';
  const headers: Record<string, string> = {};
  const bodyParts: string[] = [];

  for (let i = startIdx; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if ((tok === '-X' || tok === '--request') && i + 1 < tokens.length) {
      method = tokens[++i]!.toUpperCase();
    } else if ((tok === '-H' || tok === '--header') && i + 1 < tokens.length) {
      const hdr = tokens[++i]!;
      const colonIdx = hdr.indexOf(':');
      if (colonIdx > 0) {
        const k = hdr.slice(0, colonIdx).trim();
        const v = hdr.slice(colonIdx + 1).trim();
        if (k) headers[k] = v;
      }
    } else if (
      (tok === '-d' || tok === '--data' || tok === '--data-raw' || tok === '--data-binary') &&
      i + 1 < tokens.length
    ) {
      bodyParts.push(tokens[++i]!);
    } else if (tok === '--json' && i + 1 < tokens.length) {
      bodyParts.push(tokens[++i]!);
      if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
    } else if (tok === '--url' && i + 1 < tokens.length) {
      url = tokens[++i]!;
    } else if (tok === '-u' || tok === '--user') {
      if (i + 1 < tokens.length) {
        const creds = tokens[++i]!;
        headers.Authorization = `Basic ${btoa(creds)}`;
      }
    } else if (!tok.startsWith('-') && !url && /^https?:\/\//i.test(tok)) {
      url = tok;
    }
  }

  if (!url) {
    throw new Error('Could not find an http:// or https:// URL in cURL command.');
  }

  const body = bodyParts.length > 0 ? bodyParts.join('&') : undefined;
  const resolvedMethod = method || (body !== undefined ? 'POST' : 'GET');
  return {
    method: resolvedMethod,
    url,
    headers,
    ...(body !== undefined ? { body } : {}),
  };
}

export function redactApiRequest(req: ApiRequestDefinition): RedactionReport {
  const safeHeaders: Record<string, string> = {};
  const redactedHeaders: string[] = [];

  for (const [k, v] of Object.entries(req.headers)) {
    if (SENSITIVE_HEADER_RE.test(k.trim())) {
      safeHeaders[k] = '<REDACTED>';
      redactedHeaders.push(k);
    } else {
      safeHeaders[k] = v;
    }
  }

  let safeUrl = req.url;
  const redactedQueryParams: string[] = [];
  try {
    const parsed = new URL(req.url);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_PARAM_RE.test(key)) {
        parsed.searchParams.set(key, 'REDACTED');
        redactedQueryParams.push(key);
      }
    }
    safeUrl = parsed.toString();
  } catch {
    // Keep original URL if non-standard template string
  }

  return {
    request: {
      method: req.method,
      url: safeUrl,
      headers: safeHeaders,
      ...(req.body !== undefined ? { body: req.body } : {}),
    },
    redactedHeaders,
    redactedQueryParams,
  };
}

function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function generateCurlSnippet(req: ApiRequestDefinition): string {
  const parts = [`curl -X ${req.method} ${shellSingleQuote(req.url)}`];
  for (const [k, v] of Object.entries(req.headers)) {
    parts.push(`  -H ${shellSingleQuote(`${k}: ${v}`)}`);
  }
  if (req.body !== undefined) {
    parts.push(`  --data-raw ${shellSingleQuote(req.body)}`);
  }
  return parts.join(' \\\n');
}

export function generateFetchSnippet(req: ApiRequestDefinition): string {
  const init: Record<string, unknown> = { method: req.method };
  if (Object.keys(req.headers).length > 0) init.headers = req.headers;
  if (req.body !== undefined && req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = req.body;
  }
  return `const response = await fetch(${JSON.stringify(req.url)}, ${JSON.stringify(init, null, 2)});\nconst data = await response.text();`;
}
