"use client";

import { useState, useRef, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { Download, Loader2, AlertCircle, FileCode } from "lucide-react";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { logger } from "@/src/lib/logger";
import { useProgress } from "@/src/contexts/ProgressContext";

export default function WordToPdfClient() {
  const { toast } = useToast();
  const { createUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const { state: progressState, startProcessing, setStage, finishProcessing } = useProgress();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFiles = (files: FileList | File[]) => {
    const f = files[0];
    if (f) {
      setFile(f);
      setResult(null);
      setError(null);
    }
  };

  const convert = async () => {
    if (!file) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Converting text to PDF...");
    setError(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      
      const pdfBytes = await workerOrchestrator.dispatch<Uint8Array>(
        "convertDocxToPdf",
        [arrayBuffer],
        [arrayBuffer],
        undefined,
        controller.signal
      );

      const blob = new Blob([pdfBytes as BlobPart], { type: "application/pdf" });
      const name = file.name.replace(/\.docx$/i, "") + ".pdf";
      
      setResult({ blob, name });
      toast("Conversion successful!");
      finishProcessing(true);
    } catch (err: unknown) {
      logger.error("Word to PDF conversion failed", { error: err });
      const message = err instanceof Error ? err.message : "Failed to convert document.";
      setError(message);
      toast("Conversion failed", "error");
      finishProcessing(false, err instanceof Error ? err : new Error(message));
    } finally {
      abortControllerRef.current = null;
    }
  };

  const download = () => {
    if (!result) return;
    const url = createUrl(result.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = result.name;
    a.click();
  };

  return (
    <div className="space-y-8">
      <DropZone
        onFilesSelected={handleFiles}
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        title={file ? file.name : "Drop Word document here"}
        description={file ? `${(file.size / 1024).toFixed(0)} KB · Extracts text paragraphs onto clean A4 PDF pages` : "Supports text-based .docx files locally in your browser"}
        icon={<div className="text-4xl">{file ? "📝" : "📄"}</div>}
      />

      {error && (
        <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-2xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
          <p className="text-sm font-bold text-error">{error}</p>
        </div>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={convert}
          disabled={!file || progressState.isProcessing}
          className="flex-1 min-h-12 py-4 bg-primary text-white font-black uppercase tracking-widest rounded-2xl hover:opacity-90 active:scale-95 transition-all disabled:opacity-40 disabled:scale-100 shadow-lg shadow-primary/20 flex items-center justify-center gap-2"
        >
          {progressState.isProcessing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              Converting...
            </>
          ) : (
            "Convert to PDF"
          )}
        </button>

        {progressState.isProcessing && (
          <button
            type="button"
            onClick={() => abortControllerRef.current?.abort()}
            className="min-h-12 px-6 py-4 bg-error/10 text-error border border-error/20 font-bold rounded-2xl hover:bg-error/20 transition-all"
          >
            Cancel
          </button>
        )}
      </div>

      {result && (
        <div className="bg-surface border border-border p-8 rounded-4xl shadow-sm space-y-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-success/10 rounded-2xl flex items-center justify-center">
                <FileCode className="w-6 h-6 text-success" />
              </div>
              <div>
                <h3 className="font-black text-text uppercase tracking-widest text-sm">Conversion Ready</h3>
                <p className="text-xs font-bold text-text-4 uppercase tracking-tight">{result.name}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={download}
              className="min-h-11 flex items-center gap-2 px-6 py-3 bg-success text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all shadow-lg shadow-success/20"
            >
              <Download className="w-4 h-4" /> Download PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
