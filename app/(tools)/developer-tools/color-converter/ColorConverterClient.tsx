"use client";

import React, { useState, useCallback, useMemo, useId } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { cn } from "@/src/lib/utils";
import { m, AnimatePresence } from "framer-motion";
import { useColorStore } from "@/src/store/useColorStore";
import { Hash, AlertCircle, Sparkles } from "lucide-react";
import { useUrlState } from "@/src/hooks/useUrlState";
import { ShareButton } from "@/components/ui/ShareButton";
import { SharedResultBanner } from "@/components/ui/SharedResultBanner";
import { QRModal } from "@/components/ui/QRModal";
import { KV_BLUE } from "@/src/theme/constants";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";

// Color Conversion & Analysis Utils
function normalizeHex6(hex: string): string | null {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  const fullHex = hex.trim().replace(shorthandRegex, (_, r, g, b) => `#${r}${r}${g}${g}${b}${b}`);
  const match = /^#?([a-f\d]{6})$/i.exec(fullHex);
  return match ? `#${match[1]!.toUpperCase()}` : null;
}

function hexToRgb(hex: string) {
  const normalized = normalizeHex6(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number) {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return "#" + ((1 << 24) + (clamp(r) << 16) + (clamp(g) << 8) + clamp(b)).toString(16).slice(1).toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToRgb(h: number, s: number, l: number) {
  const hn = ((h % 360) + 360) % 360 / 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

function rgbToHsv(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), v: Math.round(v * 100) };
}

function rgbToCmyk(r: number, g: number, b: number) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

function getLuminance(r: number, g: number, b: number) {
  const a = [r, g, b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0]! * 0.2126 + a[1]! * 0.7152 + a[2]! * 0.0722;
}

function getContrastRatio(lum1: number, lum2: number) {
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

const FORMATS = ["HEX", "RGB", "HSL"] as const;
type ColorFormat = (typeof FORMATS)[number];

function formatValueForMode(hex: string, mode: ColorFormat): string {
  if (mode === "HEX") return hex;
  const rgb = hexToRgb(hex) || { r: 0, g: 0, b: 0 };
  if (mode === "RGB") return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

function parseInputForMode(raw: string, mode: ColorFormat): string | null {
  const trimmed = raw.trim();
  if (mode === "HEX") {
    const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
    return normalizeHex6(withHash);
  }
  if (mode === "RGB") {
    const match = trimmed.match(/^(?:rgba?\s*\(\s*)?(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,[^)]+)?\s*\)?$/i);
    if (!match) return null;
    const r = Number(match[1]), g = Number(match[2]), b = Number(match[3]);
    if (r > 255 || g > 255 || b > 255) return null;
    return rgbToHex(r, g, b);
  }
  const match = trimmed.match(/^(?:hsla?\s*\(\s*)?(\d{1,3})\s*,\s*(\d{1,3})%?\s*,\s*(\d{1,3})%?(?:\s*,[^)]+)?\s*\)?$/i);
  if (!match) return null;
  const h = Number(match[1]), s = Number(match[2]), l = Number(match[3]);
  if (h > 360 || s > 100 || l > 100) return null;
  const rgb = hslToRgb(h, s, l);
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

const ContrastBadge = ({ ratio, label }: { ratio: number; label: string }) => {
  const aa = ratio >= 4.5;
  const aaa = ratio >= 7;
  return (
    <div className="space-y-2">
      <p className="text-xs font-black text-text-muted uppercase tracking-widest">{label}</p>
      <div className="flex flex-wrap gap-2">
        <div className={cn(
          "px-2.5 py-0.5 rounded text-xs font-black tracking-tighter border tabular-nums",
          aa ? "bg-success/10 border-success/20 text-success" : "bg-error/10 border-error/20 text-error"
        )}>AA {aa ? "PASS" : "FAIL"}</div>
        <div className={cn(
          "px-2.5 py-0.5 rounded text-xs font-black tracking-tighter border tabular-nums",
          aaa ? "bg-success/10 border-success/20 text-success" : "bg-error/10 border-error/20 text-error"
        )}>AAA {aaa ? "PASS" : "FAIL"}</div>
      </div>
    </div>
  );
};

export default function ColorConverterClient() {
  const inputId = useId();
  const { state, setState, shareUrl, hasParams } = useUrlState({
    defaults: { hex: KV_BLUE },
    debounceMs: 400,
    encode: false,
  });

  const [hex, setHexLocal] = useState(() => {
    const normalized = normalizeHex6(String(state.hex || KV_BLUE));
    return normalized || KV_BLUE;
  });
  const [activeFormat, setActiveFormat] = useState<ColorFormat>("HEX");
  const [inputText, setInputText] = useState(() => formatValueForMode(hex, "HEX"));
  const [invalid, setInvalid] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);

  const history = useColorStore(s => s.history);
  const addColor = useColorStore(s => s.addColor);

  const rgb = useMemo(() => hexToRgb(hex) || { r: 0, g: 0, b: 0 }, [hex]);
  const hsl = useMemo(() => rgbToHsl(rgb.r, rgb.g, rgb.b), [rgb]);
  const hsv = useMemo(() => rgbToHsv(rgb.r, rgb.g, rgb.b), [rgb]);
  const cmyk = useMemo(() => rgbToCmyk(rgb.r, rgb.g, rgb.b), [rgb]);

  const contrastWhite = useMemo(() => getContrastRatio(getLuminance(rgb.r, rgb.g, rgb.b), 1), [rgb]);
  const contrastBlack = useMemo(() => getContrastRatio(getLuminance(rgb.r, rgb.g, rgb.b), 0), [rgb]);

  const updateColor = useCallback((newHex: string, save = true, syncInput = true) => {
    const normalized = normalizeHex6(newHex);
    if (normalized) {
      setHexLocal(normalized);
      if (syncInput) {
        setInputText(formatValueForMode(normalized, activeFormat));
      }
      setState({ hex: normalized });
      setInvalid(false);
      if (save) addColor(normalized);
    } else {
      setInvalid(true);
    }
  }, [activeFormat, addColor, setState]);

  const handleFormatSwitch = (nextFormat: ColorFormat) => {
    setActiveFormat(nextFormat);
    setInputText(formatValueForMode(hex, nextFormat));
    setInvalid(false);
  };

  const handleInputChange = (val: string) => {
    setInputText(val);
    const parsed = parseInputForMode(val, activeFormat);
    if (parsed) {
      updateColor(parsed, true, false);
    } else {
      setInvalid(true);
    }
  };

  const placeholderByFormat: Record<ColorFormat, string> = {
    HEX: "#4F46E5",
    RGB: "rgb(79, 70, 229)",
    HSL: "hsl(243, 75%, 59%)",
  };

  const inputPanel = (
    <div className="flex flex-col sm:flex-row items-start gap-6 sm:gap-8">
      <div className="relative group rounded-2xl has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-border-focus has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-bg shrink-0">
        <div
          className="w-24 h-24 rounded-2xl overflow-hidden shadow-2xl border-4 border-surface ring-1 ring-white/10"
          style={{ backgroundImage: "url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAAXNSR0IArs4c6QAAACpJREFUGFdjZEADJgY0AAL///8HMRiZmYAsRgY0AAL///8HMRiZmYAsRgYQYAIWAgD8D2IAAAAA')", backgroundRepeat: "repeat" }}
        >
          <m.div
            animate={{ backgroundColor: hex }}
            className="w-full h-full shadow-inner"
          />
        </div>
        <input
          type="color"
          aria-label="Color picker"
          value={hex}
          onChange={(e) => updateColor(e.target.value)}
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        />
      </div>

      <div className="flex-1 w-full space-y-4 pt-1">
        <div role="tablist" aria-label="Color input format" className="flex flex-wrap gap-1 p-1 bg-surface border border-border rounded-xl w-fit">
          {FORMATS.map(f => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={activeFormat === f}
              onClick={() => handleFormatSwitch(f)}
              className={cn(
                "min-h-11 px-4 py-1.5 rounded-lg text-xs font-black transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none",
                activeFormat === f ? "bg-blue text-white shadow-sm" : "text-text-muted hover:text-text"
              )}
            >
              {f}
            </button>
          ))}
        </div>

        <m.div
          animate={invalid ? { x: [-4, 4, -4, 4, 0] } : {}}
          transition={{ duration: 0.3 }}
          className={cn(
            "flex items-center gap-3 bg-surface border p-4 rounded-xl shadow-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-border-focus",
            invalid ? "border-error/50" : "border-border"
          )}
        >
          <Hash className={cn("w-5 h-5 shrink-0", invalid ? "text-error" : "text-blue")} aria-hidden="true" />
          <label htmlFor={inputId} className="sr-only">{activeFormat} color value</label>
          <input
            id={inputId}
            value={inputText}
            onChange={(e) => handleInputChange(e.target.value)}
            aria-invalid={invalid}
            className="bg-transparent outline-none font-mono font-bold text-lg sm:text-xl w-full tabular-nums"
            placeholder={placeholderByFormat[activeFormat]}
          />
          {invalid && <AlertCircle className="w-4 h-4 text-error shrink-0" aria-hidden="true" />}
        </m.div>
        {invalid && (
          <p role="alert" className="text-xs font-medium text-error">
            Enter a valid {activeFormat} value (e.g. {placeholderByFormat[activeFormat]}).
          </p>
        )}
      </div>
    </div>
  );

  const optionsPanel = (
    <div className="space-y-8">
      <div aria-live="polite" className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 p-6 bg-surface/50 border border-border rounded-2xl shadow-inner">
        <ContrastBadge ratio={contrastWhite} label="On White Background" />
        <ContrastBadge ratio={contrastBlack} label="On Black Background" />
      </div>

      <div className="space-y-4">
        <h2 className="text-xs font-black text-text-muted uppercase tracking-widest-lg flex items-center gap-2">
          <Sparkles className="w-3 h-3" aria-hidden="true" /> Recent Palettes
        </h2>
        <div className="flex flex-wrap gap-3">
          <AnimatePresence mode="popLayout">
            {history.map((c, i) => (
              <m.button
                key={`${c}-${i}`}
                type="button"
                layout
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={() => updateColor(c, false)}
                className="min-w-11 min-h-11 rounded-xl border border-surface shadow-sm hover:scale-105 transition-transform active:scale-95 cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                style={{ backgroundColor: c }}
                aria-label={`Select recent color ${c}`}
                title={c}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );

  const outputPanel = (
    <div className="space-y-4" aria-live="polite">
      {[
        { label: "HEX", value: hex },
        { label: "RGB", value: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` },
        { label: "HSL", value: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` },
        { label: "HSV", value: `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)` },
        { label: "CMYK", value: `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)` },
        { label: "HEX-A", value: `${hex}FF` },
        { label: "GLSL", value: `vec3(${(rgb.r / 255).toFixed(2)}, ${(rgb.g / 255).toFixed(2)}, ${(rgb.b / 255).toFixed(2)})` }
      ].map((row) => (
        <div key={row.label} className="group flex items-center justify-between p-4 bg-surface border border-border rounded-xl hover:border-blue/30 transition-colors shadow-sm gap-3">
          <div className="space-y-0.5 min-w-0">
            <span className="text-tiny font-black text-text-muted uppercase tracking-widest block">{row.label}</span>
            <span className="font-mono text-sm font-bold text-text-2 tabular-nums break-all">{row.value}</span>
          </div>
          <CopyButton text={row.value} aria-label={`Copy ${row.label} value`} />
        </div>
      ))}

      <div className="pt-4">
        <div
          className="w-full p-4 sm:p-8 rounded-4xl flex items-center justify-center transition-colors duration-300 border border-white/5 shadow-2xl"
          style={{ backgroundColor: hex }}
        >
          <span className={cn(
            "text-4xl font-black font-mono tracking-tighter drop-shadow-sm tabular-nums",
            contrastWhite > 4.5 ? "text-white" : "text-black"
          )}>
            {hex}
          </span>
        </div>
      </div>
    </div>
  );

  const infoPanel = (
    <div className="flex justify-end">
      <ShareButton
        url={shareUrl}
        title={`Color ${hex} converted — KaruviLab Color Converter`}
        onQrClick={() => setIsQrOpen(true)}
      />
    </div>
  );

  return (
    <div className="space-y-12">
      <SharedResultBanner hasParams={hasParams} toolName="Color Converter" />
      <QRModal url={shareUrl} isOpen={isQrOpen} onClose={() => setIsQrOpen(false)} />

      <ToolWorkspace
        layout="split"
        input={inputPanel}
        optionsPanel={optionsPanel}
        output={outputPanel}
        infoPanel={infoPanel}
      />
    </div>
  );
}
