"use client";

import { IMAGE_FORMATS, PRESETS, ImageFormat, ConversionPreset } from "../types";
import { SliderField } from "@/components/ui/SliderField";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/Accordion";
import { Settings2, Zap, Scaling, Crown } from "lucide-react";
import { m } from "framer-motion";

interface ImageConverterControlsProps {
  targetFmt: ImageFormat;
  setTargetFmt: (fmt: ImageFormat) => void;
  quality: number;
  setQuality: (q: number) => void;
  preset: ConversionPreset;
  setPreset: (p: ConversionPreset) => void;
}

export function ImageConverterControls({
  targetFmt,
  setTargetFmt,
  quality,
  setQuality,
  preset,
  setPreset,
}: ImageConverterControlsProps) {
  const fmtInfo = IMAGE_FORMATS.find((f) => f.value === targetFmt)!;

  const handlePresetChange = (p: ConversionPreset) => {
    setPreset(p);
    setQuality(PRESETS[p].quality);
  };

  const getPresetIcon = (p: ConversionPreset) => {
    switch (p) {
      case "fast": return <Zap className="w-4 h-4" />;
      case "balanced": return <Scaling className="w-4 h-4" />;
      case "high-quality": return <Crown className="w-4 h-4" />;
    }
  };

  return (
    <div className="bg-surface border border-border rounded-4xl p-6 sm:p-8 shadow-sm space-y-8">
      {/* Format Selection */}
      <div className="space-y-4">
        <span id="converter-format-label" className="text-tiny font-bold uppercase tracking-widest-sm text-text-4 block">
          Output Format
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="group" aria-labelledby="converter-format-label">
          {IMAGE_FORMATS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={targetFmt === f.value}
              onClick={() => setTargetFmt(f.value)}
              className={`relative min-h-11 py-4 rounded-2xl text-tiny font-bold uppercase tracking-widest-sm transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                targetFmt === f.value
                  ? "bg-primary text-primary-foreground border-primary shadow-lg"
                  : "bg-bg text-text-3 border-border hover:border-primary/50"
              }`}
            >
              {f.label}
              {targetFmt === f.value && (
                <m.div
                  layoutId="active-fmt"
                  className="absolute inset-0 rounded-2xl border-2 border-white/20"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Presets */}
      <div className="space-y-4">
        <span id="converter-preset-label" className="text-tiny font-bold uppercase tracking-widest-sm text-text-4 block">
          Conversion Preset
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="group" aria-labelledby="converter-preset-label">
          {(Object.keys(PRESETS) as ConversionPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={preset === p}
              onClick={() => handlePresetChange(p)}
              className={`min-h-11 flex items-start gap-4 p-4 rounded-2xl transition-colors border text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                preset === p
                  ? "bg-primary/5 border-primary"
                  : "bg-bg border-border hover:border-border/80"
              }`}
            >
              <div className={`mt-0.5 p-2 rounded-xl ${
                preset === p ? "bg-primary text-primary-foreground" : "bg-surface text-text-4"
              }`}>
                {getPresetIcon(p)}
              </div>
              <div>
                <p className={`font-black text-xs uppercase tracking-wider ${
                  preset === p ? "text-primary" : "text-text"
                }`}>
                  {PRESETS[p].label}
                </p>
                <p className="text-xs text-text-4 font-medium mt-0.5 leading-relaxed">
                  {PRESETS[p].description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Advanced Options */}
      <Accordion type="single" collapsible className="border-t border-border pt-2">
        <AccordionItem value="advanced" className="border-none">
          <AccordionTrigger className="hover:no-underline py-2">
            <div className="flex items-center gap-2 text-text-3">
              <Settings2 className="w-4 h-4" />
              <span className="text-xs font-black uppercase tracking-wider">Advanced Settings</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="pt-6 space-y-6">
            {fmtInfo.lossy && (
              <SliderField
                id="quality"
                label="Quality Compression"
                min={1}
                max={100}
                value={quality}
                onChange={setQuality}
                format={(v) => `${v}%`}
              />
            )}
            {!fmtInfo.lossy && (
              <p className="text-xs text-text-4 italic">
                {fmtInfo.label} is a lossless format. Quality settings do not apply.
              </p>
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
