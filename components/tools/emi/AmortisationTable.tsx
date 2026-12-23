"use client";

import React, { useState, useMemo, useRef } from "react";
import { AmortizationEntry } from "@/src/lib/emi-calculations";
import { formatCurrency } from "@/src/features/calculators/emi";
import { EmptyState } from "@/components/system/EmptyState";
import { ArrowUpDown, Calendar } from "lucide-react";

interface AmortisationTableProps {
  schedule: AmortizationEntry[];
}

export function AmortisationTable({ schedule }: AmortisationTableProps) {
  const [filterYear, setFilterYear] = useState<number | 'all'>('all');
  const [sortAsc, setSortAsc] = useState(true);
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const years = useMemo(() => {
    const y = new Set(schedule.map(e => e.year));
    return Array.from(y);
  }, [schedule]);

  const effectiveFilterYear =
    filterYear === 'all' || years.includes(filterYear) ? filterYear : 'all';

  const sortedSchedule = useMemo(() => {
    const base =
      effectiveFilterYear === 'all'
        ? schedule
        : schedule.filter(entry => entry.year === effectiveFilterYear);
    return sortAsc ? base : [...base].reverse();
  }, [schedule, effectiveFilterYear, sortAsc]);

  // Virtualization constants
  const rowHeight = 48;
  const viewportHeight = 400;
  const overscan = 5;

  const visibleRange = useMemo(() => {
    if (sortedSchedule.length === 0) return { start: 0, end: -1 };
    const start = Math.floor(scrollTop / rowHeight);
    const end = Math.min(
      sortedSchedule.length - 1,
      Math.floor((scrollTop + viewportHeight) / rowHeight)
    );
    
    return {
      start: Math.max(0, start - overscan),
      end: Math.min(sortedSchedule.length - 1, end + overscan)
    };
  }, [scrollTop, sortedSchedule.length]);

  const visibleRows =
    visibleRange.end >= visibleRange.start
      ? sortedSchedule.slice(visibleRange.start, visibleRange.end + 1)
      : [];
  const totalHeight = sortedSchedule.length * rowHeight;
  const offset = visibleRange.start * rowHeight;

  const handleScroll = React.useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-text">Amortization Schedule</h3>
        <div className="flex items-center gap-2">
          <label htmlFor="amortization-year-filter" className="text-xs font-semibold text-text-muted">
            Filter:
          </label>
          <select 
            id="amortization-year-filter"
            value={effectiveFilterYear} 
            onChange={(e) => {
              setScrollTop(0);
              if (containerRef.current) containerRef.current.scrollTop = 0;
              setFilterYear(e.target.value === 'all' ? 'all' : Number(e.target.value));
            }}
            className="min-h-11 bg-elevated border border-border rounded-xl px-3 py-2 text-xs font-semibold text-text outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <option value="all">All Years ({years.length} {years.length === 1 ? "Yr" : "Yrs"})</option>
            {years.map(y => (
              <option key={y} value={y}>Year {y}</option>
            ))}
          </select>
        </div>
      </div>

      {sortedSchedule.length === 0 ? (
        <div className="bg-surface border border-border rounded-2xl p-6">
          <EmptyState
            icon={<Calendar className="w-7 h-7" aria-hidden="true" />}
            title="No Rows for Selected Filter"
            description="Adjust your loan parameters or switch the year filter back to All Years."
          />
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto w-full max-w-full min-w-0">
            <div
              className="min-w-120"
              role="table"
              aria-label="Amortization Schedule"
              aria-rowcount={sortedSchedule.length + 1}
            >
              <div 
                className="grid grid-cols-5 gap-2 bg-elevated/80 border-b border-border px-4 py-2 text-xs font-bold uppercase tracking-wider text-text-muted whitespace-nowrap items-center"
                role="row"
                aria-rowindex={1}
              >
                <span role="columnheader" aria-sort={sortAsc ? "ascending" : "descending"}>
                  <button
                    type="button"
                    onClick={() => {
                      setSortAsc((prev) => !prev);
                      setScrollTop(0);
                      if (containerRef.current) containerRef.current.scrollTop = 0;
                    }}
                    className="inline-flex items-center gap-1 min-h-11 px-1 -ml-1 rounded-lg hover:text-text transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <span>Month</span>
                    <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
                <span role="columnheader" className="text-right">Principal</span>
                <span role="columnheader" className="text-right">Interest</span>
                <span role="columnheader" className="text-right">Extra</span>
                <span role="columnheader" className="text-right">Balance</span>
              </div>

              <div 
                ref={containerRef}
                tabIndex={0}
                aria-label="Scrollable monthly amortization rows"
                onScroll={handleScroll}
                className="amortisation-table relative overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus"
                style={{ height: Math.min(viewportHeight, Math.max(rowHeight, totalHeight)) }}
              >
                <div style={{ height: totalHeight, position: 'relative' }} role="rowgroup">
                  <div style={{ transform: `translateY(${offset}px)` }} role="presentation">
                    {visibleRows.map((entry, idx) => (
                      <div 
                        key={entry.month} 
                        className="grid grid-cols-5 gap-2 px-4 h-12 items-center text-xs font-semibold border-b border-border/40 last:border-0 hover:bg-blue/5 transition-colors whitespace-nowrap tabular-nums"
                        role="row"
                        aria-rowindex={visibleRange.start + idx + 2}
                      >
                        <span className="text-text-muted font-mono" role="rowheader">M{entry.month}</span>
                        <span className="text-text font-medium text-right" role="cell">{formatCurrency(entry.principal)}</span>
                        <span className="text-text-muted text-right" role="cell">{formatCurrency(entry.interest)}</span>
                        <span className="text-success font-medium text-right" role="cell">
                          {entry.prepayment > 0 ? formatCurrency(entry.prepayment) : '—'}
                        </span>
                        <span className="font-bold text-blue font-mono text-right" role="cell">{formatCurrency(entry.balance)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
