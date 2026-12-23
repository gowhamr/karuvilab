"use client";

import React, { useId } from "react";
import { m } from "framer-motion";

interface SpeedGaugeProps {
  value: number;
  max?: number;
  tone?: "primary" | "success";
  label?: string;
}

export function SpeedGauge({ value, max = 100, tone = "primary", label = "Mbps" }: SpeedGaugeProps) {
  const uid = useId();
  const gradientId = `gaugeGradient-${uid}`;
  const glowId = `glow-${uid}`;

  const size = 320;
  const radius = size / 2 - 20;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.min(Math.max(value / max, 0), 1);
  const arcLength = circumference * 0.75;
  const strokeDashoffset = arcLength - progress * arcLength;
  const startStopColor = tone === "success" ? "var(--success)" : "var(--primary)";
  const endStopColor = tone === "success" ? "var(--success)" : "var(--secondary)";

  return (
    <div
      className="relative w-64 h-64 md:w-80 md:h-80 mx-auto"
      role="meter"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label="Current measured speed"
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={startStopColor} />
            <stop offset="100%" stopColor={endStopColor} />
          </linearGradient>
          <filter id={glowId}>
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={`rotate(-225 ${size / 2} ${size / 2})`}>
          {/* Background Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.12}
            className="text-border"
            strokeWidth="16"
            strokeDasharray={arcLength}
            strokeLinecap="round"
          />
          {/* Progress Arc */}
          <m.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="16"
            strokeDasharray={arcLength}
            strokeLinecap="round"
            initial={{ strokeDashoffset: arcLength }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            filter={value > 0 ? `url(#${glowId})` : undefined}
          />
        </g>

        {/* Ticks/Markers rendered inside SVG */}
        {[0, 25, 50, 75, 100].map((tick) => {
          const angle = (tick / 100) * 270 - 225;
          const x = size / 2 + (radius - 22) * Math.cos((angle * Math.PI) / 180);
          const y = size / 2 + (radius - 22) * Math.sin((angle * Math.PI) / 180);
          return (
            <text
              key={tick}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-current text-text-3 text-tiny font-black opacity-50"
            >
              {Math.round((tick / 100) * max)}
            </text>
          );
        })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-5xl md:text-6xl font-black text-text tracking-tighter">
          {Math.round(value)}
        </span>
        <span className="text-sm font-black text-text-3 uppercase tracking-widest-lg mt-1">
          {label}
        </span>
      </div>
    </div>
  );
}
