// src/tool-engine/core/ActionBar.tsx
"use client";

import React, { useState } from "react";
import { RefreshCcw, Share2, Download, Copy } from "lucide-react";
import type { ToolResult } from "../types/ToolResult";
import type { ToolConfig } from "../types/ToolConfig";
import { useDownload } from "../hooks/useDownload";
import { CopyButton } from "@/components/ui/CopyButton";
import { useToast } from "@/components/ui/Toast";
import { copyToClipboard } from "@/src/lib/clipboard";
import { ClipboardFallbackModal } from "@/components/ui/ClipboardFallbackModal";

interface ActionBarProps {
  result: ToolResult | null;
  config: ToolConfig;
  onReset: () => void;
}

export function ActionBar({ result, config, onReset }: ActionBarProps) {
  const { download } = useDownload();
  const { toast } = useToast();
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  if (!result || result.status !== "success") return null;

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({
          title: `KV - ${config.name}`,
          url,
        });
      } else {
        throw new Error("Share not supported");
      }
    } catch {
      const ok = await copyToClipboard(url);
      if (ok) {
        toast("Link copied to clipboard", "success");
      } else {
        setFallbackUrl(url);
      }
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-500 delay-150 fill-mode-both mt-4">
      {config.capabilities.downloadable && result.outputType !== "download" && result.blob && (
        <button
          onClick={() => download(result)}
          className="flex items-center gap-2 px-6 py-3 bg-brand-primary text-white rounded-xl text-tiny font-bold uppercase tracking-widest-sm hover:scale-105 active:scale-95 transition-all shadow-lg shadow-brand-primary/20"
        >
          <Download className="w-4 h-4" />
          Download
        </button>
      )}

      {result.outputType === "text" && result.text && (
        <CopyButton 
          text={result.text} 
          className="px-6 py-3 bg-mat-raised border border-mat-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-2 hover:bg-mat-hover hover:text-text transition-colors shadow-mat-shine"
          label="Copy Result"
        />
      )}

      <button
        onClick={onReset}
        className="flex items-center gap-2 px-6 py-3 bg-mat-raised border border-mat-border rounded-xl text-tiny font-bold uppercase tracking-widest-sm text-text-2 hover:bg-mat-hover hover:text-text transition-colors shadow-mat-shine ml-auto"
      >
        <RefreshCcw className="w-4 h-4" />
        Process Another
      </button>

      <button
        onClick={handleShare}
        className="flex items-center gap-2 px-4 py-3 bg-mat-raised border border-mat-border rounded-xl text-text-3 hover:bg-mat-hover hover:text-brand-primary transition-colors shadow-mat-shine"
        aria-label="Share Tool"
      >
        <Share2 className="w-4 h-4" />
      </button>
      <ClipboardFallbackModal
        isOpen={fallbackUrl !== null}
        text={fallbackUrl || ""}
        title="Share Tool Link"
        onClose={() => setFallbackUrl(null)}
      />
    </div>
  );
}
