"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { Clock, AlertTriangle, ShieldCheck, ShieldAlert } from "lucide-react";
import { DecodedJWT, base64UrlToBuffer, formatTimestamp, timeRelative } from "../utils";

interface SecurityInsightsProps {
  decoded: DecodedJWT;
}

export function SecurityInsights({ decoded }: SecurityInsightsProps) {
  const [secretOrKey, setSecretOrKey] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<"idle" | "valid" | "invalid" | "error">("idle");
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    setVerifyStatus("idle");
    setNowMs(Date.now());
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

  const verifySignature = useCallback(async () => {
    if (!secretOrKey.trim()) return;
    try {
      const alg = typeof decoded.header.alg === "string" ? decoded.header.alg : "";
      if (!alg) {
        setVerifyStatus("error");
        return;
      }
      const dataToVerify = new TextEncoder().encode(`${decoded.parts.p0}.${decoded.parts.p1}`);
      const signatureBytes = base64UrlToBuffer(decoded.parts.p2);

      if (alg === "HS256" || alg === "HS384" || alg === "HS512") {
        const hashAlg = alg === "HS256" ? "SHA-256" : alg === "HS384" ? "SHA-384" : "SHA-512";
        const key = await window.crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(secretOrKey.trim()),
          { name: "HMAC", hash: hashAlg },
          false,
          ["verify"]
        );
        const isValid = await window.crypto.subtle.verify("HMAC", key, signatureBytes.buffer as ArrayBuffer, dataToVerify);
        setVerifyStatus(isValid ? "valid" : "invalid");
      } else if (alg.startsWith("RS") || alg.startsWith("PS") || alg.startsWith("ES")) {
        const pem = secretOrKey.trim();
        const b64 = pem.replace(/-----BEGIN (.*)-----/g, "").replace(/-----END (.*)-----/g, "").replace(/\s/g, "");
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }

        const bits = alg.slice(2);
        if (bits !== "256" && bits !== "384" && bits !== "512") {
          setVerifyStatus("error");
          return;
        }
        const shaHash = `SHA-${bits}`;

        let importAlgo: RsaHashedImportParams | EcKeyImportParams;
        let verifyAlgo: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
        if (alg.startsWith("RS")) {
          importAlgo = { name: "RSASSA-PKCS1-v1_5", hash: shaHash };
          verifyAlgo = "RSASSA-PKCS1-v1_5";
        } else if (alg.startsWith("PS")) {
          importAlgo = { name: "RSA-PSS", hash: shaHash };
          verifyAlgo = { name: "RSA-PSS", saltLength: parseInt(bits, 10) / 8 };
        } else {
          const curveMap: Record<string, string> = { ES256: "P-256", ES384: "P-384", ES512: "P-521" };
          const namedCurve = curveMap[alg];
          if (!namedCurve) {
            setVerifyStatus("error");
            return;
          }
          importAlgo = { name: "ECDSA", namedCurve };
          verifyAlgo = { name: "ECDSA", hash: shaHash };
        }

        const key = await window.crypto.subtle.importKey("spki", bytes.buffer as ArrayBuffer, importAlgo, false, ["verify"]);
        const isValid = await window.crypto.subtle.verify(verifyAlgo, key, signatureBytes.buffer as ArrayBuffer, dataToVerify);
        setVerifyStatus(isValid ? "valid" : "invalid");
      } else {
        setVerifyStatus("error");
      }
    } catch {
      setVerifyStatus("error");
    }
  }, [decoded, secretOrKey]);

  const algLabel = typeof decoded.header.alg === "string" && decoded.header.alg ? decoded.header.alg : "unknown";

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
      
      {/* Expiration Card */}
      <div className={`p-4 rounded-2xl border flex items-start gap-3 ${
        !expInfo
          ? "bg-elevated border-border text-text"
          : expInfo.isExpired
          ? "bg-error/10 border-error/20 text-error"
          : expInfo.expiresSoon
          ? "bg-warning/10 border-warning/20 text-warning"
          : "bg-success/10 border-success/20 text-success"
      }`}>
        <Clock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider">Expiration Status</h3>
          <p className="text-sm font-black mt-0.5">{expInfo?.statusLabel ?? "No Expiry Claim"}</p>
          {expInfo && <p className="text-xs tabular-nums opacity-80 mt-1">{expInfo.relativeText} ({expInfo.formatted})</p>}
        </div>
      </div>

      {/* Algorithm Safety Card */}
      <div className={`p-4 rounded-2xl border flex items-start gap-3 ${
        algLabel === "none"
          ? "bg-error/10 border-error/20 text-error"
          : "bg-blue/10 border-blue/20 text-blue"
      }`}>
        {algLabel === "none" ? (
          <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-blue shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider">Algorithm Security</h3>
          <p className="text-sm font-black mt-0.5">
            {algLabel === "none" ? "Unsafe (alg: none)" : `${algLabel} Standard`}
          </p>
          <p className="text-xs opacity-80 mt-1">
            {algLabel === "none" 
              ? "Tokens with alg:none carry no cryptographic signature protection."
              : "Cryptographic signature algorithm declared in header."}
          </p>
        </div>
      </div>

      {/* Signature Verification Card */}
      <div className="p-4 rounded-2xl border border-border bg-surface flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-text-muted shrink-0 mt-0.5" aria-hidden="true" />
        <div className="w-full">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">Signature Verification</h3>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <label htmlFor="signature-secret" className="sr-only">Signature Secret or PEM Key</label>
            <input
              id="signature-secret"
              type="password"
              placeholder={algLabel.startsWith("HS") ? "Enter HMAC Secret..." : "Paste PEM Public Key..."}
              value={secretOrKey}
              onChange={(e) => {
                setSecretOrKey(e.target.value);
                setVerifyStatus("idle");
              }}
              className="w-full md:flex-1 min-h-11 px-3 py-1 bg-bg border border-border rounded-lg text-xs font-mono outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus:border-border-focus"
            />
            <button
              type="button"
              aria-label="Verify Signature"
              onClick={verifySignature}
              className="w-full md:w-auto min-h-11 px-4 py-1 rounded-lg bg-blue text-white text-xs font-bold hover:bg-blue-dark transition-all shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              Verify
            </button>
          </div>
          {verifyStatus !== "idle" && (
            <p role="status" aria-live="polite" className={`text-xs font-bold mt-2 ${
              verifyStatus === "valid" ? "text-success" : "text-error"
            }`}>
              {verifyStatus === "valid"
                ? "Signature verified valid"
                : verifyStatus === "error"
                ? "Unsupported algorithm or invalid key format"
                : "Invalid signature match"}
            </p>
          )}
        </div>
      </div>

    </div>
  );
}
