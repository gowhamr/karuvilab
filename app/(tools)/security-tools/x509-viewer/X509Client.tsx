"use client";

import { useState, useCallback, useMemo } from "react";
import { parseX509Certificate, parseBinaryInput, X509CertificateInfo } from "@/src/lib/security/asn1";
import { CopyButton } from "@/components/ui/CopyButton";
import { ShieldCheck, AlertCircle, CheckCircle2 } from "lucide-react";
import { workerManager } from "@/src/workers/manager";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";

export default function X509Client() {
  const { toast } = useToast();
  const [input, setInput] = useState("");
  const [certInfo, setCertInfo] = useState<X509CertificateInfo | null>(null);
  const [fingerprintSha256, setFingerprintSha256] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleDecode = useCallback(async () => {
    setError(null);
    setCertInfo(null);
    setFingerprintSha256("");

    if (!input.trim()) {
      setError("Please paste a PEM or Base64 Certificate input");
      return;
    }

    try {
      const der = parseBinaryInput(input);
      const info = parseX509Certificate(der);
      setCertInfo(info);

      // Slice exact view bounds so worker hashes exact DER bytes
      const derCopy = der.buffer.slice(der.byteOffset, der.byteOffset + der.byteLength) as ArrayBuffer;
      const fp = await workerManager.run('generateFileHash', [derCopy, 'SHA-256', 'hex']);
      const formattedFp = fp.match(/.{1,2}/g)?.join(":").toUpperCase() || fp;
      setFingerprintSha256(formattedFp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid X.509 Certificate structure');
    }
  }, [input]);

  const expiryStatus = useMemo(() => {
    if (!certInfo?.validTo) return null;
    const expiryDate = new Date(certInfo.validTo);
    const validFromDate = new Date(certInfo.validFrom);
    if (isNaN(expiryDate.getTime())) return { label: "Parsed ASN.1", tone: "neutral" as const };
    const now = Date.now();
    if (expiryDate.getTime() < now) return { label: "Expired", tone: "error" as const };
    if (!isNaN(validFromDate.getTime()) && validFromDate.getTime() > now) return { label: "Not Yet Valid", tone: "warning" as const };
    return { label: "Within Validity Period", tone: "success" as const };
  }, [certInfo]);

  return (
    <ToolWorkspace
      input={
        <div className="space-y-4">
          <ToolInput
            id="x509-cert-input"
            label="Paste X.509 Certificate (PEM or Base64)"
            placeholder="-----BEGIN CERTIFICATE-----\nMIIDdC..."
            value={input}
            onChange={(val) => {
              if (val.length > 1 * 1024 * 1024) {
                toast("Input exceeds 1MB limit", "error");
              } else {
                setInput(val);
              }
            }}
            rows={6}
            mono
          />
          <button
            type="button"
            id="x509-decode-btn"
            onClick={handleDecode}
            className="w-full py-3 min-h-11 rounded-xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            Decode X.509 Certificate
          </button>
        </div>
      }
      output={
        (error || certInfo) ? (
          <div className="space-y-6">
            {error && (
              <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium flex items-center gap-2">
                <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}

            {certInfo && (
              <div className="space-y-6" aria-live="polite">
                {/* Main Info Card */}
                <div className="p-5 rounded-xl bg-elevated border border-border space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <h3 className="font-bold text-base text-primary flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-success" aria-hidden="true" />
                      Certificate Decoded Successfully (v{certInfo.version})
                    </h3>
                    {expiryStatus && (
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${
                          expiryStatus.tone === "success"
                            ? "bg-success/10 text-success border-success/20"
                            : expiryStatus.tone === "error"
                            ? "bg-error/10 text-error border-error/20"
                            : expiryStatus.tone === "warning"
                            ? "bg-warning/10 text-warning border-warning/20"
                            : "bg-primary/10 text-primary border-primary/20"
                        }`}
                      >
                        {expiryStatus.label}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                    <div>
                      <span className="text-text-muted block font-sans text-xs">Subject:</span>
                      <span className="text-text font-bold break-all">{certInfo.subjectString || "N/A"}</span>
                    </div>

                    <div>
                      <span className="text-text-muted block font-sans text-xs">Issuer:</span>
                      <span className="text-text font-bold break-all">{certInfo.issuerString || "N/A"}</span>
                    </div>

                    <div>
                      <span className="text-text-muted block font-sans text-xs">Valid From:</span>
                      <span className="text-success tabular-nums">{certInfo.validFrom}</span>
                    </div>

                    <div>
                      <span className="text-text-muted block font-sans text-xs">Valid Until (Expires):</span>
                      <span className="text-warning tabular-nums">{certInfo.validTo}</span>
                    </div>

                    <div>
                      <span className="text-text-muted block font-sans text-xs">Signature Algorithm:</span>
                      <span className="text-primary">{certInfo.signatureAlgorithm}</span>
                    </div>

                    <div>
                      <span className="text-text-muted block font-sans text-xs">Public Key Algorithm &amp; Size:</span>
                      <span className="text-primary tabular-nums">
                        {certInfo.publicKeyAlgorithm} {certInfo.keySizeBits ? `(${certInfo.keySizeBits}-bit)` : ''}
                      </span>
                    </div>
                  </div>

                  {/* Fingerprint */}
                  {fingerprintSha256 && (
                    <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-text-muted">SHA-256 Fingerprint:</span>
                        <CopyButton text={fingerprintSha256} />
                      </div>
                      <p className="font-mono text-xs text-success break-all">{fingerprintSha256}</p>
                    </div>
                  )}
                </div>

                {/* Extensions */}
                {certInfo.extensions.length > 0 && (
                  <div className="p-5 rounded-xl bg-elevated border border-border space-y-3">
                    <h4 className="font-bold text-sm text-text">X.509 Extensions ({certInfo.extensions.length})</h4>
                    <div className="space-y-2">
                      {certInfo.extensions.map((ext, i) => (
                        <div key={i} className="p-3 rounded-lg bg-surface border border-border text-xs font-mono flex flex-col gap-1">
                          <div className="flex items-center justify-between">
                            <span className="text-primary font-bold">{ext.name}</span>
                            {ext.critical && <span className="text-error text-xs uppercase font-bold">Critical</span>}
                          </div>
                          <span className="text-text-muted text-xs">{ext.oid}</span>
                          <span className="text-text-muted text-xs break-all">{ext.valueHex}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : undefined
      }
    />
  );
}
