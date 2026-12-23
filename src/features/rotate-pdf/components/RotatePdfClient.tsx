"use client";
import { useState, useRef, useEffect } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { Checkbox } from "@/components/ui/Checkbox";
import { workerManager } from "@/src/workers/manager";
import { useProgress } from "@/src/contexts/ProgressContext";
import { PdfPagePreview } from "@/components/ui/PdfPagePreview";

export default function RotatePdfClient() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rotateAll, setRotateAll] = useState(true);
  const [allAngle, setAllAngle] = useState(90);
  const [pageAngles, setPageAngles] = useState<number[]>([]);
  const [error, setError] = useState("");
  const { createUrl } = useObjectUrlManager();
  
  const { state: progressState, startProcessing, setStage, setProgress, finishProcessing } = useProgress();
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const loadFile = async (f: File) => {
    setFile(f);
    setError("");
    try {
      const bytes = await f.arrayBuffer();
      const count = await workerManager.getPdfPageCount(bytes.slice(0));
      setPageCount(count);
      setPageAngles(Array(count).fill(0));
    } catch {
      setPageCount(0);
      setPageAngles([]);
      setError("Failed to read PDF page structure.");
    }
  };

  const rotate = async () => {
    if (!file) { setError("Please select a PDF file."); return; }
    
    const controller = new AbortController();
    abortControllerRef.current = controller;
    startProcessing("heavy");
    setStage("Preparing to rotate...");
    setProgress(0);
    setError("");

    try {
      const bytes = await file.arrayBuffer();
      const normalizedAngles = pageAngles.length === pageCount ? pageAngles : Array(pageCount).fill(0);
      if (pageAngles.length !== pageCount) setPageAngles(normalizedAngles);
      
      const outBytes = await workerManager.rotatePdf(
        bytes,
        rotateAll,
        allAngle,
        normalizedAngles,
        (p) => {
          setStage(p.message || "Rotating...");
          setProgress(p.percent);
        },
        controller.signal
      );
      
      const blob = new Blob([outBytes as BlobPart], { type: "application/pdf" });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.pdf$/i, "") + "-rotated.pdf";
      a.click();
      finishProcessing(true);
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error("Failed to rotate PDF.");
      if (err.message === "Task cancelled" || err.name === "AbortError") {
        setError("Rotate cancelled.");
      } else {
        setError(err.message || "Failed to rotate PDF.");
      }
      finishProcessing(false, err);
    } finally {
      abortControllerRef.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        onFilesSelected={(files) => { const f = files[0]; if (f) loadFile(f); }}
        accept=".pdf,application/pdf"
        multiple={false}
        title={file ? file.name : "Select PDF File"}
        subtitle={file ? `${pageCount > 0 ? `${pageCount} pages · ` : ""}${(file.size / 1024).toFixed(0)} KB` : "Drag and drop your PDF here"}
      />

      <div className="bg-surface border border-border p-6 md:p-8 rounded-4xl shadow-sm space-y-6">
        <Checkbox
          label="Rotate all pages by the same angle"
          checked={rotateAll}
          onChange={e => setRotateAll(e.target.checked)}
        />

        {rotateAll ? (
          <div className="space-y-4">
            <span className="text-sm font-bold text-text-2 block">Rotation Angle</span>
            <div className="flex gap-3 flex-wrap" role="group" aria-label="Rotation angle presets">
              {[90, 180, 270, -90].map(a => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAllAngle(a)}
                  aria-pressed={allAngle === a}
                  className={`min-h-11 px-6 py-3 rounded-xl text-sm font-bold transition-all ${allAngle === a ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-bg border border-border text-text-3 hover:border-primary hover:text-primary"}`}
                >
                  {a === -90 ? "−90° (CCW)" : `${a}° CW`}
                </button>
              ))}
            </div>
          </div>
        ) : (
          pageCount > 0 && (
            <div className="space-y-4">
              <span className="text-sm font-bold text-text-2 block">Per-page rotation (click any page to rotate +90°)</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 max-h-96 overflow-y-auto pr-2 custom-scrollbar p-2">
                {Array.from({ length: pageCount }, (_, i) => {
                  const angle = pageAngles[i] ?? 0;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        const next = [...pageAngles];
                        next[i] = ((next[i] ?? 0) + 90) % 360;
                        setPageAngles(next);
                      }}
                      aria-label={`Rotate page ${i + 1}, current angle ${angle} degrees`}
                      className="flex flex-col items-center gap-3 bg-bg border border-border rounded-2xl p-4 cursor-pointer hover:border-primary transition-colors group text-left"
                    >
                      <div className="relative w-full aspect-[1/1.4] bg-surface flex items-center justify-center overflow-hidden rounded-xl border border-border/50 group-hover:shadow-md transition-shadow">
                        {file && <PdfPagePreview file={file} pageIndex={i + 1} width={120} rotation={angle} className="max-w-full max-h-full object-contain" />}
                      </div>
                      <div className="flex flex-col items-center">
                        <span className="text-xs font-bold uppercase tracking-wider text-text-3 group-hover:text-primary transition-colors">Page {i + 1}</span>
                        <span className="text-xs font-medium text-text-4">{angle}°</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )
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
          onClick={rotate}
          disabled={!file || progressState.isProcessing}
          className="flex-1 min-h-12 py-4 bg-primary text-white font-black rounded-xl hover:scale-102 active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 shadow-lg shadow-primary/20"
        >
          {progressState.isProcessing ? "Rotating…" : "Rotate & Download"}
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
