"use client";

import React, { useState, useMemo } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { SortAsc, SortDesc, Trash2, Shuffle, ArrowUpDown, ListFilter, Trash } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import {
  sortLinesAZ,
  sortLinesZA,
  sortLinesByLength,
  reverseLines,
  trimLines,
  dedupeLines,
  getLineStatsSync,
} from "@/src/lib/text-sorter-utils";

export default function TextSorterDeduperClient() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const { toast } = useToast();

  const stats = useMemo(() => getLineStatsSync(input), [input]);

  const executeAction = async (
    actionFn: (text: string) => Promise<string>,
    actionName: string
  ) => {
    if (!input.trim()) {
      toast("Input is empty", "warn");
      return;
    }
    setIsProcessing(true);
    try {
      const result = await actionFn(input);
      setInput(result);
      setOutput(result);
      toast(`${actionName} applied`, "success");
    } catch {
      toast(`Failed to apply ${actionName}`, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSortAZ = () => executeAction(sortLinesAZ, "Sorted A-Z");
  const handleSortZA = () => executeAction(sortLinesZA, "Sorted Z-A");
  const handleSortLength = () => executeAction(sortLinesByLength, "Sorted by Length");
  const handleReverse = () => executeAction(reverseLines, "Reversed");
  const handleTrim = () => executeAction(trimLines, "Whitespace trimmed");

  const handleDedupe = async () => {
    if (!input.trim()) {
      toast("Input is empty", "warn");
      return;
    }
    setIsProcessing(true);
    try {
      const result = await dedupeLines(input);
      setInput(result.text);
      setOutput(result.text);
      if (result.removedCount > 0) {
        toast(`Removed ${result.removedCount} duplicate(s)`, "success");
      } else {
        toast("No duplicates found", "info");
      }
    } catch {
      toast("Failed to deduplicate", "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleShuffle = () => {
    if (!input.trim()) {
      toast("Input is empty", "warn");
      return;
    }
    const lines = input.split("\n").filter((l) => l.trim() !== "");
    const shuffled = [...lines].sort(() => Math.random() - 0.5);
    const result = shuffled.join("\n");
    setInput(result);
    setOutput(result);
    toast("Shuffled applied", "success");
  };

  const clearAll = () => {
    setInput("");
    setOutput("");
    toast("Cleared", "info");
  };

  return (
    <ToolWorkspace
      input={
        <ToolInput
          label="Input Text (One item per line)"
          rows={12}
          value={input}
          onChange={setInput}
          placeholder="Paste your list here..."
          mono
        />
      }
      optionsPanel={
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={handleSortAZ}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-blue transition-all text-sm font-bold disabled:opacity-50"
          >
            <SortAsc className="w-4 h-4" /> A-Z
          </button>
          <button
            onClick={handleSortZA}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-blue transition-all text-sm font-bold disabled:opacity-50"
          >
            <SortDesc className="w-4 h-4" /> Z-A
          </button>
          <button
            onClick={handleDedupe}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-blue/10 border border-blue/30 text-blue rounded-xl hover:bg-blue/20 transition-all text-sm font-bold disabled:opacity-50"
          >
            <ListFilter className="w-4 h-4" /> Dedupe
          </button>
          <button
            onClick={handleShuffle}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-blue transition-all text-sm font-bold disabled:opacity-50"
          >
            <Shuffle className="w-4 h-4" /> Shuffle
          </button>
          <button
            onClick={handleSortLength}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-blue transition-all text-sm font-bold disabled:opacity-50"
          >
            <ArrowUpDown className="w-4 h-4" /> Length
          </button>
          <button
            onClick={handleReverse}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-blue transition-all text-sm font-bold disabled:opacity-50"
          >
            <ArrowUpDown className="w-4 h-4" /> Reverse
          </button>
          <button
            onClick={handleTrim}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-blue transition-all text-sm font-bold disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" /> Trim
          </button>
          <button
            onClick={clearAll}
            disabled={isProcessing}
            className="flex items-center justify-center gap-2 p-3 bg-error/10 border border-error/30 text-error rounded-xl hover:bg-error/20 transition-all text-sm font-bold disabled:opacity-50"
          >
            <Trash className="w-4 h-4" /> Clear
          </button>
        </div>
      }
      output={
        <>
          <ToolResultArea value={output} label="Processed Output" />

          <div className="grid grid-cols-3 gap-4 mt-4">
            <div className="p-4 bg-bg border border-border rounded-2xl">
              <div className="text-xs font-black text-text-muted uppercase tracking-widest">
                Total
              </div>
              <div className="text-xl font-black">{stats.total}</div>
            </div>
            <div className="p-4 bg-bg border border-border rounded-2xl">
              <div className="text-xs font-black text-text-muted uppercase tracking-widest">
                Unique
              </div>
              <div className="text-xl font-black text-blue">{stats.unique}</div>
            </div>
            <div className="p-4 bg-bg border border-border rounded-2xl">
              <div className="text-xs font-black text-text-muted uppercase tracking-widest">
                Duplicates
              </div>
              <div className="text-xl font-black text-error">{stats.duplicates}</div>
            </div>
          </div>
        </>
      }
    />
  );
}
