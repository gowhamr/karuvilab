"use client";

import { useState, useCallback } from "react";
import { parseBinaryInput, parseASN1, decodeOID, KNOWN_OIDS, bytesToHex } from "@/src/lib/security/asn1";
import { CopyButton } from "@/components/ui/CopyButton";
import { Key, Eye, AlertCircle } from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { Button } from "@/components/ui/Button";

export default function PublicKeyClient() {
  const [pemInput, setPemInput] = useState("");
  const [info, setInfo] = useState<{ algo: string; sizeBits: number; fp: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleInspect = useCallback(async () => {
    setError(null);
    setInfo(null);
    const trimmed = pemInput.trim();
    if (!trimmed) {
      setError("Please paste a Public Key PEM or Base64 string");
      return;
    }
    if (trimmed.startsWith("ssh-")) {
      setError("OpenSSH public key format is not supported; please provide an X.509 SPKI PEM or Base64 DER key.");
      return;
    }

    try {
      const bytes = parseBinaryInput(trimmed);
      const tree = parseASN1(bytes);

      // SPKI must be SEQUENCE { AlgorithmIdentifier (SEQUENCE), subjectPublicKey (BIT STRING) }
      if (
        tree.tag !== 16 ||
        !tree.isConstructed ||
        tree.children.length < 2 ||
        tree.children[0]?.tag !== 16 ||
        tree.children[1]?.tag !== 3 ||
        !tree.children[0]?.children[0]?.value
      ) {
        throw new Error("Input is not a valid X.509 SPKI ASN.1 DER public key.");
      }

      const algoOid = decodeOID(tree.children[0].children[0].value);
      const algoName = KNOWN_OIDS[algoOid] ?? (algoOid || "Unknown Algorithm");
      const sizeBits = bytes.length * 8;

      const digestBuffer = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
      const fpHex = bytesToHex(new Uint8Array(digestBuffer), "");
      const formattedFp = fpHex.match(/.{1,2}/g)?.join(":").toUpperCase() || fpHex;

      setInfo({
        algo: algoName,
        sizeBits,
        fp: formattedFp,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse Public Key structure');
    }
  }, [pemInput]);

  return (
    <ToolWorkspace
      input={
        <>
          <ToolInput
            label="Paste Public Key (SPKI PEM or DER):"
            placeholder="-----BEGIN PUBLIC KEY-----\n..."
            value={pemInput}
            onChange={setPemInput}
            rows={6}
            mono
            id="public-key-input"
          />

          <Button
            id="public-key-inspect-btn"
            type="button"
            onClick={handleInspect}
            className="w-full min-h-11"
            size="lg"
          >
            <Eye className="w-5 h-5 mr-2" aria-hidden="true" />
            Inspect Public Key
          </Button>

          {error && (
            <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </>
      }
      output={
        info ? (
          <div className="space-y-4" aria-live="polite">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-base text-primary flex items-center gap-2">
                <Key className="w-5 h-5" aria-hidden="true" />
                Public Key Verified
              </h3>
              <span className="text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary font-semibold border border-primary/20">
                Valid SPKI
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
              <div>
                <span className="text-text-muted block font-sans text-xs">Algorithm:</span>
                <span className="text-text font-bold">{info.algo}</span>
              </div>
              <div>
                <span className="text-text-muted block font-sans text-xs">DER Payload Length:</span>
                <span className="text-success tabular-nums">{info.sizeBits / 8} Bytes ({info.sizeBits} bits)</span>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-surface border border-border space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-muted">SHA-256 Fingerprint:</span>
                <CopyButton text={info.fp} />
              </div>
              <p className="font-mono text-xs text-success break-all">{info.fp}</p>
            </div>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-text-muted italic min-h-[200px]" aria-live="polite">
            Enter a public key to inspect its details
          </div>
        )
      }
    />
  );
}
