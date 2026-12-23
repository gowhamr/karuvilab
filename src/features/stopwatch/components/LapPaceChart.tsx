"use client";

import React, { useMemo, useId } from 'react';
import { LapRecord, PrecisionMode } from '../types';
import { formatStopwatchTime } from '../timing-engine';

interface LapPaceChartProps {
  laps: LapRecord[];
  precision?: PrecisionMode;
  className?: string;
}

export function LapPaceChart({ laps, precision = 'centiseconds', className }: LapPaceChartProps) {
  const gradientId = useId();

  const chartData = useMemo(() => {
    if (!laps || laps.length < 2) return null;

    const times = laps.map((l) => l.lapTimeMs);
    const min = Math.min(...times);
    const max = Math.max(...times);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;

    // ViewBox dimensions
    const width = 600;
    const height = 200;
    const padding = { top: 20, right: 30, bottom: 30, left: 50 };

    const innerWidth = width - padding.left - padding.right;
    const innerHeight = height - padding.top - padding.bottom;

    // Y scale range with padding
    const yRange = max - min || 1;
    const yMin = Math.max(0, min - yRange * 0.15);
    const yMax = max + yRange * 0.15;

    const getX = (index: number) => padding.left + (index / (laps.length - 1)) * innerWidth;
    const getY = (val: number) => padding.top + innerHeight - ((val - yMin) / (yMax - yMin)) * innerHeight;

    const points = laps.map((lap, idx) => ({
      x: getX(idx),
      y: getY(lap.lapTimeMs),
      lap,
    }));

    const pathData = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaData = `${pathData} L ${points[points.length - 1]?.x.toFixed(1)} ${height - padding.bottom} L ${points[0]?.x.toFixed(1)} ${height - padding.bottom} Z`;

    const avgY = getY(avg);

    return {
      width,
      height,
      points,
      pathData,
      areaData,
      avgY,
      avg,
      min,
      max,
      padding,
      innerWidth,
      innerHeight,
    };
  }, [laps]);

  if (!chartData) {
    return null;
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-text-3 mb-2">
        <span>Lap Pace Curve</span>
        <div className="flex items-center gap-3 text-tiny">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-primary rounded-full" /> Lap Time
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 border-t-2 border-dashed border-warning" /> Average ({formatStopwatchTime(chartData.avg, precision)})
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-2xl bg-elevated/40 border border-border p-2">
        <svg
          viewBox={`0 0 ${chartData.width} ${chartData.height}`}
          className="w-full h-auto max-h-52 select-none"
          role="img"
          aria-label={`Lap pace curve across ${laps.length} laps with average time ${formatStopwatchTime(chartData.avg, precision)}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.3" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid line */}
          <line
            x1={chartData.padding.left}
            y1={chartData.height - chartData.padding.bottom}
            x2={chartData.width - chartData.padding.right}
            y2={chartData.height - chartData.padding.bottom}
            stroke="currentColor"
            className="text-border"
            strokeWidth="1"
          />

          {/* Average reference line */}
          <line
            x1={chartData.padding.left}
            y1={chartData.avgY}
            x2={chartData.width - chartData.padding.right}
            y2={chartData.avgY}
            stroke="var(--warning)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Area fill */}
          <path d={chartData.areaData} fill={`url(#${gradientId})`} />

          {/* Line path */}
          <path
            d={chartData.pathData}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data Points */}
          {chartData.points.map((p) => {
            const isBest = p.lap.isFastest;
            const isWorst = p.lap.isSlowest;
            const fillColor = isBest ? 'var(--success)' : isWorst ? 'var(--error)' : 'var(--primary)';

            return (
              <g key={p.lap.id}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isBest || isWorst ? 5 : 3.5}
                  fill={fillColor}
                  stroke="var(--surface)"
                  strokeWidth="2"
                />
                {/* X Axis Labels */}
                <text
                  x={p.x}
                  y={chartData.height - 10}
                  textAnchor="middle"
                  className="fill-current text-text-3 text-tiny font-mono"
                >
                  L{p.lap.lapNumber}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
