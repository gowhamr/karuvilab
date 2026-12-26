"use client";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { Clock, AlertTriangle, ShieldCheck, ShieldAlert } from "lucide-react";
import { verifyJwtSignature } from "@/src/lib/security/tokens";
import { DecodedJWT, formatTimestamp, timeRelative } from "../utils";

interface SecurityInsightsProps {
  decoded: DecodedJWT;
}

export function SecurityInsights({ decoded }: SecurityInsightsProps) {
  const [secretOrKey, setSecretOrKey] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<"idle" | "verifying" | "valid" | "invalid" | "error">("idle");
  const [verifyMessage, setVerifyMessage] = useState<string>("");
  const [nowMs, setNowMs] = useState(0);
  const verifyControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    verifyControllerRef.current?.abort();
    verifyControllerRef.current = null;
    setVerifyStatus("idle");
    setVerifyMessage("");
    setNowMs(Date.now());
    return () => {
      verifyControllerRef.current?.abort();
    };
  }, [decoded.raw]);

  const expInfo = useMemo(() => {
    if (typeof decoded.payload.exp !== "number" || nowMs === 0) return null;
    const expMs = decoded.payload.exp * 1000;
    const diffMs = expMs - nowMs;
    const isExpired = diffMs <= 0;
    const expiresSoon = !isExpired && diffMs < 300000;

    return {
      isExpired,
      expiresSoon,
      statusLabel: isExpired ? "Expired" : expiresSoon ? "Expires Soon" : "Valid",
      relativeText: timeRelative(decoded.payload.exp),
      formatted: formatTimestamp(decoded.payload.exp),
    };
  }, [decoded, nowMs]);

  const algLabel = typeof decoded.header.alg === "string" && decoded.header.alg.trim() ? decoded.header.alg : "unknown";
  const isUnsafeAlg = algLabel === "none" || algLabel === "unknown";

  const verifySignature = useCallback(async () => {
    if (isUnsafeAlg) {
      setVerifyStatus("error");
      setVerifyMessage(
        algLabel === "none"
          ? "Unsigned JWT (alg: none) cannot be verified."
          : "Missing JWT alg header."
      );
      return;
    }

    const isHmac = algLabel === "HS256" || algLabel === "HS384" || algLabel === "HS512";
    const keyInput = isHmac ? secretOrKey : secretOrKey.trim();
    if (!keyInput) {
      setVerifyStatus("error");
      setVerifyMessage(isHmac ? "Enter an HMAC secret to verify." : "Paste an SPKI PEM public key to verify.");
      return;
    }

    verifyControllerRef.current?.abort();
    const controller = new AbortController();
    verifyControllerRef.current = controller;
    setVerifyStatus("verifying");
    setVerifyMessage("");

    const result = await verifyJwtSignature(decoded.raw, keyInput, { signal: controller.signal });
    if (controller.signal.aborted) return;

    if (result.valid) {
      setVerifyStatus("valid");
      setVerifyMessage(`Signature verified valid (${result.algorithm}).`);
    } else if (result.error) {
      setVerifyStatus("error");
      setVerifyMessage(result.error);
    } else {
      setVerifyStatus("invalid");
      setVerifyMessage(`Invalid ${result.algorithm} signature match.`);
    }
  }, [algLabel, decoded.raw, isUnsafeAlg, secretOrKey]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 min-w-0 max-w-full">
      
      {/* Expiration Card */}
      <div className={`min-w-0 max-w-full p-4 rounded-2xl border flex items-start gap-3 ${
        !expInfo
          ? "bg-elevated border-border text-text"
          : expInfo.isExpired
          ? "bg-error/10 border-error/20 text-error"
          : expInfo.expiresSoon
          ? "bg-warning/10 border-warning/20 text-warning"
          : "bg-success/10 border-success/20 text-success"
      }`}>
        <Clock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider">Expiration Status</h3>
          <p className="text-sm font-black mt-0.5">{expInfo?.statusLabel ?? "No Expiry Claim"}</p>
          {expInfo && <p className="text-xs tabular-nums opacity-80 mt-1 break-words">{expInfo.relativeText} ({expInfo.formatted})</p>}
        </div>
      </div>

      {/* Algorithm Safety Card */}
      <div className={`min-w-0 max-w-full p-4 rounded-2xl border flex items-start gap-3 ${
        isUnsafeAlg
          ? "bg-error/10 border-error/20 text-error"
          : "bg-blue/10 border-blue/20 text-blue"
      }`}>
        {isUnsafeAlg ? (
          <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-blue shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider">Algorithm Security</h3>
          <p className="text-sm font-black mt-0.5 break-words">
            {algLabel === "none"
              ? "Unsafe (alg: none)"
              : algLabel === "unknown"
              ? "Missing Algorithm"
              : `${algLabel} Standard`}
          </p>
          <p className="text-xs opacity-80 mt-1">
            {algLabel === "none"
              ? "Tokens with alg:none carry no cryptographic signature protection."
              : algLabel === "unknown"
              ? "Header is missing a valid alg claim and cannot be verified."
              : "Cryptographic signature algorithm declared in header."}
          </p>
        </div>
      </div>

      {/* Signature Verification Card */}
      <div className="min-w-0 max-w-full p-4 rounded-2xl border border-border bg-surface flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-text-muted shrink-0 mt-0.5" aria-hidden="true" />
        <div className="w-full min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">Signature Verification</h3>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <label htmlFor="signature-secret" className="sr-only">Signature Secret or PEM Key</label>
            <input
              id="signature-secret"
              type="password"
              placeholder={algLabel === "HS256" || algLabel === "HS384" || algLabel === "HS512" ? "Enter HMAC Secret..." : "Paste SPKI PEM Public Key..."}
              value={secretOrKey}
              onChange={(e) => {
                verifyControllerRef.current?.abort();
                setSecretOrKey(e.target.value);
                setVerifyStatus("idle");
                setVerifyMessage("");
              }}
              className="w-full md:flex-1 min-w-0 min-h-11 px-3 py-1 bg-bg border border-border rounded-lg text-xs font-mono outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus:border-border-focus"
            />
            <button
              type="button"
              aria-label="Verify Signature"
              disabled={verifyStatus === "verifying"}
              onClick={verifySignature}
              className="w-full md:w-auto min-h-11 px-4 py-1 rounded-lg bg-blue text-white text-xs font-bold hover:bg-blue-dark transition-all shrink-0 disabled:opacity-60 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              {verifyStatus === "verifying" ? "Verifying..." : "Verify"}
            </button>
          </div>
          {verifyStatus !== "idle" && (
            <p role="status" aria-live="polite" className={`text-xs font-bold mt-2 break-words ${
              verifyStatus === "valid"
                ? "text-success"
                : verifyStatus === "verifying"
                ? "text-text-muted"
                : "text-error"
            }`}>
              {verifyStatus === "verifying" ? "Verifying signature..." : verifyMessage}
            </p>
          )}
        </div>
      </div>

    </div>
  );
}
