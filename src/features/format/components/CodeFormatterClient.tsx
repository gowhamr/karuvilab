"use client";
import { useState, useMemo } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { useFocusModeIntegration } from '@/src/contexts/FocusModeControlsContext';
import { beautify, Language } from "@/src/lib/formatter-utils";

type Lang = Extract<Language, "json" | "html" | "css" | "sql" | "markdown" | "xml">;

const LANGS: Lang[] = ["json", "html", "xml", "css", "sql", "markdown"];

export default function CodeFormatterClient() {
  const [lang, setLang] = useState<Lang>("json");
  const [input, setInput] = useState("");
  const [fontSize, setFontSize] = useState(13);
  const [wordWrap, setWordWrap] = useState(false);

  const { output, error } = useMemo(() => {
    if (!input.trim()) return { output: "", error: "" };
    try {
      if (lang === "json") {
        JSON.parse(input);
      }
      const formatted = beautify(input, lang);
      return { output: formatted, error: "" };
    } catch (e) {
      return { output: "", error: (e as Error).message };
    }
  }, [input, lang]);

  const originalSize = useMemo(() => new TextEncoder().encode(input).length, [input]);
  const formattedSize = useMemo(() => new TextEncoder().encode(output).length, [output]);

  useFocusModeIntegration({
    charCount: output.length,
    lineCount: output ? output.split('\n').length : 0,
    language: lang,
    onFontSizeChange: setFontSize,
    onWrapToggle: () => setWordWrap(v => !v)
  });

  return (
    <div className="w-full">
      <div className="space-y-6 w-full">
      <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm space-y-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Select language">
          {LANGS.map(l => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => {
                setLang(l);
                setInput("");
              }}
              className={`min-h-11 px-5 py-2 rounded-xl text-sm font-bold uppercase transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer ${lang === l ? "bg-blue text-white" : "bg-bg border border-border text-text-2 hover:border-blue"}`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <label htmlFor="code-formatter-input" className="text-sm font-bold text-text-2">Input</label>
          <textarea
            id="code-formatter-input"
            className={`w-full px-4 py-3 bg-bg border border-border rounded-xl font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-all resize-none ${wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'}`}
            style={{ fontSize: `${fontSize}px` }}
            rows={12}
            placeholder={`Paste your ${lang.toUpperCase()} here…`}
            value={input}
            onChange={e => {
              setInput(e.target.value);
            }}
          />
        </div>

        {error && (
          <div role="alert" className="bg-error/10 border border-error/20 rounded-xl p-3 text-sm text-error">{error}</div>
        )}
      </div>

      {output && !error && (
        <div className="space-y-4" aria-live="polite">
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Original", value: `${originalSize} B` },
              { label: "Formatted", value: `${formattedSize} B` },
              { label: "Diff", value: `${formattedSize > originalSize ? "+" : ""}${formattedSize - originalSize} B` },
            ].map(({ label, value }) => (
              <div key={label} className="bg-surface border border-border p-4 rounded-xl text-center">
                <div className="text-xs font-bold text-text-4 uppercase tracking-wider mb-1">{label}</div>
                <div className="text-lg font-black text-text tabular-nums">{value}</div>
              </div>
            ))}
          </div>

          <div className="bg-surface border border-border p-5 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="code-formatter-output" className="text-sm font-bold text-text-2">Formatted Output</label>
              <div className="flex gap-2">
                <CopyButton text={output} />
              </div>
            </div>

            <textarea
              id="code-formatter-output"
              readOnly
              className={`w-full px-4 py-3 bg-bg border border-border rounded-xl font-mono text-text resize-none outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'}`}
              style={{ fontSize: `${fontSize}px` }}
              rows={14}
              value={output}
            />
          </div>
        </div>
      )}
      </div>
    </div>
);
}
