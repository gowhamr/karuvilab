"use client";

import React, { useMemo } from "react";
import { useNotesStore } from "../store";
import { Hash } from "lucide-react";

export function TagFilter() {
  const notes = useNotesStore(state => state.notes);
  const filterTag = useNotesStore(state => state.filter.tag);
  const setTagFilter = useNotesStore(state => state.setTagFilter);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    notes.forEach((note) => {
      if (!note.isDeleted) {
        note.tags.forEach((tag) => tags.add(tag));
      }
    });
    return Array.from(tags).sort();
  }, [notes]);

  if (allTags.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Filter notes by tag">
      <button
        type="button"
        onClick={() => setTagFilter(null)}
        aria-pressed={filterTag === null}
        className={`min-h-11 px-4 py-1.5 rounded-full text-xs font-bold transition-all border ${
          filterTag === null
            ? "bg-primary border-primary text-light-text shadow-lg"
            : "bg-surface border-border text-text-3 hover:border-primary/50 hover:text-primary"
        }`}
      >
        All Notes
      </button>
      {allTags.map((tag) => (
        <button
          type="button"
          key={tag}
          aria-pressed={filterTag === tag}
          onClick={() => setTagFilter(tag === filterTag ? null : tag)}
          className={`min-h-11 flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all border ${
            filterTag === tag
              ? "bg-primary border-primary text-light-text shadow-lg"
              : "bg-surface border-border text-text-3 hover:border-primary/50 hover:text-primary"
          }`}
        >
          <Hash size={12} className={filterTag === tag ? "text-light-text" : "text-text-4"} aria-hidden="true" />
          {tag}
        </button>
      ))}
    </div>
  );
}
