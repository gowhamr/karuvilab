"use client";

import React from 'react';
import { cn } from '@/src/lib/utils';

interface AnalogClockProps {
  hours: number;
  minutes: number;
  seconds: number;
  showSeconds?: boolean;
  isNight?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
} as const;

/**
 * Analog clock dial rendering hour, minute, and optional second hands
 * anchored from the center upward (12 o'clock = 0deg).
 */
export const AnalogClock: React.FC<AnalogClockProps> = ({
  hours,
  minutes,
  seconds,
  showSeconds = true,
  isNight = false,
  size = 'md',
  className,
}) => {
  const hoursRotation = (hours % 12) * 30 + minutes * 0.5;
  const minutesRotation = minutes * 6 + seconds * 0.1;
  const secondsRotation = seconds * 6;

  return (
    <div
      className={cn(
        'relative rounded-full border shrink-0 transition-colors',
        isNight ? 'bg-elevated border-primary/25' : 'bg-bg border-border',
        SIZE_CLASSES[size],
        className
      )}
      aria-hidden="true"
    >
      {/* 12 / 3 / 6 / 9 subtle tick marks */}
      <span className="absolute top-1 left-1/2 -translate-x-1/2 w-0.5 h-1 rounded-full bg-text-4/50" />
      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-0.5 h-1 rounded-full bg-text-4/50" />
      <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-0.5 rounded-full bg-text-4/50" />
      <span className="absolute right-1 top-1/2 -translate-y-1/2 w-1 h-0.5 rounded-full bg-text-4/50" />

      {/* Hour Hand */}
      <div
        className="absolute bottom-1/2 left-1/2 w-0.5 h-[26%] origin-bottom rounded-full bg-text"
        style={{ transform: `translateX(-50%) rotate(${hoursRotation}deg)` }}
      />

      {/* Minute Hand */}
      <div
        className="absolute bottom-1/2 left-1/2 w-0.5 h-[36%] origin-bottom rounded-full bg-text-3"
        style={{ transform: `translateX(-50%) rotate(${minutesRotation}deg)` }}
      />

      {/* Second Hand */}
      {showSeconds && (
        <div
          className="absolute bottom-1/2 left-1/2 w-px h-[40%] origin-bottom bg-blue"
          style={{ transform: `translateX(-50%) rotate(${secondsRotation}deg)` }}
        />
      )}

      {/* Center Pin */}
      <div className="absolute top-1/2 left-1/2 w-1.5 h-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue" />
    </div>
  );
};
