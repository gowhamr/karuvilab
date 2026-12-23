"use client";

import React, { useRef, useEffect, useState, useCallback, useMemo } from "react";
import { AmortizationEntry } from "@/src/lib/emi-calculations";
import { formatCurrency } from "@/src/features/calculators/emi";
import { useChartColors } from "@/src/hooks/useChartColors";
import { EmptyState } from "@/components/system/EmptyState";
import { BarChart3, X } from "lucide-react";

interface AmortisationChartProps {
  schedule: AmortizationEntry[];
}

function formatCompactCurrency(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "₹0";
  if (val >= 10000000) {
    const cr = val / 10000000;
    return `₹${cr % 1 === 0 ? cr : cr.toFixed(1)}Cr`;
  }
  if (val >= 100000) {
    const l = val / 100000;
    return `₹${l % 1 === 0 ? l : l.toFixed(1)}L`;
  }
  if (val >= 1000) {
    const k = val / 1000;
    return `₹${k % 1 === 0 ? k : k.toFixed(0)}K`;
  }
  return `₹${Math.round(val)}`;
}

export function AmortisationChart({ schedule }: AmortisationChartProps) {
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const themeColors = useChartColors();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);

  const isNarrow = canvasWidth > 0 && canvasWidth < 400;
  const padding = useMemo(
    () => ({ top: 16, right: isNarrow ? 10 : 16, bottom: 32, left: isNarrow ? 48 : 60 }),
    [isNarrow]
  );

  // Track container width cleanly without reallocating on hover
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? canvas.getBoundingClientRect().width;
      setCanvasWidth(Math.round(w));
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const chartSummary = useMemo(() => {
    if (schedule.length === 0) return "No amortization schedule available.";
    const last = schedule[schedule.length - 1]!;
    const crossover = schedule.find((m) => m.principal > m.interest);
    const crossoverText = crossover
      ? `Principal exceeds interest starting month ${crossover.month} (Year ${crossover.year}).`
      : "";
    return `Amortization chart over ${schedule.length} ${schedule.length === 1 ? "month" : "months"}: total principal ${formatCurrency(last.totalPrincipalPaid)}, total interest ${formatCurrency(last.totalInterestPaid)}. ${crossoverText} Use Left and Right arrow keys to inspect individual months.`;
  }, [schedule]);

  // Draw static base stacked area chart (redraws only on data, theme, or resize)
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas || schedule.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const chartWidth = Math.max(1, width - padding.left - padding.right);
    const chartHeight = Math.max(1, height - padding.top - padding.bottom);

    const data = schedule;
    const maxVal = Math.max(...data.map((d) => d.principal + d.interest), 1);

    ctx.clearRect(0, 0, width, height);

    // Horizontal gridlines & Y-axis currency ticks
    const tickCount = 4;
    ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";

    for (let t = 0; t <= tickCount; t++) {
      const ratio = t / tickCount;
      const y = height - padding.bottom - ratio * chartHeight;
      const tickValue = ratio * maxVal;

      ctx.strokeStyle = themeColors.border;
      ctx.globalAlpha = t === 0 ? 1 : 0.45;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
      ctx.globalAlpha = 1.0;

      ctx.fillStyle = themeColors.muted;
      ctx.fillText(formatCompactCurrency(tickValue), padding.left - 8, y);
    }

    // Y-axis line
    ctx.strokeStyle = themeColors.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding.left, padding.top);
    ctx.lineTo(padding.left, height - padding.bottom);
    ctx.stroke();

    const step = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth;
    const xAt = (i: number) => padding.left + (data.length > 1 ? i * step : 0);

    // Interest Area (Bottom layer)
    ctx.beginPath();
    ctx.moveTo(padding.left, height - padding.bottom);
    if (data.length === 1) {
      const h0 = (data[0]!.interest / maxVal) * chartHeight;
      ctx.lineTo(padding.left, height - padding.bottom - h0);
      ctx.lineTo(padding.left + chartWidth, height - padding.bottom - h0);
    } else {
      data.forEach((entry, i) => {
        const h = (entry.interest / maxVal) * chartHeight;
        ctx.lineTo(xAt(i), height - padding.bottom - h);
      });
    }
    ctx.lineTo(padding.left + chartWidth, height - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = themeColors.muted;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.globalAlpha = 1.0;

    // Dashed Interest Boundary Line (non-color distinction per WCAG 1.4.1)
    ctx.beginPath();
    if (data.length === 1) {
      const h0 = (data[0]!.interest / maxVal) * chartHeight;
      ctx.moveTo(padding.left, height - padding.bottom - h0);
      ctx.lineTo(padding.left + chartWidth, height - padding.bottom - h0);
    } else {
      data.forEach((entry, i) => {
        const h = (entry.interest / maxVal) * chartHeight;
        if (i === 0) ctx.moveTo(xAt(i), height - padding.bottom - h);
        else ctx.lineTo(xAt(i), height - padding.bottom - h);
      });
    }
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = themeColors.text;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1.0;

    // Principal Area (Stacked on top of interest)
    ctx.beginPath();
    if (data.length === 1) {
      const hInt = (data[0]!.interest / maxVal) * chartHeight;
      const hPrin = (data[0]!.principal / maxVal) * chartHeight;
      ctx.moveTo(padding.left, height - padding.bottom - hInt - hPrin);
      ctx.lineTo(padding.left + chartWidth, height - padding.bottom - hInt - hPrin);
      ctx.lineTo(padding.left + chartWidth, height - padding.bottom - hInt);
      ctx.lineTo(padding.left, height - padding.bottom - hInt);
    } else {
      data.forEach((entry, i) => {
        const hInterest = (entry.interest / maxVal) * chartHeight;
        const hPrincipal = (entry.principal / maxVal) * chartHeight;
        if (i === 0) ctx.moveTo(xAt(i), height - padding.bottom - hInterest - hPrincipal);
        else ctx.lineTo(xAt(i), height - padding.bottom - hInterest - hPrincipal);
      });
      for (let i = data.length - 1; i >= 0; i--) {
        const entry = data[i];
        if (!entry) continue;
        const hInterest = (entry.interest / maxVal) * chartHeight;
        ctx.lineTo(xAt(i), height - padding.bottom - hInterest);
      }
    }
    ctx.closePath();
    ctx.fillStyle = themeColors.blue;
    ctx.fill();

    // Solid Principal Top Stroke
    ctx.beginPath();
    if (data.length === 1) {
      const hTot = ((data[0]!.principal + data[0]!.interest) / maxVal) * chartHeight;
      ctx.moveTo(padding.left, height - padding.bottom - hTot);
      ctx.lineTo(padding.left + chartWidth, height - padding.bottom - hTot);
    } else {
      data.forEach((entry, i) => {
        const hTotal = ((entry.principal + entry.interest) / maxVal) * chartHeight;
        if (i === 0) ctx.moveTo(xAt(i), height - padding.bottom - hTotal);
        else ctx.lineTo(xAt(i), height - padding.bottom - hTotal);
      });
    }
    ctx.strokeStyle = themeColors.blue;
    ctx.lineWidth = 2;
    ctx.stroke();

    // X-axis Year Markers
    const totalMonths = data.length;
    const totalYears = Math.max(1, Math.ceil(totalMonths / 12));
    const maxLabels = Math.min(6, Math.max(2, Math.floor(chartWidth / 56)));
    const indices: number[] = [];

    if (totalMonths <= 12) {
      indices.push(0);
      if (totalMonths > 1) indices.push(totalMonths - 1);
    } else {
      for (let m = 0; m < maxLabels; m++) {
        const idx = Math.round((m / (maxLabels - 1)) * (totalMonths - 1));
        if (!indices.includes(idx)) indices.push(idx);
      }
    }

    ctx.fillStyle = themeColors.muted;
    ctx.textBaseline = "top";
    indices.forEach((idx, pos) => {
      const entry = data[idx];
      if (!entry) return;
      const x = xAt(idx);
      ctx.textAlign = pos === 0 ? "left" : pos === indices.length - 1 ? "right" : "center";
      const label = totalYears > 1 ? `Y${entry.year}` : `M${entry.month}`;
      ctx.fillText(label, x, height - padding.bottom + 8);
    });
  }, [schedule, themeColors, canvasWidth, padding]);

  // Draw lightweight hover/focus crosshair overlay without tearing down the base canvas
  useEffect(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = overlay.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    overlay.width = rect.width * dpr;
    overlay.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    ctx.clearRect(0, 0, width, height);

    if (hoveredIndex === null || !schedule[hoveredIndex]) return;

    const chartWidth = Math.max(1, width - padding.left - padding.right);
    const chartHeight = Math.max(1, height - padding.top - padding.bottom);
    const maxVal = Math.max(...schedule.map((d) => d.principal + d.interest), 1);
    const step = schedule.length > 1 ? chartWidth / (schedule.length - 1) : chartWidth;
    const activeEntry = schedule[hoveredIndex];
    const hx = padding.left + (schedule.length > 1 ? hoveredIndex * step : chartWidth / 2);
    const hInt = (activeEntry.interest / maxVal) * chartHeight;
    const hTot = ((activeEntry.principal + activeEntry.interest) / maxVal) * chartHeight;

    ctx.strokeStyle = themeColors.text;
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(hx, padding.top);
    ctx.lineTo(hx, height - padding.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1.0;

    ctx.fillStyle = themeColors.text;
    ctx.beginPath();
    ctx.arc(hx, height - padding.bottom - hInt, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = themeColors.blue;
    ctx.beginPath();
    ctx.arc(hx, height - padding.bottom - hTot, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }, [schedule, themeColors, hoveredIndex, canvasWidth, padding]);

  const updateHoveredFromClientX = useCallback(
    (clientX: number) => {
      const canvas = overlayCanvasRef.current;
      if (!canvas || schedule.length === 0) return;
      const rect = canvas.getBoundingClientRect();
      const chartWidth = Math.max(1, rect.width - padding.left - padding.right);
      const relX = Math.max(0, Math.min(chartWidth, clientX - rect.left - padding.left));
      const ratio = relX / chartWidth;
      const idx = Math.round(ratio * (schedule.length - 1));
      setHoveredIndex((prev) => (prev === idx ? prev : idx));
    },
    [schedule.length, padding.left, padding.right]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (schedule.length === 0) return;
    const step = e.shiftKey ? 12 : 1;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setHoveredIndex((prev) => (prev === null ? 0 : Math.min(schedule.length - 1, prev + step)));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setHoveredIndex((prev) => (prev === null ? 0 : Math.max(0, prev - step)));
    } else if (e.key === "Home") {
      e.preventDefault();
      setHoveredIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setHoveredIndex(schedule.length - 1);
    } else if (e.key === "Escape") {
      setHoveredIndex(null);
    }
  };

  if (schedule.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-2xl p-6">
        <EmptyState
          icon={<BarChart3 className="w-7 h-7" aria-hidden="true" />}
          title="No Amortization Chart Available"
          description="Enter valid loan parameters to generate a monthly principal versus interest breakdown chart."
        />
      </div>
    );
  }

  const activePoint = hoveredIndex !== null ? schedule[hoveredIndex] : undefined;
  const alignRightTooltip = hoveredIndex !== null && schedule.length > 1 && hoveredIndex > schedule.length / 2;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black uppercase tracking-widest text-text">Principal vs Interest Trend</h3>
        <div className="flex items-center gap-4 text-xs font-semibold text-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 rounded-xs bg-blue inline-block" aria-hidden="true" />
            Principal (solid)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 rounded-xs bg-elevated border border-dashed border-text inline-block" aria-hidden="true" />
            Interest (dashed)
          </span>
        </div>
      </div>

      <p id="emi-chart-sr-summary" className="sr-only">
        {chartSummary}
      </p>

      <div className="relative bg-surface border border-border rounded-2xl p-3 sm:p-4 overflow-hidden">
        <div className="relative w-full h-64 md:h-80">
          <canvas
            ref={baseCanvasRef}
            className="w-full h-full block"
            aria-hidden="true"
          />
          <canvas
            ref={overlayCanvasRef}
            tabIndex={0}
            className="absolute inset-0 w-full h-full touch-pan-y cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-xl"
            aria-label="Stacked area chart showing principal and interest components of EMI over time"
            aria-describedby="emi-chart-sr-summary"
            role="img"
            onFocus={() => {
              if (hoveredIndex === null && schedule.length > 0) setHoveredIndex(0);
            }}
            onBlur={() => setHoveredIndex(null)}
            onKeyDown={handleKeyDown}
            onMouseMove={(e) => updateHoveredFromClientX(e.clientX)}
            onMouseLeave={() => setHoveredIndex(null)}
            onTouchStart={(e) => {
              const touch = e.touches[0];
              if (touch) updateHoveredFromClientX(touch.clientX);
            }}
            onTouchMove={(e) => {
              const touch = e.touches[0];
              if (touch) updateHoveredFromClientX(touch.clientX);
            }}
          />
        </div>

        {activePoint && (
          <div
            role="status"
            aria-live="polite"
            className={`absolute top-3 ${
              alignRightTooltip ? "left-3 sm:left-4" : "right-3 sm:right-4"
            } bg-elevated/95 backdrop-blur-sm border border-border rounded-xl px-3 py-2 shadow-lg text-xs space-y-1 z-dropdown max-w-56`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-text tabular-nums">
                M{activePoint.month} · Year {activePoint.year}
              </p>
              <button
                type="button"
                onClick={() => setHoveredIndex(null)}
                aria-label="Dismiss chart inspection tooltip"
                className="sm:hidden p-1 rounded-md text-text-muted hover:text-text"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-4 text-text-muted tabular-nums">
              <span>Principal</span>
              <strong className="text-blue font-mono">{formatCurrency(activePoint.principal)}</strong>
            </div>
            <div className="flex items-center justify-between gap-4 text-text-muted tabular-nums">
              <span>Interest</span>
              <strong className="text-text font-mono">{formatCurrency(activePoint.interest)}</strong>
            </div>
            {activePoint.prepayment > 0 && (
              <div className="flex items-center justify-between gap-4 text-text-muted tabular-nums">
                <span>Extra</span>
                <strong className="text-success font-mono">{formatCurrency(activePoint.prepayment)}</strong>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 pt-1 border-t border-border/60 text-text-muted tabular-nums">
              <span>Balance</span>
              <strong className="text-text font-mono">{formatCurrency(activePoint.balance)}</strong>
            </div>
          </div>
        )}
      </div>

      <p className="text-xs text-text-3 font-bold uppercase text-center tracking-wider">
        Loan Timeline — Hover, touch, or focus chart and use Left/Right arrows to inspect
      </p>
    </div>
  );
}
