"use client";

import React from 'react';
import { ReactionAnalyticsSummary } from '../types';

interface ReactionDistributionChartProps {
  analytics: ReactionAnalyticsSummary;
  className?: string;
}

export function ReactionDistributionChart({ analytics, className }: ReactionDistributionChartProps) {
  const { distribution, attemptCount } = analytics;
  if (attemptCount === 0) return null;

  const tiers = [
    {
      label: 'Top Tier (<200ms)',
      count: distribution.topTierCount,
      pct: (distribution.topTierCount / attemptCount) * 100,
      fillVar: 'var(--success)',
      textColor: 'text-success',
    },
    {
      label: 'Fast (200–260ms)',
      count: distribution.fastCount,
      pct: (distribution.fastCount / attemptCount) * 100,
      fillVar: 'var(--primary)',
      textColor: 'text-primary',
    },
    {
      label: 'Typical (260–340ms)',
      count: distribution.typicalCount,
      pct: (distribution.typicalCount / attemptCount) * 100,
      fillVar: 'var(--warning)',
      textColor: 'text-text-2',
    },
    {
      label: 'Slower (>340ms)',
      count: distribution.slowCount,
      pct: (distribution.slowCount / attemptCount) * 100,
      fillVar: 'var(--text-4)',
      textColor: 'text-text-3',
    },
  ];

  return (
    <div className={className}>
      <div className="flex items-center justify-between text-xs font-bold text-text-3 mb-2">
        <span>Reaction Tier Distribution</span>
        <span>{attemptCount} Attempts</span>
      </div>

      <div className="space-y-2.5 bg-elevated/40 border border-border rounded-2xl p-3.5">
        {tiers.map((t, idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex justify-between text-xs font-medium">
              <span className={t.textColor}>{t.label}</span>
              <span className="text-text-3 font-mono">
                {t.count} ({t.pct.toFixed(0)}%)
              </span>
            </div>
            <svg
              viewBox="0 0 100 8"
              preserveAspectRatio="none"
              className="w-full h-2 rounded-full overflow-hidden bg-elevated"
              role="img"
              aria-label={`${t.label}: ${t.count} attempts (${t.pct.toFixed(0)}%)`}
            >
              <rect x="0" y="0" width="100" height="8" rx="4" fill="var(--elevated)" />
              <rect x="0" y="0" width={Math.max(0, Math.min(100, t.pct))} height="8" rx="4" fill={t.fillVar} />
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}
