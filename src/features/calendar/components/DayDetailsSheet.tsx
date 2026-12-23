"use client";

import { useCalendarStore } from "../store";
import { format, parseISO } from "date-fns";
import { Plus, MapPin, Clock } from "lucide-react";
import { m, AnimatePresence } from "framer-motion";
import { getEventColorClasses } from "../constants";
import { getEventsForDay, getFestivalsForDay, getObservancesForDay } from "../utils";
import { cn } from "@/src/lib/utils";

export function DayDetailsSheet({ 
  date, 
  isOpen, 
  onClose, 
  onAddEvent 
}: { 
  date: Date; 
  isOpen: boolean; 
  onClose: () => void;
  onAddEvent: (date: Date) => void;
}) {
  const events = useCalendarStore(state => state.events);
  const setSelectedEvent = useCalendarStore(state => state.setSelectedEvent);
  const setSelectedWorldEvent = useCalendarStore(state => state.setSelectedWorldEvent);
  
  const showWorldEvents = useCalendarStore(state => state.worldEventsSettings.showWorldEvents);
  const showCategories = useCalendarStore(state => state.worldEventsSettings.showCategories);
  const showImportance = useCalendarStore(state => state.worldEventsSettings.showImportance);
  const highlightIndianEvents = useCalendarStore(state => state.worldEventsSettings.highlightIndianEvents);

  const dayEvents = getEventsForDay(date, events);
  const festivals = getFestivalsForDay(date);
  const observances = getObservancesForDay(date);

  const combinedEvents = showWorldEvents ? [...festivals, ...observances].filter(e => 
    showCategories.includes(e.category) && 
    showImportance.includes(e.importance)
  ) : [];

  const sortedWorldEvents = [...combinedEvents].sort((a, b) => {
    if (highlightIndianEvents) {
      const aIsIndian = a.globalReach === 'india-specific' || a.category.startsWith('indian');
      const bIsIndian = b.globalReach === 'india-specific' || b.category.startsWith('indian');
      if (aIsIndian && !bIsIndian) return -1;
      if (!aIsIndian && bIsIndian) return 1;
    }
    const importanceOrder = { major: 0, moderate: 1, minor: 2 };
    return importanceOrder[a.importance] - importanceOrder[b.importance];
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Overlay */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-surface/20 backdrop-blur-md z-modal-backdrop md:hidden"
          />
          
          {/* Sheet */}
          <m.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 300, mass: 0.8 }}
            className="fixed bottom-0 left-0 right-0 bg-surface/80 backdrop-blur-2xl border-t border-border/30 rounded-t-6xl z-modal p-10 shadow-[0_-20px_80px_rgba(0,0,0,0.2)] max-h-[90vh] overflow-y-auto no-scrollbar md:hidden"
          >
            {/* Handle */}
            <div className="w-16 h-1.5 bg-indigo-500/10 rounded-full mx-auto mb-10" />

            <div className="flex items-center justify-between mb-10">
              <div className="space-y-1">
                <h2 className="text-3xl font-black tracking-tighter text-text">{format(date, 'EEEE, d')}</h2>
                <p className="text-xs font-bold text-text-4 uppercase tracking-widest-lg opacity-60">{format(date, 'MMMM yyyy')}</p>
              </div>
              <button 
                type="button"
                aria-label="Add event for this date"
                onClick={() => onAddEvent(date)}
                className="w-14 h-14 rounded-3xl bg-primary text-light-text flex items-center justify-center shadow-2xl active:scale-90 transition-transform"
              >
                <Plus className="w-7 h-7" />
              </button>
            </div>

            <div className="space-y-10">
              {/* Festivals & Observances */}
              {sortedWorldEvents.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-tiny font-bold uppercase tracking-widest-xl text-primary/70 ml-2">Today&apos;s Context</h3>
                  <div className="grid gap-3">
                    {sortedWorldEvents.map((f) => (
                      <button
                        type="button"
                        key={f.id} 
                        onClick={() => {
                          setSelectedWorldEvent({ event: f, date });
                          onClose();
                        }}
                        className={cn(
                          "w-full text-left border p-5 rounded-4xl flex items-center gap-5 shadow-sm active:scale-98 cursor-pointer transition-all",
                          f.colors.bg,
                          f.colors.border,
                          f.colors.text
                        )}
                      >
                        <span className="text-3xl drop-shadow-sm" aria-hidden="true">{f.emoji}</span>
                        <span className="text-base font-black">{f.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Personal Events */}
              <div className="space-y-4">
                <h3 className="text-tiny font-bold uppercase tracking-widest-xl text-primary/70 ml-2">Schedule</h3>
                {dayEvents.length === 0 ? (
                  <div className="p-10 border-2 border-dashed border-border/20 rounded-5xl text-center space-y-4">
                    <div className="w-16 h-16 bg-primary/5 rounded-3xl flex items-center justify-center mx-auto text-3xl" aria-hidden="true">📭</div>
                    <div className="space-y-1">
                      <p className="text-sm text-text-2 font-bold tracking-tight">No events scheduled</p>
                      <p className="text-xs text-text-4 font-medium">Enjoy your free time or add a new event.</p>
                    </div>
                    <button 
                      type="button"
                      onClick={() => {
                        onAddEvent(date);
                        onClose();
                      }}
                      className="mt-2 px-5 py-2.5 min-h-11 bg-surface border border-border/30 rounded-xl text-xs font-bold text-primary hover:bg-primary/10 transition-colors"
                    >
                      Add Event
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {dayEvents.map(event => {
                      const colorClasses = getEventColorClasses(event.color);
                      return (
                        <m.button
                          type="button"
                          key={event.id}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            setSelectedEvent(event.id);
                            onAddEvent(date);
                            onClose();
                          }}
                          className="w-full text-left bg-surface/40 backdrop-blur-lg border border-border/40 p-6 rounded-4xl flex items-center gap-6 shadow-sm active:shadow-inner transition-all"
                        >
                          <div className={cn("w-2 h-14 rounded-full shadow-sm shrink-0", colorClasses.dot)} />
                          <div className="flex-1 min-w-0">
                            <h4 className="text-lg font-black text-text truncate">{event.title}</h4>
                            <div className="flex flex-wrap items-center gap-4 mt-2">
                              <span className="text-xs font-bold text-text-4 flex items-center gap-2 uppercase tracking-tight">
                                <Clock className="w-3.5 h-3.5 text-primary/70" /> {event.allDay ? 'All Day' : format(parseISO(event.startDate), 'h:mm a')}
                              </span>
                              {event.location && (
                                <span className="text-xs font-bold text-text-4 flex items-center gap-2 uppercase tracking-tight truncate">
                                  <MapPin className="w-3.5 h-3.5 text-primary/70" /> {event.location}
                                </span>
                              )}
                            </div>
                          </div>
                        </m.button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <button 
              type="button"
              onClick={onClose}
              className="mt-14 w-full py-5 min-h-11 rounded-4xl bg-bg/50 border border-border/30 text-tiny font-bold uppercase tracking-widest-2xl text-text-4 hover:bg-surface transition-colors"
            >
              Dismiss
            </button>
          </m.div>
        </>
      )}
    </AnimatePresence>
  );
}
