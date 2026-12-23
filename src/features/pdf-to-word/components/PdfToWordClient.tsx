"use client";
import { useState, useRef, useCallback, useEffect } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { useToast } from "@/components/ui/Toast";
import { Download } from "lucide-react";
import { EngineLoader } from "@/components/system/EngineLoader";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { logger } from "@/src/lib/logger";
import { useProgress } from "@/src/contexts/ProgressContext";
import { DropZone } from "@/components/ui/DropZone";

export default function PdfToWordClient() {
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const { state: progressState, startProcessing, setStage, finishProcessing } = useProgress();
  const [text, setText] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState("");
  const { createUrl } = useObjectUrlManager();
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const checkLib = useCallback(() => {
    return typeof Worker !== "undefined";
  }, []);

  const extract = async () => {
    if (!file) { setError("Please select a PDF file."); return; }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Preparing to extract...");
    setError("");
    setText("");
    try {
      const bytes = await file.arrayBuffer();
      
      const extractedText = await workerOrchestrator.dispatch<string>(
        "extractTextFromPdf",
        [bytes],
        [bytes],
        (p) => setStage(p.message || "Extracting..."),
        controller.signal
      );

      const stripped = extractedText.replace(/--- Page Break ---/g, "").trim();
      if (!stripped) {
        setError("No selectable text layer was found in this PDF (it may be a scanned image-only document without OCR).");
        finishProcessing(false, new Error("No extractable text layer found."));
        return;
      }

      setText(extractedText);
      const pages = extractedText.split("\n\n--- Page Break ---\n\n");
      setPageCount(pages.length);
      toast("Text extracted successfully!");
      finishProcessing(true);
    } catch (e: unknown) {
      logger.error("PDF text extraction error", { error: e });
      const err = e instanceof Error ? e : new Error("Failed to extract text.");
      if (err.message === "Task cancelled" || err.name === "AbortError") {
        setError("Extraction cancelled.");
      } else {
        setError(err.message || "Failed to extract text.");
      }
      finishProcessing(false, err);
    } finally {
      abortControllerRef.current = null;
    }
  };

  const downloadDocx = async () => {
    if (!text) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("short");
    setStage("Preparing to generate DOCX...");
    try {
      const docxBytes = await workerOrchestrator.dispatch<Uint8Array>(
        "generateDocxFromText",
        [text],
        [],
        (p) => setStage(p.message || "Generating..."),
        controller.signal
      );
      
      const blob = new Blob([docxBytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (file?.name.replace(/\.pdf$/i, "") || "converted") + ".docx";
      a.click();
      toast("Word document downloaded!");
      finishProcessing(true);
    } catch (err: unknown) {
      logger.error("DOCX Generation error", { error: err });
      toast("Failed to generate .docx", "error");
      finishProcessing(false, err instanceof Error ? err : new Error("Failed to generate .docx"));
    } finally {
      abortControllerRef.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <EngineLoader
        checkInit={checkLib}
        loadingMessage="Preparing extraction engine..."
        errorMessage="Web Workers are required for local PDF text extraction."
      >
        <>
          <DropZone
            onFilesSelected={(files) => { const f = files[0]; if (f) { setFile(f); setText(""); setError(""); } }}
            accept=".pdf,application/pdf"
            multiple={false}
            title={file ? file.name : "Drop PDF here"}
            subtitle={file ? `${(file.size / 1024).toFixed(0)} KB` : "or click to browse text-based PDF files"}
          />

          {error && (
            <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-xl text-error text-xs font-bold">
              {error}
            </div>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={extract}
              disabled={!file || progressState.isProcessing}
              className="flex-1 min-h-12 py-4 bg-primary text-white font-black uppercase tracking-widest rounded-2xl hover:opacity-90 active:scale-95 transition-all disabled:opacity-40 disabled:scale-100 shadow-lg shadow-primary/20"
            >
              {progressState.isProcessing ? "Extracting content..." : "Extract PDF Text"}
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

          {text && (
            <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <h2 className="font-black text-text text-sm uppercase tracking-widest">Extracted Text</h2>
                  <p className="text-xs font-bold text-text-4 uppercase tracking-tight">{pageCount} Page{pageCount === 1 ? "" : "s"} found · Plain paragraph export to .docx</p>
                </div>
                <div className="flex gap-2">
                  <CopyButton text={text} label="Copy Text" />
                  <button
                    type="button"
                    onClick={downloadDocx}
                    className="min-h-11 flex items-center gap-2 px-4 py-2 bg-success text-white rounded-xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all"
                  >
                    <Download className="w-3.5 h-3.5" /> Download .docx
                  </button>
                </div>
              </div>
              <textarea
                aria-label="Extracted PDF text"
                className="w-full px-4 py-3 bg-bg border border-border rounded-2xl font-mono text-xs focus:ring-2 focus:ring-primary outline-none transition-all resize-none min-h-72"
                value={text}
                readOnly
              />
            </div>
          )}
        </>
      </EngineLoader>
    </div>
  );
}
