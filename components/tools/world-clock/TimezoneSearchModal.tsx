"use client";

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Search, X, Globe, Plus, Check, MapPin } from 'lucide-react';
import {
  getSearchableTimezones,
  searchTimezones,
  canonicalizeTimezone,
  type TimezoneEntry,
  type TimezoneRegion,
} from '@/src/lib/timezone-data';
import { useWorldClockStore } from '@/src/features/world-clock/store';
import { useFocusTrap } from '@/src/lib/a11y/useFocusTrap';
import { getTimeInZone } from '@/app/(tools)/calculators/world-clock/utils';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/src/lib/utils';

interface TimezoneSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const REGIONS: TimezoneRegion[] = ['All', 'Asia', 'Europe', 'Americas', 'Africa', 'Oceania'];

/**
 * Modal for searching and adding countries, ISO codes (2/3-letter), cities, and IANA timezones.
 */
export const TimezoneSearchModal: React.FC<TimezoneSearchModalProps> = React.memo(({ isOpen, onClose }) => {
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState<TimezoneRegion>('All');
  const [activeIndex, setActiveIndex] = useState(0);

  const clocks = useWorldClockStore((state) => state.clocks);
  const hourFormat = useWorldClockStore((state) => state.settings.hourFormat);
  const addClock = useWorldClockStore((state) => state.addClock);
  const removeClock = useWorldClockStore((state) => state.removeClock);
  const { toast } = useToast();

  const modalRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  useFocusTrap(modalRef, isOpen);

  const localTz = useMemo(() => {
    try {
      return canonicalizeTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    } catch {
      return 'UTC';
    }
  }, []);

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const interval = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  const filteredZones = useMemo(
    () => searchTimezones(search, { region, limit: 60 }),
    [search, region]
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [search, region, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    optionRefs.current[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const findExistingClock = useCallback(
    (zone: TimezoneEntry) =>
      clocks.find(
        (c) =>
          canonicalizeTimezone(c.tz) === canonicalizeTimezone(zone.tz) &&
          c.city.toLowerCase() === zone.city.toLowerCase()
      ),
    [clocks]
  );

  const handleToggleZone = useCallback(
    (zone: TimezoneEntry) => {
      const existing = findExistingClock(zone);
      if (existing) {
        removeClock(existing.id);
        toast(`Removed ${zone.city}`, 'info');
        return;
      }
      addClock({
        id: `${zone.tz}-${Date.now()}`,
        city: zone.city,
        country: zone.country,
        ...(zone.alpha2 ? { countryCode: zone.alpha2 } : {}),
        ...(zone.alpha3 ? { countryCode3: zone.alpha3 } : {}),
        tz: zone.tz,
      });
      toast(`Added ${zone.city}${zone.country ? ` (${zone.country})` : ''}`, 'success');
      setSearch('');
      onClose();
    },
    [addClock, removeClock, findExistingClock, onClose, toast]
  );

  const handleAddLocal = useCallback(() => {
    const match =
      getSearchableTimezones().find((z) => z.tz === localTz) ||
      searchTimezones(localTz, { limit: 1 })[0];
    if (match) {
      handleToggleZone(match);
      return;
    }
    const city = (localTz.split('/').pop() || localTz).replace(/_/g, ' ');
    addClock({
      id: `${localTz}-${Date.now()}`,
      city,
      country: 'Local',
      tz: localTz,
    });
    toast(`Added local timezone (${city})`, 'success');
    onClose();
  }, [localTz, handleToggleZone, addClock, onClose, toast]);

  const hasLocalZone = useMemo(
    () => clocks.some((c) => canonicalizeTimezone(c.tz) === localTz),
    [clocks, localTz]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredZones.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredZones.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filteredZones.length) % filteredZones.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredZones[activeIndex];
      if (target) handleToggleZone(target);
    }
  };

  return (
    <AnimatePresence>
      {/* NOTE: z-modal shared across modal overlays (SearchOverlay, QRModal, TimezoneSearchModal, SessionRestoredBanner). Safe because only one modal renders at a time. */}
      {isOpen && (
        <>
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-modal-backdrop bg-bg/80 backdrop-blur-lg cursor-pointer"
            onClick={onClose}
          />

          <div className="fixed inset-0 z-modal flex items-start justify-center p-3 sm:p-10 pointer-events-none">
            <m.div
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-label="Add Timezone"
              initial={{ y: -32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -32, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="w-full max-w-2xl bg-surface border border-border rounded-3xl shadow-2xl flex flex-col max-h-tool-viewport-lg pointer-events-auto overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between border-b border-border">
                <div className="flex items-center gap-3">
                  <Globe className="w-5 h-5 text-primary" />
                  <div>
                    <h2 className="text-lg font-black text-text leading-tight">Add Country or City</h2>
                    <p className="text-xs text-text-4">Search by name, timezone, or ISO code (IN, IND, MU, MUS, GB, US)</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-11 min-h-11 text-text-4 hover:text-text rounded-full transition-colors flex items-center justify-center"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Search & Region Filter */}
              <div className="p-4 sm:p-5 border-b border-border bg-bg/50 space-y-3">
                <div className="relative flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-4 pointer-events-none" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={handleInputKeyDown}
                      placeholder="Type city, country, or 2/3-letter code (e.g. IN, IND, MU, MUS)..."
                      aria-label="Search by city, country, or country code"
                      className="w-full pl-12 pr-11 h-12 bg-surface border border-border rounded-2xl text-sm font-bold text-text placeholder-text-4 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          inputRef.current?.focus();
                        }}
                        aria-label="Clear search"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-11 min-h-11 flex items-center justify-center text-text-4 hover:text-text rounded-xl"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {!hasLocalZone && (
                    <button
                      type="button"
                      onClick={handleAddLocal}
                      className="min-h-12 px-3.5 rounded-2xl bg-primary/10 border border-primary/25 text-primary text-xs font-black uppercase tracking-wider hover:bg-primary/20 transition-colors flex items-center gap-1.5 shrink-0"
                      title={`Add local timezone (${localTz})`}
                    >
                      <MapPin className="w-4 h-4" />
                      <span className="hidden sm:inline">My Zone</span>
                    </button>
                  )}
                </div>

                {/* Region filter pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5" role="group" aria-label="Filter by region">
                  {REGIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRegion(r)}
                      aria-pressed={region === r}
                      className={cn(
                        'min-h-11 px-3 rounded-full text-xs font-bold transition-colors shrink-0 border',
                        region === r
                          ? 'bg-primary text-white border-primary'
                          : 'bg-surface border-border text-text-3 hover:text-text hover:border-text-4/40'
                      )}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Results List */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-1.5">
                {filteredZones.length > 0 ? (
                  <ul className="space-y-1.5" role="listbox" aria-label="Timezone search results">
                    {filteredZones.map((zone, idx) => {
                      const existing = findExistingClock(zone);
                      const isAdded = Boolean(existing);
                      const isActive = idx === activeIndex;
                      const preview = getTimeInZone(zone.tz, now, hourFormat, localTz);

                      return (
                        <li key={zone.id} role="none">
                          <button
                            ref={(el) => {
                              optionRefs.current[idx] = el;
                            }}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onClick={() => handleToggleZone(zone)}
                            onMouseEnter={() => setActiveIndex(idx)}
                            className={cn(
                              'w-full flex items-center justify-between px-4 py-3 border rounded-2xl transition-all text-left group min-h-14',
                              isActive
                                ? 'bg-elevated border-primary/40'
                                : 'bg-elevated/60 hover:bg-elevated border-transparent hover:border-border',
                              isAdded && 'ring-1 ring-success/30'
                            )}
                          >
                            <div className="min-w-0 pr-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm sm:text-base font-bold text-text group-hover:text-primary truncate">
                                  {zone.city}
                                </p>
                                {zone.alpha2 && zone.alpha2 !== 'UTC' && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-surface border border-border text-xs font-mono font-black text-text-3 uppercase tracking-wider">
                                    {zone.alpha2} · {zone.alpha3}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-text-4 truncate mt-0.5">
                                {zone.country} · <span className="font-mono">{zone.tz.replace(/_/g, ' ')}</span>
                              </p>
                            </div>

                            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                              <div className="text-right">
                                <p className="text-xs sm:text-sm font-mono font-black text-text tabular-nums">
                                  {preview.displayTime}
                                  {hourFormat === 12 ? ` ${preview.ampm}` : ''}
                                </p>
                                <p className="text-xs font-mono text-text-4">{preview.offset}</p>
                              </div>
                              {isAdded ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success/15 text-success text-xs font-bold"
                                  title="Click to remove from board"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Added</span>
                                </span>
                              ) : (
                                <span className="w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center text-text-4 group-hover:text-primary group-hover:border-primary/30 transition-colors">
                                  <Plus className="w-4 h-4" />
                                </span>
                              )}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="text-center py-12">
                    <p className="font-bold text-text">No matching countries or cities found.</p>
                    <p className="text-sm text-text-4 mt-1">
                      Try a country name, city, or 2/3-letter code like IN, IND, MU, MUS, GB, or US.
                    </p>
                  </div>
                )}
              </div>

              {/* Footer hint */}
              <div className="px-5 py-3 border-t border-border bg-bg/40 flex items-center justify-between text-xs font-bold text-text-4">
                <span>{filteredZones.length} results shown</span>
                <span className="hidden sm:inline">↑↓ Navigate · Enter Add/Remove · Esc Close</span>
              </div>
            </m.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
});

TimezoneSearchModal.displayName = "TimezoneSearchModal";
