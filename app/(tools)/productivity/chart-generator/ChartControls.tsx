"use client";

import React, { useState, useId } from "react";
import { 
  BarChart, PieChart, LineChart, CircleDashed, 
  Type, Trash2, Plus, ArrowUp, ArrowDown, AreaChart
} from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { cn } from "@/src/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { DataPoint, ChartType, PALETTES, ChartOptions } from "./types";

interface ChartControlsProps {
  data: DataPoint[];
  type: ChartType;
  options: ChartOptions;
  setData: (data: DataPoint[]) => void;
  setType: (type: ChartType) => void;
  setOptions: (options: ChartOptions) => void;
  addPoint: () => void;
  updatePoint: <K extends keyof DataPoint>(id: string, key: K, val: DataPoint[K]) => void;
  removePoint: (id: string) => void;
  applyPalette: (index: number) => void;
}

export default function ChartControls({
  data, type, options, setData, setType, setOptions,
  addPoint, updatePoint, removePoint, applyPalette
}: ChartControlsProps) {
  const { toast } = useToast();
  const titleId = useId();
  const [csvText, setCsvText] = useState("");
  const [showImport, setShowImport] = useState(false);

  const movePoint = (index: number, direction: 'up' | 'down') => {
    const newData = [...data];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= data.length) return;
    
    [newData[index], newData[targetIndex]] = [newData[targetIndex]!, newData[index]!];
    setData(newData);
  };

  const handleImport = () => {
    try {
      const lines = csvText.trim().split("\n").filter(line => line.trim() !== "");
      const parsed: DataPoint[] = [];
      let skipped = 0;
      lines.forEach((line, i) => {
        const parts = line.split(",").map(s => s.trim());
        const label = parts[0] || `Item ${i + 1}`;
        const rawVal = Number(parts[1]);
        if (!Number.isFinite(rawVal) || rawVal < 0) {
          skipped++;
          return;
        }
        const color = parts[2] || PALETTES[options.activePalette]?.colors[i % (PALETTES[options.activePalette]?.colors.length || 1)] || "#4F46E5";
        parsed.push({
          id: Math.random().toString(36).substring(7),
          label,
          value: rawVal,
          color
        });
      });
      if (parsed.length > 0) {
        setData(parsed);
        setShowImport(false);
        setCsvText("");
        toast(skipped > 0 ? `Imported ${parsed.length} rows (${skipped} non-numeric rows skipped)` : "Data imported successfully", "success");
      } else {
        toast("No valid non-negative 'Label, Value' rows found", "error");
      }
    } catch {
      toast("Failed to parse CSV", "error");
    }
  };

  return (
    <div className="space-y-6 lg:sticky lg:top-24">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-widest text-text-muted">Chart Configuration</h2>
          <div className="flex bg-bg p-1 rounded-xl border border-border" role="group" aria-label="Chart type">
            {(["bar", "line", "area", "pie", "doughnut"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                aria-label={`${t.charAt(0).toUpperCase() + t.slice(1)} chart`}
                onClick={() => setType(t)}
                className={cn(
                  "min-w-11 min-h-11 p-2 rounded-lg transition-all flex items-center justify-center",
                  type === t ? "bg-primary text-white shadow-md shadow-primary/20" : "text-text-muted hover:text-text"
                )}
                title={t.charAt(0).toUpperCase() + t.slice(1)}
              >
                {t === "bar" && <BarChart className="w-4 h-4" aria-hidden="true" />}
                {t === "line" && <LineChart className="w-4 h-4" aria-hidden="true" />}
                {t === "area" && <AreaChart className="w-4 h-4" aria-hidden="true" />}
                {t === "pie" && <PieChart className="w-4 h-4" aria-hidden="true" />}
                {t === "doughnut" && <CircleDashed className="w-4 h-4" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor={titleId} className="text-xs font-bold uppercase tracking-wider text-text-muted ml-1 block">Chart Title</label>
            <div className="relative group">
              <Type className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted group-focus-within:text-primary transition-colors" aria-hidden="true" />
              <input
                id={titleId}
                value={options.title}
                onChange={(e) => setOptions({ ...options, title: e.target.value })}
                placeholder="Enter chart title..."
                className="w-full h-12 pl-12 pr-4 bg-bg border border-border rounded-2xl text-sm font-bold focus:border-primary outline-none transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              aria-pressed={options.showValues}
              onClick={() => setOptions({ ...options, showValues: !options.showValues })}
              className={cn(
                "min-h-14 flex flex-col items-center justify-center p-3 rounded-2xl border transition-all gap-1",
                options.showValues ? "bg-primary/5 border-primary text-primary" : "bg-bg border-border text-text-muted"
              )}
            >
              <span className="text-xs font-black uppercase tracking-tight">Show Values</span>
              <div className={cn("w-6 h-3 rounded-full relative transition-colors", options.showValues ? "bg-primary" : "bg-text-4")}>
                <div className={cn("absolute top-0.5 w-2 h-2 bg-surface rounded-full transition-all", options.showValues ? "right-0.5" : "left-0.5")} />
              </div>
            </button>
            <button
              type="button"
              aria-pressed={options.showGrid}
              onClick={() => setOptions({ ...options, showGrid: !options.showGrid })}
              className={cn(
                "min-h-14 flex flex-col items-center justify-center p-3 rounded-2xl border transition-all gap-1",
                options.showGrid ? "bg-primary/5 border-primary text-primary" : "bg-bg border-border text-text-muted"
              )}
            >
              <span className="text-xs font-black uppercase tracking-tight">Show Grid</span>
              <div className={cn("w-6 h-3 rounded-full relative transition-colors", options.showGrid ? "bg-primary" : "bg-text-4")}>
                <div className={cn("absolute top-0.5 w-2 h-2 bg-surface rounded-full transition-all", options.showGrid ? "right-0.5" : "left-0.5")} />
              </div>
            </button>
          </div>

          {(type === "line" || type === "area") && (
            <div className="flex items-center justify-between p-4 bg-bg border border-border rounded-2xl">
              <span className="text-xs font-bold text-text-2">Smooth Curves</span>
              <button
                type="button"
                role="switch"
                aria-checked={options.smoothLines}
                aria-label="Toggle smooth curves"
                onClick={() => setOptions({ ...options, smoothLines: !options.smoothLines })}
                className={cn(
                  "min-w-11 min-h-7 w-11 h-7 rounded-full transition-colors relative flex items-center",
                  options.smoothLines ? "bg-primary" : "bg-text-4"
                )}
              >
                <m.div 
                  animate={{ x: options.smoothLines ? 20 : 4 }}
                  className="w-5 h-5 bg-surface rounded-full shadow-sm"
                />
              </button>
            </div>
          )}

          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-text-muted ml-1 block">Color Palette</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Color palette presets">
              {PALETTES.map((p, i) => (
                <button
                  key={p.name}
                  type="button"
                  aria-label={`Apply ${p.name} palette`}
                  aria-pressed={options.activePalette === i}
                  onClick={() => applyPalette(i)}
                  className={cn(
                    "min-h-11 flex items-center p-2 rounded-xl border transition-all",
                    options.activePalette === i ? "border-primary scale-105 shadow-sm" : "border-transparent opacity-60 hover:opacity-100"
                  )}
                >
                  {p.colors.slice(0, 3).map((c) => (
                    <span key={c} className="w-4 h-4 first:rounded-l-lg last:rounded-r-lg inline-block" style={{ backgroundColor: c }} />
                  ))}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="w-full h-px bg-border my-6" />

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-widest text-text-muted">Data Points</h2>
          <button
            type="button"
            onClick={() => setShowImport(!showImport)}
            className="min-h-11 px-2 text-xs font-black text-primary hover:underline"
          >
            {showImport ? "Show List" : "Import CSV"}
          </button>
        </div>

        {showImport ? (
          <div className="space-y-4">
            <textarea
              aria-label="CSV label, value rows"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Label, Value (one per line)..."
              className="w-full h-40 p-4 bg-bg border border-border rounded-2xl text-xs font-mono focus:border-primary outline-none resize-none"
            />
            <button
              type="button"
              onClick={handleImport}
              className="w-full min-h-11 py-3 bg-primary text-white rounded-xl font-bold text-xs"
            >
              Parse &amp; Apply
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-3 max-h-96 overflow-y-auto pr-2 no-scrollbar">
              <AnimatePresence initial={false}>
                {data.map((p, i) => (
                  <m.div 
                    key={p.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="p-4 bg-bg border border-border rounded-2xl space-y-3 group relative"
                  >
                    <div className="flex sm:absolute top-3 right-3 items-center justify-end gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-all">
                      <button
                        type="button"
                        onClick={() => movePoint(i, 'up')}
                        disabled={i === 0}
                        aria-label={`Move ${p.label} up`}
                        className="min-w-9 min-h-9 p-1.5 rounded-lg text-text-muted hover:bg-primary/10 hover:text-primary disabled:opacity-30 flex items-center justify-center"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePoint(i, 'down')}
                        disabled={i === data.length - 1}
                        aria-label={`Move ${p.label} down`}
                        className="min-w-9 min-h-9 p-1.5 rounded-lg text-text-muted hover:bg-primary/10 hover:text-primary disabled:opacity-30 flex items-center justify-center"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePoint(p.id)}
                        aria-label={`Remove ${p.label}`}
                        className="min-w-9 min-h-9 p-1.5 rounded-lg text-text-muted hover:bg-error/10 hover:text-error transition-all active:scale-90 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      <input 
                        type="color"
                        value={p.color}
                        onChange={(e) => updatePoint(p.id, "color", e.target.value)}
                        aria-label={`Color for ${p.label}`}
                        className="w-8 h-8 rounded-lg bg-transparent border-none cursor-pointer"
                      />
                      <div className="flex-1 space-y-1">
                        <input 
                          value={p.label}
                          onChange={(e) => updatePoint(p.id, "label", e.target.value)}
                          aria-label={`Label for point ${i + 1}`}
                          className="w-full bg-transparent border-none outline-none font-bold text-sm text-text"
                          placeholder="Label..."
                        />
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-text-muted uppercase">Value:</span>
                          <input 
                            type="number"
                            min={0}
                            value={p.value}
                            onChange={(e) => updatePoint(p.id, "value", Math.max(0, Number(e.target.value) || 0))}
                            aria-label={`Value for ${p.label}`}
                            className="bg-transparent border-none outline-none font-mono text-xs text-primary w-24"
                          />
                        </div>
                      </div>
                    </div>
                  </m.div>
                ))}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={addPoint}
              className="w-full min-h-12 py-4 bg-primary/5 border-2 border-dashed border-primary/20 rounded-2xl text-primary font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-primary/10 hover:border-primary/30 transition-all active:scale-98"
            >
              <Plus className="w-4 h-4" /> Add Data Point
            </button>
          </>
        )}
      </div>
    </div>
  );
}
