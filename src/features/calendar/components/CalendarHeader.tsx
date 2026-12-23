"use client";

import { useCalendarStore } from "../store";
import { format, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays } from "date-fns";
import { 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown,
  Calendar as CalendarIcon, 
  CalendarDays,
  Plus,
  LayoutGrid,
  Rows,
  List,
  Settings,
  Search
} from "lucide-react";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import * as Popover from "@radix-ui/react-popover";
import { MiniCalendar } from "./MiniCalendar";
import { cn } from "@/src/lib/utils";
import { CalendarView } from "../types";
import { useState, type ComponentType } from "react";
import { useDragScroll } from "@/src/hooks/useDragScroll";

export function CalendarHeader({ 
  onAddEvent, 
  onToggleSidebar,
  onSearch
}: { 
  onAddEvent: () => void; 
  onToggleSidebar: () => void;
  onSearch: () => void;
}) {
  const currentDate = useCalendarStore(state => state.currentDate);
  const setCurrentDate = useCalendarStore(state => state.setCurrentDate);
  const currentView = useCalendarStore(state => state.currentView);
  const setCurrentView = useCalendarStore(state => state.setCurrentView);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const { containerRef, events, dragged } = useDragScroll<HTMLDivElement>();

  const handlePrev = () => {
    if (currentView === 'month') setCurrentDate(subMonths(currentDate, 1));
    else if (currentView === 'week') setCurrentDate(subWeeks(currentDate, 1));
    else setCurrentDate(subDays(currentDate, 1));
  };

  const handleNext = () => {
    if (currentView === 'month') setCurrentDate(addMonths(currentDate, 1));
    else if (currentView === 'week') setCurrentDate(addWeeks(currentDate, 1));
    else setCurrentDate(addDays(currentDate, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
    window.dispatchEvent(new CustomEvent('calendar-today-clicked'));
  };

  return (
    <header className="flex flex-col gap-4 md:gap-6 pb-4 md:pb-6 border-b border-border/20 sticky top-0 z-above bg-bg/95 backdrop-blur-xl -mx-4 px-4 md:mx-0 md:px-0">
      {/* Top Row: Navigation and Action */}
      <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-4">
        
        {/* Navigation Group */}
        <div className="flex items-center gap-1 md:gap-3 bg-surface/40 backdrop-blur-md border border-border/30 rounded-2xl p-1 shadow-sm w-full md:w-auto justify-between md:justify-start">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous period"
            className="min-w-11 min-h-11 p-2 md:p-2.5 hover:bg-surface rounded-xl text-text-3 hover:text-text transition-all active:scale-90 flex items-center justify-center"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          
          <Popover.Root open={isPickerOpen} onOpenChange={setIsPickerOpen}>
            <Popover.Trigger asChild>
              <button 
                type="button"
                aria-label="Open date picker"
                className="text-center group outline-none focus-visible:ring-4 focus-visible:ring-primary/20 rounded-xl px-2 py-1 min-h-11 transition-all flex items-center gap-2"
              >
                <h2 className="text-lg md:text-2xl font-black tracking-tight text-text group-hover:text-primary transition-colors">
                  {currentView === 'year' ? format(currentDate, 'yyyy') : format(currentDate, 'MMMM')} {currentView !== 'year' && <span className="opacity-50">{format(currentDate, 'yyyy')}</span>}
                </h2>
                <ChevronDown className="w-4 h-4 text-text-4 opacity-40 group-hover:opacity-100 transition-all" />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content className="z-popover" sideOffset={12} align="center">
                <MiniCalendar onSelect={() => setIsPickerOpen(false)} />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Next period"
            className="min-w-11 min-h-11 p-2 md:p-2.5 hover:bg-surface rounded-xl text-text-3 hover:text-text transition-all active:scale-90 flex items-center justify-center"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Action Group */}
        <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto no-scrollbar pb-1 md:pb-0 shrink-0">
          <button
            type="button"
            onClick={onSearch}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-surface border border-border/30 rounded-xl font-bold text-xs uppercase tracking-widest hover:text-primary hover:border-primary/30 transition-all active:scale-95 text-text-2 min-h-11 whitespace-nowrap shrink-0"
            aria-label="Open search dialog"
          >
            <Search className="w-4 h-4 text-primary" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={handleToday}
            className="px-4 py-2.5 bg-surface border border-border/30 text-xs font-bold uppercase tracking-widest text-text-3 hover:text-primary hover:border-primary/30 rounded-xl transition-all active:scale-95 min-h-11 whitespace-nowrap"
          >
            Today
          </button>

          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden flex items-center justify-center gap-2 px-4 py-2.5 bg-surface border border-border/30 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-hover active:scale-95 transition-all text-text-2 min-h-11 shrink-0"
            aria-label="Toggle calendar settings"
          >
            <Settings className="w-4 h-4 text-primary" />
            <span>Filters</span>
          </button>

          <button
            type="button"
            onClick={onAddEvent}
            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-primary text-light-text rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-primary-hover transition-all shadow-md active:scale-95 group min-h-11 shrink-0"
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform duration-300" />
            <span>New Event</span>
          </button>
        </div>
      </div>

      {/* Bottom Row: View Switching */}
      <div 
        ref={containerRef}
        {...events}
        className="overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 select-none"
      >
        <ToggleGroup.Root
          type="single"
          value={currentView}
          onValueChange={(value) => {
            if (dragged) return;
            if (value) setCurrentView(value as CalendarView);
          }}
          className="flex bg-surface/30 backdrop-blur-xl border border-border/20 rounded-2xl p-1.5 w-max md:w-auto"
        >
          <ToggleGroupItem value="month" icon={LayoutGrid} label="Month" />
          <ToggleGroupItem value="week" icon={Rows} label="Week" />
          <ToggleGroupItem value="day" icon={CalendarIcon} label="Day" />
          <ToggleGroupItem value="agenda" icon={List} label="Agenda" />
          <ToggleGroupItem value="year" icon={CalendarDays} label="Year" />
        </ToggleGroup.Root>
      </div>
    </header>
  );
}

function ToggleGroupItem({ value, icon: Icon, label }: { value: string, icon: ComponentType<{ className?: string }>, label: string }) {
  return (
    <ToggleGroup.Item
      value={value}
      className={cn(
        "flex items-center gap-3 px-6 py-3 rounded-xl text-xs md:text-tiny font-bold uppercase tracking-widest-md transition-all relative group min-h-11",
        "data-[state=on]:bg-primary data-[state=on]:text-light-text data-[state=on]:shadow-lg",
        "data-[state=off]:text-text-4 data-[state=off]:hover:bg-surface/50 data-[state=off]:hover:text-text-2"
      )}
      title={label}
    >
      <Icon className="w-4 h-4" />
      <span>{label}</span>
    </ToggleGroup.Item>
  );
}
