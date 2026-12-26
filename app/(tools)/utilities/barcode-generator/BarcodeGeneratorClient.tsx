"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { Download, Copy, Check, Barcode, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  encodeCode128B,
  encodeEan13,
  encodeUpca,
  renderBarcodeSvg,
  type BarcodeSymbology,
  type EncodedBarcode,
} from "@/src/lib/barcode-1d";
import { blobManager } from "@/src/lib/blob-manager";
import { copyToClipboard } from "@/src/lib/clipboard";

const SAMPLES: Record<BarcodeSymbology, string> = {
  ean13: "400638133393",
  upca: "03600029145",
  code128b: "KV-12345",
};

const SYMBOLOGY_HINTS: Record<BarcodeSymbology, string> = {
  ean13: "Enter 12 digits (auto-computes check digit) or 13 digits (verifies GS1 check digit).",
  upca: "Enter 11 digits (auto-computes check digit) or 12 digits (verifies GS1 check digit).",
  code128b: "Printable ASCII characters (codes 32–126), e.g., SKU labels or tracking codes.",
};

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "barcode";
}

export default function BarcodeGeneratorClient() {
  const [symbology, setSymbology] = useState<BarcodeSymbology>("ean13");
  const [value, setValue] = useState<string>(SAMPLES.ean13);
  const [moduleWidth, setModuleWidth] = useState<number>(2);
  const [barHeight, setBarHeight] = useState<number>(72);
  const [quietZone, setQuietZone] = useState<number>(10);
  const [fontSize, setFontSize] = useState<number>(12);
  const [showLabel, setShowLabel] = useState<boolean>(true);
  const [foreground, setForeground] = useState<string>("#000000");
  const [background, setBackground] = useState<string>("#ffffff");

  const [copied, setCopied] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [exportError, setExportError] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const result = useMemo<{
    encoded: EncodedBarcode | null;
    svg: string | null;
    error: string | null;
  }>(() => {
    if (!value.trim() && symbology !== "code128b") {
      return { encoded: null, svg: null, error: null };
    }
    if (!value.length) {
      return { encoded: null, svg: null, error: null };
    }
    try {
      const encoded =
        symbology === "ean13"
          ? encodeEan13(value)
          : symbology === "upca"
            ? encodeUpca(value)
            : encodeCode128B(value);
      const svg = renderBarcodeSvg(encoded.pattern, encoded.value, {
        moduleWidth,
        barHeight,
        quietZone,
        showLabel,
        fontSize,
        foreground,
        background,
      });
      return { encoded, svg, error: null };
    } catch (err) {
      return {
        encoded: null,
        svg: null,
        error: err instanceof Error ? err.message : "Could not encode barcode.",
      };
    }
  }, [symbology, value, moduleWidth, barHeight, quietZone, showLabel, fontSize, foreground, background]);

  // Render SVG safely via blobManager object URL (avoids raw dangerouslySetInnerHTML).
  useEffect(() => {
    if (!result.svg) {
      setPreviewUrl(null);
      return;
    }
    const url = blobManager.create(new Blob([result.svg], { type: "image/svg+xml" }), {
      tool: "barcode-generator",
    });
    setPreviewUrl(url);
    return () => {
      blobManager.revoke(url);
    };
  }, [result.svg]);

  const handleSymbologyChange = useCallback((next: BarcodeSymbology) => {
    setSymbology(next);
    setValue(SAMPLES[next]);
    setExportError(null);
    setStatusMessage(`Switched to ${next.toUpperCase()} with sample payload.`);
  }, []);

  const handleResetOptions = useCallback(() => {
    setModuleWidth(2);
    setBarHeight(72);
    setQuietZone(10);
    setFontSize(12);
    setShowLabel(true);
    setForeground("#000000");
    setBackground("#ffffff");
    setExportError(null);
    setStatusMessage("Reset rendering options to defaults.");
  }, []);

  const handleDownloadSvg = useCallback(() => {
    if (!result.svg || !result.encoded) return;
    const filename = `${symbology}-${sanitizeFilename(result.encoded.value)}.svg`;
    blobManager.download(new Blob([result.svg], { type: "image/svg+xml;charset=utf-8" }), filename);
    setExportError(null);
    setStatusMessage(`Downloaded ${filename}.`);
  }, [result.svg, result.encoded, symbology]);

  const handleDownloadPng = useCallback(() => {
    if (!result.encoded) return;
    const encoded = result.encoded;
    const scale = 2; // Crisp 2x export for printing / high-DPI displays
    const mw = moduleWidth * scale;
    const bh = barHeight * scale;
    const fs = fontSize * scale;
    const hasVisibleLabel = showLabel && encoded.value.length > 0;
    const textPadding = hasVisibleLabel ? fs + 8 * scale : 0;
    const width = (encoded.pattern.length + quietZone * 2) * mw;
    const height = bh + textPadding;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setExportError("Canvas 2D context is unavailable in this browser.");
      return;
    }

    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = foreground;

    let i = 0;
    while (i < encoded.pattern.length) {
      if (encoded.pattern[i] === "1") {
        const start = i;
        while (i < encoded.pattern.length && encoded.pattern[i] === "1") {
          i++;
        }
        ctx.fillRect((quietZone + start) * mw, 0, (i - start) * mw, bh);
      } else {
        i++;
      }
    }

    if (hasVisibleLabel) {
      ctx.font = `${fs}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(encoded.value, width / 2, bh + fs + 2 * scale);
    }

    canvas.toBlob((blob) => {
      if (!blob) {
        setExportError("Failed to generate PNG blob.");
        return;
      }
      const filename = `${symbology}-${sanitizeFilename(encoded.value)}.png`;
      blobManager.download(blob, filename);
      setExportError(null);
      setStatusMessage(`Downloaded ${filename}.`);
    }, "image/png");
  }, [result.encoded, moduleWidth, barHeight, fontSize, showLabel, quietZone, background, foreground, symbology]);

  const handleCopySvg = useCallback(async () => {
    if (!result.svg) return;
    const ok = await copyToClipboard(result.svg);
    if (ok) {
      setCopied(true);
      setExportError(null);
      setStatusMessage("Copied XML-safe SVG markup to clipboard.");
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } else {
      setExportError("Clipboard access was blocked. Use Download SVG instead.");
    }
  }, [result.svg]);

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {/* Symbology Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full">
        <div
          role="tablist"
          aria-label="Barcode symbology"
          className="inline-flex flex-wrap rounded-xl border border-border bg-surface p-1 gap-1"
        >
          {(
            [
              { id: "ean13", label: "EAN-13" },
              { id: "upca", label: "UPC-A" },
              { id: "code128b", label: "Code 128B" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={symbology === item.id}
              onClick={() => handleSymbologyChange(item.id)}
              className={`min-h-11 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                symbology === item.id
                  ? "bg-primary text-white"
                  : "text-text-2 hov:text-text hov:bg-surface-elevated"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <Button variant="secondary" size="sm" onClick={handleResetOptions} className="min-h-11">
          <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" />
          Reset Options
        </Button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 min-w-0 max-w-full">
        {/* Controls */}
        <Card padding="md" className="lg:col-span-5 p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full">
          <div className="space-y-2 min-w-0">
            <label htmlFor="barcode-value" className="block text-sm font-medium text-text">
              Barcode Payload
            </label>
            <input
              id="barcode-value"
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={SAMPLES[symbology]}
              spellCheck={false}
              autoComplete="off"
              className="w-full min-h-11 rounded-xl border border-border bg-bg px-3.5 text-sm font-mono text-text placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            <p className="text-xs text-text-muted">{SYMBOLOGY_HINTS[symbology]}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0 max-w-full">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="bc-module-width" className="flex justify-between text-sm text-text">
                <span>Module Width</span>
                <span className="font-mono text-text-muted">{moduleWidth}px</span>
              </label>
              <input
                id="bc-module-width"
                type="range"
                min={1}
                max={5}
                step={1}
                value={moduleWidth}
                onChange={(e) => setModuleWidth(Number(e.target.value))}
                className="w-full min-h-11 accent-primary cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="bc-bar-height" className="flex justify-between text-sm text-text">
                <span>Bar Height</span>
                <span className="font-mono text-text-muted">{barHeight}px</span>
              </label>
              <input
                id="bc-bar-height"
                type="range"
                min={32}
                max={160}
                step={4}
                value={barHeight}
                onChange={(e) => setBarHeight(Number(e.target.value))}
                className="w-full min-h-11 accent-primary cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="bc-quiet-zone" className="flex justify-between text-sm text-text">
                <span>Quiet Zone</span>
                <span className="font-mono text-text-muted">{quietZone} mod</span>
              </label>
              <input
                id="bc-quiet-zone"
                type="range"
                min={4}
                max={20}
                step={1}
                value={quietZone}
                onChange={(e) => setQuietZone(Number(e.target.value))}
                className="w-full min-h-11 accent-primary cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="bc-font-size" className="flex justify-between text-sm text-text">
                <span>Label Size</span>
                <span className="font-mono text-text-muted">{fontSize}px</span>
              </label>
              <input
                id="bc-font-size"
                type="range"
                min={10}
                max={20}
                step={1}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full min-h-11 accent-primary cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 min-w-0">
            <div className="space-y-1.5 min-w-0">
              <label htmlFor="bc-fg" className="block text-sm font-medium text-text">
                Bar Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="bc-fg"
                  type="color"
                  value={foreground}
                  onChange={(e) => setForeground(e.target.value)}
                  className="h-11 w-12 rounded-lg border border-border bg-bg p-1 cursor-pointer"
                />
                <span className="text-xs font-mono text-text-muted uppercase">{foreground}</span>
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="bc-bg" className="block text-sm font-medium text-text">
                Background
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="bc-bg"
                  type="color"
                  value={background}
                  onChange={(e) => setBackground(e.target.value)}
                  className="h-11 w-12 rounded-lg border border-border bg-bg p-1 cursor-pointer"
                />
                <span className="text-xs font-mono text-text-muted uppercase">{background}</span>
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 min-h-11 cursor-pointer text-sm text-text">
            <input
              type="checkbox"
              checked={showLabel}
              onChange={(e) => setShowLabel(e.target.checked)}
              className="w-4 h-4 accent-primary rounded"
            />
            <span>Show human-readable text label</span>
          </label>
        </Card>

        {/* Preview + Metadata + Export */}
        <Card
          padding="md"
          className="lg:col-span-7 p-3.5 sm:p-6 flex flex-col justify-between gap-5 min-w-0 max-w-full"
        >
          <div className="space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-text">
                <Barcode className="w-4 h-4 text-accent-text" aria-hidden="true" />
                Live Preview
              </span>
              {result.encoded && (
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="neutral" size="sm">
                    {result.encoded.modules} modules
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    {symbology === "code128b" ? "Mod-103 checksum" : "Check digit"}:{" "}
                    {result.encoded.checkDigit}
                  </Badge>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-surface-elevated p-4 sm:p-6 flex items-center justify-center min-h-[160px] overflow-x-auto w-full max-w-full min-w-0">
              {previewUrl && result.encoded ? (
                <img
                  src={previewUrl}
                  alt={`${symbology.toUpperCase()} barcode for ${result.encoded.value}`}
                  className="max-w-full h-auto rounded-sm"
                />
              ) : (
                <p className="text-sm text-text-muted text-center">
                  Enter a valid payload to preview and export your barcode.
                </p>
              )}
            </div>

            {result.encoded && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs min-w-0">
                <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
                  <p className="text-text-muted">Normalized Payload</p>
                  <p className="font-mono font-medium text-text break-all mt-0.5">
                    {result.encoded.value}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
                  <p className="text-text-muted">Symbology</p>
                  <p className="font-mono font-medium text-text uppercase mt-0.5">
                    {result.encoded.symbology}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-bg p-3 min-w-0">
                  <p className="text-text-muted">
                    {symbology === "code128b" ? "Checksum (Mod 103)" : "GS1 Check Digit"}
                  </p>
                  <p className="font-mono font-medium text-text mt-0.5">
                    {result.encoded.checkDigit}
                  </p>
                </div>
              </div>
            )}

            {(result.error || exportError) && (
              <div
                role="alert"
                className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger"
              >
                {result.error || exportError}
              </div>
            )}

            {statusMessage && !result.error && !exportError && (
              <p role="status" aria-live="polite" className="text-xs text-text-muted">
                {statusMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              onClick={handleDownloadSvg}
              disabled={!result.svg}
              className="min-h-11 flex-1 sm:flex-none"
            >
              <Download className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Download SVG
            </Button>
            <Button
              variant="secondary"
              onClick={handleDownloadPng}
              disabled={!result.encoded}
              className="min-h-11 flex-1 sm:flex-none"
            >
              <Download className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Download PNG (2x)
            </Button>
            <Button
              variant="secondary"
              onClick={handleCopySvg}
              disabled={!result.svg}
              className="min-h-11 flex-1 sm:flex-none"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Copied SVG
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-1.5" aria-hidden="true" />
                  Copy SVG
                </>
              )}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
