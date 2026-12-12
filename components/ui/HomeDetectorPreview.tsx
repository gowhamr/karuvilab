"use client";

import { memo, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Code2, X } from "lucide-react";
import { detectContentToolSuggestion } from "@/src/lib/search/intelligentDetector";
import { ALL_TOOLS, type ToolEntry } from "@/src/tool-registry";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/src/lib/utils";

interface FormatPreset {
  id: "json" | "jwt" | "sql";
  label: "JSON" | "JWT" | "SQL";
  sample: string;
}

const DEFAULT_JSON_SAMPLE =
  '{\n  "service": "karuvilab",\n  "execution": "browser",\n  "tools": ["json-formatter", "jwt-decoder", "sql-formatter"]\n}';

const FORMAT_PRESETS: FormatPreset[] = [
  {
    id: "json",
    label: "JSON",
    sample: DEFAULT_JSON_SAMPLE,
  },
  {
    id: "jwt",
    label: "JWT",
    sample:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkthcnV2aUxhYiIsInJvbGUiOiJsb2NhbCJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
  },
  {
    id: "sql",
    label: "SQL",
    sample:
      "SELECT id, name, category FROM tools WHERE requires_network = false ORDER BY name ASC;",
  },
];

const FORMAT_LABELS: Record<string, string> = {
  "jwt-decoder": "JWT token",
  "json-formatter": "JSON payload",
  "sql-formatter": "SQL query",
  "xml-formatter": "XML document",
  "yaml-json-converter": "YAML config",
  base64: "Base64 string",
  "hex-viewer": "Hex bytes",
  "x509-viewer": "X.509 certificate",
  "public-key-inspector": "Public key",
  "private-key-checker": "Private key",
  "iban-validator": "IBAN",
  "swift-bic-decoder": "SWIFT / BIC",
  "swift-mt-mx": "SWIFT MT / MX",
  "iso8583-message-parser": "ISO 8583",
  "emv-tlv-tree": "EMV TLV / APDU",
  "luhn-validator": "Card number",
  "saml-decoder": "SAML payload",
};

export const HomeDetectorPreview = memo(function HomeDetectorPreview() {
  const [inputValue, setInputValue] = useState<string>(DEFAULT_JSON_SAMPLE);

  const detection = useMemo(
    () => detectContentToolSuggestion(inputValue),
    [inputValue]
  );

  const matchedTool: ToolEntry | undefined = useMemo(() => {
    if (!detection) return undefined;
    return ALL_TOOLS.find(
      (tool) => tool.id === detection.toolId || tool.href.includes(detection.toolId)
    );
  }, [detection]);

  const activePresetId = useMemo(
    () => FORMAT_PRESETS.find((preset) => preset.sample === inputValue)?.id ?? null,
    [inputValue]
  );

  const handlePresetSelect = useCallback((sample: string) => {
    setInputValue(sample);
  }, []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInputValue(e.target.value);
    },
    []
  );

  const handleClear = useCallback(() => {
    setInputValue("");
  }, []);

  const detectedFormatLabel = detection
    ? FORMAT_LABELS[detection.toolId] ?? matchedTool?.name ?? detection.toolId
    : null;

  const confidencePercent = detection
    ? Math.round(detection.confidence * 100)
    : null;

  return (
    <section aria-labelledby="detector-preview-heading">
      <div className="rounded-card bg-surface border border-border p-5 md:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-accent-text shrink-0 mt-0.5">
              <Code2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="detector-preview-heading"
                className="text-lg md:text-xl font-medium tracking-tight text-text"
              >
                Input detector &amp; launcher
              </h2>
              <p className="text-sm text-text-2 mt-0.5">
                Paste JSON, a JWT, SQL, XML, YAML, a PEM key, or Base64 to detect the format locally and jump straight to the matching tool.
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Sample format presets"
            className="flex flex-wrap items-center gap-2 shrink-0"
          >
            {FORMAT_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetSelect(preset.sample)}
                  aria-pressed={isActive}
                  className={cn(
                    "min-h-11 px-4 rounded-btn border text-[13px] font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-[0.985] cursor-pointer",
                    isActive
                      ? "bg-primary text-white border-primary"
                      : "bg-surface-elevated text-text-2 border-border hov:border-border-strong hov:text-text"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
            {inputValue.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear detector input"
                className="min-h-11 px-3.5 rounded-btn border border-border bg-bg text-[13px] font-medium text-text-2 inline-flex items-center gap-1.5 transition-colors duration-150 outline-none hov:border-border-strong hov:text-text focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface active:scale-[0.985] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 flex flex-col">
            <label
              htmlFor="home-detector-input"
              className="block text-[13px] font-medium text-text-2 mb-2"
            >
              Sample or pasted input
            </label>
            <textarea
              id="home-detector-input"
              value={inputValue}
              onChange={handleInputChange}
              rows={5}
              spellCheck={false}
              placeholder="Paste JSON, a JWT token, SQL query, XML, YAML, PEM key, IBAN, or Base64..."
              className="w-full flex-1 min-h-[132px] rounded-input bg-bg-input border border-border-strong px-3.5 py-2.5 text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface resize-y"
            />
          </div>

          <div className="lg:col-span-5 flex flex-col">
            <span className="block text-[13px] font-medium text-text-2 mb-2">
              Detected match
            </span>
            <div
              aria-live="polite"
              aria-atomic="true"
              className="flex-1 flex flex-col justify-between gap-4 rounded-card bg-surface-elevated border border-border p-4"
            >
              {detection && matchedTool ? (
                <>
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary" size="sm">
                        {detectedFormatLabel}
                      </Badge>
                      {confidencePercent !== null && (
                        <Badge variant="neutral" size="sm">
                          {confidencePercent}% confidence
                        </Badge>
                      )}
                    </div>
                    <div>
                      <p className="text-base font-medium text-text">
                        {matchedTool.name}
                      </p>
                      <p className="text-sm text-text-2 mt-1 leading-relaxed">
                        {detection.reason}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={matchedTool.href}
                    className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-btn bg-primary text-white text-sm font-medium transition-[transform,background-color] duration-150 hov:bg-primary-hover active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated"
                  >
                    <span>Open {matchedTool.name}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </>
              ) : inputValue.trim().length > 0 ? (
                <>
                  <div className="space-y-1.5">
                    <Badge variant="neutral" size="sm">
                      No match
                    </Badge>
                    <p className="text-base font-medium text-text pt-1">
                      Format not recognized
                    </p>
                    <p className="text-sm text-text-2 leading-relaxed">
                      Try JSON, a JWT token, SQL, XML, YAML, a PEM key, IBAN, or Base64, or browse the full tool directory.
                    </p>
                  </div>
                  <Link
                    href="/all-tools/"
                    className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-btn bg-surface border border-border-strong text-text text-sm font-medium transition-colors duration-150 hov:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated"
                  >
                    <span>Browse all tools</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Badge variant="neutral" size="sm">
                      Ready
                    </Badge>
                    <p className="text-base font-medium text-text pt-1">
                      Waiting for input
                    </p>
                    <p className="text-sm text-text-2 leading-relaxed">
                      Pick JSON, JWT, or SQL above or paste text to match a browser tool locally.
                    </p>
                  </div>
                  <Link
                    href="/all-tools/"
                    className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-btn bg-surface border border-border-strong text-text text-sm font-medium transition-colors duration-150 hov:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-elevated"
                  >
                    <span>Browse all tools</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});

HomeDetectorPreview.displayName = "HomeDetectorPreview";
