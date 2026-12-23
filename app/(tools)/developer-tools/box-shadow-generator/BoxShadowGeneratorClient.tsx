'use client';

import React, { useState, useMemo, useId } from 'react';
import { Plus, Trash2, Layers } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { ToolResultArea } from '@/components/ui/ToolResultArea';
import { KV_BLUE } from '@/src/theme/constants';

interface ShadowLayer {
  id: string;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  inset: boolean;
}

const PRESETS = [
  { name: 'Soft',      layers: [{ id: '1', offsetX: 0, offsetY: 4,  blur: 6,  spread: -1, color: '#000000', opacity: 10, inset: false }] },
  { name: 'Medium',    layers: [{ id: '1', offsetX: 0, offsetY: 10, blur: 15, spread: -3, color: '#000000', opacity: 10, inset: false }] },
  { name: 'Hard',      layers: [{ id: '1', offsetX: 4, offsetY: 4,  blur: 0,  spread: 0,  color: '#000000', opacity: 25, inset: false }] },
  { name: 'Glow Blue', layers: [{ id: '1', offsetX: 0, offsetY: 0,  blur: 20, spread: 0,  color: KV_BLUE, opacity: 40, inset: false }] },
  { name: 'Inner',     layers: [{ id: '1', offsetX: 0, offsetY: 4,  blur: 6,  spread: 0,  color: '#000000', opacity: 20, inset: true  }] },
  { name: 'Layered',   layers: [
    { id: '1', offsetX: 0, offsetY: 1,  blur: 2,  spread: 0, color: '#000000', opacity: 8,  inset: false },
    { id: '2', offsetX: 0, offsetY: 4,  blur: 8,  spread: 0, color: '#000000', opacity: 8,  inset: false },
    { id: '3', offsetX: 0, offsetY: 16, blur: 24, spread: 0, color: '#000000', opacity: 8,  inset: false },
  ]},
];

function hexToRgba(hex: string, opacity: number, compact = false): string {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  return compact
    ? `rgba(${r},${g},${b},${opacity / 100})`
    : `rgba(${r}, ${g}, ${b}, ${opacity / 100})`;
}

function generateCSS(layers: ShadowLayer[], compactColor = false): string {
  if (layers.length === 0) return 'none';
  return layers.map(l => {
    const inset = l.inset ? 'inset ' : '';
    const color = hexToRgba(l.color, l.opacity, compactColor);
    return `${inset}${l.offsetX}px ${l.offsetY}px ${l.blur}px ${l.spread}px ${color}`;
  }).join(', ');
}

function generateTailwind(layers: ShadowLayer[]): string {
  if (layers.length === 0) return 'shadow-none';
  return `shadow-[${generateCSS(layers, true).replace(/,\s+/g, ',').replace(/ /g, '_')}]`;
}

export default function BoxShadowGeneratorClient() {
  const baseId = useId();
  const [layers, setLayers] = useState<ShadowLayer[]>(PRESETS[5]!.layers);
  const [bgColor, setBgColor] = useState<string>('#F8FAFC');
  const [boxColor, setBoxColor] = useState<string>('#FFFFFF');
  const [borderRadius, setBorderRadius] = useState<number>(24);
  const [outputTab, setOutputTab] = useState<'css' | 'tailwind'>('css');

  const cssValue = useMemo(() => generateCSS(layers), [layers]);
  const tailwindValue = useMemo(() => generateTailwind(layers), [layers]);

  const addLayer = () => {
    if (layers.length >= 6) return;
    setLayers([...layers, { id: `${Date.now()}-${layers.length}`, offsetX: 0, offsetY: 10, blur: 15, spread: -3, color: '#000000', opacity: 10, inset: false }]);
  };

  const removeLayer = (id: string) => {
    if (layers.length <= 1) return;
    setLayers(layers.filter(l => l.id !== id));
  };

  const updateLayer = <K extends keyof ShadowLayer>(id: string, field: K, value: ShadowLayer[K]) => {
    setLayers(layers.map(l => l.id === id ? { ...l, [field]: value } : l));
  };

  return (
    <ToolWorkspace
      tabs={{
        options: [
          { id: 'css', label: 'CSS' },
          { id: 'tailwind', label: 'Tailwind' }
        ],
        activeId: outputTab,
        onChange: (id) => setOutputTab(id as 'css' | 'tailwind')
      }}
      input={
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-blue flex items-center gap-2 tabular-nums">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" /> Shadow Layers ({layers.length}/6)
            </h2>
            <button
              type="button"
              onClick={addLayer}
              disabled={layers.length >= 6}
              className="flex items-center gap-1.5 min-h-11 px-3 py-1.5 bg-blue/10 text-blue rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-blue/20 disabled:opacity-50 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add Layer
            </button>
          </div>

          <div className="space-y-4">
            <AnimatePresence initial={false}>
              {layers.map((layer, i) => {
                const layerPrefix = `${baseId}-layer-${layer.id}`;
                return (
                  <m.div
                    key={layer.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="bg-bg border border-border p-5 rounded-3xl space-y-4 relative group"
                  >
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-black text-text-3">Layer {i + 1}</span>
                      <button
                        type="button"
                        onClick={() => removeLayer(layer.id)}
                        disabled={layers.length <= 1}
                        aria-label={`Remove layer ${i + 1}`}
                        className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-muted hover:text-error disabled:opacity-30 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="space-y-2">
                        <label htmlFor={`${layerPrefix}-x`} className="text-xs font-bold uppercase tracking-widest text-text-muted flex justify-between tabular-nums">
                          X <span>{layer.offsetX}px</span>
                        </label>
                        <input id={`${layerPrefix}-x`} type="range" min="-100" max="100" value={layer.offsetX} onChange={e => updateLayer(layer.id, 'offsetX', Number(e.target.value))} className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none" />
                      </div>
                      <div className="space-y-2">
                        <label htmlFor={`${layerPrefix}-y`} className="text-xs font-bold uppercase tracking-widest text-text-muted flex justify-between tabular-nums">
                          Y <span>{layer.offsetY}px</span>
                        </label>
                        <input id={`${layerPrefix}-y`} type="range" min="-100" max="100" value={layer.offsetY} onChange={e => updateLayer(layer.id, 'offsetY', Number(e.target.value))} className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none" />
                      </div>
                      <div className="space-y-2">
                        <label htmlFor={`${layerPrefix}-blur`} className="text-xs font-bold uppercase tracking-widest text-text-muted flex justify-between tabular-nums">
                          Blur <span>{layer.blur}px</span>
                        </label>
                        <input id={`${layerPrefix}-blur`} type="range" min="0" max="100" value={layer.blur} onChange={e => updateLayer(layer.id, 'blur', Number(e.target.value))} className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none" />
                      </div>
                      <div className="space-y-2">
                        <label htmlFor={`${layerPrefix}-spread`} className="text-xs font-bold uppercase tracking-widest text-text-muted flex justify-between tabular-nums">
                          Spread <span>{layer.spread}px</span>
                        </label>
                        <input id={`${layerPrefix}-spread`} type="range" min="-50" max="50" value={layer.spread} onChange={e => updateLayer(layer.id, 'spread', Number(e.target.value))} className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none" />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-6 pt-2">
                      <div className="flex items-center gap-3">
                        <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-border">
                          <input
                            type="color"
                            value={layer.color}
                            aria-label={`Layer ${i + 1} shadow color`}
                            onChange={e => updateLayer(layer.id, 'color', e.target.value)}
                            className="absolute -top-2 -left-2 w-16 h-16 cursor-pointer"
                          />
                        </div>
                        <span className="text-xs font-mono font-bold text-text-3 uppercase tabular-nums">{layer.color}</span>
                      </div>

                      <div className="flex-1 min-w-32 space-y-2">
                        <label htmlFor={`${layerPrefix}-opacity`} className="text-xs font-bold uppercase tracking-widest text-text-muted flex justify-between tabular-nums">
                          Opacity <span>{layer.opacity}%</span>
                        </label>
                        <input id={`${layerPrefix}-opacity`} type="range" min="0" max="100" value={layer.opacity} onChange={e => updateLayer(layer.id, 'opacity', Number(e.target.value))} className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none" />
                      </div>

                      <label htmlFor={`${layerPrefix}-inset`} className="flex items-center gap-2 min-h-11 cursor-pointer">
                        <input id={`${layerPrefix}-inset`} type="checkbox" checked={layer.inset} onChange={e => updateLayer(layer.id, 'inset', e.target.checked)} className="w-4 h-4 rounded text-blue focus-visible:ring-2 focus-visible:ring-border-focus border-border" />
                        <span className="text-xs font-bold text-text-3">Inset</span>
                      </label>
                    </div>
                  </m.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      }
      optionsPanel={
        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Box Properties</h2>
            <div className="space-y-2">
              <label htmlFor={`${baseId}-radius`} className="text-xs font-bold uppercase tracking-widest text-text-muted flex justify-between tabular-nums">
                Border Radius <span>{borderRadius}px</span>
              </label>
              <input id={`${baseId}-radius`} type="range" min="0" max="100" value={borderRadius} onChange={e => setBorderRadius(Number(e.target.value))} className="w-full h-1.5 bg-border rounded-full appearance-none cursor-pointer accent-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none" />
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Presets</h2>
            <div className="grid grid-cols-2 gap-3">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setLayers(p.layers.map(l => ({ ...l })))}
                  className="min-h-11 px-4 py-3 bg-bg border border-border rounded-xl text-xs font-bold text-text-3 hover:text-blue hover:border-blue/30 transition-colors text-left cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      }
      output={
        <div className="flex flex-col space-y-6 h-full">
          {/* Preview Area */}
          <div
            className="w-full h-64 sm:h-80 rounded-3xl border border-border/50 shadow-inner transition-colors duration-300 flex items-center justify-center relative overflow-hidden shrink-0"
            style={{ backgroundColor: bgColor }}
          >
            {/* Colors controls floating */}
            <div className="absolute top-4 left-4 flex gap-4 bg-surface/80 backdrop-blur-md p-2 rounded-2xl border border-border/50 shadow-sm z-content">
              <label htmlFor={`${baseId}-bg-color`} className="flex items-center gap-2 cursor-pointer">
                <input id={`${baseId}-bg-color`} type="color" value={bgColor} onChange={e => setBgColor(e.target.value)} aria-label="Preview background color" className="w-7 h-7 rounded cursor-pointer border-none p-0" />
                <span className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">BG</span>
              </label>
              <label htmlFor={`${baseId}-box-color`} className="flex items-center gap-2 border-l border-border/50 pl-4 cursor-pointer">
                <input id={`${baseId}-box-color`} type="color" value={boxColor} onChange={e => setBoxColor(e.target.value)} aria-label="Preview box color" className="w-7 h-7 rounded cursor-pointer border-none p-0" />
                <span className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Box</span>
              </label>
            </div>

            <div
              className="w-40 h-40 sm:w-48 sm:h-48"
              style={{
                backgroundColor: boxColor,
                borderRadius: `${borderRadius}px`,
                boxShadow: cssValue
              }}
            />
          </div>

          <div className="flex-1 min-h-40">
            <ToolResultArea
              label="Export Code"
              value={outputTab === 'css' ? `box-shadow: ${cssValue};` : tailwindValue}
              language={outputTab}
            />
          </div>
        </div>
      }
    />
  );
}
