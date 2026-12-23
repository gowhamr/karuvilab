"use client";
import { useState, useRef, useEffect } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { Checkbox } from "@/components/ui/Checkbox";
import { ToolInput } from "@/components/ui/ToolInput";
import { workerManager } from "@/src/workers/manager";
import { useProgress } from "@/src/contexts/ProgressContext";
import { useToast } from "@/components/ui/Toast";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";

function validateRanges(input: string, maxPage: number): boolean {
  const parts = input.split(",").map(s => s.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  let count = 0;
  for (const p of parts) {
    if (p.includes("-")) {
      const segs = p.split("-").map(n => Number(n.trim()));
      const [a, b] = segs;
      if (segs.length !== 2 || a === undefined || b === undefined || !Number.isInteger(a) || !Number.isInteger(b)) return false;
      if (a < 1 || b > maxPage || a > b) return false;
      count++;
    } else {
      const n = Number(p);
      if (!Number.isInteger(n) || n < 1 || n > maxPage) return false;
      count++;
    }
  }
  return count > 0;
}

export default function SplitPdfClient() {
  const { createUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [ranges, setRanges] = useState("1-3, 4-6");
  const [splitAll, setSplitAll] = useState(false);
  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();
  const [error, setError] = useState("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const loadFile = async (files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      toast(`Invalid file type: ${f.name}. Only PDF files are allowed.`, "error");
      return;
    }
    if (f.size > 100 * 1024 * 1024) {
      toast(`File too large: ${f.name}. Maximum size is 100MB.`, "error");
      return;
    }

    setFile(f);
    setError("");
    try {
      const bytes = await f.arrayBuffer();
      const count = await workerManager.getPdfPageCount(bytes.slice(0));
      setPageCount(count);
      if (count > 0 && count < 6) {
        setRanges(`1-${count}`);
      }
    } catch {
      setPageCount(0);
      setError("Failed to inspect PDF page count.");
    }
  };

  const split = async () => {
    if (!file) { setError("Please select a PDF file."); return; }
    if (!splitAll && pageCount > 0 && !validateRanges(ranges, pageCount)) {
      setError(`Enter valid ranges between 1 and ${pageCount} (e.g. 1-${Math.min(3, pageCount)}).`);
      return;
    }
    
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Preparing to split...");
    setProgress(0);
    setError("");
    
    try {
      const bytes = await file.arrayBuffer();
      const result = await workerManager.splitPdf(
        bytes,
        splitAll,
        ranges,
        (p) => {
          setStage(p.message || "Splitting...");
          setProgress(p.percent);
        },
        controller.signal
      );
      
      const mime = result.ext === "zip" ? "application/zip" : "application/pdf";
      const blob = new Blob([result.data as BlobPart], { type: mime });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${file.name.replace(/\.pdf$/i, "")}-split.${result.ext}`;
      a.click();
      finishProcessing(true);
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error("Failed to split PDF.");
      if (err.message === "Task cancelled" || err.name === "AbortError") {
        setError("Split cancelled.");
        finishProcessing(false, new Error("Split cancelled."));
      } else {
        setError(err.message || "Failed to split PDF.");
        finishProcessing(false, err);
      }
    } finally {
      abortControllerRef.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <PrivacyBadge message="Processed entirely in your browser" />
      <DropZone
        onFilesSelected={(files) => {
          if (files && files.length > 0) {
            loadFile(files);
          }
        }}
        accept=".pdf,application/pdf"
        multiple={false}
        title={file ? file.name : "Select PDF File"}
        subtitle={file ? `${pageCount > 0 ? `${pageCount} pages · ` : ""}${(file.size / 1024).toFixed(0)} KB` : "Drag and drop your PDF here"}
      />

      <div className="bg-surface border border-border p-6 md:p-8 rounded-4xl shadow-sm space-y-6">
        <Checkbox
          label="Split into individual pages (one file per page)"
          checked={splitAll}
          onChange={e => setSplitAll(e.target.checked)}
        />
        {!splitAll && (
          <div className="space-y-3">
            <ToolInput
              label="Page Ranges"
              value={ranges}
              onChange={setRanges}
              placeholder="e.g. 1-3, 5, 7-9"
              mono
              description={pageCount > 0 ? `${pageCount} total pages` : undefined}
            />
            <p className="text-xs font-bold text-text-4 uppercase tracking-wider leading-relaxed">
              Each range becomes a separate PDF. Examples: <code className="text-primary">1-5</code>, <code className="text-primary">2</code>, <code className="text-primary">1-3, 5</code>
            </p>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-2xl text-error text-xs font-bold uppercase tracking-wider text-center">
          {error}
        </div>
      )}

      <div className="flex gap-4">
        <button
          type="button"
          onClick={split}
          disabled={!file || progressState.isProcessing}
          className="flex-1 min-h-12 py-4 bg-primary text-white font-black rounded-xl hover:scale-102 active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 shadow-lg shadow-primary/20 flex items-center justify-center gap-1"
        >
          {progressState.isProcessing ? "Processing..." : "Split PDF"}
        </button>

        {progressState.isProcessing && (
          <button
            type="button"
            onClick={() => abortControllerRef.current?.abort()}
            className="min-h-12 px-6 py-4 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20 transition-all"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
