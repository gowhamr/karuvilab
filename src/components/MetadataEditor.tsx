"use client";

import React, { useState, useRef, useEffect, useId } from "react";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { workerManager } from "@/src/workers/manager";
import { formatError } from "@/src/lib/formatError";
import { useProgress } from "@/src/contexts/ProgressContext";
import { File as FileIcon, Database, Eraser, PenLine } from "lucide-react";
import { cn } from "@/src/lib/utils";

export type MetadataMode = 'edit' | 'remove';

interface MetadataEditorProps {
  mode: MetadataMode;
  toolId: string;
  title: string;
  description: string;
  actionLabel: string;
}

export function MetadataEditor({ mode, title, description, actionLabel }: MetadataEditorProps) {
  const { createUrl } = useObjectUrlManager();
  const fieldPrefixId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();
  const [error, setError] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);

  const [metadata, setMetadata] = useState<{
    title: string;
    author: string;
    subject: string;
    keywords: string;
    producer: string;
    creator: string;
  }>({
    title: '', author: '', subject: '', keywords: '', producer: '', creator: ''
  });

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFiles = async (files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setError("");
    
    startProcessing("heavy");
    setStage("Reading Metadata...");
    
    try {
      const buffer = await f.arrayBuffer();
      setFileBuffer(buffer);
      
      const meta = await workerManager.getPdfMetadata(buffer.slice(0));
      setMetadata({
        title: (meta.title as string) || '',
        author: (meta.author as string) || '',
        subject: (meta.subject as string) || '',
        keywords: Array.isArray(meta.keywords) ? meta.keywords.join(', ') : '',
        producer: (meta.producer as string) || '',
        creator: (meta.creator as string) || ''
      });
      finishProcessing(true);
    } catch (e) {
      const err = e instanceof Error ? e : new Error("Failed to read PDF file.");
      setError(err.message);
      finishProcessing(false, err);
    }
  };

  const processPdf = async () => {
    if (!fileBuffer || !file) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    
    startProcessing("heavy");
    setStage("Processing PDF...");
    setProgress(0);
    setError("");

    try {
      const targetMetadata = mode === 'remove' 
        ? { clearAll: true }
        : {
            title: metadata.title,
            author: metadata.author,
            subject: metadata.subject,
            keywords: metadata.keywords.split(',').map(k => k.trim()).filter(Boolean),
            producer: metadata.producer,
            creator: metadata.creator,
            clearAll: false
          };

      const outBytes = await workerManager.setPdfMetadata(
        fileBuffer.slice(0),
        targetMetadata,
        (p) => {
          setStage(p.message || "Processing...");
          setProgress(p.percent);
        },
        controller.signal
      );

      const blob = new Blob([outBytes as BlobPart], { type: "application/pdf" });
      const url = createUrl(blob);
      
      const a = document.createElement("a");
      a.href = url;
      a.download = `${file.name.replace(/\.pdf$/i, "")}-${mode}-metadata.pdf`;
      a.click();
      finishProcessing(true);
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error(formatError(e));
      if (err.message === "Task cancelled" || err.name === "AbortError") {
        setError("Operation cancelled.");
        finishProcessing(false, new Error("Cancelled"));
      } else {
        setError(formatError(err));
        finishProcessing(false, err);
      }
    } finally {
      abortControllerRef.current = null;
    }
  };

  const hasAnyMetadata = Object.values(metadata).some(val => val.trim().length > 0);

  return (
    <div className="space-y-8">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      {!file ? (
        <DropZone
          onFilesSelected={handleFiles}
          accept=".pdf,application/pdf"
          multiple={false}
          title={title}
          description={description}
          icon={<div className="text-4xl">📄</div>}
        />
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between bg-surface border border-border p-4 rounded-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 text-primary flex items-center justify-center rounded-xl">
                <FileIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="font-bold text-sm text-text truncate max-w-48 md:max-w-md">{file.name}</p>
                <p className="text-xs text-text-4 font-bold tracking-wider uppercase">PDF Document</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setFileBuffer(null);
                setMetadata({ title: '', author: '', subject: '', keywords: '', producer: '', creator: '' });
                setError("");
              }}
              disabled={progressState.isProcessing}
              className="min-h-11 px-3 text-xs font-bold uppercase tracking-widest text-text-4 hover:text-error transition-colors disabled:opacity-50"
            >
              Change File
            </button>
          </div>

          <div className="bg-surface border border-border p-6 rounded-3xl space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Database className="w-5 h-5 text-primary" />
              <h3 className="font-black text-lg tracking-tight text-text">Document Properties</h3>
            </div>
            
            {mode === 'remove' && !hasAnyMetadata && !progressState.isProcessing && (
              <div className="p-4 bg-success/10 border border-success/20 rounded-2xl text-success text-sm font-medium">
                Standard Info fields are blank. Clicking &ldquo;{actionLabel}&rdquo; will still remove any hidden XMP metadata streams or date fields.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.keys(metadata) as Array<keyof typeof metadata>).map(field => {
                const inputId = `${fieldPrefixId}-${field}`;
                return (
                  <div key={field}>
                    <label htmlFor={inputId} className="block text-xs font-bold text-text-3 uppercase tracking-wider mb-2">
                      {field}
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      value={metadata[field]}
                      readOnly={mode === 'remove' || progressState.isProcessing}
                      onChange={(e) => setMetadata(m => ({ ...m, [field]: e.target.value }))}
                      placeholder={`No ${field}`}
                      className={cn(
                        "w-full min-h-11 bg-elevated border border-border rounded-xl px-4 py-3 text-text font-medium transition-colors",
                        mode === 'remove' ? "opacity-60 cursor-not-allowed" : "focus:border-primary outline-none"
                      )}
                    />
                  </div>
                );
              })}
            </div>
            
            {mode === 'remove' && hasAnyMetadata && (
              <p className="text-sm font-medium text-text-3">
                All document Info fields, timestamps, and any embedded XMP metadata stream will be removed from the exported PDF.
              </p>
            )}
          </div>

          {error && (
            <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-2xl text-error text-xs font-bold uppercase tracking-wider text-center">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={processPdf}
              disabled={progressState.isProcessing}
              className={cn(
                "flex-1 min-h-12 py-4 text-white font-black rounded-xl hover:scale-101 active:scale-98 transition-all disabled:opacity-40 disabled:scale-100 flex justify-center items-center gap-2 shadow-lg",
                mode === 'remove' ? "bg-error shadow-error/20" : "bg-primary shadow-primary/20"
              )}
            >
              {progressState.isProcessing ? "Processing..." : (
                <>
                  {mode === 'remove' ? <Eraser className="w-5 h-5" /> : <PenLine className="w-5 h-5" />}
                  {actionLabel}
                </>
              )}
            </button>

            {progressState.isProcessing && (
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="min-h-12 px-6 py-4 bg-error/10 text-error border border-error/20 font-black rounded-xl hover:bg-error/20 transition-all uppercase tracking-wider text-xs"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
