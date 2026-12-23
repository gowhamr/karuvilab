"use client";

import { useCalendarStore } from "../store";
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay,
  addMonths,
  subMonths
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useState } from "react";

export function MiniCalendar({ onSelect }: { onAddEvent?: () => void, onSelect?: (date: Date) => void }) {
  const currentDate = useCalendarStore(state => state.currentDate);
  const setCurrentDate = useCalendarStore(state => state.setCurrentDate);
  const [viewDate, setViewDate] = useState(currentDate);

  const start = startOfWeek(startOfMonth(viewDate));
  const end = endOfWeek(endOfMonth(viewDate));
  const days = eachDayOfInterval({ start, end });

  return (
    <div className="w-64 p-4 bg-surface border border-border rounded-3xl shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-tiny font-bold uppercase tracking-widest-sm text-text">
          {format(viewDate, 'MMMM yyyy')}
        </h4>
        <div className="flex gap-1">
          <button 
            type="button"
            aria-label="Previous month"
            onClick={() => setViewDate(subMonths(viewDate, 1))} 
            className="min-w-11 min-h-11 flex items-center justify-center hover:bg-bg rounded-lg"
          >
            <ChevronLeft className="w-4 h-4 text-text-4" />
          </button>
          <button 
            type="button"
            aria-label="Next month"
            onClick={() => setViewDate(addMonths(viewDate, 1))} 
            className="min-w-11 min-h-11 flex items-center justify-center hover:bg-bg rounded-lg"
          >
            <ChevronRight className="w-4 h-4 text-text-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <div key={i} className="text-tiny font-black text-text-4 text-center py-1">{d}</div>
        ))}
        {days.map((day) => {
          const isCurrentMonth = isSameMonth(day, viewDate);
          const isSelected = isSameDay(day, currentDate);
          const isToday = isSameDay(day, new Date());

          return (
            <button
              type="button"
              key={day.toISOString()}
              aria-label={format(day, 'MMMM d, yyyy')}
              onClick={() => {
                setCurrentDate(day);
                if (onSelect) onSelect(day);
              }}
              className={cn(
                "h-8 w-8 rounded-lg text-xs font-bold flex items-center justify-center transition-all",
                !isCurrentMonth && "opacity-20",
                isSelected && "bg-primary text-light-text shadow-md",
                isToday && !isSelected && "text-primary bg-primary/10",
                !isSelected && !isToday && "hover:bg-bg text-text-2"
              )}
            >
              {format(day, 'd')}
            </button>
          );
        })}
      </div>
    </div>
  );
}
