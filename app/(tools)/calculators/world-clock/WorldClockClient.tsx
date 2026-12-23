"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';
import { EmptyState } from '@/components/system/EmptyState';
import { useWorldClockStore, type WorldClockSettings } from '@/src/features/world-clock/store';
import { useFullscreenContext } from '@/src/contexts/FullscreenContext';
import {
  Globe,
  Clock,
  Maximize2,
  Minimize2,
  Search,
  ArrowUpDown,
  Filter,
  Download,
  ArrowRight,
  LayoutGrid,
  Columns,
  SlidersHorizontal,
  Copy,
  RotateCcw,
  CalendarClock,
  Minus,
  Plus,
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { TimezoneSearchModal } from '@/components/tools/world-clock/TimezoneSearchModal';
import { AnalogClock } from '@/components/tools/world-clock/AnalogClock';
import * as Popover from '@radix-ui/react-popover';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { useToast } from '@/components/ui/Toast';
import { useSupportStore } from '@/src/store/useSupportStore';
import { Settings2 } from 'lucide-react';
import { blobManager } from '@/src/lib/blob-manager';
import { copyToClipboard } from '@/src/lib/clipboard';
import { canonicalizeTimezone } from '@/src/lib/timezone-data';

import { getTimeInZone, getBusinessStatus, formatRelativeDiff } from './utils';
import { ClockCard } from './ClockCard';

type SortMode = 'city' | 'offset' | 'time';

function ToggleChip({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-elevated/60 hover:bg-elevated border border-border/60 transition-colors text-left"
    >
      <span className="text-xs font-bold text-text">{label}</span>
      <span
        className={cn(
          'w-9 h-5 rounded-full transition-colors p-0.5 flex items-center',
          checked ? 'bg-primary justify-end' : 'bg-border justify-start'
        )}
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
      </span>
    </button>
  );
}

export default function WorldClockClient() {
  const [liveNow, setLiveNow] = useState<Date | null>(null);
  const [timeTravelMinutes, setTimeTravelMinutes] = useState(0);
  const [showTimePlanner, setShowTimePlanner] = useState(false);

  const clocks = useWorldClockStore((state) => state.clocks);
  const settings = useWorldClockStore((state) => state.settings);
  const updateSettings = useWorldClockStore((state) => state.updateSettings);
  const reorderClocks = useWorldClockStore((state) => state.reorderClocks);
  const resetDefaults = useWorldClockStore((state) => state.resetDefaults);

  const { displayMode, activeToolId, toggleFocus } = useFullscreenContext();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [localTz, setLocalTz] = useState('UTC');
  const [filterMode, setFilterMode] = useState<'all' | 'open'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('city');
  const [mobileCols, setMobileCols] = useState<1 | 2>(2);
  const { toast } = useToast();
  const openFeedback = useSupportStore((state) => state.openFeedback);

  const isDashboard = displayMode === 'dashboard' && activeToolId === 'world-clock';
  const isFocus = displayMode === 'focus' && activeToolId === 'world-clock';

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = clocks.findIndex((c) => c.id === active.id);
      const newIndex = clocks.findIndex((c) => c.id === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        reorderClocks(arrayMove(clocks, oldIndex, newIndex));
      }
    }
  };

  useEffect(() => {
    try {
      setLocalTz(canonicalizeTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
    } catch {
      setLocalTz('UTC');
    }
    setLiveNow(new Date());
    const id = setInterval(() => setLiveNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleCloseModal = useCallback(() => setIsModalOpen(false), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const effectiveNow = useMemo(() => {
    if (!liveNow) return null;
    if (timeTravelMinutes === 0) return liveNow;
    return new Date(liveNow.getTime() + timeTravelMinutes * 60000);
  }, [liveNow, timeTravelMinutes]);

  const referenceClock = useMemo(
    () => clocks.find((c) => c.id === settings.referenceClockId) || null,
    [clocks, settings.referenceClockId]
  );

  const baseTz = referenceClock ? referenceClock.tz : localTz;

  const handleSort = useCallback(
    (mode?: SortMode) => {
      if (!effectiveNow) return;
      const nextMode = mode || (sortMode === 'city' ? 'offset' : sortMode === 'offset' ? 'time' : 'city');
      setSortMode(nextMode);

      const sorted = [...clocks].sort((a, b) => {
        if (nextMode === 'city') {
          return a.city.localeCompare(b.city);
        }
        const ta = getTimeInZone(a.tz, effectiveNow, settings.hourFormat, baseTz);
        const tb = getTimeInZone(b.tz, effectiveNow, settings.hourFormat, baseTz);
        if (nextMode === 'offset') {
          return ta.offsetMinutes - tb.offsetMinutes || a.city.localeCompare(b.city);
        }
        const minsA = ta.hours * 60 + ta.minutes;
        const minsB = tb.hours * 60 + tb.minutes;
        return minsA - minsB || a.city.localeCompare(b.city);
      });

      reorderClocks(sorted);
      const labelMap: Record<SortMode, string> = {
        city: 'Sorted A–Z by city',
        offset: 'Sorted by UTC offset',
        time: 'Sorted by current time',
      };
      toast(labelMap[nextMode], 'success');
    },
    [clocks, effectiveNow, sortMode, settings.hourFormat, baseTz, reorderClocks, toast]
  );

  const handleExportCsv = useCallback(() => {
    if (!effectiveNow) return;
    const header = 'City,Country,Code,Timezone,Time,Date,Offset,BusinessStatus';
    const rows = clocks.map((c) => {
      const t = getTimeInZone(c.tz, effectiveNow, settings.hourFormat, baseTz);
      const biz = getBusinessStatus(c.tz, effectiveNow);
      const timeStr = `${t.displayTime}${settings.showSeconds ? `:${t.displaySeconds}` : ''}${settings.hourFormat === 12 ? ` ${t.ampm}` : ''}`;
      return [
        `"${c.city.replace(/"/g, '""')}"`,
        `"${(c.country || '').replace(/"/g, '""')}"`,
        c.countryCode || '',
        c.tz,
        `"${timeStr}"`,
        `"${t.date}"`,
        t.offset,
        biz.isOpen ? 'Open' : 'Closed',
      ].join(',');
    });
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    blobManager.download(blob, 'world-clock-export.csv');
    toast('Exported CSV with live times', 'success');
  }, [clocks, effectiveNow, settings.hourFormat, settings.showSeconds, baseTz, toast]);

  const handleCopyAll = useCallback(async () => {
    if (!effectiveNow || clocks.length === 0) return;
    const lines = clocks.map((c) => {
      const t = getTimeInZone(c.tz, effectiveNow, settings.hourFormat, baseTz);
      const timeStr = `${t.displayTime}${settings.hourFormat === 12 ? ` ${t.ampm}` : ''}`;
      return `${c.city} (${c.countryCode || c.country || c.tz}): ${timeStr} · ${t.date} (${t.offset})`;
    });
    const ok = await copyToClipboard(lines.join('\n'));
    if (ok) {
      toast('Copied all clock times to clipboard', 'success');
    }
  }, [clocks, effectiveNow, settings.hourFormat, baseTz, toast]);

  if (!effectiveNow) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-surface border border-border rounded-3xl p-6 h-64" />
        ))}
      </div>
    );
  }

  if (isDashboard) {
    const bgClasses =
      {
        dark: 'bg-bg text-text',
        light: 'bg-light-bg text-light-text',
        amoled: 'bg-surface text-text',
        blue: 'bg-primary/20 text-text',
        matrix: 'bg-surface text-success',
      }[settings.dashboardTheme] || 'bg-bg text-text';

    const textSize =
      {
        small: 'text-xl md:text-3xl',
        medium: 'text-2xl md:text-4xl',
        large: 'text-4xl md:text-6xl',
        huge: 'text-6xl md:text-8xl',
      }[settings.clockSize] || 'text-4xl md:text-6xl';

    return (
      <div className={cn('min-h-full w-full flex flex-col items-center p-6 md:p-12 font-mono relative', bgClasses)}>
        <div className="absolute top-6 right-6 z-modal">
          <Popover.Root>
            <Popover.Trigger asChild>
              <button
                type="button"
                aria-label="Dashboard settings"
                className="min-w-11 min-h-11 p-3 rounded-xl bg-elevated/40 hover:bg-elevated/70 backdrop-blur-md transition-colors border border-border/20"
              >
                <Settings2 className="w-6 h-6 opacity-70 hover:opacity-100" />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                sideOffset={8}
                align="end"
                className="w-80 bg-surface border border-border shadow-2xl rounded-2xl p-4 z-popover space-y-4"
              >
                <h3 className="font-bold text-sm uppercase tracking-widest text-text-muted">Dashboard Settings</h3>

                <div className="space-y-1.5">
                  <label htmlFor="wc-dash-theme" className="text-xs font-bold text-text-3">Theme</label>
                  <select
                    id="wc-dash-theme"
                    value={settings.dashboardTheme}
                    onChange={(e) =>
                      updateSettings({ dashboardTheme: e.target.value as WorldClockSettings['dashboardTheme'] })
                    }
                    className="w-full bg-elevated border border-border rounded-lg p-2 text-sm text-text outline-none"
                  >
                    <option value="dark">Dark</option>
                    <option value="amoled">Surface Dark</option>
                    <option value="blue">Primary Tint</option>
                    <option value="light">Light Mode</option>
                    <option value="matrix">Terminal Green</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="wc-dash-size" className="text-xs font-bold text-text-3">Clock Size</label>
                  <select
                    id="wc-dash-size"
                    value={settings.clockSize}
                    onChange={(e) =>
                      updateSettings({ clockSize: e.target.value as WorldClockSettings['clockSize'] })
                    }
                    className="w-full bg-elevated border border-border rounded-lg p-2 text-sm text-text outline-none"
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                    <option value="huge">Huge</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <ToggleChip
                    label="24-Hour Format"
                    checked={settings.hourFormat === 24}
                    onToggle={() => updateSettings({ hourFormat: settings.hourFormat === 24 ? 12 : 24 })}
                  />
                  <ToggleChip
                    label="Show Seconds"
                    checked={settings.showSeconds}
                    onToggle={() => updateSettings({ showSeconds: !settings.showSeconds })}
                  />
                  <ToggleChip
                    label="Show Analog Dial"
                    checked={settings.showAnalog}
                    onToggle={() => updateSettings({ showAnalog: !settings.showAnalog })}
                  />
                  <ToggleChip
                    label="Show Business Hours"
                    checked={settings.showBusinessHours}
                    onToggle={() => updateSettings({ showBusinessHours: !settings.showBusinessHours })}
                  />
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>

        <div className="flex flex-col gap-8 md:gap-12 w-full max-w-7xl relative z-content my-auto pt-16">
          <div className="flex flex-wrap items-center justify-center gap-4 opacity-50 mb-4">
            <Globe className="w-10 h-10 md:w-12 md:h-12" />
            <h1 className="text-3xl md:text-5xl font-black tracking-widest uppercase text-center">World Clock</h1>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {clocks.map(({ id, city, country, tz, customLabel }) => {
              const t = getTimeInZone(tz, effectiveNow, settings.hourFormat, baseTz);
              const biz = getBusinessStatus(tz, effectiveNow);

              let displayLabel = city;
              if (settings.primaryLabel === 'country') displayLabel = country || city;
              if (settings.primaryLabel === 'custom') displayLabel = customLabel || city;

              return (
                <div
                  key={id}
                  className="flex flex-col md:flex-row items-center justify-between py-6 px-6 md:px-10 gap-6 md:gap-0 bg-elevated/10 backdrop-blur-md rounded-4xl md:rounded-5xl border border-border/20 shadow-2xl"
                >
                  <div className="flex items-center gap-4 w-full md:w-1/3 justify-center md:justify-start">
                    {settings.showAnalog && (
                      <AnalogClock
                        hours={t.hours}
                        minutes={t.minutes}
                        seconds={t.seconds}
                        showSeconds={settings.showSeconds}
                        isNight={t.isNight}
                        size="lg"
                      />
                    )}
                    <div className="flex flex-col text-center md:text-left min-w-0">
                      <span className="text-3xl md:text-4xl font-bold truncate opacity-90">{displayLabel}</span>
                      <span className="text-sm font-bold opacity-50 uppercase tracking-widest mt-1">
                        {t.relativeText}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center w-full md:w-1/3">
                    <div className="flex items-baseline gap-2 md:gap-3 justify-center">
                      <span className={cn('font-black tabular-nums tracking-tight', textSize)}>{t.displayTime}</span>
                      {settings.showSeconds && (
                        <span className="text-xl md:text-4xl font-bold opacity-50 tabular-nums">:{t.displaySeconds}</span>
                      )}
                      {settings.hourFormat === 12 && (
                        <span className="text-xl md:text-4xl font-black opacity-80 ml-1">{t.ampm}</span>
                      )}
                    </div>
                    {settings.showUtcOffset && (
                      <span className="text-xs md:text-sm font-bold opacity-40 uppercase tracking-widest mt-1 text-center">
                        {t.offset} • {t.date}
                      </span>
                    )}
                  </div>

                  <div className="w-full md:w-1/3 flex justify-center md:justify-end">
                    {settings.showBusinessHours && (
                      <div className="flex flex-col items-center md:items-end gap-1">
                        <div
                          className={cn(
                            'px-6 py-3 rounded-full text-lg font-black uppercase tracking-widest flex items-center gap-3 border',
                            biz.isOpen
                              ? 'bg-success/10 text-success border-success/20'
                              : 'bg-text-4/10 text-text-muted border-text-4/20 opacity-60'
                          )}
                        >
                          <div className={cn('w-3 h-3 rounded-full', biz.isOpen ? 'bg-success animate-pulse' : 'bg-text-4')} />
                          {biz.isOpen ? 'Open' : 'Closed'}
                        </div>
                        <span className="text-xs font-bold opacity-50 uppercase tracking-wider mr-2">{biz.text}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-12 flex items-center justify-between opacity-30 text-sm font-bold uppercase tracking-widest border-t-2 border-current pt-8">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Updates every second
            </div>
            <div>Esc to Exit Full Screen</div>
          </div>
        </div>
      </div>
    );
  }

  const openClocks = clocks.filter((c) => getBusinessStatus(c.tz, effectiveNow).isOpen).length;
  const displayClocks = filterMode === 'all' ? clocks : clocks.filter((c) => getBusinessStatus(c.tz, effectiveNow).isOpen);
  const allOpen = clocks.length > 1 && openClocks === clocks.length;

  return (
    <>
      <TimezoneSearchModal isOpen={isModalOpen} onClose={handleCloseModal} />
      <ToolWorkspace
        className={cn('mx-auto transition-all duration-300 w-full', isFocus ? 'max-w-none pt-4 pb-12 px-4 sm:px-8' : 'max-w-7xl')}
        layout="stacked"
        optionsPanel={
          <div className="space-y-3">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="w-full md:w-auto px-5 py-3 bg-primary text-white rounded-xl text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2.5 hover:shadow-lg hover:shadow-primary/20 active:scale-98 transition-all min-h-11"
              >
                <Search className="w-4 h-4" />
                Add Country / City
                <kbd className="hidden sm:inline-flex px-2 py-0.5 bg-bg/25 rounded text-xs shadow-inner font-mono tracking-normal">
                  ⌘K
                </kbd>
              </button>

              <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 no-scrollbar">
                {/* Live Stats */}
                <div
                  className="hidden lg:flex items-center gap-3 px-3 text-text-muted text-xs font-bold uppercase tracking-widest border-r border-border mr-1"
                  aria-live="polite"
                >
                  <span>{clocks.length} Zones</span>
                  <span className="flex items-center gap-1.5">
                    <span className={cn('w-2 h-2 rounded-full', openClocks > 0 ? 'bg-success animate-pulse' : 'bg-text-4')} />
                    {openClocks} Open
                  </span>
                  {allOpen && (
                    <span className="px-2 py-0.5 rounded-full bg-success/15 text-success text-xs">
                      Overlap
                    </span>
                  )}
                </div>

                {/* 12h / 24h Segmented Toggle */}
                <div
                  className="inline-flex items-center bg-elevated border border-border rounded-xl p-0.5 shrink-0"
                  role="group"
                  aria-label="Time format"
                >
                  <button
                    type="button"
                    onClick={() => updateSettings({ hourFormat: 12 })}
                    aria-pressed={settings.hourFormat === 12}
                    className={cn(
                      'px-2.5 py-1.5 rounded-lg text-xs font-black transition-colors min-h-11',
                      settings.hourFormat === 12 ? 'bg-primary text-white' : 'text-text-3 hover:text-text'
                    )}
                  >
                    12H
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ hourFormat: 24 })}
                    aria-pressed={settings.hourFormat === 24}
                    className={cn(
                      'px-2.5 py-1.5 rounded-lg text-xs font-black transition-colors min-h-11',
                      settings.hourFormat === 24 ? 'bg-primary text-white' : 'text-text-3 hover:text-text'
                    )}
                  >
                    24H
                  </button>
                </div>

                {/* Mobile Columns Toggle */}
                <button
                  type="button"
                  onClick={() => setMobileCols((c) => (c === 1 ? 2 : 1))}
                  title={mobileCols === 1 ? 'Switch to 2-Column Mobile View' : 'Switch to 1-Column Mobile View'}
                  aria-label={mobileCols === 1 ? 'Switch to 2-column mobile view' : 'Switch to 1-column mobile view'}
                  className="md:hidden p-2.5 min-w-11 min-h-11 bg-elevated hover:bg-surface border border-border hover:border-text-4/30 rounded-xl text-text-3 hover:text-text transition-all flex items-center justify-center shrink-0"
                >
                  {mobileCols === 1 ? <LayoutGrid className="w-4 h-4" /> : <Columns className="w-4 h-4" />}
                </button>

                {/* Time Travel Planner Toggle */}
                <button
                  type="button"
                  onClick={() => setShowTimePlanner((v) => !v)}
                  aria-pressed={showTimePlanner || timeTravelMinutes !== 0}
                  title="Time Travel / Meeting Planner"
                  aria-label="Toggle meeting time planner"
                  className={cn(
                    'px-3 py-2.5 min-h-11 border rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold shrink-0',
                    showTimePlanner || timeTravelMinutes !== 0
                      ? 'bg-primary/10 border-primary/30 text-primary'
                      : 'bg-elevated border-border text-text-3 hover:text-text'
                  )}
                >
                  <CalendarClock className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {timeTravelMinutes === 0 ? 'Plan' : formatRelativeDiff(timeTravelMinutes)}
                  </span>
                </button>

                {/* Sort */}
                <button
                  type="button"
                  onClick={() => handleSort()}
                  title={`Sort clocks (current: ${sortMode})`}
                  aria-label={`Sort clocks (current: ${sortMode})`}
                  className="px-2.5 py-2.5 min-w-11 min-h-11 bg-elevated hover:bg-surface border border-border hover:border-text-4/30 rounded-xl text-text-3 hover:text-text transition-all flex items-center justify-center gap-1.5 text-xs font-bold shrink-0"
                >
                  <ArrowUpDown className="w-4 h-4" />
                  <span className="hidden xl:inline uppercase">
                    {sortMode === 'city' ? 'A–Z' : sortMode === 'offset' ? 'UTC' : 'Time'}
                  </span>
                </button>

                {/* Filter Open Only */}
                <button
                  type="button"
                  onClick={() => setFilterMode((f) => (f === 'all' ? 'open' : 'all'))}
                  aria-pressed={filterMode === 'open'}
                  title="Show Open Offices Only (Mon–Fri 9:00–18:00)"
                  aria-label="Toggle open offices filter (Mon–Fri 9:00–18:00)"
                  className={cn(
                    'p-2.5 min-w-11 min-h-11 border rounded-xl transition-all flex items-center justify-center shrink-0',
                    filterMode === 'open'
                      ? 'bg-success/10 border-success/30 text-success'
                      : 'bg-elevated border-border text-text-3 hover:text-text'
                  )}
                >
                  <Filter className="w-4 h-4" />
                </button>

                {/* Copy All Times */}
                <button
                  type="button"
                  onClick={handleCopyAll}
                  title="Copy all clock times"
                  aria-label="Copy all clock times"
                  className="p-2.5 min-w-11 min-h-11 bg-elevated hover:bg-surface border border-border hover:border-text-4/30 rounded-xl text-text-3 hover:text-text transition-all flex items-center justify-center shrink-0"
                >
                  <Copy className="w-4 h-4" />
                </button>

                {/* Export CSV */}
                <button
                  type="button"
                  onClick={handleExportCsv}
                  title="Export to CSV"
                  aria-label="Export world clocks to CSV"
                  className="p-2.5 min-w-11 min-h-11 bg-primary/10 border border-primary/20 rounded-xl text-primary hover:bg-primary/20 transition-all flex items-center justify-center shrink-0"
                >
                  <Download className="w-4 h-4" />
                </button>

                {/* Quick Display Options Popover */}
                <Popover.Root>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      title="Display Options"
                      aria-label="World clock display options"
                      className="p-2.5 min-w-11 min-h-11 bg-elevated hover:bg-surface border border-border hover:border-text-4/30 rounded-xl text-text-3 hover:text-text transition-all flex items-center justify-center shrink-0"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content
                      sideOffset={8}
                      align="end"
                      className="w-72 bg-surface border border-border shadow-2xl rounded-2xl p-4 z-popover space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-black text-xs uppercase tracking-widest text-text-muted">
                          Display Options
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            resetDefaults();
                            setTimeTravelMinutes(0);
                            toast('Restored default clocks & settings', 'info');
                          }}
                          className="min-h-11 px-2 text-xs font-bold text-text-4 hover:text-text flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Reset
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="wc-primary-label" className="text-xs font-bold text-text-3">
                          Primary Card Label
                        </label>
                        <select
                          id="wc-primary-label"
                          value={settings.primaryLabel}
                          onChange={(e) =>
                            updateSettings({
                              primaryLabel: e.target.value as WorldClockSettings['primaryLabel'],
                            })
                          }
                          className="w-full bg-elevated border border-border rounded-xl px-3 py-2 text-xs font-bold text-text outline-none"
                        >
                          <option value="city">City Name</option>
                          <option value="country">Country Name</option>
                          <option value="custom">Custom Editable Label</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <ToggleChip
                          label="Show Seconds"
                          checked={settings.showSeconds}
                          onToggle={() => updateSettings({ showSeconds: !settings.showSeconds })}
                        />
                        <ToggleChip
                          label="Show Analog Dial"
                          checked={settings.showAnalog}
                          onToggle={() => updateSettings({ showAnalog: !settings.showAnalog })}
                        />
                        <ToggleChip
                          label="Show UTC Offset"
                          checked={settings.showUtcOffset}
                          onToggle={() => updateSettings({ showUtcOffset: !settings.showUtcOffset })}
                        />
                        <ToggleChip
                          label="Show Business Hours"
                          checked={settings.showBusinessHours}
                          onToggle={() => updateSettings({ showBusinessHours: !settings.showBusinessHours })}
                        />
                        <ToggleChip
                          label="Show Day Badge (±1d)"
                          checked={settings.showDayDiff}
                          onToggle={() => updateSettings({ showDayDiff: !settings.showDayDiff })}
                        />
                        <ToggleChip
                          label="Compact Density"
                          checked={settings.compactMode}
                          onToggle={() => updateSettings({ compactMode: !settings.compactMode })}
                        />
                      </div>
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>

                <div className="w-px h-8 bg-border mx-0.5 shrink-0" />

                <button
                  type="button"
                  onClick={() => toggleFocus('world-clock')}
                  title={isFocus ? 'Exit Focus Mode (Esc)' : 'Focus Mode (F)'}
                  aria-label={isFocus ? 'Exit focus mode' : 'Enter focus mode'}
                  className="p-2.5 min-w-11 min-h-11 bg-elevated hover:bg-surface border border-border hover:border-text-4/30 rounded-xl text-text-3 hover:text-text transition-all flex items-center justify-center shrink-0"
                >
                  {isFocus ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Meeting Time-Travel Planner Strip */}
            {(showTimePlanner || timeTravelMinutes !== 0) && (() => {
              const basePreview = getTimeInZone(baseTz, effectiveNow, settings.hourFormat, baseTz);
              const presets = [
                { label: '-3h', mins: -180 },
                { label: '-1h', mins: -60 },
                { label: '+1h', mins: 60 },
                { label: '+3h', mins: 180 },
                { label: '+6h', mins: 360 },
              ];
              const absTravel = Math.abs(timeTravelMinutes);
              const travelHrs = Math.floor(absTravel / 60);
              const travelMins = absTravel % 60;
              const travelSign = timeTravelMinutes > 0 ? '+' : '-';
              const travelLabel = `${travelSign}${travelHrs > 0 ? `${travelHrs}h ` : ''}${travelMins}m`;
              return (
                <div className="flex flex-col gap-2.5 px-4 py-3 bg-elevated/60 border border-border rounded-2xl">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                      <span
                        className={cn(
                          'w-2.5 h-2.5 rounded-full shrink-0',
                          timeTravelMinutes === 0 ? 'bg-success animate-pulse' : 'bg-primary'
                        )}
                      />
                      <span className="text-xs font-black uppercase tracking-wider text-text">
                        {timeTravelMinutes === 0 ? 'Live Time' : `Preview: ${travelLabel}`}
                      </span>
                      <span className="text-xs font-mono font-bold text-text-3 bg-surface px-2 py-0.5 rounded-md border border-border/60">
                        {basePreview.displayTime}
                        {settings.hourFormat === 12 ? ` ${basePreview.ampm}` : ''} · {basePreview.date}
                      </span>
                      {referenceClock && (
                        <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                          Ref: {referenceClock.city}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-1 max-w-xl">
                      <button
                        type="button"
                        onClick={() => setTimeTravelMinutes((m) => Math.max(-720, m - 60))}
                        aria-label="Subtract 1 hour"
                        className="p-2 min-w-11 min-h-11 rounded-lg bg-surface border border-border text-text-3 hover:text-text flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="range"
                        min={-720}
                        max={720}
                        step={15}
                        value={timeTravelMinutes}
                        onChange={(e) => setTimeTravelMinutes(Number(e.target.value))}
                        aria-label="Time travel offset slider in 15 minute steps"
                        className="w-full accent-primary cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => setTimeTravelMinutes((m) => Math.min(720, m + 60))}
                        aria-label="Add 1 hour"
                        className="p-2 min-w-11 min-h-11 rounded-lg bg-surface border border-border text-text-3 hover:text-text flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span className="text-xs font-bold text-text-3">
                        {openClocks}/{clocks.length} open (Mon–Fri 9–18)
                      </span>
                      {timeTravelMinutes !== 0 && (
                        <button
                          type="button"
                          onClick={() => setTimeTravelMinutes(0)}
                          className="min-h-11 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-black uppercase tracking-wider hover:opacity-90 transition-opacity"
                        >
                          Live
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-4 mr-1">Quick Jump:</span>
                    {presets.map((p) => (
                      <button
                        key={p.mins}
                        type="button"
                        onClick={() => setTimeTravelMinutes(p.mins)}
                        className={cn(
                          'min-h-11 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors',
                          timeTravelMinutes === p.mins
                            ? 'bg-primary text-white border-primary'
                            : 'bg-surface border-border text-text-3 hover:text-text'
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        }
        output={
          clocks.length === 0 ? (
            <EmptyState
              title="No World Clocks Added"
              description="Add any country, city, or ISO country code (like IN, MU, GB, US) to track live local times and business hours."
              icon={<Globe className="w-8 h-8" />}
              cta={{
                label: 'Add Country or City',
                onClick: () => setIsModalOpen(true),
              }}
            />
          ) : displayClocks.length === 0 ? (
            <EmptyState
              title="No Offices Open Right Now"
              description="None of your tracked zones are currently inside standard 9 AM – 6 PM weekday business hours."
              icon={<Clock className="w-8 h-8" />}
              cta={{
                label: 'Show All Clocks',
                onClick: () => setFilterMode('all'),
              }}
            />
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={displayClocks.map((c) => c.id)} strategy={rectSortingStrategy}>
                <div
                  className={cn(
                    'grid gap-3 sm:gap-6',
                    mobileCols === 2 ? 'grid-cols-2' : 'grid-cols-1',
                    'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                  )}
                >
                  {displayClocks.map((clock) => (
                    <ClockCard
                      key={clock.id}
                      clock={clock}
                      now={effectiveNow}
                      baseTz={baseTz}
                      localTz={localTz}
                      isReference={clock.id === settings.referenceClockId}
                      isDraggable={filterMode === 'all'}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )
        }
        infoPanel={
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted font-bold uppercase tracking-widest bg-surface/40 backdrop-blur-md border border-border p-5 rounded-3xl">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    'w-2 h-2 rounded-full',
                    timeTravelMinutes === 0 ? 'bg-success animate-pulse shadow-glow-success' : 'bg-blue'
                  )}
                />
                {timeTravelMinutes === 0 ? 'Auto Refresh Active' : 'Time Travel Preview'}
              </div>
              <div className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5" />
                IANA + ISO 3166 Database
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5" />
                Sync: {effectiveNow.toISOString().split('T')[1]?.split('.')[0]} UTC
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="opacity-50">v2.2.0</span>
              <button
                type="button"
                onClick={() => openFeedback('feature', { toolId: 'world-clock', toolName: 'World Clock' })}
                className="flex items-center gap-2 text-blue hover:text-blue-400 transition-colors bg-blue/10 px-3 py-1.5 rounded-lg"
              >
                Feedback <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        }
      />
    </>
  );
}
