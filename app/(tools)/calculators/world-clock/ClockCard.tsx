"use client";

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useWorldClockStore, type ClockItem } from '@/src/features/world-clock/store';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { cn } from '@/src/lib/utils';
import { Star, Moon, Sun, GripVertical, Trash2, Pin, Copy, Check } from 'lucide-react';
import { getTimeInZone, getBusinessStatus } from './utils';
import { AnalogClock } from '@/components/tools/world-clock/AnalogClock';
import { IANA_TZ_COUNTRY } from '@/src/lib/timezone-country-map';
import { canonicalizeTimezone } from '@/src/lib/timezone-data';
import { copyToClipboard } from '@/src/lib/clipboard';
import { useToast } from '@/components/ui/Toast';

interface ClockCardProps {
  clock: ClockItem;
  now: Date;
  baseTz: string;
  localTz: string;
  isReference: boolean;
  isDraggable: boolean;
}

export const ClockCard = React.memo(function ClockCard({
  clock,
  now,
  baseTz,
  localTz,
  isReference,
  isDraggable,
}: ClockCardProps) {
  const settings = useWorldClockStore((state) => state.settings);
  const removeClock = useWorldClockStore((state) => state.removeClock);
  const updateClock = useWorldClockStore((state) => state.updateClock);
  const updateSettings = useWorldClockStore((state) => state.updateSettings);
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: clock.id, disabled: !isDraggable });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const { id, city, country, tz } = clock;
  const code = clock.countryCode || IANA_TZ_COUNTRY[tz] || '';
  const t = getTimeInZone(tz, now, settings.hourFormat, baseTz);
  const biz = getBusinessStatus(tz, now);
  const isLocal = canonicalizeTimezone(tz) === canonicalizeTimezone(localTz);

  let title = city;
  let subtitle = country;

  if (settings.primaryLabel === 'country') {
    title = country || city;
    subtitle = city;
  } else if (settings.primaryLabel === 'custom') {
    title = clock.customLabel || city;
    subtitle = `${city}${country ? `, ${country}` : ''}`;
  }

  const handleCustomLabelChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      updateClock(id, { customLabel: e.target.value });
    },
    [updateClock, id]
  );

  const handleTogglePin = useCallback(() => {
    const nextRef = isReference ? null : id;
    updateSettings({ referenceClockId: nextRef });
    toast(nextRef ? `Comparing times relative to ${city}` : 'Comparing times relative to local time', 'info');
  }, [isReference, id, city, updateSettings, toast]);

  const handleCopy = useCallback(async () => {
    const secPart = settings.showSeconds ? `:${t.displaySeconds}` : '';
    const ampmPart = settings.hourFormat === 12 ? ` ${t.ampm}` : '';
    const text = `${city}${country ? ` (${country})` : ''}: ${t.displayTime}${secPart}${ampmPart} · ${t.date} (${t.offset})`;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      toast(`Copied ${city} time`, 'success');
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 1800);
    }
  }, [city, country, settings.showSeconds, settings.hourFormat, t, toast]);

  const cardMinHeight = settings.compactMode ? 'min-h-40 sm:min-h-56' : 'min-h-48 sm:min-h-72';
  const cardPadding = settings.compactMode ? 'p-3 sm:p-4' : 'p-3.5 sm:p-6';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'bg-surface border rounded-2xl sm:rounded-3xl flex flex-col justify-between group transition-all duration-300 relative overflow-hidden',
        cardMinHeight,
        cardPadding,
        isReference
          ? 'border-primary ring-1 ring-primary/30 shadow-lg shadow-primary/10'
          : isLocal
          ? 'border-primary/60 shadow-lg shadow-primary/5'
          : 'border-border hover:border-text-4/50 shadow-sm hover:shadow-md',
        t.isNight ? 'bg-primary/5' : 'bg-warning/5',
        isDragging ? 'z-above shadow-2xl scale-102 opacity-90 border-primary/50' : 'z-base'
      )}
    >
      {/* Decorative Time of Day Gradient Background */}
      <div
        className={cn(
          'absolute inset-0 opacity-[0.03] pointer-events-none transition-colors duration-1000',
          t.isNight ? 'bg-gradient-to-br from-primary/40 to-bg' : 'bg-gradient-to-br from-primary/30 to-warning/30'
        )}
      />

      {/* Header */}
      <div className="flex items-start justify-between relative z-content gap-1">
        <div className="space-y-1 min-w-0 flex-1 pr-1">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {isLocal ? (
              <Star role="img" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary fill-current shrink-0 mt-0.5" aria-label="Local timezone" />
            ) : t.isNight ? (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-text-muted shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            )}

            {settings.primaryLabel === 'custom' ? (
              <input
                type="text"
                value={clock.customLabel || ''}
                onChange={handleCustomLabelChange}
                placeholder={city}
                aria-label={`Custom label for ${city}`}
                className="font-black text-sm sm:text-xl text-text leading-tight tracking-tight bg-transparent border-b border-dashed border-border/50 hover:border-text-4 focus:border-primary outline-none transition-colors w-full pb-0.5 truncate"
                onPointerDown={(e) => e.stopPropagation()}
              />
            ) : (
              <h2 className="font-black text-sm sm:text-xl text-text leading-tight tracking-tight truncate">
                {title}
              </h2>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
            {code && code !== 'UTC' && (
              <span className="text-xs font-mono font-black uppercase bg-elevated border border-border/70 px-1.5 py-0.5 rounded text-text-2 shrink-0">
                {code}
              </span>
            )}
            <p className="text-xs text-text-muted font-bold uppercase tracking-wider truncate max-w-24 sm:max-w-36">
              {subtitle}
            </p>
            <span className="text-xs font-bold uppercase tracking-widest-sm bg-elevated px-1.5 py-0.5 rounded text-text-3 shrink-0">
              {isReference ? 'Reference' : t.relativeText}
            </span>
          </div>
        </div>

        {/* Card Action Buttons */}
        <div className="flex items-center gap-0.5 sm:gap-1 opacity-100 lg:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={handleTogglePin}
            className={cn(
              'min-w-11 min-h-11 p-2.5 rounded-lg sm:rounded-xl transition-all flex items-center justify-center border',
              isReference
                ? 'bg-primary/15 text-primary border-primary/30'
                : 'bg-elevated border-transparent text-text-muted hover:text-text hover:border-border'
            )}
            title={isReference ? 'Unpin reference city' : `Compare all clocks relative to ${city}`}
            aria-label={isReference ? `Unpin ${city} as reference` : `Set ${city} as reference timezone`}
            aria-pressed={isReference}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="hidden sm:flex min-w-11 min-h-11 p-2.5 bg-elevated hover:bg-surface border border-transparent hover:border-border text-text-muted hover:text-text rounded-xl transition-all items-center justify-center"
            title="Copy formatted time"
            aria-label={`Copy ${city} time`}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          {isDraggable && (
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label={`Reorder ${city}`}
              title={`Drag to reorder ${city}`}
              className="min-w-11 min-h-11 p-2.5 cursor-grab active:cursor-grabbing text-text-muted hover:text-text bg-elevated hover:bg-surface rounded-lg sm:rounded-xl touch-none flex items-center justify-center border border-transparent hover:border-border"
            >
              <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
            </button>
          )}

          <button
            type="button"
            onClick={() => removeClock(id)}
            className="min-w-11 min-h-11 p-2.5 bg-elevated hover:bg-error/10 border border-transparent hover:border-error/20 text-text-muted hover:text-error rounded-lg sm:rounded-xl transition-all flex items-center justify-center"
            title="Remove clock"
            aria-label={`Remove ${city}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Clock Face & Digital Time */}
      <div
        className={cn(
          'flex items-center justify-center gap-3 sm:gap-4 relative z-content',
          settings.compactMode ? 'py-2 sm:py-4' : 'py-3 sm:py-7'
        )}
      >
        {settings.showAnalog && (
          <AnalogClock
            hours={t.hours}
            minutes={t.minutes}
            seconds={t.seconds}
            showSeconds={settings.showSeconds}
            isNight={t.isNight}
            size={settings.compactMode ? 'sm' : 'md'}
          />
        )}

        <div className="font-mono flex flex-col items-center justify-center">
          <div className="flex items-baseline justify-center gap-0.5 sm:gap-1">
            <p
              className={cn(
                'font-black text-text tabular-nums tracking-tighter',
                settings.compactMode ? 'text-2xl sm:text-4xl' : 'text-2xl sm:text-5xl md:text-5xl'
              )}
            >
              {t.displayTime}
            </p>
            {settings.showSeconds && (
              <p className="text-sm sm:text-2xl font-bold text-text-muted tabular-nums">:{t.displaySeconds}</p>
            )}
          </div>
          {settings.hourFormat === 12 && (
            <p className="text-xs sm:text-sm font-black text-primary mt-0.5 sm:mt-1">{t.ampm}</p>
          )}
        </div>
      </div>

      {/* Footer details */}
      <div className="space-y-2 sm:space-y-2.5 relative z-content">
        {settings.showBusinessHours && (
          <div className="space-y-1 sm:space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={cn(
                    'w-2 h-2 rounded-full shrink-0',
                    biz.isOpen ? 'bg-success ring-2 ring-success/30 animate-pulse' : 'bg-text-4/40'
                  )}
                />
                <span
                  className={cn(
                    'text-xs font-bold uppercase tracking-wider',
                    biz.isOpen ? 'text-success' : 'text-text-4'
                  )}
                >
                  {biz.isOpen ? 'Open' : 'Closed'}
                </span>
              </div>
              <span className="text-text-muted text-xs truncate max-w-24 sm:max-w-none text-right">
                {biz.text}
              </span>
            </div>
            <div className="h-1 sm:h-1.5 w-full bg-elevated rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full w-full origin-left rounded-full transition-transform duration-1000',
                  biz.isOpen ? 'bg-success' : 'bg-text-4 opacity-20'
                )}
                style={{ transform: `scaleX(${Math.max(0, Math.min(100, biz.progress)) / 100})` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-1 text-xs pt-1.5 sm:pt-2.5 border-t border-border/50">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-text-3 font-bold uppercase tracking-wider truncate text-xs">
              {t.date}
            </span>
            {settings.showDayDiff && t.dayDiff !== 0 && (
              <span
                className={cn(
                  'text-xs font-black uppercase px-1.5 py-0.5 rounded shrink-0',
                  t.dayDiff > 0 ? 'bg-primary/15 text-primary' : 'bg-warning/15 text-warning'
                )}
              >
                {t.dayLabel}
              </span>
            )}
          </div>

          {settings.showUtcOffset && (
            <span className="text-text-muted font-mono font-semibold bg-elevated px-1.5 py-0.5 rounded shrink-0 text-xs">
              {t.offset}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
