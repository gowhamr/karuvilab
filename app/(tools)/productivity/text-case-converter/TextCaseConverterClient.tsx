"use client";

import React, { useState, useCallback, useId } from "react";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { cn } from "@/src/lib/utils";

type CaseType = 
  | "upper" 
  | "lower" 
  | "sentence" 
  | "title" 
  | "camel" 
  | "pascal" 
  | "snake" 
  | "kebab" 
  | "alternating";

const CASE_OPTIONS: { label: string; value: CaseType }[] = [
  { label: "UPPERCASE", value: "upper" },
  { label: "lowercase", value: "lower" },
  { label: "Sentence case", value: "sentence" },
  { label: "Title Case", value: "title" },
  { label: "camelCase", value: "camel" },
  { label: "PascalCase", value: "pascal" },
  { label: "snake_case", value: "snake" },
  { label: "kebab-case", value: "kebab" },
  { label: "aLtErNaTiNg cAsE", value: "alternating" },
];

function extractWords(text: string): string[] {
  const matches = text.match(/[\p{Lu}]{2,}(?=[\p{Lu}][\p{Ll}\p{N}]|\b)|[\p{Lu}]?[\p{Ll}\p{N}]+|[\p{Lu}]+|[\p{N}]+/gu);
  return matches ?? [];
}

export default function TextCaseConverterClient() {
  const [input, setInput] = useState("");
  const [activeCase, setActiveCase] = useState<CaseType>("upper");
  const inputId = useId();

  const convertText = useCallback((text: string, type: CaseType) => {
    if (!text) return "";

    switch (type) {
      case "upper":
        return text.toUpperCase();
      case "lower":
        return text.toLowerCase();
      case "sentence":
        return text.toLowerCase().replace(/(^\s*\p{L}|[.!?]\s+\p{L})/gu, (c) => c.toUpperCase());
      case "title":
        return text
          .toLowerCase()
          .replace(/\b(\p{L})(\p{L}*)/gu, (_, first: string, rest: string) => first.toUpperCase() + rest);
      case "camel": {
        const words = extractWords(text);
        if (words.length === 0) return "";
        return words
          .map((w, i) => {
            const low = w.toLowerCase();
            return i === 0 ? low : low.charAt(0).toUpperCase() + low.slice(1);
          })
          .join("");
      }
      case "pascal": {
        const words = extractWords(text);
        return words
          .map((w) => {
            const low = w.toLowerCase();
            return low.charAt(0).toUpperCase() + low.slice(1);
          })
          .join("");
      }
      case "snake":
        return extractWords(text).map((x) => x.toLowerCase()).join("_");
      case "kebab":
        return extractWords(text).map((x) => x.toLowerCase()).join("-");
      case "alternating":
        return Array.from(text)
          .map((c, i) => (i % 2 === 0 ? c.toLowerCase() : c.toUpperCase()))
          .join("");
      default:
        return text;
    }
  }, []);

  const output = convertText(input, activeCase);

  return (
    <ToolWorkspace
      input={
        <div className="space-y-4">
          <label htmlFor={inputId} className="text-sm font-black uppercase tracking-widest text-text-muted block">
            Input Text
          </label>
          <ToolInput
            id={inputId}
            value={input}
            onChange={setInput}
            placeholder="Paste or type your text here..."
            rows={8}
          />
        </div>
      }
      optionsPanel={
        <div className="space-y-4">
          <span className="text-sm font-black uppercase tracking-widest text-text-muted block">Choose Case</span>
          <ToggleGroup.Root
            type="single"
            aria-label="Target text case style"
            value={activeCase}
            onValueChange={(val) => val && setActiveCase(val as CaseType)}
            className="flex flex-wrap gap-2"
          >
            {CASE_OPTIONS.map((opt) => (
              <ToggleGroup.Item
                key={opt.value}
                value={opt.value}
                className={cn(
                  "min-h-11 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border transition-all",
                  activeCase === opt.value
                    ? "bg-primary border-primary text-white shadow-md shadow-primary/10"
                    : "bg-surface border-border text-text-muted hover:border-primary/30 hover:text-primary"
                )}
              >
                {opt.label}
              </ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
        </div>
      }
      output={
        <ToolResultArea
          label="Output"
          value={output}
        />
      }
    />
  );
}
