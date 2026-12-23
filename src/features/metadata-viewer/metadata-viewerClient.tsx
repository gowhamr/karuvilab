"use client";

import React, { useState, useCallback } from "react";
import { m, AnimatePresence } from "framer-motion";
import { DropZone } from "@/components/ui/DropZone";
import { MetricCard } from "@/components/ui/MetricCard";
import { StatusBadge } from "@/components/system/StatusBadge";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { blobManager } from "@/src/lib/blob-manager";
import { logger } from "@/src/lib/logger";
import { MetadataDocument } from "./types";
import { FileSearch, AlertTriangle, ShieldCheck, Download, Trash2, Shield } from "lucide-react";

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

const MAX_FILE_SIZE_BYTES = 200 * 1024 * 1024; // 200 MB

export default function MetadataViewerClient() {
  const [doc, setDoc] = useState<MetadataDocument | null>(null);
  const [status, setStatus] = useState<'idle' | 'processing' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState("");

  const handleFileUpload = useCallback(async (files: File[]) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setStatus('error');
      setErrorMsg(`File too large (${formatBytes(file.size)}). Maximum supported size is 200 MB.`);
      return;
    }

    setStatus('processing');
    setErrorMsg('');

    try {
      // Read the full file — the worker needs the complete buffer for EXIF/PNG/format parsing.
      // Transfer the buffer to the worker (zero-copy) to avoid doubling memory.
      const buffer = await file.arrayBuffer();

      const result = await workerOrchestrator.dispatch<MetadataDocument>(
        'inspectMetadata',
        [buffer, file.name, file.type, file.lastModified],
        [buffer], // Transfer ownership — buffer is neutered on the main thread after this
      );

      setDoc(result);
      setStatus('idle');
    } catch (err) {
      logger.error('Metadata inspection failed', { toolId: 'metadata-viewer', error: err });
      setStatus('error');
      setErrorMsg("Failed to parse metadata. The file may be corrupt or unsupported.");
    }
  }, []);

  const handleReset = () => {
    setDoc(null);
    setStatus('idle');
    setErrorMsg('');
  };

  const handleDownloadJson = () => {
    if (!doc) return;
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    // Use blobManager.download() which handles creation + click + deferred revocation
    blobManager.download(blob, `${doc.file.name}-metadata.json`);
  };

  const isForensicsClean = doc
    ? doc.forensics.isExtensionConsistent && doc.forensics.isMimeConsistent
    : true;

  return (
    <div className="space-y-6" data-tool="metadata-viewer">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-black tracking-tight text-text">Metadata Forensics</h2>
        {status !== 'idle' && (
          <StatusBadge
            status={status === 'processing' ? 'processing' : 'error'}
            label={status === 'processing' ? 'Processing' : 'Error'}
          />
        )}
      </div>

      <AnimatePresence mode="wait">
        {!doc && (
          <m.div
            key="input"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <DropZone
              onFilesDrop={handleFileUpload}
              accept="*"
              title="Drop any file here"
              description="Extract metadata entirely locally. Files never leave your device."
              icon={<FileSearch className="w-8 h-8 opacity-50" aria-hidden="true" />}
            />
            {errorMsg && (
              <div
                role="alert"
                className="mt-4 text-sm font-medium text-error p-4 bg-error/10 rounded-xl border border-error/20"
              >
                {errorMsg}
              </div>
            )}
          </m.div>
        )}

        {doc && (
          <m.div
            key="results"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            aria-live="polite"
            className="space-y-6"
          >
            {/* Action bar */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-2 min-h-11 px-4 py-2 bg-elevated hover:bg-hover text-text rounded-xl font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                aria-label="Inspect another file"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Inspect Another File
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex items-center gap-2 min-h-11 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                aria-label="Export metadata as JSON"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Export JSON
              </button>
            </div>

            {/* File identity */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <MetricCard
                label="File Name"
                value={doc.file.name}
                data-result-field="file-name"
              />
              <MetricCard
                label="Size"
                value={formatBytes(doc.file.sizeBytes)}
                data-result-field="file-size"
              />
              <MetricCard
                label="Claimed Extension"
                value={doc.file.extensionClaimed || "None"}
              />
              <MetricCard
                label="Claimed MIME"
                value={doc.file.mimeClaimed || "Unknown"}
                data-result-field="mime-type"
              />
            </div>

            {/* Forensic / signature analysis */}
            <div
              className={`p-5 rounded-2xl border-l-4 shadow-sm bg-elevated ${isForensicsClean ? 'border-l-success' : 'border-l-error'}`}
              data-result-field="format"
            >
              <div className="flex items-start gap-3">
                {isForensicsClean ? (
                  <ShieldCheck className="w-5 h-5 text-success mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-error mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-text mb-1">Forensic Analysis</h3>
                  <p className="text-text-muted text-sm leading-relaxed mb-4">
                    {isForensicsClean
                      ? "File signature matches the claimed extension and MIME type."
                      : !doc.forensics.isExtensionConsistent
                        ? "WARNING: File signature does not match the claimed extension. This could indicate a renamed or manipulated file."
                        : "WARNING: File signature does not match the claimed MIME type."}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div><span className="opacity-50">Detected Format:</span>{' '}<span className="font-mono text-text">{doc.forensics.detectedFormat}</span></div>
                    <div><span className="opacity-50">Detected MIME:</span>{' '}<span className="font-mono text-text">{doc.forensics.detectedMime}</span></div>
                    <div className="col-span-2"><span className="opacity-50">Magic Bytes:</span>{' '}<span className="font-mono text-text break-all">{doc.forensics.magicBytes || "Empty/Unknown"}</span></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Technical metadata */}
            {Object.keys(doc.technical).length > 0 && (
              <div className="bg-elevated rounded-2xl p-5">
                <h3 className="text-base font-bold text-text mb-3" data-result-field="metadata">Technical Metadata</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  {Object.entries(doc.technical).map(([key, val]) => (
                    <div key={key} className="flex justify-between gap-2 border-b border-border/40 py-1">
                      <span className="text-text-muted shrink-0">{key}</span>
                      <span className="font-mono text-text text-right break-all">{String(val)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* EXIF namespace */}
            {doc.namespaces.exif && Object.keys(doc.namespaces.exif).length > 0 && (
              <div className="bg-elevated rounded-2xl p-5">
                <h3 className="text-base font-bold text-text mb-3">EXIF Data</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm max-h-80 overflow-y-auto">
                  {Object.entries(doc.namespaces.exif).map(([key, val]) => (
                    <div key={key} className="flex justify-between gap-2 border-b border-border/40 py-1">
                      <span className="text-text-muted shrink-0">{key}</span>
                      <span className="font-mono text-text text-right break-all">{String(val)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* XMP / tEXt namespace */}
            {doc.namespaces.xmp && Object.keys(doc.namespaces.xmp).length > 0 && (
              <div className="bg-elevated rounded-2xl p-5">
                <h3 className="text-base font-bold text-text mb-3">Embedded Text Metadata</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  {Object.entries(doc.namespaces.xmp).map(([key, val]) => (
                    <div key={key} className="flex justify-between gap-2 border-b border-border/40 py-1">
                      <span className="text-text-muted shrink-0">{key}</span>
                      <span className="font-mono text-text text-right break-all">{String(val)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Privacy findings */}
            {doc.privacy && doc.privacy.length > 0 && (
              <div
                role="alert"
                aria-live="polite"
                className="bg-elevated rounded-2xl p-5"
                data-result-field="privacy"
              >
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-5 h-5 text-warning" aria-hidden="true" />
                  <h3 className="text-base font-bold text-text">Privacy Findings</h3>
                  <span className="text-xs bg-warning/20 text-warning px-2 py-0.5 rounded-full font-bold">{doc.privacy.length}</span>
                </div>
                <div className="space-y-3">
                  {doc.privacy.map((finding, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border-l-2 ${
                        finding.level === 'high' ? 'border-l-error bg-error/5'
                        : finding.level === 'medium' ? 'border-l-warning bg-warning/5'
                        : 'border-l-text-muted bg-hover'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs font-bold uppercase px-1.5 py-0.5 rounded ${
                          finding.level === 'high' ? 'bg-error/20 text-error'
                          : finding.level === 'medium' ? 'bg-warning/20 text-warning'
                          : 'bg-hover text-text-muted'
                        }`}>
                          {finding.level}
                        </span>
                        <span className="text-sm font-bold text-text">{finding.field}</span>
                      </div>
                      {finding.value && (
                        <p className="font-mono text-xs text-text-muted break-all mb-1">{finding.value}</p>
                      )}
                      <p className="text-xs text-text-muted">{finding.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div role="alert" className="text-sm font-medium text-error p-4 bg-error/10 rounded-xl border border-error/20">
                {errorMsg}
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
