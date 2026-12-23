"use client";

import { useState, useMemo } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { b64EncodeUtf8, b64DecodeUtf8 } from "@/src/utils";
import { DropZone } from "@/components/ui/DropZone";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { base64ToBlob } from "@/src/lib/utils";
import { Download, Loader2, AlertCircle, FileCode } from "lucide-react";

function toBase64(text: string, urlSafe: boolean): string {
  try {
    const b64 = b64EncodeUtf8(text);
    return urlSafe ? b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "") : b64;
  } catch (e) {
    throw new Error("Encoding failed");
  }
}

function fromBase64(b64: string): string {
  try {
    return b64DecodeUtf8(b64);
  } catch (e) {
    throw new Error("Invalid Base64 input");
  }
}

export default function Base64Client() {
  const [tab, setTab] = useState<"encode" | "decode">("encode");
  const [inputType, setInputType] = useState<"text" | "file">("text");
  
  // Text state
  const [input, setInput] = useState("");
  const [urlSafe, setUrlSafe] = useState(false);

  // File state
  const { createUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [fileResult, setFileResult] = useState<{ blob: Blob; name: string } | null>(null);
  const [fileError, setFileError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  // Text Logic
  const { output, error } = useMemo(() => {
    if (inputType !== "text" || !input) return { output: "", error: "" };
    if (input.length > 5 * 1024 * 1024) return { output: "", error: "Input text exceeds 5MB limit" };
    if (tab === "encode") {
      try {
        return { output: toBase64(input, urlSafe), error: "" };
      } catch (e: any) {
        return { output: "", error: e.message };
      }
    } else {
      try {
        return { output: fromBase64(input), error: "" };
      } catch (e: any) {
        return { output: "", error: e.message };
      }
    }
  }, [input, tab, urlSafe, inputType]);

  const handleDownloadText = () => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/plain" });
    const url = createUrl(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = tab === "encode" ? "encoded.b64.txt" : "decoded.txt";
    a.click();
  };

  // File Logic
  const handleFileProcess = async () => {
    if (!file) return;
    setIsProcessing(true);
    setFileError("");
    setFileResult(null);

    try {
      if (tab === "encode") {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const chunks: string[] = [];
        const CHUNK_SIZE = 0x8000;
        for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
          chunks.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE)));
        }
        let b64 = btoa(chunks.join(""));
        if (urlSafe) {
          b64 = b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
        }
        const blob = new Blob([b64], { type: "text/plain" });
        setFileResult({ blob, name: file.name + ".b64.txt" });
      } else {
        const text = await file.text();
        const blob = base64ToBlob(text, "application/octet-stream");
        
        let outName = file.name.replace(/\.b64\.txt$|\.txt$/, "");
        if (outName === file.name) outName += ".decoded.bin";
        
        setFileResult({ blob, name: outName });
      }
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : "File processing failed");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileDownload = () => {
    if (!fileResult) return;
    const url = createUrl(fileResult.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileResult.name;
    a.click();
  };

  return (
    <ToolWorkspace
      tabs={{
        activeId: tab,
        onChange: (t) => { 
          setTab(t as "encode" | "decode"); 
          setFile(null);
          setFileResult(null); 
          setFileError(""); 
          setInput(""); 
        },
        options: [
          { id: "encode", label: "Encode" },
          { id: "decode", label: "Decode" }
        ]
      }}
      optionsPanel={
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-text-2">Input mode</h2>
            <SegmentedControl
              options={[
                { id: "text", label: "Text" },
                { id: "file", label: "File" }
              ]}
              activeId={inputType}
              onChange={(id) => setInputType(id as "text" | "file")}
              aria-label="Input mode"
            />
          </div>

          <label className="flex items-center gap-3 min-h-11 cursor-pointer select-none group w-fit">
            <input
              type="checkbox"
              checked={urlSafe}
              onChange={(e) => setUrlSafe(e.target.checked)}
              className="sr-only peer"
            />
            <span
              aria-hidden="true"
              className={`w-6 h-6 rounded-sm border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-border-focus peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface ${urlSafe ? "bg-primary border-primary text-white" : "border-border-strong bg-bg"}`}
            >
              {urlSafe && (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              )}
            </span>
            <div className="space-y-0.5">
              <span className="text-sm font-medium text-text">URL-safe Base64</span>
              <p className="text-xs text-text-muted">+→-, /→_, no padding</p>
            </div>
          </label>
        </div>
      }
      input={
        inputType === "text" ? (
          <ToolInput
            label={tab === "encode" ? "Plain Text" : "Base64 Input"}
            value={input}
            onChange={setInput}
            placeholder={tab === "encode" ? "Enter text to encode..." : "Paste Base64 string..."}
            rows={6}
            mono
            description={tab === "encode" ? "UTF-8 Supported" : "Automatic Padding"}
          />
        ) : (
          <div className="space-y-6">
            <DropZone
              onFilesSelected={(files) => {
                const f = files instanceof FileList ? files[0] : files[0];
                if (f) { 
                  if (f.size > 10 * 1024 * 1024) {
                    setFileError("File exceeds 10MB limit");
                    setFile(null);
                  } else {
                    setFile(f); setFileResult(null); setFileError(""); 
                  }
                }
              }}
              accept={tab === "encode" ? "*" : ".txt,.b64,text/plain"}
              title={file ? file.name : (tab === "encode" ? "Drop a file to encode" : "Drop a Base64 text file to decode")}
              description={file ? `${(file.size / 1024).toFixed(0)} KB` : (tab === "encode" ? "Supports any file format" : "Supports .txt, .b64")}
              icon={<div className="text-4xl">{file ? "📁" : "📄"}</div>}
            />

            {fileError && (
              <div role="alert" className="p-4 bg-danger/10 border border-danger/25 rounded-card flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm font-medium text-danger">{fileError}</p>
              </div>
            )}

            <button
              type="button"
              onClick={handleFileProcess}
              disabled={!file || isProcessing}
              className="w-full min-h-12 py-3 bg-primary hov:bg-primary-hover text-white font-medium text-sm rounded-btn active:scale-[0.985] transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus flex items-center justify-center gap-2 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span>Processing...</span>
                </>
              ) : (
                tab === "encode" ? "Encode file" : "Decode file"
              )}
            </button>
          </div>
        )
      }
      output={
        inputType === "text" ? (
          <ToolResultArea
            label={tab === "encode" ? "Base64 Output" : "Decoded Text"}
            value={output}
            error={error}
            onClear={() => setInput("")}
            onDownload={handleDownloadText}
            language={tab === "encode" ? "Base64" : "UTF-8"}
          />
        ) : (
          fileResult ? (
            <div aria-live="polite" className="flex flex-col h-full justify-center">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4 w-full sm:w-auto min-w-0">
                  <div className="w-12 h-12 shrink-0 bg-success/10 rounded-xl flex items-center justify-center">
                    <FileCode className="w-6 h-6 text-success" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-semibold text-text text-base truncate">Processing complete</h2>
                    <p className="text-xs text-text-muted truncate tabular-nums">{fileResult.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleFileDownload}
                  className="flex w-full sm:w-auto min-h-11 items-center justify-center gap-2 px-5 py-2.5 bg-success text-white rounded-btn font-medium text-sm hov:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-text-muted text-sm font-medium">
              No file processed yet
            </div>
          )
        )
      }
    />
  );
}
