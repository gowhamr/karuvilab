"use client";

import React from "react";
import { Search, X, List, Grid, Unlock, Download } from "lucide-react";
import { useNotesStore } from "../store";
import { NoteSortOption } from "../types";

interface SearchBarProps {
  onImportClick?: () => void;
  onExportClick?: () => void;
}

export function SearchBar({ onImportClick, onExportClick }: SearchBarProps) {
  const filterSearch = useNotesStore(state => state.filter.search);
  const filterSort = useNotesStore(state => state.filter.sort);
  const filterOrder = useNotesStore(state => state.filter.order);
  const setSearch = useNotesStore(state => state.setSearch);
  const setSort = useNotesStore(state => state.setSort);
  const viewMode = useNotesStore(state => state.viewMode);
  const setViewMode = useNotesStore(state => state.setViewMode);

  return (
    <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center w-full min-w-0">
      <div className="relative w-full min-w-0 flex-1 group">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-text-4 group-focus-within:text-primary transition-colors pointer-events-none">
          <Search size={18} aria-hidden="true" />
        </div>
        <label htmlFor="notes-search-input" className="sr-only">Search notes, tags, or content</label>
        <input
          id="notes-search-input"
          type="text"
          value={filterSearch}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes, tags, or content..."
          className="w-full min-w-0 min-h-11 bg-surface border border-border rounded-2xl py-2.5 pl-12 pr-12 text-sm focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 transition-all"
        />
        {filterSearch && (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label="Clear search query"
            className="min-w-11 min-h-11 flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-text-4 hover:text-text rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 min-w-0 justify-between sm:justify-end">
        <div className="flex items-center gap-2 min-w-0">
          <label htmlFor="notes-sort-select" className="sr-only">Sort notes</label>
          <select
            id="notes-sort-select"
            value={`${filterSort}:${filterOrder}`}
            onChange={(e) => {
              const [nextSort, nextOrder] = e.target.value.split(':') as [NoteSortOption, 'asc' | 'desc'];
              setSort(nextSort, nextOrder);
            }}
            className="min-h-11 bg-surface border border-border rounded-2xl px-3 py-2 text-tiny font-bold text-text-2 focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
          >
            <option value="updatedAt:desc">Recently Updated</option>
            <option value="createdAt:desc">Newest Created</option>
            <option value="title:asc">Title (A–Z)</option>
            <option value="title:desc">Title (Z–A)</option>
          </select>
        </div>

        {onImportClick && (
          <button
            type="button"
            onClick={onImportClick}
            className="min-h-11 flex items-center gap-2 px-3.5 py-2 bg-surface border border-border hover:border-primary/40 text-text-3 hover:text-primary rounded-2xl text-tiny font-bold uppercase tracking-widest-sm transition-all active:scale-95 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title="Decrypt or Import Notes"
            aria-label="Import or decrypt notes"
          >
            <Unlock size={14} className="text-primary shrink-0" aria-hidden="true" />
            <span>Import</span>
          </button>
        )}

        {onExportClick && (
          <button
            type="button"
            onClick={onExportClick}
            className="min-h-11 flex items-center gap-2 px-3.5 py-2 bg-surface border border-border hover:border-primary/40 text-text-3 hover:text-primary rounded-2xl text-tiny font-bold uppercase tracking-widest-sm transition-all active:scale-95 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title="Export or backup notes"
            aria-label="Export notes"
          >
            <Download size={14} className="text-primary shrink-0" aria-hidden="true" />
            <span>Export</span>
          </button>
        )}

        <div className="flex items-center gap-1 bg-surface border border-border rounded-2xl p-1">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
            className={`min-h-11 min-w-11 flex items-center justify-center p-2 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              viewMode === "grid"
                ? "bg-primary text-light-text shadow-lg"
                : "text-text-4 hover:bg-bg hover:text-text"
            }`}
            title="Grid View"
          >
            <Grid size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-label="List view"
            aria-pressed={viewMode === "list"}
            className={`min-h-11 min-w-11 flex items-center justify-center p-2 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              viewMode === "list"
                ? "bg-primary text-light-text shadow-lg"
                : "text-text-4 hover:bg-bg hover:text-text"
            }`}
            title="List View"
          >
            <List size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
