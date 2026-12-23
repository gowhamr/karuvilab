'use client';

import React, { useState, useMemo } from 'react';
import { Eye, ArrowLeftRight, Check, AlertTriangle } from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';

function normalizeHex6(hex: string): string | null {
  const trimmed = hex.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  const shortMatch = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(withHash);
  if (shortMatch) {
    return `#${shortMatch[1]}${shortMatch[1]}${shortMatch[2]}${shortMatch[2]}${shortMatch[3]}${shortMatch[3]}`.toUpperCase();
  }
  const fullMatch = /^#([0-9a-fA-F]{6})$/.exec(withHash);
  return fullMatch ? `#${fullMatch[1]!.toUpperCase()}` : null;
}

function hexToRgbLinear(hex: string): number[] {
  const normalized = normalizeHex6(hex) || '#000000';
  const c = normalized.slice(1);
  return [0, 2, 4].map(i => {
    const val = parseInt(c.substring(i, i + 2), 16) / 255;
    return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
}

function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgbLinear(hex);
  return 0.2126 * rgb[0]! + 0.7152 * rgb[1]! + 0.0722 * rgb[2]!;
}

function getContrastRatio(fg: string, bg: string) {
  const l1 = getRelativeLuminance(fg);
  const l2 = getRelativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = (lighter + 0.05) / (darker + 0.05);

  return {
    ratio,
    ratioDisplay: ratio.toFixed(2) + ':1',
    aa: {
      normal: ratio >= 4.5,
      large: ratio >= 3.0,
      ui: ratio >= 3.0,
    },
    aaa: {
      normal: ratio >= 7.0,
      large: ratio >= 4.5,
    },
    level: ratio >= 7 ? 'aaa' : ratio >= 4.5 ? 'aa' : 'fail'
  };
}

export default function ContrastCheckerClient() {
  const [fg, setFg] = useState<string>('#4F46E5');
  const [bg, setBg] = useState<string>('#F8FAFC');
  const [fgInput, setFgInput] = useState<string>('#4F46E5');
  const [bgInput, setBgInput] = useState<string>('#F8FAFC');
  const [fgInvalid, setFgInvalid] = useState<boolean>(false);
  const [bgInvalid, setBgInvalid] = useState<boolean>(false);

  const result = useMemo(() => getContrastRatio(fg, bg), [fg, bg]);

  const handleFgTextChange = (val: string) => {
    setFgInput(val);
    const parsed = normalizeHex6(val);
    if (parsed) {
      setFg(parsed);
      setFgInvalid(false);
    } else {
      setFgInvalid(true);
    }
  };

  const handleBgTextChange = (val: string) => {
    setBgInput(val);
    const parsed = normalizeHex6(val);
    if (parsed) {
      setBg(parsed);
      setBgInvalid(false);
    } else {
      setBgInvalid(true);
    }
  };

  const swapColors = () => {
    setFg(bg);
    setBg(fg);
    setFgInput(bg);
    setBgInput(fg);
    setFgInvalid(false);
    setBgInvalid(false);
  };

  const inputContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-blue flex items-center gap-2">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Color Selection
        </h2>
      </div>

      <div className="space-y-6 relative">
        <div className="space-y-3">
          <label htmlFor="contrast-fg-text" className="text-xs font-bold text-text-3 block">Foreground (Text) Color</label>
          <div className="flex gap-4">
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden shadow-sm shrink-0 border border-border">
              <input
                type="color"
                value={fg}
                onChange={(e) => {
                  const next = e.target.value.toUpperCase();
                  setFg(next);
                  setFgInput(next);
                  setFgInvalid(false);
                }}
                aria-label="Foreground color picker"
                className="absolute -top-2 -left-2 w-20 h-20 cursor-pointer"
              />
            </div>
            <input
              id="contrast-fg-text"
              type="text"
              value={fgInput.toUpperCase()}
              onChange={(e) => handleFgTextChange(e.target.value)}
              aria-invalid={fgInvalid}
              className={cn(
                "w-full bg-bg border rounded-2xl py-3.5 px-4 font-mono text-lg text-text focus:ring-4 focus:ring-blue/10 focus:border-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none transition-colors uppercase tabular-nums",
                fgInvalid ? "border-error" : "border-border"
              )}
            />
          </div>
          {fgInvalid && (
            <p role="alert" className="text-xs font-medium text-error">
              Enter a valid 3- or 6-digit HEX color (e.g. #4F46E5).
            </p>
          )}
        </div>

        <div className="flex justify-start pl-1.5">
          <button
            type="button"
            onClick={swapColors}
            aria-label="Swap foreground and background colors"
            className="min-w-11 min-h-11 bg-surface border border-border rounded-full flex items-center justify-center text-text-3 hover:text-blue hover:border-blue shadow-sm transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
            title="Swap Colors"
          >
            <ArrowLeftRight className="w-4 h-4 rotate-90" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3">
          <label htmlFor="contrast-bg-text" className="text-xs font-bold text-text-3 block">Background Color</label>
          <div className="flex gap-4">
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden shadow-sm shrink-0 border border-border">
              <input
                type="color"
                value={bg}
                onChange={(e) => {
                  const next = e.target.value.toUpperCase();
                  setBg(next);
                  setBgInput(next);
                  setBgInvalid(false);
                }}
                aria-label="Background color picker"
                className="absolute -top-2 -left-2 w-20 h-20 cursor-pointer"
              />
            </div>
            <input
              id="contrast-bg-text"
              type="text"
              value={bgInput.toUpperCase()}
              onChange={(e) => handleBgTextChange(e.target.value)}
              aria-invalid={bgInvalid}
              className={cn(
                "w-full bg-bg border rounded-2xl py-3.5 px-4 font-mono text-lg text-text focus:ring-4 focus:ring-blue/10 focus:border-blue focus-visible:ring-2 focus-visible:ring-border-focus outline-none transition-colors uppercase tabular-nums",
                bgInvalid ? "border-error" : "border-border"
              )}
            />
          </div>
          {bgInvalid && (
            <p role="alert" className="text-xs font-medium text-error">
              Enter a valid 3- or 6-digit HEX color (e.g. #F8FAFC).
            </p>
          )}
        </div>
      </div>

      <div className="pt-6 border-t border-border/50" aria-live="polite">
        <div className="flex items-center justify-between mb-4">
          <span className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">Contrast Ratio</span>
          <span className={cn(
            "px-3 py-1 rounded-lg text-tiny font-bold uppercase tracking-widest-sm",
            result.level === 'aaa' ? "bg-success/10 text-success" :
            result.level === 'aa' ? "bg-blue/10 text-blue" : "bg-error/10 text-error"
          )}>
            {result.level === 'fail' ? 'FAIL' : `Pass ${result.level.toUpperCase()}`}
          </span>
        </div>

        <div className="text-center bg-bg border border-border p-6 rounded-3xl">
          <span className={cn(
            "text-6xl font-black tracking-tighter block tabular-nums",
            result.level === 'fail' ? "text-error" : "text-text"
          )}>
            {result.ratioDisplay}
          </span>
        </div>
      </div>
    </div>
  );

  const outputContent = (
    <div className="space-y-6">
      <div
        className="rounded-4xl p-8 border border-border/50 shadow-sm space-y-6 transition-colors duration-300"
        style={{ backgroundColor: bg }}
      >
        <div style={{ color: fg }} className="space-y-6 transition-colors duration-300">
          <div>
            <h3 className="text-tiny font-bold uppercase tracking-widest-sm opacity-75 mb-2">Normal Text (16px)</h3>
            <p className="text-base">
              The quick brown fox jumps over the lazy dog. A good contrast ratio ensures that users with visual impairments can read the text comfortably.
            </p>
          </div>

          <div>
            <h3 className="text-tiny font-bold uppercase tracking-widest-sm opacity-75 mb-2">Large Text (24px Bold)</h3>
            <p className="text-2xl font-bold tracking-tight">
              Design for Accessibility
            </p>
          </div>

          <div>
            <h3 className="text-tiny font-bold uppercase tracking-widest-sm opacity-75 mb-2">UI Component</h3>
            <div className="inline-flex items-center justify-center px-6 py-3 rounded-xl font-bold border transition-colors duration-300" style={{ borderColor: fg }}>
              Interactive Button
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6" aria-live="polite">
        <h2 className="text-tiny font-bold uppercase tracking-widest-sm text-text-muted">WCAG Compliance</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: 'AA Normal Text', pass: result.aa.normal, req: '4.5:1' },
            { label: 'AA Large Text', pass: result.aa.large, req: '3.0:1' },
            { label: 'AA UI Components', pass: result.aa.ui, req: '3.0:1' },
            { label: 'AAA Normal Text', pass: result.aaa.normal, req: '7.0:1' },
            { label: 'AAA Large Text', pass: result.aaa.large, req: '4.5:1' },
          ].map((item) => (
            <div key={item.label} className="bg-bg border border-border p-4 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-text-3 block">{item.label}</span>
                <span className="text-tiny font-medium text-text-muted uppercase tracking-widest tabular-nums">Req: {item.req}</span>
              </div>
              {item.pass ? (
                <div className="w-6 h-6 rounded-full bg-success/10 flex items-center justify-center" aria-label="Pass">
                  <Check className="w-3 h-3 text-success" aria-hidden="true" />
                </div>
              ) : (
                <div className="w-6 h-6 rounded-full bg-error/10 flex items-center justify-center" aria-label="Fail">
                  <AlertTriangle className="w-3 h-3 text-error" aria-hidden="true" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      layout="split"
      input={inputContent}
      output={outputContent}
    />
  );
}
