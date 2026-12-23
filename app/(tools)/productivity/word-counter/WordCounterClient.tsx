"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { MetricCard } from "@/components/ui/MetricCard";
import { DropZone } from "@/components/ui/DropZone";
import { Clock, AlignLeft } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { logger } from "@/src/lib/logger";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

function countWithIntlSegmenter(text: string) {
  const trimmedText = text.trim();
  const hasSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl;

  if (!hasSegmenter) {
    const words = trimmedText ? trimmedText.split(/\s+/).length : 0;
    const charsWithSpaces = Array.from(text).length;
    const charsWithoutSpaces = Array.from(text.replace(/\s/g, "")).length;
    const sentences = trimmedText ? (trimmedText.match(/[^.!?]+(?:[.!?]+|$)/g) || []).filter(s => s.trim().length > 0).length : 0;
    const paragraphs = trimmedText ? trimmedText.split(/\n\s*\n/).filter(p => p.trim().length > 0).length : 0;
    return { words, charsWithSpaces, charsWithoutSpaces, sentences, paragraphs };
  }

  type SegmenterConstructor = new (
    locales?: string | string[],
    options?: { granularity: "grapheme" | "word" | "sentence" }
  ) => {
    segment: (input: string) => Iterable<{ segment: string; isWordLike?: boolean }>;
  };

  const Segmenter = (Intl as unknown as { Segmenter: SegmenterConstructor }).Segmenter;
  const wordSeg = new Segmenter(undefined, { granularity: "word" });
  const graphemeSeg = new Segmenter(undefined, { granularity: "grapheme" });
  const sentenceSeg = new Segmenter(undefined, { granularity: "sentence" });

  let words = 0;
  for (const s of wordSeg.segment(text)) {
    if (s.isWordLike) words++;
  }

  let charsWithSpaces = 0;
  let charsWithoutSpaces = 0;
  for (const s of graphemeSeg.segment(text)) {
    charsWithSpaces++;
    if (!/^\s+$/.test(s.segment)) charsWithoutSpaces++;
  }

  let sentences = 0;
  if (trimmedText) {
    for (const s of sentenceSeg.segment(text)) {
      if (s.segment.trim().length > 0) sentences++;
    }
  }

  const paragraphs = trimmedText ? trimmedText.split(/\n\s*\n/).filter(p => p.trim().length > 0).length : 0;
  return { words, charsWithSpaces, charsWithoutSpaces, sentences, paragraphs };
}

export default function WordCounterClient() {
  const [text, setText] = useState("");
  const { toast } = useToast();
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stats = useMemo(() => {
    const counts = countWithIntlSegmenter(text);
    const readingTimeMinutes = counts.words / 200;
    const readingTimeSeconds = Math.round(readingTimeMinutes * 60);
    const readingTimeStr = readingTimeSeconds < 60
      ? `${readingTimeSeconds}s`
      : `${Math.floor(readingTimeMinutes)}m ${readingTimeSeconds % 60}s`;

    return {
      ...counts,
      readingTime: readingTimeStr,
    };
  }, [text]);

  const handleFiles = async (files: FileList | File[]) => {
    const file = files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      toast("File too large. Max 2MB allowed.", "error");
      return;
    }

    if (file.name.toLowerCase().endsWith(".txt")) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setText((e.target?.result as string) || "");
      };
      reader.readAsText(file);
    } else if (file.name.toLowerCase().endsWith(".docx")) {
      abortControllerRef.current?.abort();
      const abortController = new AbortController();
      abortControllerRef.current = abortController;
      try {
        const arrayBuffer = await file.arrayBuffer();
        const extractedText = await workerOrchestrator.dispatch<string>(
          "extractRawTextFromDocx",
          [arrayBuffer],
          [arrayBuffer],
          undefined,
          abortController.signal
        );
        setText(extractedText);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        logger.error("Failed to parse .docx file", { error: err, toolId: "word-counter" });
        toast("Failed to parse .docx file.", "error");
      }
    } else {
      toast("Only .txt and .docx files are supported.", "error");
    }
  };

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3 space-y-4">
            <label htmlFor="word-counter-input" className="text-sm font-black uppercase tracking-widest text-text-muted block">
              Input Text
            </label>
            <ToolInput
              id="word-counter-input"
              value={text}
              onChange={setText}
              placeholder="Type, paste, or drop a text or .docx file here..."
              rows={12}
            />
          </div>
          <div className="space-y-4 h-full flex flex-col">
            <span className="text-sm font-black uppercase tracking-widest text-text-muted block">Upload File</span>
            <DropZone
              onFilesSelected={handleFiles}
              accept=".txt,.docx"
              title="Drop file (.txt, .docx)"
              description="or click to browse"
              className="flex-1"
            />
          </div>
        </div>
      }
      infoPanel={
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <MetricCard
            label="Words"
            value={stats.words.toString()}
            icon={AlignLeft}
            accent
          />
          <MetricCard
            label="Characters"
            value={stats.charsWithSpaces.toString()}
          />
          <MetricCard
            label="No Spaces"
            value={stats.charsWithoutSpaces.toString()}
          />
          <MetricCard
            label="Sentences"
            value={stats.sentences.toString()}
          />
          <MetricCard
            label="Paragraphs"
            value={stats.paragraphs.toString()}
          />
          <MetricCard
            label="Reading Time"
            value={stats.readingTime}
            icon={Clock}
          />
        </div>
      }
    />
  );
}
