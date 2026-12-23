"use client";

import { useState } from "react";
import { Share2, Save, Download, FileText } from "lucide-react";
import { CopyButton } from "./CopyButton";
import { useToast } from "./Toast";
import { addToHistory } from "@/src/lib/db";
import { copyToClipboard } from "@/src/lib/clipboard";
import { ClipboardFallbackModal } from "./ClipboardFallbackModal";

interface CalculatorActionBarProps {
  summary: string;
  toolId: string;
  historyLabel: string;
  historyData: Record<string, any>;
  onExport?: () => void;
  showProjection?: boolean;
  onToggleProjection?: () => void;
}

export function CalculatorActionBar({
  summary,
  toolId,
  historyLabel,
  historyData,
  onExport,
  showProjection,
  onToggleProjection
}: CalculatorActionBarProps) {
  const { toast } = useToast();
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const ok = await copyToClipboard(url);
    if (ok) {
      toast("Link copied to clipboard!");
    } else {
      setFallbackUrl(url);
    }
  };

  const handleSaveHistory = async () => {
    await addToHistory(toolId, historyLabel, historyData);
    toast("Calculation saved to history");
  };

  return (
    <div className="bg-surface border border-border p-4 rounded-xl flex flex-wrap items-center justify-between gap-3" role="toolbar" aria-label="Tool actions">
      <div className="flex flex-wrap gap-2">
        <CopyButton text={summary} label="Summary" />
        <button
          type="button"
          onClick={handleShare}
          className="min-h-11 flex items-center gap-2 px-3.5 py-2 text-sm font-bold bg-surface border border-border rounded-lg hover:border-blue hover:text-blue transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          title="Share Result URL"
          aria-label="Share current calculation link"
        >
          <Share2 className="w-4 h-4" aria-hidden="true" />
          <span>Share</span>
        </button>
        <button
          type="button"
          onClick={handleSaveHistory}
          className="min-h-11 flex items-center gap-2 px-3.5 py-2 text-sm font-bold bg-surface border border-border rounded-lg hover:border-blue hover:text-blue transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          title="Save to History"
          aria-label="Save calculation to local history"
        >
          <Save className="w-4 h-4" aria-hidden="true" />
          <span>Save</span>
        </button>
        {onToggleProjection && (
          <button
            type="button"
            onClick={onToggleProjection}
            className="min-h-11 flex items-center gap-2 px-3.5 py-2 text-sm font-bold bg-surface border border-border rounded-lg hover:border-blue hover:text-blue transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            aria-label={showProjection ? "Hide data projection" : "Show data projection"}
            aria-expanded={showProjection}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>{showProjection ? "Hide" : "Show"} Projection</span>
          </button>
        )}
      </div>
      {onExport && showProjection && (
        <button
          type="button"
          onClick={onExport}
          className="min-h-11 flex items-center gap-2 px-3.5 py-2 text-xs font-bold uppercase tracking-wider bg-blue text-white rounded-lg hover:bg-blue/90 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          aria-label="Export projection data as CSV"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      )}
      <ClipboardFallbackModal
        isOpen={fallbackUrl !== null}
        text={fallbackUrl || ""}
        title="Share Link"
        onClose={() => setFallbackUrl(null)}
      />
    </div>
  );
}
