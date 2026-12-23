"use client";
import { useState, useCallback } from "react";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { DropZone } from "@/components/ui/DropZone";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { workerManager } from "@/src/workers/manager";
import { formatError } from "@/src/lib/formatError";
import { Loader2, FileJson } from "lucide-react";

interface BookmarkNode {
  title: string;
  bold?: boolean;
  italic?: boolean;
  color?: Uint8ClampedArray;
  items: BookmarkNode[];
}

export default function PdfBookmarksClient() {
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [bookmarks, setBookmarks] = useState<BookmarkNode[] | null>(null);
  const [error, setError] = useState("");

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    const f = files[0];
    if (!f) return;
    
    setFile(f);
    setBookmarks(null);
    setError("");
    setIsProcessing(true);
    setProgressText("Loading PDF...");

    try {
      const bytes = await f.arrayBuffer();
      const results = await workerManager.getPdfBookmarks(bytes, (p) => {
        setProgressText(p.message || "Processing...");
      });
      
      setBookmarks(results);
      if (results.length === 0) {
        setError("No bookmarks/outline found in this PDF.");
      }
    } catch (e: any) {
      setError(formatError(e) || "Failed to extract bookmarks.");
    } finally {
      setIsProcessing(false);
      setProgressText("");
    }
  }, []);

  const exportJson = () => {
    if (!bookmarks) return;
    const jsonStr = JSON.stringify(bookmarks, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = createUrl(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file?.name.replace(/\.pdf$/i, "") + "-bookmarks.json";
    a.click();
    setTimeout(() => revokeUrl(url), 1000);
  };

  const exportText = () => {
    if (!bookmarks) return;
    
    let textOut = "";
    const traverse = (nodes: BookmarkNode[], depth: number) => {
      for (const node of nodes) {
        textOut += "  ".repeat(depth) + "- " + node.title + "\n";
        if (node.items && node.items.length > 0) {
          traverse(node.items, depth + 1);
        }
      }
    };
    traverse(bookmarks, 0);

    const blob = new Blob([textOut], { type: "text/plain" });
    const url = createUrl(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file?.name.replace(/\.pdf$/i, "") + "-bookmarks.txt";
    a.click();
    setTimeout(() => revokeUrl(url), 1000);
  };

  const renderBookmarks = (nodes: BookmarkNode[], depth = 0) => {
    return (
      <ul className={`space-y-1 ${depth > 0 ? "ml-6 border-l border-border pl-4 mt-1" : ""}`}>
        {nodes.map((node, i) => (
          <li key={i} className="text-sm">
            <div className={`py-1.5 ${node.bold ? "font-bold text-text" : "text-text-2"} ${node.italic ? "italic" : ""}`}>
              {node.title}
            </div>
            {node.items && node.items.length > 0 && renderBookmarks(node.items, depth + 1)}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="space-y-8">
      <PrivacyBadge message="Local processing – No files uploaded to servers" />

      <DropZone
        onFilesSelected={handleFiles}
        accept=".pdf,application/pdf"
        multiple={false}
        title={file ? file.name : "Drop a PDF here or click to select"}
        description={file ? `${(file.size / 1024).toFixed(0)} KB` : "View and export PDF bookmarks (outline)"}
        icon={<div className="text-4xl">{file ? "📄" : "📑"}</div>}
      />

      {error && (
        <div role="alert" className="p-4 bg-error/10 border border-error/20 rounded-xl text-error text-sm font-bold">
          {error}
        </div>
      )}

      {isProcessing && (
        <div role="status" aria-live="polite" className="p-4 bg-surface border border-border rounded-xl flex items-center justify-center gap-3 text-sm text-text-3 font-bold uppercase tracking-widest">
          <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
          {progressText}
        </div>
      )}

      {bookmarks && bookmarks.length > 0 && (
        <div aria-live="polite" className="bg-surface border border-border rounded-3xl shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-border bg-bg flex items-center justify-between">
            <h2 className="font-black text-text-2 text-xs uppercase tracking-widest">Document Outline</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportText}
                className="min-h-11 px-3 py-1.5 bg-surface-elevated hover:bg-border border border-border text-text text-xs font-bold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Export TXT
              </button>
              <button
                type="button"
                onClick={exportJson}
                className="min-h-11 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <FileJson className="w-3.5 h-3.5" aria-hidden="true" /> Export JSON
              </button>
            </div>
          </div>
          <div className="p-6 max-h-[500px] overflow-y-auto">
            {renderBookmarks(bookmarks)}
          </div>
        </div>
      )}
    </div>
  );
}
