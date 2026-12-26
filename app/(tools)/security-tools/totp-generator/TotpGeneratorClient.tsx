"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  ShieldAlert,
  Copy,
  Check,
  Eye,
  EyeOff,
  Trash2,
  RefreshCw,
  KeyRound,
  Plus,
  Link2,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  decodeBase32,
  generateHotp,
  generateTotp,
  parseOtpAuthUri,
  type TotpAlgorithm,
} from "@/src/lib/totp";
import { copyToClipboard } from "@/src/lib/clipboard";

type OtpMode = "totp" | "hotp";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RFC_DEMO_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

function generateRandomBase32Secret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]!;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31]!;
  }
  return out;
}

function formatCode(code: string): string {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
  return code;
}

export default function TotpGeneratorClient() {
  const [mode, setMode] = useState<OtpMode>("totp");
  const [secret, setSecret] = useState<string>("");
  const [showSecret, setShowSecret] = useState<boolean>(false);
  const [algorithm, setAlgorithm] = useState<TotpAlgorithm>("SHA-1");
  const [digits, setDigits] = useState<6 | 7 | 8>(6);
  const [period, setPeriod] = useState<number>(30);
  const [hotpCounter, setHotpCounter] = useState<number>(0);
  const [issuer, setIssuer] = useState<string>("");
  const [label, setLabel] = useState<string>("");
  const [uriInput, setUriInput] = useState<string>("");

  const [code, setCode] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(30);
  const [timeCounter, setTimeCounter] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const reqSeqRef = useRef<number>(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Tick every second only when in TOTP mode with a non-empty secret.
  useEffect(() => {
    if (mode !== "totp" || !secret.trim()) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [mode, secret]);

  // Compute OTP via Web Crypto with AbortController cancellation against stale writes.
  useEffect(() => {
    const trimmed = secret.trim();
    if (!trimmed) {
      setCode(null);
      setTimeCounter(null);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const seq = ++reqSeqRef.current;

    const run = async () => {
      try {
        if (mode === "totp") {
          const res = await generateTotp({
            secretBase32: trimmed,
            algorithm,
            digits,
            period,
            timestampMs: nowMs,
          });
          if (controller.signal.aborted || seq !== reqSeqRef.current) return;
          setCode(res.code);
          setRemainingSeconds(res.remainingSeconds);
          setTimeCounter(res.counter);
          setError(null);
        } else {
          const keyBytes = decodeBase32(trimmed);
          const hotpCode = await generateHotp(keyBytes, hotpCounter, {
            algorithm,
            digits,
          });
          if (controller.signal.aborted || seq !== reqSeqRef.current) return;
          setCode(hotpCode);
          setTimeCounter(hotpCounter);
          setError(null);
        }
      } catch (err) {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        setCode(null);
        setTimeCounter(null);
        setError(err instanceof Error ? err.message : "Failed to compute OTP code.");
      }
    };

    void run();

    return () => {
      controller.abort();
    };
  }, [mode, secret, algorithm, digits, period, hotpCounter, nowMs]);

  const handleParseUri = useCallback(() => {
    const trimmed = uriInput.trim();
    if (!trimmed) {
      setError("Paste an otpauth:// URI to import parameters.");
      return;
    }
    try {
      const parsed = parseOtpAuthUri(trimmed);
      setMode(parsed.type);
      setSecret(parsed.secret);
      setAlgorithm(parsed.algorithm);
      setDigits(parsed.digits);
      setPeriod(parsed.period);
      setIssuer(parsed.issuer ?? "");
      setLabel(parsed.label);
      if (parsed.type === "hotp" && parsed.counter !== undefined) {
        setHotpCounter(Math.max(0, parsed.counter));
      }
      setNowMs(Date.now());
      setUriInput("");
      setError(null);
      setStatusMessage(`Imported ${parsed.type.toUpperCase()} parameters from URI into memory.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse otpauth:// URI.");
    }
  }, [uriInput]);

  const handleLoadDemo = useCallback(() => {
    setMode("totp");
    setSecret(RFC_DEMO_SECRET);
    setAlgorithm("SHA-1");
    setDigits(8);
    setPeriod(30);
    setIssuer("RFC 6238 Test Vector");
    setLabel("demo@example.com");
    setNowMs(Date.now());
    setError(null);
    setStatusMessage("Loaded public RFC 6238 test secret (not a real credential).");
  }, []);

  const handleGenerateRandom = useCallback(() => {
    setSecret(generateRandomBase32Secret(20));
    setShowSecret(true);
    setIssuer("");
    setLabel("Ephemeral Test Key");
    setNowMs(Date.now());
    setError(null);
    setStatusMessage("Generated a 160-bit random Base32 test secret in component state.");
  }, []);

  const handleClear = useCallback(() => {
    reqSeqRef.current += 1;
    setSecret("");
    setUriInput("");
    setIssuer("");
    setLabel("");
    setCode(null);
    setTimeCounter(null);
    setError(null);
    setCopied(false);
    setShowSecret(false);
    setHotpCounter(0);
    setStatusMessage(
      "Cleared secret references from component state. JavaScript garbage-collection timing is not guaranteed."
    );
  }, []);

  const handleCopyCode = useCallback(async () => {
    if (!code) return;
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      setStatusMessage("Copied current OTP code to clipboard.");
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Clipboard access was blocked. Select and copy the code manually.");
    }
  }, [code]);

  const handlePeriodChange = useCallback((raw: string) => {
    const num = Number(raw);
    if (Number.isFinite(num)) {
      setPeriod(Math.round(Math.min(300, Math.max(5, num))));
    }
  }, []);

  const handleCounterChange = useCallback((raw: string) => {
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0) {
      setHotpCounter(Math.floor(num));
    }
  }, []);

  const handleIncrementCounter = useCallback(() => {
    setHotpCounter((c) => c + 1);
  }, []);

  const progressPct = Math.max(0, Math.min(100, (remainingSeconds / period) * 100));

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Honest ephemeral security banner */}
      <Card
        padding="md"
        className="border-warning/40 bg-warning/5 p-3.5 sm:p-5 flex items-start gap-3 min-w-0 max-w-full"
      >
        <ShieldAlert className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm text-text-2 space-y-1 min-w-0">
          <p className="font-semibold text-text">Ephemeral, in-memory only — no persistence</p>
          <p className="leading-relaxed">
            Secrets entered here stay strictly in React component state and are never written to{" "}
            <code className="text-xs px-1 py-0.5 rounded bg-surface-elevated border border-border">
              localStorage
            </code>
            , IndexedDB, cookies, or any server. Avoid pasting real production MFA recovery seeds on
            shared or untrusted devices; use a dedicated authenticator app for permanent accounts.
          </p>
        </div>
      </Card>

      {/* Mode Switch + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full">
        <div
          role="tablist"
          aria-label="OTP standard"
          className="inline-flex rounded-xl border border-border bg-surface p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            id="tab-totp"
            aria-selected={mode === "totp"}
            aria-controls="otp-panel"
            onClick={() => setMode("totp")}
            className={`min-h-11 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              mode === "totp"
                ? "bg-primary text-white"
                : "text-text-2 hov:text-text hov:bg-surface-elevated"
            }`}
          >
            TOTP (RFC 6238)
          </button>
          <button
            type="button"
            role="tab"
            id="tab-hotp"
            aria-selected={mode === "hotp"}
            aria-controls="otp-panel"
            onClick={() => setMode("hotp")}
            className={`min-h-11 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
              mode === "hotp"
                ? "bg-primary text-white"
                : "text-text-2 hov:text-text hov:bg-surface-elevated"
            }`}
          >
            HOTP (RFC 4226)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleLoadDemo} className="min-h-11">
            <KeyRound className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Load RFC Test Vector
          </Button>
          <Button variant="secondary" size="sm" onClick={handleGenerateRandom} className="min-h-11">
            <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Random Secret
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleClear}
            disabled={!secret && !uriInput}
            className="min-h-11"
          >
            <Trash2 className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Clear State
          </Button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div
        id="otp-panel"
        role="tabpanel"
        aria-labelledby={mode === "totp" ? "tab-totp" : "tab-hotp"}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 min-w-0 max-w-full"
      >
        {/* Left: Configuration & Secret */}
        <Card padding="md" className="lg:col-span-7 p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full">
          <div className="space-y-2 min-w-0">
            <label htmlFor="totp-secret" className="block text-sm font-medium text-text">
              Base32 Secret Key
            </label>
            <div className="flex items-stretch gap-2 min-w-0">
              <input
                id="totp-secret"
                type={showSecret ? "text" : "password"}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="e.g. GEZDGNBVGY3TQOJQ..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="flex-1 min-w-0 min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? "Hide Base32 secret" : "Show Base32 secret"}
                aria-pressed={showSecret}
                className="min-h-11 min-w-11 px-3 inline-flex items-center justify-center rounded-xl border border-border bg-surface-elevated text-text-2 hov:text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {showSecret ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="text-xs text-text-muted">
              Spaces, hyphens, and trailing <code>=</code> padding are stripped automatically before
              Base32 decoding.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 min-w-0 max-w-full">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="totp-alg" className="block text-sm font-medium text-text">
                Hash Algorithm
              </label>
              <select
                id="totp-alg"
                value={algorithm}
                onChange={(e) => setAlgorithm(e.target.value as TotpAlgorithm)}
                className="w-full min-h-11 rounded-xl border border-border bg-bg px-3 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <option value="SHA-1">SHA-1 (standard)</option>
                <option value="SHA-256">SHA-256</option>
                <option value="SHA-512">SHA-512</option>
              </select>
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="totp-digits" className="block text-sm font-medium text-text">
                Digits
              </label>
              <select
                id="totp-digits"
                value={digits}
                onChange={(e) => setDigits(Number(e.target.value) as 6 | 7 | 8)}
                className="w-full min-h-11 rounded-xl border border-border bg-bg px-3 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <option value={6}>6 digits</option>
                <option value={7}>7 digits</option>
                <option value={8}>8 digits</option>
              </select>
            </div>

            {mode === "totp" ? (
              <div className="space-y-1.5 min-w-0">
                <label htmlFor="totp-period" className="block text-sm font-medium text-text">
                  Period (seconds)
                </label>
                <input
                  id="totp-period"
                  type="number"
                  min={5}
                  max={300}
                  step={1}
                  value={period}
                  onChange={(e) => handlePeriodChange(e.target.value)}
                  className="w-full min-h-11 rounded-xl border border-border bg-bg px-3 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
              </div>
            ) : (
              <div className="space-y-1.5 min-w-0">
                <label htmlFor="hotp-counter" className="block text-sm font-medium text-text">
                  Counter
                </label>
                <div className="flex items-stretch gap-1.5 min-w-0">
                  <input
                    id="hotp-counter"
                    type="number"
                    min={0}
                    step={1}
                    value={hotpCounter}
                    onChange={(e) => handleCounterChange(e.target.value)}
                    className="flex-1 min-w-0 min-h-11 rounded-xl border border-border bg-bg px-3 text-sm font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  />
                  <button
                    type="button"
                    onClick={handleIncrementCounter}
                    aria-label="Increment HOTP counter"
                    className="min-h-11 min-w-11 px-2.5 inline-flex items-center justify-center rounded-xl border border-border bg-surface-elevated text-text-2 hov:text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Import otpauth:// URI */}
          <div className="pt-4 border-t border-border space-y-2 min-w-0">
            <label htmlFor="otpauth-uri" className="flex items-center gap-1.5 text-sm font-medium text-text">
              <Link2 className="w-4 h-4 text-text-muted" aria-hidden="true" />
              Import <code className="text-xs">otpauth://</code> URI
            </label>
            <div className="flex flex-col sm:flex-row gap-2 min-w-0">
              <input
                id="otpauth-uri"
                type="text"
                value={uriInput}
                onChange={(e) => setUriInput(e.target.value)}
                placeholder="otpauth://totp/Issuer:user?secret=...&algorithm=SHA1&digits=6&period=30"
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-0 min-h-11 rounded-xl border border-border bg-bg px-3.5 text-xs sm:text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              <Button variant="secondary" onClick={handleParseUri} className="min-h-11 shrink-0">
                Parse URI
              </Button>
            </div>
          </div>
        </Card>

        {/* Right: Live Code Display */}
        <Card
          padding="md"
          className="lg:col-span-5 p-3.5 sm:p-6 flex flex-col justify-between gap-5 min-w-0 max-w-full"
        >
          <div className="space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                {mode === "totp" ? "Active TOTP Code" : "HOTP Code"}
              </span>
              <Badge variant="neutral" size="sm">
                {algorithm} · {digits}-digit
              </Badge>
            </div>

            {(issuer || label) && (
              <p className="text-sm text-text-2 truncate">
                {issuer && <strong className="text-text">{issuer}</strong>}
                {issuer && label ? " — " : ""}
                {label}
              </p>
            )}

            <div className="rounded-xl border border-border bg-surface-elevated p-4 sm:p-6 text-center space-y-3 min-w-0">
              {code ? (
                <>
                  <div
                    aria-live="polite"
                    aria-atomic="true"
                    className="text-3xl sm:text-4xl font-mono font-semibold tracking-widest text-text tabular-nums select-all break-all"
                  >
                    {formatCode(code)}
                  </div>
                  {mode === "totp" && (
                    <div className="space-y-1.5">
                      <div
                        role="progressbar"
                        aria-label="Time remaining until next TOTP code"
                        aria-valuemin={0}
                        aria-valuemax={period}
                        aria-valuenow={remainingSeconds}
                        className="h-2 w-full rounded-full bg-border overflow-hidden"
                      >
                        <div
                          className="h-full bg-primary origin-left transition-transform duration-1000 ease-linear"
                          style={{ transform: `scaleX(${progressPct / 100})` }}
                        />
                      </div>
                      <p className="text-xs text-text-muted tabular-nums">
                        Refreshes in {remainingSeconds}s · Step counter {timeCounter ?? "—"}
                      </p>
                    </div>
                  )}
                  {mode === "hotp" && (
                    <p className="text-xs text-text-muted tabular-nums">
                      Counter value: {timeCounter ?? hotpCounter}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-text-muted py-4">
                  Enter a Base32 secret, paste an <code>otpauth://</code> URI, or click{" "}
                  <strong>Load RFC Test Vector</strong> to compute a code.
                </p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger"
              >
                {error}
              </div>
            )}

            {statusMessage && !error && (
              <p role="status" aria-live="polite" className="text-xs text-text-muted">
                {statusMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={handleCopyCode}
              disabled={!code}
              className="flex-1 min-h-11"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Copy Code
                </>
              )}
            </Button>
            {mode === "hotp" && (
              <Button variant="secondary" onClick={handleIncrementCounter} className="min-h-11">
                Next Counter
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
