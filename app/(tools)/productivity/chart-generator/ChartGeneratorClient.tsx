"use client";

import React, { useState, useRef, useEffect } from "react";
import { Download, Copy, Check, Palette, LayoutGrid } from "lucide-react";
import { m } from "framer-motion";
import { useToast } from "@/components/ui/Toast";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { DataPoint, ChartType, PALETTES, ChartOptions } from "./types";
import ChartPreview from "./ChartPreview";
import ChartControls from "./ChartControls";

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach(b => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

export default function ChartGeneratorClient() {
  const { toast } = useToast();
  const [data, setData] = useState<DataPoint[]>([
    { id: "1", label: "Q1", value: 450, color: PALETTES[4]!.colors[0]! },
    { id: "2", label: "Q2", value: 680, color: PALETTES[4]!.colors[1]! },
    { id: "3", label: "Q3", value: 520, color: PALETTES[4]!.colors[2]! },
    { id: "4", label: "Q4", value: 890, color: PALETTES[4]!.colors[3]! },
  ]);
  
  const [type, setType] = useState<ChartType>("bar");
  const [options, setOptions] = useState<ChartOptions>({
    showValues: true,
    smoothLines: true,
    showGrid: true,
    activePalette: 4,
    title: "Sales Performance 2026"
  });
  
  const svgRef = useRef<SVGSVGElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const addPoint = () => {
    const palette = PALETTES[options.activePalette]!.colors;
    const nextColor = palette[data.length % palette.length]!;
    setData([...data, { 
      id: Math.random().toString(36).substring(7), 
      label: `Point ${data.length + 1}`, 
      value: 100, 
      color: nextColor
    }]);
  };

  const updatePoint = <K extends keyof DataPoint>(id: string, key: K, val: DataPoint[K]) => {
    setData(data.map(p => p.id === id ? { ...p, [key]: val } : p));
  };

  const removePoint = (id: string) => {
    if (data.length <= 1) {
      toast("Keep at least one data point", "error");
      return;
    }
    setData(data.filter(p => p.id !== id));
  };

  const applyPalette = (index: number) => {
    setOptions({ ...options, activePalette: index });
    const palette = PALETTES[index]!.colors;
    setData(data.map((p, i) => ({
      ...p,
      color: palette[i % palette.length]!
    })));
  };

  const downloadPNG = () => {
    if (!svgRef.current) return;
    
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    
    canvas.width = 1600;
    canvas.height = 1200;
    
    img.onload = () => {
      if (!ctx) return;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, 1600, 1200);
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${options.title.toLowerCase().replace(/\s+/g, '-') || 'chart'}.png`;
      a.click();
      toast("Chart exported as PNG", "success");
    };
    
    img.src = "data:image/svg+xml;base64," + utf8ToBase64(svgData);
  };

  const copySVG = async () => {
    if (!svgRef.current) return;
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    try {
      await navigator.clipboard.writeText(svgData);
      setCopied(true);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      toast("SVG code copied to clipboard", "success");
    } catch {
      toast("Failed to copy", "error");
    }
  };

  const copyImage = async () => {
    if (!svgRef.current) return;
    
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    
    canvas.width = 1600;
    canvas.height = 1200;
    
    img.onload = () => {
      if (!ctx) return;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, 1600, 1200);
      
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob })
          ]);
          toast("Image copied to clipboard", "success");
        } catch {
          toast("Failed to copy image", "error");
        }
      });
    };
    
    img.src = "data:image/svg+xml;base64," + utf8ToBase64(svgData);
  };

  return (
    <ToolWorkspace
      input={
        <ChartControls 
          data={data}
          type={type}
          options={options}
          setData={setData}
          setType={setType}
          setOptions={setOptions}
          addPoint={addPoint}
          updatePoint={updatePoint}
          removePoint={removePoint}
          applyPalette={applyPalette}
        />
      }
      output={
        <div className="flex flex-col items-center justify-center min-h-[500px] h-full relative overflow-hidden group/canvas py-4 md:py-8">
          <div className="relative z-content w-full flex flex-col items-center gap-12">
            {options.title && (
              <m.h2 
                key={options.title}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-2xl md:text-3xl font-black tracking-tight text-center max-w-lg"
              >
                {options.title}
              </m.h2>
            )}

            <ChartPreview 
              data={data}
              type={type}
              options={options}
              svgRef={svgRef}
            />
            
            <div className="flex flex-wrap justify-center gap-6 max-w-xl">
              {data.map((d) => (
                <div key={d.id} className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full shadow-sm inline-block shrink-0" style={{ backgroundColor: d.color }} />
                  <span className="text-xs font-bold text-text-2">{d.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 sm:mt-0 sm:absolute top-2 right-2 flex items-center gap-3 opacity-100 sm:opacity-0 sm:group-hover/canvas:opacity-100 sm:group-focus-within/canvas:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => void copySVG()}
              aria-label="Copy SVG code"
              className="min-w-11 min-h-11 p-3 bg-surface border border-border rounded-2xl text-text-3 hover:text-primary hover:border-primary/30 transition-all active:scale-90 shadow-sm flex items-center justify-center"
              title="Copy SVG Code"
            >
              {copied ? <Check className="w-4 h-4 text-success" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => void copyImage()}
              aria-label="Copy PNG image to clipboard"
              className="min-w-11 min-h-11 p-3 bg-surface border border-border rounded-2xl text-text-3 hover:text-primary hover:border-primary/30 transition-all active:scale-90 shadow-sm flex items-center justify-center"
              title="Copy Image"
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={downloadPNG}
              className="min-h-11 flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-primary/20 hover:scale-105 active:scale-95 transition-all"
            >
              <Download className="w-4 h-4" aria-hidden="true" /> Export PNG
            </button>
          </div>
        </div>
      }
      infoPanel={
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 bg-surface border border-border rounded-4xl flex items-center gap-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-primary/5 flex items-center justify-center text-primary flex-shrink-0">
              <Palette className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Visual Palettes</h3>
              <p className="text-xs text-text-muted">Apply curated color schemes for consistent brand aesthetics.</p>
            </div>
          </div>
          <div className="p-6 bg-surface border border-border rounded-4xl flex items-center gap-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-primary/5 flex items-center justify-center text-primary flex-shrink-0">
              <LayoutGrid className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Client-Side Exports</h3>
              <p className="text-xs text-text-muted">Download scalable SVG markup or rendered high-res PNG charts offline.</p>
            </div>
          </div>
        </div>
      }
    />
  );
}
