"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";

export default function YamlJsonClient() {
  const [direction, setDirection] = useState<"yaml2json" | "json2yaml">("yaml2json");
  const [inputText, setInputText] = useState(`name: KaruviLab
version: 2.1.0
features:
  - fast
  - private
  - offline
settings:
  theme: dark
  autoSave: true`);
  const [outputText, setOutputText] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleConvert = useCallback(async () => {
    setError(undefined);
    if (!inputText.trim()) {
      setOutputText("");
      return;
    }
    
    if (inputText.length > 5 * 1024 * 1024) {
      setError("Input text exceeds 5MB limit");
      setOutputText("");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);

    try {
      const action = direction === "yaml2json" ? "yaml_to_json" : "json_to_yaml";
      const res = await workerOrchestrator.run<{ result?: string; error?: string }>(
        "processYaml",
        [inputText, action],
        undefined,
        undefined,
        controller.signal
      );

      if (res.error) {
        setError(res.error);
        setOutputText("");
      } else {
        setOutputText(res.result ?? "");
      }
    } catch (err: unknown) {
      if (err instanceof Error && (err.name === "AbortError" || err.message === "Task cancelled")) {
        return;
      }
      setError(err instanceof Error ? err.message : "Conversion failed due to invalid syntax.");
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }, [inputText, direction]);

  const toggleDirection = (nextDir: string) => {
    if (nextDir === direction) return;
    setDirection(nextDir as "yaml2json" | "json2yaml");
    setInputText(outputText || inputText);
    setOutputText("");
    setError(undefined);
  };

  return (
    <ToolWorkspace
      layout="split"
      tabs={{
        options: [
          { id: "yaml2json", label: "YAML to JSON" },
          { id: "json2yaml", label: "JSON to YAML" }
        ],
        activeId: direction,
        onChange: toggleDirection
      }}
      input={
        <ToolInput
          label={`Input ${direction === "yaml2json" ? "YAML" : "JSON"}`}
          value={inputText}
          onChange={setInputText}
          rows={14}
          mono
        />
      }
      optionsPanel={
        <button
          type="button"
          onClick={() => void handleConvert()}
          disabled={isLoading || !inputText.trim()}
          className="w-full min-h-12 py-3 rounded-xl bg-primary text-white font-bold text-sm hover:opacity-90 transition disabled:opacity-40"
        >
          {isLoading ? "Converting..." : "Convert Now"}
        </button>
      }
      output={
        <ToolResultArea
          label={`Output ${direction === "yaml2json" ? "JSON" : "YAML"}`}
          value={outputText}
          error={error}
          language={direction === "yaml2json" ? "json" : "yaml"}
          onClear={() => {
            setInputText("");
            setOutputText("");
            setError(undefined);
          }}
        />
      }
    />
  );
}
