"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  Play,
  Loader2,
  AlertCircle,
  Terminal,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  ShieldAlert,
  Info,
  Code2,
} from "lucide-react";
import Editor from "@monaco-editor/react";
import { configureMonacoLoader } from "@/src/core/monaco/MonacoLoader";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  parseCurlCommand,
  redactApiRequest,
  generateCurlSnippet,
  generateFetchSnippet,
  type ApiRequestDefinition,
} from "@/src/lib/curl-converter";

configureMonacoLoader();

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"] as const;
const EDITABLE_MONACO_OPTIONS = {
  minimap: { enabled: false },
  fontSize: 13,
  scrollBeyondLastLine: false,
};
const READONLY_MONACO_OPTIONS = {
  readOnly: true,
  minimap: { enabled: false },
  fontSize: 13,
  wordWrap: "on" as const,
};

type SnippetFormat = "curl" | "fetch";

function parseHeadersJson(raw: string): { headers: Record<string, string>; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { headers: {}, error: null };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        headers: {},
        error: "Headers must be a JSON object of key/value pairs.",
      };
    }
    const record: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      record[k] = typeof v === "string" ? v : String(v);
    }
    return { headers: record, error: null };
  } catch {
    return {
      headers: {},
      error: "Headers JSON is invalid; export currently omits headers.",
    };
  }
}

export function ApiTester() {
  const [url, setUrl] = useState("https://jsonplaceholder.typicode.com/todos/1");
  const [method, setMethod] = useState("GET");
  const [headers, setHeaders] = useState("{\n  \"Accept\": \"application/json\"\n}");
  const [body, setBody] = useState("");
  const [response, setResponse] = useState<{
    status: number;
    statusText: string;
    time: number;
    headers: Record<string, string>;
    data: unknown;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [curlImportOpen, setCurlImportOpen] = useState(false);
  const [curlInput, setCurlInput] = useState("");
  const [curlError, setCurlError] = useState<string | null>(null);
  const [curlStatus, setCurlStatus] = useState<string | null>(null);

  const [snippetFormat, setSnippetFormat] = useState<SnippetFormat>("curl");
  const [redactSecrets, setRedactSecrets] = useState(true);

  const parsedHeadersState = useMemo(() => parseHeadersJson(headers), [headers]);

  const requestLanguage = useMemo(() => {
    const ctEntry = Object.entries(parsedHeadersState.headers).find(
      ([k]) => k.toLowerCase() === "content-type"
    );
    const ct = (ctEntry?.[1] ?? "").toLowerCase();
    if (ct.includes("xml")) return "xml";
    if (ct.includes("html")) return "html";
    if (ct.includes("css")) return "css";
    if (ct.includes("javascript")) return "javascript";
    if (ct.includes("json")) return "json";
    return "text";
  }, [parsedHeadersState.headers]);

  const availableMethods = useMemo(
    () =>
      (HTTP_METHODS as readonly string[]).includes(method)
        ? HTTP_METHODS
        : [...HTTP_METHODS, method],
    [method]
  );

  const requestDefinition = useMemo<ApiRequestDefinition>(
    () => ({
      method,
      url: url.trim(),
      headers: parsedHeadersState.headers,
      ...(body ? { body } : {}),
    }),
    [method, url, parsedHeadersState.headers, body]
  );

  const redactionReport = useMemo(
    () => redactApiRequest(requestDefinition),
    [requestDefinition]
  );

  const hasRedactions =
    redactionReport.redactedHeaders.length > 0 ||
    redactionReport.redactedQueryParams.length > 0;

  const exportedSnippet = useMemo(() => {
    if (!requestDefinition.url) return "";
    const target = redactSecrets ? redactionReport.request : requestDefinition;
    return snippetFormat === "curl"
      ? generateCurlSnippet(target)
      : generateFetchSnippet(target);
  }, [requestDefinition, redactionReport, redactSecrets, snippetFormat]);

  const responseLanguage = useMemo(() => {
    if (!response) return "text";
    const ct = response.headers["content-type"] ?? "";
    if (ct.includes("application/xml") || ct.includes("text/xml")) return "xml";
    if (ct.includes("text/html")) return "html";
    if (ct.includes("text/css")) return "css";
    if (ct.includes("application/javascript")) return "javascript";
    if (typeof response.data === "object" || ct.includes("application/json")) return "json";
    return "text";
  }, [response]);

  const responseValue = useMemo(() => {
    if (!response) return "";
    return typeof response.data === "object"
      ? JSON.stringify(response.data, null, 2)
      : String(response.data);
  }, [response]);

  const handleHeadersChange = useCallback((val: string | undefined) => {
    setHeaders(val ?? "");
  }, []);

  const handleBodyChange = useCallback((val: string | undefined) => {
    setBody(val ?? "");
  }, []);

  const handleToggleCurlImport = useCallback(() => {
    setCurlImportOpen((prev) => !prev);
  }, []);

  const handleParseCurl = useCallback(() => {
    setCurlError(null);
    setCurlStatus(null);
    try {
      const parsed = parseCurlCommand(curlInput);
      setMethod(parsed.method);
      setUrl(parsed.url);
      setHeaders(JSON.stringify(parsed.headers, null, 2));
      setBody(parsed.body ?? "");
      const headerCount = Object.keys(parsed.headers).length;
      setCurlStatus(
        `Imported ${parsed.method} ${parsed.url} (${headerCount} header${headerCount === 1 ? "" : "s"}${parsed.body !== undefined ? ", body loaded" : ""}).`
      );
    } catch (err: unknown) {
      setCurlError(
        err instanceof Error ? err.message : "Could not parse cURL command."
      );
    }
  }, [curlInput]);

  const handleClearCurl = useCallback(() => {
    setCurlInput("");
    setCurlError(null);
    setCurlStatus(null);
  }, []);

  const handleSelectCurlFormat = useCallback(() => {
    setSnippetFormat("curl");
  }, []);

  const handleSelectFetchFormat = useCallback(() => {
    setSnippetFormat("fetch");
  }, []);

  const handleToggleRedact = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setRedactSecrets(e.target.checked);
    },
    []
  );

  const handleSend = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResponse(null);

    try {
      if (parsedHeadersState.error) {
        throw new Error(
          headers.trim() ? parsedHeadersState.error : "Invalid headers JSON."
        );
      }

      const startTime = performance.now();
      const res = await fetch(url, {
        method,
        headers: parsedHeadersState.headers,
        ...(["GET", "HEAD"].includes(method) || !body ? {} : { body }),
      });
      const endTime = performance.now();

      const responseData = await res.text();
      let parsedData: unknown = responseData;
      try {
        parsedData = JSON.parse(responseData);
      } catch {
        // Not JSON, leave as text
      }

      const resHeaders: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        resHeaders[key] = value;
      });

      setResponse({
        status: res.status,
        statusText: res.statusText,
        time: Math.round(endTime - startTime),
        headers: resHeaders,
        data: parsedData,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg || "Failed to fetch. CORS issue or network error.");
    } finally {
      setLoading(false);
    }
  }, [body, headers, method, parsedHeadersState, url]);

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <div className="flex flex-col md:flex-row gap-3 sm:gap-4 min-w-0 max-w-full">
        <select
          aria-label="HTTP request method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="px-4 py-3 min-h-11 bg-bg border border-border rounded-xl font-bold text-text-2 w-full md:w-32 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          {availableMethods.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="url"
          aria-label="Request endpoint URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://api.example.com/endpoint"
          className="flex-1 min-w-0 px-4 py-3 min-h-11 bg-bg border border-border rounded-xl font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={loading || !url}
          className="px-6 py-3 min-h-11 bg-primary text-white font-bold tracking-wide rounded-xl flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0 cursor-pointer disabled:cursor-not-allowed"
        >
          {loading ? (
            <Loader2 className="animate-spin" size={18} aria-hidden="true" />
          ) : (
            <Play size={18} aria-hidden="true" />
          )}
          SEND
        </button>
      </div>

      <div className="flex flex-col gap-3 min-w-0 max-w-full">
        <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full">
          <button
            type="button"
            onClick={handleToggleCurlImport}
            aria-expanded={curlImportOpen}
            aria-controls="api-tester-curl-import"
            className="min-h-11 px-4 py-2 bg-surface border border-border rounded-xl text-sm font-bold text-text-2 hover:border-border-focus hover:text-text flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <Terminal size={16} aria-hidden="true" />
            <span>Import cURL</span>
            {curlImportOpen ? (
              <ChevronUp size={16} aria-hidden="true" />
            ) : (
              <ChevronDown size={16} aria-hidden="true" />
            )}
          </button>
          <p className="text-xs text-text-3 flex items-start gap-1.5 min-w-0 flex-1">
            <Info size={14} className="shrink-0 mt-0.5 text-text-4" aria-hidden="true" />
            <span>
              Browser <code className="font-mono text-text-2">fetch()</code> cannot bypass target
              CORS headers or this site&apos;s CSP{" "}
              <code className="font-mono text-text-2">connect-src</code> rules. Copy blocked
              requests as cURL below to run them locally.
            </span>
          </p>
        </div>

        {curlImportOpen && (
          <div
            id="api-tester-curl-import"
            className="border border-border rounded-2xl bg-surface p-3.5 sm:p-4 space-y-3 min-w-0 max-w-full"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <label
                htmlFor="api-tester-curl-input"
                className="text-xs font-bold uppercase tracking-widest text-text-4"
              >
                Paste cURL Command
              </label>
              <span className="text-xs text-text-3">
                Parsed locally with a safe zero-eval lexer
              </span>
            </div>
            <textarea
              id="api-tester-curl-input"
              value={curlInput}
              onChange={(e) => setCurlInput(e.target.value)}
              rows={4}
              placeholder={`curl -X POST 'https://api.example.com/items' -H 'Authorization: Bearer token' -H 'Content-Type: application/json' -d '{"name":"demo"}'`}
              className="w-full min-w-0 max-w-full px-3.5 py-2.5 bg-bg border border-border rounded-xl font-mono text-xs text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleParseCurl}
                disabled={!curlInput.trim()}
                className="min-h-11 px-4 py-2 bg-primary text-white text-sm font-bold rounded-xl hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer disabled:cursor-not-allowed"
              >
                Parse cURL
              </button>
              <button
                type="button"
                onClick={handleClearCurl}
                disabled={!curlInput && !curlError && !curlStatus}
                className="min-h-11 px-4 py-2 bg-bg border border-border text-text-2 text-sm font-bold rounded-xl hover:border-border-focus hover:text-text disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer disabled:cursor-not-allowed"
              >
                Clear
              </button>
            </div>
            {curlError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-danger-text min-w-0"
              >
                <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span className="break-words min-w-0">{curlError}</span>
              </div>
            )}
            {curlStatus && !curlError && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-xs text-success break-words min-w-0"
              >
                {curlStatus}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0 max-w-full">
        <div className="space-y-6 min-w-0 max-w-full">
          <div className="border border-border rounded-2xl overflow-hidden bg-bg min-w-0 max-w-full">
            <div className="bg-surface border-b border-border px-4 py-2 text-xs font-bold uppercase tracking-widest text-text-4">
              Headers (JSON)
            </div>
            <div className="h-32 min-w-0">
              <Editor
                height="100%"
                path="kv://api/request-headers.json"
                language="json"
                theme="karuvi-dark"
                value={headers}
                onChange={handleHeadersChange}
                options={EDITABLE_MONACO_OPTIONS}
              />
            </div>
          </div>

          <div className="border border-border rounded-2xl overflow-hidden bg-bg min-w-0 max-w-full">
            <div className="bg-surface border-b border-border px-4 py-2 text-xs font-bold uppercase tracking-widest text-text-4">
              Request Body
            </div>
            <div className="h-64 min-w-0">
              <Editor
                height="100%"
                path="kv://api/request-body.json"
                language={requestLanguage}
                theme="karuvi-dark"
                value={body}
                onChange={handleBodyChange}
                options={EDITABLE_MONACO_OPTIONS}
              />
            </div>
          </div>
        </div>

        <div className="border border-border rounded-2xl overflow-hidden bg-bg flex flex-col h-full min-h-[400px] min-w-0 max-w-full">
          <div className="bg-surface border-b border-border px-4 py-3 flex items-center justify-between gap-2 min-w-0">
            <span className="text-xs font-bold uppercase tracking-widest text-text-4">
              Response
            </span>
            {response && (
              <div className="flex items-center gap-4 text-xs font-bold tabular-nums">
                <span className={response.status < 400 ? "text-success" : "text-error"}>
                  {response.status} {response.statusText}
                </span>
                <span className="text-text-4">{response.time} ms</span>
              </div>
            )}
          </div>
          <div className="flex-1 relative bg-elevated p-4 min-w-0">
            {error && (
              <div
                role="alert"
                className="absolute inset-4 bg-error/10 border border-error/20 rounded-xl p-4 flex flex-col items-center justify-center text-center text-danger-text"
              >
                <AlertCircle size={32} className="mb-2 opacity-80" aria-hidden="true" />
                <h3 className="font-bold text-lg mb-1">Request Failed</h3>
                <p className="text-sm opacity-90 break-words max-w-full">{error}</p>
              </div>
            )}

            {response && !error && (
              <div className="h-full absolute inset-0 min-w-0">
                <Editor
                  height="100%"
                  path="kv://api/response.json"
                  language={responseLanguage}
                  theme="karuvi-dark"
                  value={responseValue}
                  options={READONLY_MONACO_OPTIONS}
                />
              </div>
            )}

            {!response && !error && !loading && (
              <div className="absolute inset-0 flex items-center justify-center text-text-3 text-sm px-4 text-center">
                Enter URL and click send to see response.
              </div>
            )}
          </div>
        </div>
      </div>

      <section
        aria-label="Export or share request snippet"
        className="border border-border rounded-2xl overflow-hidden bg-bg min-w-0 max-w-full"
      >
        <div className="bg-surface border-b border-border px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="text-xs font-bold uppercase tracking-widest text-text-4 flex items-center gap-1.5">
              <Code2 size={14} aria-hidden="true" />
              Export / Share Snippet
            </span>
            <div
              role="group"
              aria-label="Snippet format"
              className="inline-flex rounded-lg border border-border bg-bg p-0.5 min-w-0"
            >
              <button
                type="button"
                onClick={handleSelectCurlFormat}
                aria-pressed={snippetFormat === "curl"}
                className={`min-h-11 px-3 py-1.5 text-xs font-bold rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer ${
                  snippetFormat === "curl"
                    ? "bg-primary text-white"
                    : "text-text-2 hover:text-text"
                }`}
              >
                cURL
              </button>
              <button
                type="button"
                onClick={handleSelectFetchFormat}
                aria-pressed={snippetFormat === "fetch"}
                className={`min-h-11 px-3 py-1.5 text-xs font-bold rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer ${
                  snippetFormat === "fetch"
                    ? "bg-primary text-white"
                    : "text-text-2 hover:text-text"
                }`}
              >
                fetch()
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <label className="min-h-11 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-bg text-xs font-bold text-text-2 cursor-pointer focus-within:ring-2 focus-within:ring-border-focus">
              <input
                type="checkbox"
                checked={redactSecrets}
                onChange={handleToggleRedact}
                className="h-4 w-4 accent-primary focus-visible:outline-none"
              />
              <span>Redact Secrets</span>
            </label>
            <CopyButton
              text={exportedSnippet}
              label={snippetFormat === "curl" ? "Copy cURL" : "Copy fetch()"}
              disabled={!exportedSnippet}
              className="focus-visible:ring-border-focus"
            />
          </div>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3 min-w-0 max-w-full">
          {parsedHeadersState.error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning-text min-w-0"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words min-w-0">{parsedHeadersState.error}</span>
            </div>
          )}

          {redactSecrets ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center gap-2 text-xs min-w-0"
            >
              {hasRedactions ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 font-bold text-success">
                    <ShieldCheck size={13} aria-hidden="true" />
                    Secrets redacted
                  </span>
                  {redactionReport.redactedHeaders.map((headerName) => (
                    <span
                      key={`header-${headerName}`}
                      className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-text-2 break-all"
                    >
                      header: {headerName}
                    </span>
                  ))}
                  {redactionReport.redactedQueryParams.map((paramName) => (
                    <span
                      key={`query-${paramName}`}
                      className="inline-flex items-center rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-text-2 break-all"
                    >
                      query: {paramName}
                    </span>
                  ))}
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-text-3">
                  <ShieldCheck size={13} aria-hidden="true" />
                  Redaction on — no sensitive headers or query params detected
                </span>
              )}
            </div>
          ) : (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning-text min-w-0"
            >
              <ShieldAlert size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 min-w-0">
                <p className="font-bold">
                  Secret redaction is OFF — credentials, tokens, and API keys will appear verbatim
                  in this snippet.
                </p>
                {hasRedactions && (
                  <p className="break-words">
                    Exposed:{" "}
                    {[
                      ...redactionReport.redactedHeaders.map((h) => `header ${h}`),
                      ...redactionReport.redactedQueryParams.map((q) => `query ${q}`),
                    ].join(", ")}
                  </p>
                )}
              </div>
            </div>
          )}

          {exportedSnippet ? (
            <pre className="p-3.5 sm:p-4 rounded-xl border border-border bg-elevated text-xs font-mono text-text-2 overflow-x-auto max-w-full min-w-0 leading-relaxed whitespace-pre">
              <code>{exportedSnippet}</code>
            </pre>
          ) : (
            <div className="p-4 rounded-xl border border-border bg-elevated text-xs text-text-3 text-center">
              Enter a request URL above to generate a shareable snippet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
