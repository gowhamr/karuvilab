"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Copy,
  Check,
  Eye,
  EyeOff,
  Trash2,
  KeyRound,
  Download,
  RotateCcw,
  Clock,
  RefreshCw,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  signJwt,
  generateJwtTestKeyPair,
  type JwtSignAlgorithm,
  type SignJwtResult,
} from "@/src/lib/security/jwt-signer";
import { base64UrlEncode } from "@/src/lib/security/tokens";
import { copyToClipboard } from "@/src/lib/clipboard";
import { blobManager } from "@/src/lib/blob-manager";

type AsymmetricJwtAlgorithm = Exclude<JwtSignAlgorithm, "HS256" | "HS384" | "HS512">;

interface AlgMetadata {
  label: string;
  family: "HMAC" | "RSA PKCS#1 v1.5" | "RSA-PSS" | "ECDSA";
  detail: string;
  isHmac: boolean;
}

const ALG_META: Record<JwtSignAlgorithm, AlgMetadata> = {
  HS256: { label: "HS256", family: "HMAC", detail: "HMAC + SHA-256 (shared secret)", isHmac: true },
  HS384: { label: "HS384", family: "HMAC", detail: "HMAC + SHA-384 (shared secret)", isHmac: true },
  HS512: { label: "HS512", family: "HMAC", detail: "HMAC + SHA-512 (shared secret)", isHmac: true },
  RS256: { label: "RS256", family: "RSA PKCS#1 v1.5", detail: "RSASSA-PKCS1-v1_5 + SHA-256", isHmac: false },
  RS384: { label: "RS384", family: "RSA PKCS#1 v1.5", detail: "RSASSA-PKCS1-v1_5 + SHA-384", isHmac: false },
  RS512: { label: "RS512", family: "RSA PKCS#1 v1.5", detail: "RSASSA-PKCS1-v1_5 + SHA-512", isHmac: false },
  PS256: { label: "PS256", family: "RSA-PSS", detail: "RSA-PSS + SHA-256 (saltLength: 32)", isHmac: false },
  PS384: { label: "PS384", family: "RSA-PSS", detail: "RSA-PSS + SHA-384 (saltLength: 48)", isHmac: false },
  PS512: { label: "PS512", family: "RSA-PSS", detail: "RSA-PSS + SHA-512 (saltLength: 64)", isHmac: false },
  ES256: { label: "ES256", family: "ECDSA", detail: "ECDSA P-256 + SHA-256 (raw r‖s)", isHmac: false },
  ES384: { label: "ES384", family: "ECDSA", detail: "ECDSA P-384 + SHA-384 (raw r‖s)", isHmac: false },
  ES512: { label: "ES512", family: "ECDSA", detail: "ECDSA P-521 + SHA-512 (raw r‖s)", isHmac: false },
};

const ALG_GROUPS: { label: string; algs: JwtSignAlgorithm[] }[] = [
  { label: "Symmetric — HMAC (Shared Secret)", algs: ["HS256", "HS384", "HS512"] },
  { label: "Asymmetric — RSA PKCS#1 v1.5 (PKCS#8)", algs: ["RS256", "RS384", "RS512"] },
  { label: "Asymmetric — RSA-PSS (PKCS#8)", algs: ["PS256", "PS384", "PS512"] },
  { label: "Asymmetric — ECDSA (PKCS#8)", algs: ["ES256", "ES384", "ES512"] },
];

function isAsymmetricAlgorithm(alg: JwtSignAlgorithm): alg is AsymmetricJwtAlgorithm {
  return !ALG_META[alg].isHmac;
}

function createSamplePayload(): string {
  const nowSec = Math.floor(Date.now() / 1000);
  return JSON.stringify(
    {
      sub: "user_12345",
      name: "Ada Lovelace",
      iss: "https://example.invalid",
      aud: "karuvilab-local-demo",
      iat: nowSec,
      exp: nowSec + 3600,
    },
    null,
    2
  );
}

function generateRandomHmacSecret(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

function parseClaimsObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Payload claims JSON cannot be empty.");
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("JWT payload claims must be a JSON object (e.g. { \"sub\": \"user_123\" }).");
  }
  return parsed as Record<string, unknown>;
}

function formatJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function isAbortError(err: unknown): boolean {
  if (typeof DOMException !== "undefined" && err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  return err instanceof Error && err.name === "AbortError";
}

export default function JwtSignerClient() {
  const [alg, setAlg] = useState<JwtSignAlgorithm>("HS256");
  const [secret, setSecret] = useState<string>("");
  const [showSecret, setShowSecret] = useState<boolean>(false);
  const [privateKeyPem, setPrivateKeyPem] = useState<string>("");
  const [publicKeyPem, setPublicKeyPem] = useState<string>("");
  const [publicKeyAlg, setPublicKeyAlg] = useState<AsymmetricJwtAlgorithm | null>(null);
  const [kid, setKid] = useState<string>("");
  const [payloadText, setPayloadText] = useState<string>(() => createSamplePayload());

  const [result, setResult] = useState<SignJwtResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isSigning, setIsSigning] = useState<boolean>(false);
  const [isGeneratingKeyPair, setIsGeneratingKeyPair] = useState<boolean>(false);
  const [copiedToken, setCopiedToken] = useState<boolean>(false);
  const [copiedPublicKey, setCopiedPublicKey] = useState<boolean>(false);

  const reqSeqRef = useRef<number>(0);
  const keyGenSeqRef = useRef<number>(0);
  const isMountedRef = useRef<boolean>(true);
  const tokenCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pubKeyCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      keyGenSeqRef.current += 1;
      if (tokenCopyTimerRef.current !== null) clearTimeout(tokenCopyTimerRef.current);
      if (pubKeyCopyTimerRef.current !== null) clearTimeout(pubKeyCopyTimerRef.current);
    };
  }, []);

  const algMeta = ALG_META[alg];
  const isHmac = algMeta.isHmac;

  // Live async signing via Web Crypto with AbortController cancellation (KL-05)
  useEffect(() => {
    const hasKey = isHmac ? secret.length > 0 : privateKeyPem.trim().length > 0;
    let parsedPayload: Record<string, unknown>;

    if (!payloadText.trim()) {
      setResult(null);
      setIsSigning(false);
      setError(hasKey ? "Payload claims JSON cannot be empty." : null);
      return;
    }

    try {
      parsedPayload = parseClaimsObject(payloadText);
    } catch (err) {
      setResult(null);
      setIsSigning(false);
      setError(err instanceof Error ? err.message : "Invalid JSON payload claims.");
      return;
    }

    if (!hasKey) {
      setResult(null);
      setIsSigning(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const seq = ++reqSeqRef.current;
    const trimmedKid = kid.trim();

    setIsSigning(true);
    setError(null);

    const run = async () => {
      try {
        const signed = await signJwt({
          alg,
          payload: parsedPayload,
          headerExtra: trimmedKid ? { kid: trimmedKid } : undefined,
          secret: isHmac ? secret : undefined,
          privateKeyPem: isHmac ? undefined : privateKeyPem,
          signal: controller.signal,
        });
        if (controller.signal.aborted || seq !== reqSeqRef.current || !isMountedRef.current) return;
        setResult(signed);
        setIsSigning(false);
        setError(null);
      } catch (err) {
        if (
          controller.signal.aborted ||
          seq !== reqSeqRef.current ||
          !isMountedRef.current ||
          isAbortError(err)
        ) {
          return;
        }
        setResult(null);
        setIsSigning(false);
        setError(err instanceof Error ? err.message : "Failed to sign JWT.");
      }
    };

    void run();

    return () => {
      controller.abort();
    };
  }, [alg, isHmac, secret, privateKeyPem, kid, payloadText]);

  const handleGenerateKeyPair = useCallback(async () => {
    if (!isAsymmetricAlgorithm(alg)) return;
    const seq = ++keyGenSeqRef.current;
    setIsGeneratingKeyPair(true);
    setError(null);
    setStatusMessage(`Generating ephemeral ${alg} test keypair in browser memory...`);

    try {
      const pair = await generateJwtTestKeyPair(alg);
      if (seq !== keyGenSeqRef.current || !isMountedRef.current) return;
      setPrivateKeyPem(pair.privateKeyPem);
      setPublicKeyPem(pair.publicKeyPem);
      setPublicKeyAlg(pair.alg);
      setCopiedPublicKey(false);
      setIsGeneratingKeyPair(false);
      setStatusMessage(
        `Generated ephemeral ${pair.alg} PKCS#8 private key and SPKI public key in component state.`
      );
    } catch (err) {
      if (seq !== keyGenSeqRef.current || !isMountedRef.current) return;
      setIsGeneratingKeyPair(false);
      setError(err instanceof Error ? err.message : "Failed to generate test keypair.");
    }
  }, [alg]);

  const handleGenerateRandomSecret = useCallback(() => {
    const nextSecret = generateRandomHmacSecret(32);
    setSecret(nextSecret);
    setShowSecret(true);
    setError(null);
    setStatusMessage("Generated a 256-bit random Base64URL HMAC test secret in component state.");
  }, []);

  const handlePrivateKeyChange = useCallback((value: string) => {
    setPrivateKeyPem(value);
    // Clear any generated public key so a mismatched key is never displayed
    setPublicKeyPem("");
    setPublicKeyAlg(null);
    setCopiedPublicKey(false);
  }, []);

  const handleResetSample = useCallback(() => {
    setPayloadText(createSamplePayload());
    setError(null);
    setStatusMessage("Reset payload to sample RFC 7519 claims with fresh iat/exp (+1h).");
  }, []);

  const handleSetTimestamps = useCallback(() => {
    try {
      const current = payloadText.trim() ? parseClaimsObject(payloadText) : {};
      const nowSec = Math.floor(Date.now() / 1000);
      const updated: Record<string, unknown> = {
        ...current,
        iat: nowSec,
        exp: nowSec + 3600,
      };
      setPayloadText(JSON.stringify(updated, null, 2));
      setError(null);
      setStatusMessage("Updated iat to now and exp to +1 hour (3600s).");
    } catch (err) {
      setError(
        err instanceof Error
          ? `Cannot update timestamps: ${err.message}`
          : "Cannot update timestamps because payload JSON is invalid."
      );
    }
  }, [payloadText]);

  const handleCopyToken = useCallback(async () => {
    if (!result?.token) return;
    const ok = await copyToClipboard(result.token);
    if (ok) {
      setCopiedToken(true);
      setStatusMessage("Copied signed JWT to clipboard.");
      if (tokenCopyTimerRef.current !== null) clearTimeout(tokenCopyTimerRef.current);
      tokenCopyTimerRef.current = setTimeout(() => setCopiedToken(false), 2000);
    } else {
      setError("Clipboard access was blocked. Select and copy the JWT manually.");
    }
  }, [result]);

  const handleCopyPublicKey = useCallback(async () => {
    if (!publicKeyPem) return;
    const ok = await copyToClipboard(publicKeyPem);
    if (ok) {
      setCopiedPublicKey(true);
      setStatusMessage("Copied SPKI public key PEM to clipboard.");
      if (pubKeyCopyTimerRef.current !== null) clearTimeout(pubKeyCopyTimerRef.current);
      pubKeyCopyTimerRef.current = setTimeout(() => setCopiedPublicKey(false), 2000);
    } else {
      setError("Clipboard access was blocked. Select and copy the SPKI public key manually.");
    }
  }, [publicKeyPem]);

  const handleDownloadPublicKey = useCallback(() => {
    if (!publicKeyPem) return;
    const suffix = (publicKeyAlg ?? alg).toLowerCase();
    const blob = new Blob([publicKeyPem], { type: "application/x-pem-file" });
    blobManager.download(blob, `jwt-test-${suffix}-public.pem`);
    setStatusMessage(`Downloaded jwt-test-${suffix}-public.pem via Blob URL manager.`);
  }, [publicKeyPem, publicKeyAlg, alg]);

  const handleClear = useCallback(() => {
    reqSeqRef.current += 1;
    keyGenSeqRef.current += 1;
    setSecret("");
    setShowSecret(false);
    setPrivateKeyPem("");
    setPublicKeyPem("");
    setPublicKeyAlg(null);
    setKid("");
    setPayloadText("");
    setResult(null);
    setError(null);
    setIsSigning(false);
    setIsGeneratingKeyPair(false);
    setCopiedToken(false);
    setCopiedPublicKey(false);
    setStatusMessage(
      "Cleared secret, key, claims, and token references from component state. JavaScript garbage-collection timing is not guaranteed."
    );
  }, []);

  const hasAnyState = Boolean(
    secret || privateKeyPem || publicKeyPem || kid || payloadText || result
  );
  const tokenParts = result ? result.token.split(".") : [];

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Prominent ephemeral security warning banner */}
      <Card
        padding="none"
        className="border-warning/30 bg-warning/10 p-3.5 sm:p-5 flex items-start gap-3 min-w-0 max-w-full"
      >
        <ShieldAlert className="w-5 h-5 text-warning-text shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm text-text-2 space-y-1 min-w-0">
          <p className="font-semibold text-text">
            Ephemeral memory only — never paste production signing keys on shared devices
          </p>
          <p className="leading-relaxed">
            Signing executes entirely in your browser via the native Web Crypto API with zero
            network calls. Secrets, private keys, claims, and generated tokens live strictly in
            React component state and are never written to{" "}
            <code className="text-xs px-1 py-0.5 rounded bg-surface-elevated border border-border">
              localStorage
            </code>
            ,{" "}
            <code className="text-xs px-1 py-0.5 rounded bg-surface-elevated border border-border">
              sessionStorage
            </code>
            , IndexedDB, or cookies.{" "}
            <code className="text-xs px-1 py-0.5 rounded bg-surface-elevated border border-border">
              alg: &quot;none&quot;
            </code>{" "}
            is permanently disabled.
          </p>
        </div>
      </Card>

      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Badge variant="primary" size="sm">
            {algMeta.label}
          </Badge>
          <span className="text-xs sm:text-sm text-text-2">{algMeta.detail}</span>
        </div>

        <div className="flex flex-col sm:items-end gap-1 min-w-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleClear}
            disabled={!hasAnyState && !isGeneratingKeyPair}
            className="min-h-11"
          >
            <Trash2 className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Clear State
          </Button>
          <p className="text-xs text-text-3">
            Drops component state references immediately; JavaScript GC timing is not guaranteed.
          </p>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 min-w-0 max-w-full">
        {/* Left: Algorithm, Key Material, Header & Claims */}
        <Card padding="none" className="lg:col-span-6 p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full">
          {/* Algorithm + Optional kid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 min-w-0 max-w-full">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="jwt-alg" className="block text-sm font-medium text-text">
                Signing Algorithm
              </label>
              <select
                id="jwt-alg"
                value={alg}
                onChange={(e) => setAlg(e.target.value as JwtSignAlgorithm)}
                className="w-full min-w-0 min-h-11 rounded-input border border-border bg-bg px-3 text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                {ALG_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.algs.map((a) => (
                      <option key={a} value={a}>
                        {a} — {ALG_META[a].family}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="jwt-kid" className="block text-sm font-medium text-text">
                Key ID (<code className="text-xs">kid</code>) — optional
              </label>
              <input
                id="jwt-kid"
                type="text"
                value={kid}
                onChange={(e) => setKid(e.target.value)}
                placeholder="e.g. demo-key-2026-12"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full min-w-0 min-h-11 rounded-input border border-border bg-bg px-3.5 text-sm font-mono text-text placeholder:text-text-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>
          </div>

          {/* Key Material: HMAC Secret OR PKCS#8 Private Key PEM */}
          {isHmac ? (
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <label htmlFor="jwt-hmac-secret" className="text-sm font-medium text-text">
                  HMAC Shared Secret
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleGenerateRandomSecret}
                  className="min-h-11"
                >
                  <RefreshCw className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Random Secret
                </Button>
              </div>
              <div className="flex items-stretch gap-2 min-w-0">
                <input
                  id="jwt-hmac-secret"
                  type={showSecret ? "text" : "password"}
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder="Enter shared secret or generate a test secret..."
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="flex-1 min-w-0 min-h-11 rounded-input border border-border bg-bg px-3.5 text-sm font-mono text-text placeholder:text-text-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  aria-label={showSecret ? "Hide HMAC secret" : "Show HMAC secret"}
                  aria-pressed={showSecret}
                  className="min-h-11 min-w-11 px-3 inline-flex items-center justify-center rounded-input border border-border bg-surface-elevated text-text-2 hov:text-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  {showSecret ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="text-xs text-text-3">
                For production {alg}, use at least as many bytes of CSPRNG entropy as the hash
                digest ({alg === "HS256" ? "32" : alg === "HS384" ? "48" : "64"} bytes).
              </p>
            </div>
          ) : (
            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <label htmlFor="jwt-private-key" className="text-sm font-medium text-text">
                  PKCS#8 Private Key (PEM)
                </label>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleGenerateKeyPair()}
                  loading={isGeneratingKeyPair}
                  className="min-h-11"
                >
                  <KeyRound className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Generate Test Keypair
                </Button>
              </div>
              <textarea
                id="jwt-private-key"
                value={privateKeyPem}
                onChange={(e) => handlePrivateKeyChange(e.target.value)}
                rows={6}
                placeholder={"-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full min-w-0 min-h-32 rounded-input border border-border bg-bg p-3 text-xs font-mono text-text placeholder:text-text-3 resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              <p className="text-xs text-text-3">
                Requires an unencrypted PKCS#8 private key (<code>BEGIN PRIVATE KEY</code>). PKCS#1
                (<code>BEGIN RSA PRIVATE KEY</code>) and SEC1 (<code>BEGIN EC PRIVATE KEY</code>)
                are rejected.
              </p>

              {/* Matching SPKI Public Key Panel (shown after test keypair generation) */}
              {publicKeyPem && (
                <div className="rounded-input border border-border bg-surface-elevated p-3.5 space-y-2.5 min-w-0 max-w-full">
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <span className="text-xs font-semibold text-text">
                      Matching SPKI Public Key ({publicKeyAlg ?? alg})
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleCopyPublicKey()}
                        className="min-h-11"
                      >
                        {copiedPublicKey ? (
                          <>
                            <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                            Copy Key
                          </>
                        )}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleDownloadPublicKey}
                        className="min-h-11"
                      >
                        <Download className="w-4 h-4 mr-1.5" aria-hidden="true" />
                        Download .pem
                      </Button>
                    </div>
                  </div>
                  {publicKeyAlg && publicKeyAlg !== alg && (
                    <p className="text-xs text-warning-text">
                      This keypair was generated for {publicKeyAlg}. Generate a fresh test keypair
                      if you want a key matching {alg}&apos;s parameters.
                    </p>
                  )}
                  <pre className="w-full max-w-full min-w-0 overflow-x-auto rounded-md border border-border bg-bg p-2.5 text-xs font-mono text-text-2 select-all">
                    <code>{publicKeyPem}</code>
                  </pre>
                  <p className="text-xs text-text-3">
                    Paste this SPKI public key and the signed JWT into the{" "}
                    <Link
                      href="/security-tools/jwt-decoder/"
                      className="text-accent-text underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-xs"
                    >
                      JWT Decoder
                    </Link>{" "}
                    to verify the signature locally.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Editable JSON Claims Payload */}
          <div className="pt-4 border-t border-border space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <label htmlFor="jwt-payload" className="text-sm font-medium text-text">
                Payload Claims (JSON Object)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSetTimestamps}
                  className="min-h-11"
                >
                  <Clock className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Set iat/exp (+1h)
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleResetSample}
                  className="min-h-11"
                >
                  <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Reset Sample
                </Button>
              </div>
            </div>
            <textarea
              id="jwt-payload"
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              rows={9}
              placeholder={'{\n  "sub": "user_123",\n  "role": "tester"\n}'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="w-full min-w-0 min-h-40 rounded-input border border-border bg-bg p-3 text-xs sm:text-sm font-mono text-text placeholder:text-text-3 resize-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            <p className="text-xs text-text-3">
              JWT payloads are Base64URL-encoded, not encrypted — never place passwords, tokens, or
              sensitive PII inside claims.
            </p>
          </div>
        </Card>

        {/* Right: Signed JWT Output & Decoded Preview */}
        <Card
          padding="none"
          className="lg:col-span-6 p-3.5 sm:p-6 flex flex-col gap-5 min-w-0 max-w-full"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-3">
              Signed JWT (Compact JWS)
            </span>
            <div className="flex items-center gap-2">
              {isSigning && (
                <Badge variant="neutral" size="sm">
                  Signing…
                </Badge>
              )}
              {result && !isSigning && (
                <Badge variant="success" size="sm">
                  Signed · {result.alg}
                </Badge>
              )}
            </div>
          </div>

          {/* Token Output Area */}
          <div className="rounded-input border border-border bg-surface-elevated p-3.5 sm:p-4 space-y-3 min-w-0 max-w-full">
            {result && tokenParts.length === 3 ? (
              <>
                <div
                  aria-live="polite"
                  aria-atomic="true"
                  className="text-xs sm:text-sm font-mono leading-relaxed break-all select-all min-w-0 max-w-full"
                >
                  <span className="text-accent-text">{tokenParts[0]}</span>
                  <span className="text-text-3">.</span>
                  <span className="text-success">{tokenParts[1]}</span>
                  <span className="text-text-3">.</span>
                  <span className="text-warning-text">{tokenParts[2]}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-3 pt-2 border-t border-border">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-accent-text" aria-hidden="true" />
                    Header
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                    Payload
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-warning-text" aria-hidden="true" />
                    Signature
                  </span>
                  <span className="tabular-nums">{result.token.length} chars</span>
                </div>
              </>
            ) : (
              <p className="text-sm text-text-3 py-6 text-center">
                {isHmac
                  ? "Enter an HMAC secret (or click Random Secret) to sign a live JWT."
                  : "Paste a PKCS#8 private key PEM (or click Generate Test Keypair) to sign a live JWT."}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-input border border-danger/30 bg-danger/10 p-3 text-sm text-danger-text min-w-0 break-words"
            >
              {error}
            </div>
          )}

          {statusMessage && !error && (
            <p role="status" aria-live="polite" className="text-xs text-text-3 min-w-0">
              {statusMessage}
            </p>
          )}

          <div className="flex flex-wrap gap-2 min-w-0">
            <Button
              variant="primary"
              onClick={() => void handleCopyToken()}
              disabled={!result?.token}
              className="flex-1 min-h-11"
            >
              {copiedToken ? (
                <>
                  <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Copied JWT
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Copy Signed JWT
                </>
              )}
            </Button>
            <Link
              href="/security-tools/jwt-decoder/"
              className="min-h-11 px-4 inline-flex items-center justify-center rounded-btn border border-border-strong bg-surface text-sm font-medium text-text hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Verify in Decoder
            </Link>
          </div>

          {/* Decoded Header & Payload Preview */}
          {result && (
            <div className="grid grid-cols-1 gap-3 pt-4 border-t border-border min-w-0 max-w-full">
              <div className="space-y-1.5 min-w-0 max-w-full">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-accent-text">
                  Decoded Header Preview
                </h3>
                <pre className="w-full max-w-full min-w-0 overflow-x-auto rounded-input border border-border bg-bg p-3 text-xs font-mono text-text-2">
                  <code>{formatJson(result.headerJson)}</code>
                </pre>
              </div>
              <div className="space-y-1.5 min-w-0 max-w-full">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-success">
                  Decoded Payload Preview
                </h3>
                <pre className="w-full max-w-full min-w-0 overflow-x-auto rounded-input border border-border bg-bg p-3 text-xs font-mono text-text-2">
                  <code>{formatJson(result.payloadJson)}</code>
                </pre>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
