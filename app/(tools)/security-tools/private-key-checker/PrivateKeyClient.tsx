"use client";

import { useState, useCallback } from "react";
import { parseBinaryInput, parseASN1, decodeOID, KNOWN_OIDS, bytesToHex } from "@/src/lib/security/asn1";
import { CopyButton } from "@/components/ui/CopyButton";
import { ShieldAlert, Eye, AlertCircle, CheckCircle2 } from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";

export default function PrivateKeyClient() {
  const [pemInput, setPemInput] = useState("");
  const [info, setInfo] = useState<{ algo: string; sizeBits: number; fp: string; format: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCheck = useCallback(async () => {
    setError(null);
    setInfo(null);
    const trimmed = pemInput.trim();
    if (!trimmed) {
      setError("Please paste a Private Key PEM or Base64 string");
      return;
    }

    try {
      const bytes = parseBinaryInput(trimmed);
      const tree = parseASN1(bytes);

      // Require top-level ASN.1 SEQUENCE (tag 16) with INTEGER version (tag 2)
      if (tree.tag !== 16 || !tree.isConstructed || tree.children.length < 2 || tree.children[0]?.tag !== 2) {
        throw new Error("Input is not a valid PKCS#8 or PKCS#1 ASN.1 DER private key.");
      }

      let format = "PKCS#8";
      let algoOid = "";

      if (trimmed.includes("RSA PRIVATE KEY") || trimmed.includes("EC PRIVATE KEY")) {
        format = "PKCS#1 / SSLeay";
      } else if (tree.children[1]?.tag === 16 && tree.children[1]?.children[0]?.value) {
        algoOid = decodeOID(tree.children[1].children[0].value);
      } else if (!trimmed.includes("PRIVATE KEY")) {
        throw new Error("Unrecognized key structure: missing PKCS#8 AlgorithmIdentifier.");
      }

      const algoName = KNOWN_OIDS[algoOid] ?? (algoOid ? `OID (${algoOid})` : "RSA/ECDSA Private Key");
      const sizeBits = bytes.length * 8;

      const digestBuffer = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
      const fpHex = bytesToHex(new Uint8Array(digestBuffer), "");
      const formattedFp = fpHex.match(/.{1,2}/g)?.join(":").toUpperCase() || fpHex;

      setInfo({
        algo: algoName,
        sizeBits,
        fp: formattedFp,
        format,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Private Key DER/ASN.1 structure');
    }
  }, [pemInput]);

  return (
    <ToolWorkspace
      layout="split"
      infoPanel={
        <div className="p-4 rounded-xl bg-warning/10 border border-warning/20 text-warning text-xs font-medium flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          <span>Your private key is parsed 100% locally in memory and is NEVER transmitted or stored anywhere.</span>
        </div>
      }
      input={
        <div className="space-y-4">
          <ToolInput
            id="private-key-input"
            label="Paste Private Key (PKCS#8 or PKCS#1 PEM):"
            placeholder={"-----BEGIN PRIVATE KEY-----\n..."}
            value={pemInput}
            onChange={setPemInput}
            rows={8}
            mono
          />
          <button
            id="private-key-check-btn"
            type="button"
            onClick={handleCheck}
            className="w-full min-h-11 py-3 rounded-xl bg-warning-bg text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Eye className="w-5 h-5" aria-hidden="true" />
            Validate Private Key
          </button>
        </div>
      }
      output={
        <div className="flex flex-col h-full space-y-4" aria-live="polite">
          <div className="text-sm font-bold text-text-2">
            Validation Result
          </div>

          {error && (
            <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="p-5 rounded-xl bg-surface-elevated border border-border space-y-4 flex-1">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="font-bold text-base text-warning flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-success" aria-hidden="true" />
                  Private Key Validated ({info.format})
                </h3>
                <span className="text-xs px-2.5 py-1 rounded-full bg-success/10 text-success font-semibold border border-success/20">
                  Valid Structure
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div>
                  <span className="text-text-muted block font-sans text-xs">Algorithm:</span>
                  <span className="text-text font-bold">{info.algo}</span>
                </div>
                <div>
                  <span className="text-text-muted block font-sans text-xs">DER Length:</span>
                  <span className="text-warning tabular-nums">{info.sizeBits / 8} Bytes ({info.sizeBits} bits)</span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-bg border border-border space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-text-muted">Key Digest SHA-256 Fingerprint:</span>
                  <CopyButton text={info.fp} />
                </div>
                <p className="font-mono text-xs text-warning break-all">{info.fp}</p>
              </div>
            </div>
          )}

          {!error && !info && (
            <div className="flex-1 flex items-center justify-center text-text-4 italic min-h-[200px]">
              Result will appear here...
            </div>
          )}
        </div>
      }
    />
  );
}

