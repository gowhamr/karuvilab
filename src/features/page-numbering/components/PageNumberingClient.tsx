"use client";
import { useState, useId } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { SliderField } from "@/components/ui/SliderField";
import { DropZone } from "@/components/ui/DropZone";
import { logger } from "@/src/lib/logger";

type Position = "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";

export default function PageNumberingClient() {
  const prefixId = useId();
  const startId = useId();
  const suffixId = useId();
  const colorId = useId();
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [startNum, setStartNum] = useState(1);
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [position, setPosition] = useState<Position>("bottom-center");
  const [fontSize, setFontSize] = useState(12);
  const [color, setColor] = useState("#333333");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [includeTotal, setIncludeTotal] = useState(false);

  const inputClass = "w-full min-h-11 px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none transition-colors";
  const POSITIONS: Position[] = ["bottom-center","bottom-right","bottom-left","top-center","top-right","top-left"];

  const handleFileChange = async (f?: File | null) => {
    setError("");
    if (!f) {
      setFile(null);
      setTotalPages(null);
      return;
    }
    setFile(f);
    try {
      const { workerManager } = await import("@/src/workers/manager");
      const bytes = await f.arrayBuffer();
      const count = await workerManager.getPdfPageCount(bytes);
      setTotalPages(count);
    } catch (e) {
      logger.error("Failed to get total pages", { toolId: "page-numbering", error: e });
      setTotalPages(null);
      setError("Could not read PDF page count; page numbering can still run without total pages.");
    }
  };


  const addNumbers = async () => {
    if (!file) { setError("Please select a PDF file."); return; }
    setProcessing(true);
    setError("");
    try {
      const { workerManager } = await import("@/src/workers/manager");
      const bytes = await file.arrayBuffer();
      
      const finalSuffix = includeTotal && totalPages ? `${suffix} of ${totalPages}` : suffix;
      const outBytes = await workerManager.addPageNumbersToPdf(bytes, {
        startNum,
        prefix,
        suffix: finalSuffix,
        position,
        fontSize,
        colorHex: color,
      });

      const blob = new Blob([outBytes as BlobPart], { type: "application/pdf" });
      const url = createUrl(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name.replace(/\.pdf$/i, "") + "-numbered.pdf";
      a.click();
      setTimeout(() => revokeUrl(url), 1000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to add page numbers.");
    }
    setProcessing(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <DropZone
            onFilesSelected={(files) => handleFileChange(files[0])}
            accept=".pdf,application/pdf"
            multiple={false}
            title={file ? file.name : "Select PDF File"}
            subtitle={file ? `${(file.size / 1024).toFixed(0)} KB` : "Drag and drop your PDF here"}
          />

          <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-4">
            <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider">Settings</h2>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor={prefixId} className="text-sm font-medium">Prefix</label>
                <input id={prefixId} type="text" className={inputClass} value={prefix} onChange={e => setPrefix(e.target.value)} placeholder="Page " />
              </div>
              <div className="space-y-1">
                <label htmlFor={startId} className="text-sm font-medium">Start #</label>
                <input
                  id={startId}
                  type="number"
                  className={`${inputClass} tabular-nums`}
                  value={startNum}
                  min={0}
                  onChange={e => {
                    const n = parseInt(e.target.value, 10);
                    setStartNum(Number.isFinite(n) && n >= 0 ? n : 0);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={suffixId} className="text-sm font-medium">Suffix</label>
                <input id={suffixId} type="text" className={inputClass} value={suffix} onChange={e => setSuffix(e.target.value)} placeholder="" />
              </div>
              <div className="col-span-3 flex items-center gap-2 mt-1">
                <input
                  type="checkbox"
                  id="includeTotal"
                  checked={includeTotal}
                  onChange={(e) => setIncludeTotal(e.target.checked)}
                  disabled={!totalPages}
                  className="rounded border-border text-primary focus:ring-border-focus cursor-pointer disabled:opacity-50"
                />
                <label htmlFor="includeTotal" className={`text-sm font-medium ${!totalPages ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                  Include total pages (e.g. Page 1 {suffix} of {totalPages || 'N'})
                </label>
              </div>
            </div>

            <div className="space-y-1">
              <span id="page-num-pos-label" className="text-sm font-medium block">Position</span>
              <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="page-num-pos-label">
                {POSITIONS.map(p => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={position === p}
                    onClick={() => setPosition(p)}
                    className={`min-h-11 py-2 rounded-xl text-xs font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${position === p ? "bg-primary text-primary-foreground" : "bg-bg border border-border text-text-3 hover:border-primary"}`}
                  >
                    {p.replace("-", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <SliderField
                id="fontSize"
                label="Font Size"
                min={8}
                max={24}
                value={fontSize}
                onChange={setFontSize}
                format={v => `${v}px`}
              />
              <div className="space-y-1">
                <label htmlFor={colorId} className="text-sm font-medium">Color</label>
                <div className="flex items-center gap-2">
                  <input id={colorId} type="color" value={color} onChange={e => setColor(e.target.value)} className="w-11 h-11 rounded-lg border border-border cursor-pointer" />
                  <input type="text" aria-label="Hex color value" className="flex-1 min-h-11 px-3 py-2 bg-bg border border-border rounded-xl font-mono text-xs focus:ring-2 focus:ring-border-focus outline-none" value={color} onChange={e => setColor(e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-3">
          <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider">Preview</h2>
          <div className="bg-white border border-border rounded-xl aspect-[3/4] relative overflow-hidden">
            <div className="absolute inset-4 border-2 border-dashed border-border rounded flex items-center justify-center">
              <span className="text-text-4 text-xs">Page content</span>
            </div>
            <div
              className="absolute text-xs font-mono tabular-nums"
              style={{
                color,
                fontSize: `${Math.max(8, fontSize * 0.7)}px`,
                ...(position === "bottom-center" ? { bottom: 8, left: "50%", transform: "translateX(-50%)" } :
                    position === "bottom-right" ? { bottom: 8, right: 8 } :
                    position === "bottom-left" ? { bottom: 8, left: 8 } :
                    position === "top-center" ? { top: 8, left: "50%", transform: "translateX(-50%)" } :
                    position === "top-right" ? { top: 8, right: 8 } :
                    { top: 8, left: 8 }),
              }}
            >
              {`${prefix}${startNum}${includeTotal && totalPages ? `${suffix} of ${totalPages}` : suffix}`}
            </div>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-xl text-error text-sm font-medium">{error}</div>}

      <button
        type="button"
        onClick={addNumbers}
        disabled={!file || processing}
        className="w-full min-h-11 py-4 bg-primary text-primary-foreground font-bold rounded-xl hover:scale-102 active:scale-98 transition-transform disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        {processing ? "Adding page numbers…" : "Add Page Numbers & Download"}
      </button>
    </div>
  );
}
