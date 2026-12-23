"use client";

import { useState, useCallback, useEffect } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { RefreshCw } from "lucide-react";

import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

export const DEFAULT_ALPHABET = "A-Za-z0-9_-";
const PRESET_ALPHABETS: Record<string, string> = {
  default: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-",
  alphanumeric: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
  numbers: "0123456789",
  hex: "0123456789abcdef",
};

/**
 * Unbiased NanoID generator using bitmask rejection sampling over Web Crypto randomness.
 */
export function generateNanoId(
  size: number = 21,
  alphabetStr: string = PRESET_ALPHABETS.default!
): string {
  const safeSize = Math.max(1, Math.min(128, Math.floor(size)));
  const len = alphabetStr.length;
  if (len === 0) return "";
  if (len === 1) return alphabetStr.repeat(safeSize);

  const mask = (2 << Math.floor(Math.log2(len - 1))) - 1;
  const step = Math.ceil((1.6 * mask * safeSize) / len);

  let id = "";
  while (id.length < safeSize) {
    const bytes = new Uint8Array(Math.max(16, step));
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length && id.length < safeSize; i++) {
      const idx = bytes[i]! & mask;
      if (idx < len) {
        id += alphabetStr[idx];
      }
    }
  }
  return id;
}

export default function NanoIdClient() {
  const [size, setSize] = useState(21);
  const [count, setCount] = useState(5);
  const [alphabetPreset, setAlphabetPreset] = useState("default");
  const [generatedIds, setGeneratedIds] = useState<string[]>([]);

  const handleGenerate = useCallback(() => {
    const ids: string[] = [];
    const alph = PRESET_ALPHABETS[alphabetPreset] ?? PRESET_ALPHABETS.default!;
    const safeCount = Math.max(1, Math.min(50, Math.floor(count) || 1));
    const safeSize = Math.max(5, Math.min(128, Math.floor(size) || 21));
    for (let i = 0; i < safeCount; i++) {
      ids.push(generateNanoId(safeSize, alph));
    }
    setGeneratedIds(ids);
  }, [size, count, alphabetPreset]);

  useEffect(() => {
    handleGenerate();
  }, [handleGenerate]);

  return (
    <ToolWorkspace
      optionsPanel={
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label htmlFor="nanoid-size-input" className="text-xs font-semibold text-text-muted">ID Length (Characters):</label>
              <input
                id="nanoid-size-input"
                type="number"
                min={5}
                max={128}
                value={size}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setSize(Number.isFinite(val) ? Math.max(5, Math.min(128, val)) : 21);
                }}
                className="w-full px-3 py-2 min-h-11 rounded-lg bg-surface border border-border text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-border-focus"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="nanoid-count-input" className="text-xs font-semibold text-text-muted">Quantity:</label>
              <input
                id="nanoid-count-input"
                type="number"
                min={1}
                max={50}
                value={count}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setCount(Number.isFinite(val) ? Math.max(1, Math.min(50, val)) : 1);
                }}
                className="w-full px-3 py-2 min-h-11 rounded-lg bg-surface border border-border text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-border-focus"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="nanoid-preset-select" className="text-xs font-semibold text-text-muted">Alphabet Preset:</label>
              <select
                id="nanoid-preset-select"
                value={alphabetPreset}
                onChange={(e) => setAlphabetPreset(e.target.value)}
                className="w-full px-3 py-2 min-h-11 rounded-lg bg-surface border border-border text-sm focus:outline-none focus:ring-2 focus:ring-border-focus"
              >
                <option value="default">Default URL-Safe (A-Za-z0-9_-)</option>
                <option value="alphanumeric">Alphanumeric (A-Za-z0-9)</option>
                <option value="hex">Lowercase Hex (0-9a-f)</option>
                <option value="numbers">Numeric Only (0-9)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            id="nanoid-generate-btn"
            onClick={handleGenerate}
            className="w-full py-3 min-h-11 rounded-xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <RefreshCw className="w-5 h-5" aria-hidden="true" />
            Generate NanoIDs
          </button>
        </div>
      }
      output={
        <div className="space-y-3 flex flex-col h-full">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-text">Generated NanoIDs</h3>
            <CopyButton text={generatedIds.join("\n")} label="Copy All" />
          </div>

          {generatedIds.length > 0 ? (
            <div className="space-y-2 overflow-auto flex-1" aria-live="polite">
              {generatedIds.map((id, index) => (
                <div key={`${id}-${index}`} className="p-3 rounded-lg bg-bg border border-border flex items-center justify-between gap-2 font-mono text-sm">
                  <span className="text-success font-bold break-all">{id}</span>
                  <CopyButton text={id} />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-text-muted italic text-sm">
              Result will appear here...
            </div>
          )}
        </div>
      }
    />
  );
}
