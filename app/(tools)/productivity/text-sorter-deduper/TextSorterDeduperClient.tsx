"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { SortAsc, SortDesc, Trash2, Shuffle, ArrowUpDown, ListFilter, Trash, Undo2 } from "lucide-react";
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
  const [prevInput, setPrevInput] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stats = useMemo(() => getLineStatsSync(input), [input]);

  const executeAction = async (
    actionFn: (text: string) => Promise<string>,
    actionName: string
  ) => {
    if (!input.trim()) {
      toast("Input is empty", "warn");
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    try {
      const result = await actionFn(input);
      if (controller.signal.aborted) return;
      setPrevInput(input);
      setOutput(result);
      toast(`${actionName} applied`, "success");
    } catch {
      if (!controller.signal.aborted) {
        toast(`Failed to apply ${actionName}`, "error");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  };

  const handleSortAZ = () => void executeAction(sortLinesAZ, "Sorted A-Z");
  const handleSortZA = () => void executeAction(sortLinesZA, "Sorted Z-A");
  const handleSortLength = () => void executeAction(sortLinesByLength, "Sorted by Length");
  const handleReverse = () => void executeAction(reverseLines, "Reversed");
  const handleTrim = () => void executeAction(trimLines, "Whitespace trimmed");

  const handleDedupe = async () => {
    if (!input.trim()) {
      toast("Input is empty", "warn");
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    try {
      const result = await dedupeLines(input);
      if (controller.signal.aborted) return;
      setPrevInput(input);
      setOutput(result.text);
      if (result.removedCount > 0) {
        toast(`Removed ${result.removedCount} duplicate(s)`, "success");
      } else {
        toast("No duplicates found", "info");
      }
    } catch {
      if (!controller.signal.aborted) {
        toast("Failed to deduplicate", "error");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  };

  const handleShuffle = () => {
    if (!input.trim()) {
      toast("Input is empty", "warn");
      return;
    }
    const lines = input.replace(/\r\n/g, "\n").split("\n").filter((l) => l.trim() !== "");
    const shuffled = [...lines];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = shuffled[i]!;
      shuffled[i] = shuffled[j]!;
      shuffled[j] = tmp;
    }
    setPrevInput(input);
    setOutput(shuffled.join("\n"));
    toast("Shuffled randomly", "success");
  };

  const applyOutputToInput = () => {
    if (!output) return;
    setPrevInput(input);
    setInput(output);
    toast("Applied output to input for chaining", "info");
  };

  const undoInput = () => {
    if (prevInput === null) return;
    setInput(prevInput);
    setPrevInput(null);
    toast("Restored previous input", "info");
  };

  const clearAll = () => {
    setPrevInput(input || null);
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
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleSortAZ}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-primary transition-all text-sm font-bold disabled:opacity-50"
            >
              <SortAsc className="w-4 h-4" /> A-Z
            </button>
            <button
              type="button"
              onClick={handleSortZA}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-primary transition-all text-sm font-bold disabled:opacity-50"
            >
              <SortDesc className="w-4 h-4" /> Z-A
            </button>
            <button
              type="button"
              onClick={() => void handleDedupe()}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-primary/10 border border-primary/30 text-primary rounded-xl hover:bg-primary/20 transition-all text-sm font-bold disabled:opacity-50"
            >
              <ListFilter className="w-4 h-4" /> Dedupe
            </button>
            <button
              type="button"
              onClick={handleShuffle}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-primary transition-all text-sm font-bold disabled:opacity-50"
            >
              <Shuffle className="w-4 h-4" /> Shuffle
            </button>
            <button
              type="button"
              onClick={handleSortLength}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-primary transition-all text-sm font-bold disabled:opacity-50"
            >
              <ArrowUpDown className="w-4 h-4" /> Length
            </button>
            <button
              type="button"
              onClick={handleReverse}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-primary transition-all text-sm font-bold disabled:opacity-50"
            >
              <ArrowUpDown className="w-4 h-4" /> Reverse
            </button>
            <button
              type="button"
              onClick={handleTrim}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-bg border border-border rounded-xl hover:border-primary transition-all text-sm font-bold disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" /> Trim
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={isProcessing}
              className="min-h-11 flex items-center justify-center gap-2 p-3 bg-error/10 border border-error/30 text-error rounded-xl hover:bg-error/20 transition-all text-sm font-bold disabled:opacity-50"
            >
              <Trash className="w-4 h-4" /> Clear
            </button>
          </div>
          {(output || prevInput !== null) && (
            <div className="flex flex-wrap gap-2">
              {output && (
                <button
                  type="button"
                  onClick={applyOutputToInput}
                  className="min-h-11 px-4 py-2 rounded-xl bg-surface border border-border text-xs font-bold hover:border-primary transition-colors"
                >
                  Use Output as Input
                </button>
              )}
              {prevInput !== null && (
                <button
                  type="button"
                  onClick={undoInput}
                  className="min-h-11 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface border border-border text-xs font-bold hover:border-primary transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" /> Undo Last Input Change
                </button>
              )}
            </div>
          )}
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
              <div className="text-xl font-black text-primary">{stats.unique}</div>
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
