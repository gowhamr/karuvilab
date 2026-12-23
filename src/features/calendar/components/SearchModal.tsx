"use client";

import { useState, useEffect, useMemo } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useCalendarStore } from "../store";
import { ALL_WORLD_EVENTS, WorldEvent } from "../world-events-db";
import { CalendarEvent, EventColor } from "../types";
import { Search, X, SlidersHorizontal, History, Calendar, MapPin } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/src/lib/utils";
import { COLOR_MAP, getEventColorClasses } from "../constants";
import { logger } from "@/src/lib/logger";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const events = useCalendarStore(state => state.events);
  const setSelectedEvent = useCalendarStore(state => state.setSelectedEvent);
  const setSelectedWorldEvent = useCalendarStore(state => state.setSelectedWorldEvent);

  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<'all' | 'personal' | 'world'>('all');
  const [sortBy, setSortBy] = useState<'date-asc' | 'date-desc' | 'alphabetical'>('date-desc');
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Load recent searches from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('kv-calendar-recent-searches');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setRecentSearches(parsed.filter((item): item is string => typeof item === 'string'));
          }
        } catch (err) {
          logger.error('Failed to parse recent calendar searches:', { error: String(err) });
          localStorage.removeItem('kv-calendar-recent-searches');
        }
      }
    }
  }, [isOpen]);

  const saveSearchQuery = (searchQuery: string) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const updated = [trimmed, ...recentSearches.filter(q => q !== trimmed)].slice(0, 5);
    setRecentSearches(updated);
    localStorage.setItem('kv-calendar-recent-searches', JSON.stringify(updated));
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    localStorage.removeItem('kv-calendar-recent-searches');
  };

  // Perform search and filtering
  const results = useMemo(() => {
    const normalizedQuery = query.toLowerCase().trim();

    // 1. Filter Personal Events
    const filteredPersonal = events.filter(evt => {
      const matchesText = 
        !normalizedQuery ||
        evt.title.toLowerCase().includes(normalizedQuery) ||
        (evt.description && evt.description.toLowerCase().includes(normalizedQuery)) ||
        (evt.location && evt.location.toLowerCase().includes(normalizedQuery));

      const matchesColor = !selectedColor || evt.color === selectedColor;

      return matchesText && matchesColor;
    });

    // 2. Filter World Events
    const filteredWorld = ALL_WORLD_EVENTS.filter(evt => {
      const matchesText = 
        !normalizedQuery ||
        evt.name.toLowerCase().includes(normalizedQuery) ||
        evt.description.short.toLowerCase().includes(normalizedQuery) ||
        evt.tags.some(t => t.toLowerCase().includes(normalizedQuery));

      const matchesColor = !selectedColor; // World events are not filtered by personal colors

      return matchesText && matchesColor;
    });

    // 3. Map both to a unified search result shape
    interface UnifiedResult {
      id: string;
      title: string;
      description: string | undefined;
      date: Date;
      location: string | undefined;
      type: 'personal' | 'world';
      color?: string;
      emoji?: string;
      rawPersonal?: CalendarEvent;
      rawWorld?: WorldEvent;
    }

    let unified: UnifiedResult[] = [];

    if (activeTab === 'all' || activeTab === 'personal') {
      unified = [...unified, ...filteredPersonal.map(evt => ({
        id: evt.id,
        title: evt.title,
        description: evt.description,
        date: parseISO(evt.startDate),
        location: evt.location,
        type: 'personal' as const,
        color: evt.color,
        rawPersonal: evt
      }))];
    }

    if (activeTab === 'all' || activeTab === 'world') {
      // Resolve world events for the current year
      const currentYear = new Date().getFullYear();
      unified = [...unified, ...filteredWorld.map(evt => {
        const date = new Date(currentYear, evt.date.month - 1, evt.date.day);
        return {
          id: evt.id,
          title: evt.name,
          description: evt.description.short,
          date,
          location: undefined,
          type: 'world' as const,
          emoji: evt.emoji,
          rawWorld: evt
        };
      })];
    }

    // 4. Sorting
    unified.sort((a, b) => {
      if (sortBy === 'date-asc') {
        return a.date.getTime() - b.date.getTime();
      } else if (sortBy === 'date-desc') {
        return b.date.getTime() - a.date.getTime();
      } else {
        return a.title.localeCompare(b.title);
      }
    });

    return unified;
  }, [query, activeTab, sortBy, selectedColor, events]);

  const handleResultClick = (item: typeof results[number]) => {
    saveSearchQuery(query);
    if (item.type === 'personal' && item.rawPersonal) {
      setSelectedEvent(item.rawPersonal.id);
    } else if (item.type === 'world' && item.rawWorld) {
      setSelectedWorldEvent({ event: item.rawWorld, date: item.date });
    }
    onClose();
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-bg/70 backdrop-blur-sm z-modal-backdrop" />
        <Dialog.Content className="fixed top-[15%] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-2xl bg-surface border border-border rounded-4xl p-6 md:p-8 shadow-2xl z-modal flex flex-col max-h-[70vh]">
          <Dialog.Title className="sr-only">Search Calendar Events</Dialog.Title>
          {/* Header Row */}
          <div className="flex items-center gap-3 mb-6 relative">
            <Search className="w-5 h-5 text-text-4 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search events"
              placeholder="Search title, description, location, or tag..."
              className="w-full h-12 pl-12 pr-12 bg-bg border border-border rounded-2xl text-sm font-bold focus:border-primary outline-none transition-all placeholder:text-text-4 text-text"
            />
            {query && (
              <button 
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="min-w-11 min-h-11 flex items-center justify-center hover:bg-hover rounded-lg text-text-4 absolute right-1 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Subheaders: Tabs and Advanced Filter Toggle */}
          <div className="flex items-center justify-between mb-4 border-b border-border/20 pb-3">
            <div className="flex gap-2" role="tablist" aria-label="Search event scope">
              {(['all', 'personal', 'world'] as const).map(tab => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    "px-3 py-1.5 min-h-11 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
                    activeTab === tab 
                      ? "bg-primary/10 text-primary border border-primary/20" 
                      : "text-text-4 hover:text-text-2 hover:bg-hover"
                  )}
                >
                  {tab === 'all' ? 'All' : tab === 'personal' ? 'Personal' : 'World Holidays'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className={cn(
                "px-3 py-2 min-h-11 rounded-xl border flex items-center justify-center gap-1.5 transition-all text-xs font-bold",
                showFilters 
                  ? "bg-elevated border-primary/30 text-primary" 
                  : "border-border/30 text-text-4 hover:text-text-3"
              )}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filters</span>
            </button>
          </div>

          {/* Collapsible Advanced Filters */}
          {showFilters && (
            <div className="p-4 bg-elevated/40 border border-border/20 rounded-2xl mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="calendar-search-sort" className="text-tiny font-black uppercase tracking-wider text-text-4">Sort By</label>
                <select
                  id="calendar-search-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'date-asc' | 'date-desc' | 'alphabetical')}
                  className="w-full h-11 bg-bg border border-border/30 rounded-xl px-3 text-xs font-bold text-text outline-none focus:border-primary cursor-pointer"
                >
                  <option value="date-desc">Newest Date</option>
                  <option value="date-asc">Oldest Date</option>
                  <option value="alphabetical">Alphabetical</option>
                </select>
              </div>

              {activeTab !== 'world' && (
                <div className="space-y-2">
                  <span className="block text-tiny font-black uppercase tracking-wider text-text-4">Category Color</span>
                  <div className="flex gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedColor(null)}
                      aria-pressed={!selectedColor}
                      className={cn(
                        "px-3 h-11 rounded-lg text-tiny font-bold border transition-all",
                        !selectedColor 
                          ? "bg-primary/10 border-primary/30 text-primary" 
                          : "border-border/30 text-text-4"
                      )}
                    >
                      ALL
                    </button>
                    {(Object.keys(COLOR_MAP) as EventColor[]).map(color => (
                      <button
                        type="button"
                        key={color}
                        aria-label={`Filter by ${color} color`}
                        aria-pressed={selectedColor === color}
                        onClick={() => setSelectedColor(color)}
                        className={cn(
                          "w-11 h-11 rounded-lg border-2 transition-all relative flex items-center justify-center",
                          COLOR_MAP[color].dot,
                          selectedColor === color ? "border-text scale-105" : "border-transparent opacity-50 hover:opacity-100"
                        )}
                      >
                        {selectedColor === color && <div className="w-2 h-2 rounded-full bg-light-text shadow-sm" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Results Area */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-3">
            {unifiedResultsContent()}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );

  function unifiedResultsContent() {
    if (query === "" && recentSearches.length > 0) {
      return (
        <div className="space-y-3 py-2">
          <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-text-4 px-2">
            <span className="flex items-center gap-1.5"><History className="w-3.5 h-3.5" /> Recent Searches</span>
            <button type="button" onClick={clearRecentSearches} className="hover:text-text-3 transition-colors text-tiny min-h-11 px-2">Clear</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map(q => (
              <button
                type="button"
                key={q}
                onClick={() => setQuery(q)}
                className="px-3 py-2 min-h-11 bg-elevated hover:bg-hover text-xs font-bold text-text-2 rounded-xl transition-all border border-border/10 flex items-center gap-1.5"
              >
                <span>{q}</span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (results.length === 0) {
      return (
        <div className="text-center py-12 space-y-3">
          <div className="text-3xl text-text-4" aria-hidden="true">🔍</div>
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-text-3">No results found</h4>
            <p className="text-xs text-text-4 max-w-sm mx-auto">Try refining your search text or updating filters.</p>
          </div>
        </div>
      );
    }

    return results.map(item => (
      <button
        type="button"
        key={item.id + '-' + item.type + '-' + item.date.toISOString()}
        onClick={() => handleResultClick(item)}
        className="w-full text-left flex items-center justify-between p-4 bg-elevated/30 hover:bg-hover border border-border/10 rounded-2xl cursor-pointer transition-all active:scale-99"
      >
        <div className="flex items-center gap-4 min-w-0 flex-1">
          {item.type === 'personal' && item.color ? (
            <div 
              className={cn("w-2.5 h-10 rounded-full shrink-0 shadow-sm", getEventColorClasses(item.color).dot)}
            />
          ) : (
            <span className="text-2xl shrink-0" role="img" aria-hidden="true">
              {item.emoji || '📅'}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-bold text-text truncate">
              {item.title}
            </h4>
            {item.description && (
              <p className="text-xs text-text-4 truncate mt-0.5 font-medium">
                {item.description}
              </p>
            )}
            <div className="flex flex-wrap gap-3 items-center mt-1.5">
              <span className="text-tiny font-black text-text-4 uppercase flex items-center gap-1">
                <Calendar className="w-3 h-3 text-primary/70" /> {format(item.date, 'MMM d, yyyy')}
              </span>
              {item.location && (
                <span className="text-tiny font-black text-text-4 uppercase flex items-center gap-1 truncate max-w-xs">
                  <MapPin className="w-3 h-3 text-primary/70" /> {item.location}
                </span>
              )}
              <span className={cn(
                "text-tiny font-black uppercase tracking-wider px-1.5 py-0.5 rounded border leading-none",
                item.type === 'personal' 
                  ? "bg-primary/10 border-primary/20 text-primary" 
                  : "bg-warning/10 border-warning/20 text-warning"
              )}>
                {item.type === 'personal' ? 'Personal' : 'Holiday'}
              </span>
            </div>
          </div>
        </div>
      </button>
    ));
  }
}
