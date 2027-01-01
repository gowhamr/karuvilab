"use client";

import { memo, useEffect, useState } from "react";
import { getHistory, clearAllHistory } from "@/src/lib/db";
import { History, Trash2, ExternalLink, Calendar } from "lucide-react";
import Link from "next/link";
import { ALL_TOOLS } from "@/src/tool-registry";
import { useToast } from "@/components/ui/Toast";

export const HistorySection = memo(function HistorySection() {
  const [history, setHistory] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      const data = await getHistory(undefined, 100);
      if (active) {
        setHistory(data);
        setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const { toast } = useToast();

  const clearHistory = async () => {
    toast("Are you sure you want to clear all calculation history?", "warn", {
      label: "Clear",
      onClick: async () => {
        try {
          await clearAllHistory();
          setHistory([]);
          toast("History cleared successfully.", "success");
        } catch (error) {
          console.error("Failed to clear history:", error);
          toast("Failed to clear history. Please try again.", "error");
        }
      }
    });
  };

  if (isLoading) return <div className="animate-pulse space-y-4">
    {[1,2,3].map(i => <div key={i} className="h-24 bg-surface rounded-2xl" />)}
  </div>;

  if (history.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center text-text-4">
          <History className="w-8 h-8" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-lg font-black">No History Yet</h3>
          <p className="text-sm text-text-4">Your saved calculations will appear here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-tiny font-bold uppercase tracking-widest-sm text-text-4">{history.length} Recent Saved Calculations</h3>
        <button 
          type="button"
          onClick={clearHistory}
          className="min-h-11 px-3 rounded-lg text-tiny font-bold uppercase tracking-widest-sm text-red-500 hover:underline flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
          Clear All
        </button>
      </div>

      <div className="grid gap-3">
        {history.map((item) => {
          const tool = ALL_TOOLS.find(t => t.id === item.toolId);
          return (
            <div 
              key={item.id} 
              className="group bg-surface border border-border rounded-2xl p-4 hover:border-blue transition-all relative overflow-hidden"
            >
              <div className="flex items-start justify-between relative z-content">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-tiny font-bold uppercase tracking-widest-sm text-blue bg-blue/5 px-2 py-0.5 rounded">
                      {tool?.name || item.toolId}
                    </span>
                    <span className="text-xs font-bold text-text-4 flex items-center gap-1">
                      <Calendar className="w-3 h-3" aria-hidden="true" />
                      {new Date(item.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <h4 className="font-bold text-text group-hover:text-blue transition-colors">
                    {item.label}
                  </h4>
                  <div className="text-xs text-text-3 font-medium line-clamp-1">
                    {JSON.stringify(item.data?.result ?? item.data ?? {}).replace(/[{}"[\]]/g, '').replace(/,/g, ' | ')}
                  </div>
                </div>
                
                <Link 
                  href={tool?.href || '/all-tools/'}
                  aria-label={`Open ${tool?.name || item.label || 'tool'}`}
                  className="min-w-11 min-h-11 w-11 h-11 rounded-xl bg-bg border border-border flex items-center justify-center text-text-2 hov:text-accent-text hov:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
