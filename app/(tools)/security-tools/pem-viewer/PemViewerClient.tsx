"use client";

import { useState, useCallback } from "react";
import { parsePemBlocks, parseASN1, bytesToHex, PemBlock, ASN1Node } from "@/src/lib/security/asn1";
import { CopyButton } from "@/components/ui/CopyButton";
import { FileCode, Eye, AlertCircle } from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";

export default function PemViewerClient() {
  const [pemInput, setPemInput] = useState("");
  const [blocks, setBlocks] = useState<PemBlock[]>([]);
  const [selectedBlockIdx, setSelectedBlockIdx] = useState<number>(0);
  const [asnTree, setAsnTree] = useState<ASN1Node | null>(null);
  const [asnWarning, setAsnWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleParse = useCallback(() => {
    setError(null);
    setAsnWarning(null);
    if (!pemInput.trim()) {
      setBlocks([]);
      setAsnTree(null);
      setError("Please paste a PEM container (-----BEGIN ...-----).");
      return;
    }
    try {
      const res = parsePemBlocks(pemInput);
      setBlocks(res);
      if (res.length > 0) {
        setSelectedBlockIdx(0);
        try {
          const tree = parseASN1(res[0]!.bytes);
          setAsnTree(tree);
        } catch {
          setAsnTree(null);
          setAsnWarning("PEM block decoded, but its bytes could not be parsed as an ASN.1 DER structure.");
        }
      } else {
        setAsnTree(null);
        setError("No valid -----BEGIN ...----- / -----END ...----- PEM blocks found.");
      }
    } catch (err) {
      setBlocks([]);
      setAsnTree(null);
      setError(err instanceof Error ? err.message : 'Failed to parse PEM input');
    }
  }, [pemInput]);

  const selectBlock = (idx: number) => {
    setSelectedBlockIdx(idx);
    setAsnWarning(null);
    if (blocks[idx]) {
      try {
        const tree = parseASN1(blocks[idx]!.bytes);
        setAsnTree(tree);
      } catch {
        setAsnTree(null);
        setAsnWarning("PEM block decoded, but its bytes could not be parsed as an ASN.1 DER structure.");
      }
    }
  };

  return (
    <ToolWorkspace
      input={
        <div className="space-y-4">
          <ToolInput
            id="pem-viewer-input"
            label="Paste PEM Container Content"
            placeholder="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----\n-----BEGIN RSA PRIVATE KEY-----\n..."
            value={pemInput}
            onChange={setPemInput}
            rows={8}
            mono
          />
          <button
            id="pem-parse-btn"
            type="button"
            onClick={handleParse}
            className="w-full min-h-11 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Eye className="w-5 h-5" aria-hidden="true" />
            Inspect PEM Blocks & ASN.1
          </button>
          {error && (
            <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>
      }
      output={
        blocks.length > 0 ? (
          <div className="space-y-4 h-full flex flex-col" aria-live="polite">
            {/* Block Selector */}
            <div className="flex gap-2 overflow-x-auto pb-2 shrink-0" role="group" aria-label="Detected PEM blocks">
              {blocks.map((b, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-pressed={selectedBlockIdx === idx}
                  id={`pem-block-tab-${idx}`}
                  onClick={() => selectBlock(idx)}
                  className={`min-h-11 px-4 py-2 rounded-lg font-semibold text-xs flex items-center gap-2 border whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                    selectedBlockIdx === idx
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-surface-elevated border-border text-text-muted hover:text-text'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{b.type} (<span className="tabular-nums">{b.bytes.length}</span> bytes)</span>
                </button>
              ))}
            </div>

            {/* Selected Block Info */}
            {blocks[selectedBlockIdx] && (
              <div className="p-4 rounded-xl bg-surface-elevated border border-border flex flex-col gap-4 flex-1 overflow-hidden">
                <div className="flex items-center justify-between shrink-0">
                  <h4 className="font-bold text-sm text-primary">
                    Block Type: {blocks[selectedBlockIdx]!.type}
                  </h4>
                  <CopyButton text={blocks[selectedBlockIdx]!.b64} />
                </div>

                <div className="space-y-1 shrink-0">
                  <p className="text-xs font-semibold text-text-muted">Hex Dump (DER):</p>
                  <div className="p-3 rounded-lg bg-surface border border-border font-mono text-xs text-success break-all max-h-40 overflow-y-auto">
                    {bytesToHex(blocks[selectedBlockIdx]!.bytes, " ")}
                  </div>
                </div>

                {asnWarning && (
                  <p role="status" className="text-xs text-warning bg-warning/10 border border-warning/20 rounded-lg p-3">
                    {asnWarning}
                  </p>
                )}

                {asnTree && (
                  <div className="space-y-1 flex-1 flex flex-col min-h-0">
                    <p className="text-xs font-semibold text-text-muted shrink-0">ASN.1 Structure Tree:</p>
                    <div className="p-3 rounded-lg bg-surface border border-border font-mono text-xs text-text overflow-y-auto flex-1">
                      <ASN1TreeView node={asnTree} depth={0} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-text-muted text-sm italic min-h-[200px]">
            Parse a PEM container to view its structure
          </div>
        )
      }
    />
  );
}

function ASN1TreeView({ node, depth }: { node: ASN1Node; depth: number }) {
  return (
    <div className="ml-3 my-0.5 border-l border-border/50 pl-2">
      <span className="text-text-muted">[{node.typeHex}]</span>{" "}
      <span className="text-warning">
        {node.isConstructed ? "CONSTRUCTED" : "PRIMITIVE"}
      </span>{" "}
      <span className="text-text font-bold">Tag {node.tag}</span>{" "}
      <span className="text-text-muted tabular-nums">({node.length} B)</span>
      {node.children && node.children.length > 0 && (
        <div>
          {node.children.map((c, i) => (
            <ASN1TreeView key={i} node={c} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}
