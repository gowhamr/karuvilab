"use client";

import { useState, useCallback, useMemo } from "react";
import { Binary, Search, Grid, Check } from "lucide-react";
import { ISO8583_FIELD_NAMES, ISO8583_DEFS } from "@/src/lib/iso8583/parser";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";

export const PRESET_BITMAPS = [
  {
    label: "Financial Purchase (7224640108800000)",
    hex: "7224640108800000"
  },
  {
    label: "Financial Response w/ DE 39 (722400000A800000)",
    hex: "722400000A800000"
  },
  {
    label: "128-bit Network Sign-On (82200000000000000400000000000000)",
    hex: "82200000000000000400000000000000"
  }
];

function decodeBitmapHex(hex: string): { present: Set<number>; cleaned: string; error?: string } {
  const cleaned = hex.replace(/\s+/g, "").toUpperCase();
  if (!cleaned) {
    return { present: new Set(), cleaned, error: "Enter a 16-char (64-bit) or 32-char (128-bit) hex bitmap." };
  }
  if (!/^[0-9A-F]+$/.test(cleaned)) {
    return { present: new Set(), cleaned, error: "Bitmap must contain hexadecimal characters (0–9, A–F) only." };
  }
  if (cleaned.length !== 16 && cleaned.length !== 32) {
    return {
      present: new Set(),
      cleaned,
      error: `Expected 16 (64-bit) or 32 (128-bit) hex characters, got ${cleaned.length}.`,
    };
  }

  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes.push(parseInt(cleaned.substring(i, i + 2), 16));
  }

  const present = new Set<number>();
  bytes.forEach((b, byteIdx) => {
    for (let bit = 7; bit >= 0; bit--) {
      if (b & (1 << bit)) {
        const fieldNum = byteIdx * 8 + (8 - bit);
        present.add(fieldNum);
      }
    }
  });
  return { present, cleaned };
}

export default function ISO8583BitmapClient() {
  const [hexInput, setHexInput] = useState("7224640108800000");
  const [selectedFields, setSelectedFields] = useState<Set<number>>(
    () => decodeBitmapHex("7224640108800000").present
  );
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "selected" | "primary" | "secondary">("all");
  const [formatSpace, setFormatSpace] = useState(false);

  const decodeHex = useCallback((hex: string) => decodeBitmapHex(hex), []);

  const handleDecodeInput = useCallback(() => {
    const { present, error } = decodeHex(hexInput);
    if (error) {
      setDecodeError(error);
      return;
    }
    setDecodeError(null);
    setSelectedFields(present);
  }, [hexInput, decodeHex]);

  const toggleField = (fieldNum: number) => {
    const updated = new Set(selectedFields);
    if (updated.has(fieldNum)) {
      updated.delete(fieldNum);
    } else {
      updated.add(fieldNum);
    }

    // Auto-manage Field 1 if any field > 64 is checked
    const hasSecondary = Array.from(updated).some(f => f > 64);
    if (hasSecondary) updated.add(1);
    else updated.delete(1);

    setSelectedFields(updated);
  };

  const generatedHex = useMemo(() => {
    const maxField = Array.from(selectedFields).some(f => f > 64) ? 128 : 64;
    const numBytes = maxField / 8;
    const bytes = new Uint8Array(numBytes);

    selectedFields.forEach(fieldNum => {
      if (fieldNum >= 1 && fieldNum <= maxField) {
        const byteIdx = Math.floor((fieldNum - 1) / 8);
        const bitPos = 7 - ((fieldNum - 1) % 8);
        bytes[byteIdx]! |= (1 << bitPos);
      }
    });

    const hexArr = Array.from(bytes).map(b => b.toString(16).padStart(2, "0").toUpperCase());
    return formatSpace ? hexArr.join(" ") : hexArr.join("");
  }, [selectedFields, formatSpace]);

  // Binary Bit Matrix representation (16 bytes = 128 bits)
  const bitMatrix = useMemo(() => {
    const maxField = Array.from(selectedFields).some(f => f > 64) ? 128 : 64;
    const rows = [];
    for (let byteIdx = 0; byteIdx < maxField / 8; byteIdx++) {
      const bits = [];
      for (let bitIdx = 0; bitIdx < 8; bitIdx++) {
        const fieldNum = byteIdx * 8 + bitIdx + 1;
        bits.push({
          fieldNum,
          active: selectedFields.has(fieldNum)
        });
      }
      rows.push({ byteIdx: byteIdx + 1, bits });
    }
    return rows;
  }, [selectedFields]);

  const filteredFieldsList = useMemo(() => {
    let list = Array.from({ length: 128 }, (_, i) => i + 1);
    
    if (filterMode === "selected") {
      list = list.filter(f => selectedFields.has(f));
    } else if (filterMode === "primary") {
      list = list.filter(f => f <= 64);
    } else if (filterMode === "secondary") {
      list = list.filter(f => f > 64);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(f => {
        const name = ISO8583_FIELD_NAMES[f] || `Field ${f}`;
        return f.toString().includes(q) || name.toLowerCase().includes(q);
      });
    }

    return list;
  }, [selectedFields, filterMode, searchQuery]);

  return (
    <ToolWorkspace
      layout="split"
      input={
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="iso-bitmap-hex-input" className="text-sm font-bold text-text-2 flex items-center gap-2">
              <Binary className="w-4 h-4 text-primary" aria-hidden="true" />
              Hex Bitmap Input
            </label>
            
            <div className="flex items-center gap-2">
              <label htmlFor="iso-bitmap-preset" className="text-xs font-semibold text-text-muted">Presets:</label>
              <select
                id="iso-bitmap-preset"
                aria-label="Select Preset Bitmap"
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) {
                    setHexInput(val);
                    const { present } = decodeHex(val);
                    setDecodeError(null);
                    setSelectedFields(present);
                  }
                }}
                className="min-h-11 px-3 py-1.5 rounded-lg bg-elevated border border-border text-xs font-medium text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <option value="">Choose Preset...</option>
                {PRESET_BITMAPS.map((p, idx) => (
                  <option key={idx} value={p.hex}>{p.label}</option>
                ))}
              </select>
            </div>
          </div>
  
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <ToolInput
                id="iso-bitmap-hex-input"
                value={hexInput}
                onChange={(val) => {
                  setHexInput(val);
                  if (decodeError) setDecodeError(null);
                }}
                placeholder="e.g. 7224640108800000"
                mono
                description="16 Chars = 64-bit Primary, 32 Chars = 128-bit Secondary"
              />
            </div>
            <button
              id="iso-bitmap-decode-btn"
              type="button"
              onClick={handleDecodeInput}
              className="min-h-11 px-5 py-3 rounded-xl bg-primary text-white font-bold text-sm hover:opacity-90 transition shadow-sm h-12 mb-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              Decode
            </button>
          </div>
          {decodeError && (
            <p role="alert" className="text-xs font-medium text-error">
              {decodeError}
            </p>
          )}
        </div>
      }
      optionsPanel={
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-text-2">Options</h3>
          <div className="flex items-center justify-between">
            <label htmlFor="iso-space-bytes" className="min-h-11 flex items-center gap-2 text-sm text-text-2 font-medium cursor-pointer">
              <input
                id="iso-space-bytes"
                type="checkbox"
                checked={formatSpace}
                onChange={e => setFormatSpace(e.target.checked)}
                className="rounded border-border"
              />
              Space Bytes
            </label>
            <span aria-live="polite" className="px-2.5 py-0.5 rounded-full bg-success/10 text-success text-xs font-mono font-bold border border-success/20 tabular-nums">
              {selectedFields.size} Fields Active
            </span>
          </div>
        </div>
      }
      output={
        <div aria-live="polite" className="h-full flex flex-col">
          <ToolResultArea
            label={`Generated Hex (${selectedFields.has(1) ? "128-bit" : "64-bit"})`}
            value={generatedHex}
            onClear={() => setSelectedFields(new Set())}
          />
        </div>
      }
      infoPanel={
        <div className="space-y-6">
          {/* Binary Bit Grid Visualizer */}
          <div className="p-5 rounded-4xl bg-surface border border-border space-y-3 shadow-sm">
            <h4 className="font-bold text-sm text-text-2 flex items-center gap-2">
              <Grid className="w-4 h-4 text-primary" aria-hidden="true" />
              Binary Bit Grid (Byte 1 .. {bitMatrix.length}):
            </h4>
    
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-2">
              {bitMatrix.map(row => (
                <div key={row.byteIdx} className="p-2.5 rounded-xl bg-elevated border border-border space-y-1.5">
                  <span className="text-xs font-mono text-text-muted font-bold block text-center tabular-nums">Byte {row.byteIdx}</span>
                  <div className="grid grid-cols-4 gap-1">
                    {row.bits.map(b => (
                      <button
                        key={b.fieldNum}
                        type="button"
                        aria-pressed={b.active}
                        aria-label={`Field ${b.fieldNum}: ${ISO8583_FIELD_NAMES[b.fieldNum] || 'Reserved'}`}
                        onClick={() => toggleField(b.fieldNum)}
                        title={`Field ${b.fieldNum}: ${ISO8583_FIELD_NAMES[b.fieldNum] || 'Reserved'}`}
                        className={`min-h-11 rounded text-xs font-mono font-bold flex items-center justify-center transition tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                          b.active
                            ? "bg-success text-white shadow-xs"
                            : "bg-surface text-text-muted hover:bg-surface/80"
                        }`}
                      >
                        {b.fieldNum}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
    
          {/* Data Elements Matrix */}
          <div className="p-5 rounded-4xl bg-surface border border-border space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-bold text-base text-text-2">ISO 8583 Data Elements Matrix (Fields 1–128)</h3>
                <div role="group" aria-label="Filter data elements" className="flex gap-1 bg-elevated p-1 rounded-xl border border-border">
                  <button
                    type="button"
                    aria-pressed={filterMode === "all"}
                    onClick={() => setFilterMode("all")}
                    className={`min-h-11 px-2.5 py-1 rounded-lg text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${filterMode === "all" ? "bg-primary text-white" : "text-text-muted hover:text-text"}`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    aria-pressed={filterMode === "selected"}
                    onClick={() => setFilterMode("selected")}
                    className={`min-h-11 px-2.5 py-1 rounded-lg text-xs font-bold transition tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${filterMode === "selected" ? "bg-primary text-white" : "text-text-muted hover:text-text"}`}
                  >
                    Selected ({selectedFields.size})
                  </button>
                  <button
                    type="button"
                    aria-pressed={filterMode === "primary"}
                    onClick={() => setFilterMode("primary")}
                    className={`min-h-11 px-2.5 py-1 rounded-lg text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${filterMode === "primary" ? "bg-primary text-white" : "text-text-muted hover:text-text"}`}
                  >
                    1–64
                  </button>
                  <button
                    type="button"
                    aria-pressed={filterMode === "secondary"}
                    onClick={() => setFilterMode("secondary")}
                    className={`min-h-11 px-2.5 py-1 rounded-lg text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${filterMode === "secondary" ? "bg-primary text-white" : "text-text-muted hover:text-text"}`}
                  >
                    65–128
                  </button>
                </div>
              </div>
    
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Search data elements"
                    placeholder="Search data elements..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="min-h-11 pl-8 pr-3 py-1.5 rounded-xl bg-surface border border-border text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus w-48 text-text"
                  />
                </div>
                
                <button
                  type="button"
                  onClick={() => setSelectedFields(new Set())}
                  className="min-h-11 px-3 py-1.5 rounded-xl border border-border bg-surface text-text-muted hover:text-text text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Clear All
                </button>
              </div>
            </div>
    
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[500px] overflow-y-auto pr-1">
              {filteredFieldsList.map((fieldNum) => {
                const isPresent = selectedFields.has(fieldNum);
                const name = ISO8583_FIELD_NAMES[fieldNum] || `Field ${fieldNum}`;
                const def = ISO8583_DEFS[fieldNum];
    
                return (
                  <button
                    key={fieldNum}
                    type="button"
                    id={`iso-field-${fieldNum}`}
                    aria-pressed={isPresent}
                    onClick={() => toggleField(fieldNum)}
                    className={`min-h-11 p-3 rounded-xl border cursor-pointer flex items-center justify-between text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                      isPresent
                        ? 'bg-success/10 border-success/30 text-success shadow-xs'
                        : 'bg-elevated border-border text-text-muted hover:border-text-muted'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 truncate pr-2">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 tabular-nums ${
                        isPresent ? 'bg-success text-white' : 'bg-surface text-text-muted border border-border'
                      }`}>
                        {fieldNum}
                      </span>
                      <div className="truncate space-y-0.5">
                        <span className="text-xs font-bold truncate block text-text">{name}</span>
                        {def && (
                          <span className="text-xs font-mono text-text-muted block">
                            {def.type} {def.length}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                        isPresent
                          ? 'bg-success border-success text-white'
                          : 'bg-surface border-border'
                      }`}
                    >
                      {isPresent && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
    
              {filteredFieldsList.length === 0 && (
                <div className="col-span-full p-8 text-center text-text-muted text-sm border border-dashed border-border rounded-xl">
                  No fields match your search filter
                </div>
              )}
            </div>
          </div>
        </div>
      }
    />
  );
}
