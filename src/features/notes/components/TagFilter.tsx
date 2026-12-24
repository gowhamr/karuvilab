"use client";

import React, { useMemo } from "react";
import { useNotesStore } from "../store";
import { Hash } from "lucide-react";
import type { StatusTab } from "../NotesPage.client";

interface TagFilterProps {
  status: StatusTab;
}

export function TagFilter({ status }: TagFilterProps) {
  const notes = useNotesStore(state => state.notes);
  const filterTag = useNotesStore(state => state.filter.tag);
  const filterFolderId = useNotesStore(state => state.filter.folderId);
  const setTagFilter = useNotesStore(state => state.setTagFilter);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    notes.forEach((note) => {
      if (status === "active" && (note.isArchived || note.isDeleted)) return;
      if (status === "archived" && (!note.isArchived || note.isDeleted)) return;
      if (status === "trash" && !note.isDeleted) return;
      if (filterFolderId && note.folderId !== filterFolderId) return;
      note.tags.forEach((tag) => tags.add(tag));
    });
    return Array.from(tags).sort();
  }, [notes, status, filterFolderId]);

  if (allTags.length === 0 && !filterTag) return null;

  return (
    <div className="flex flex-wrap gap-2 min-w-0 max-w-full" role="group" aria-label="Filter notes by tag">
      <button
        type="button"
        onClick={() => setTagFilter(null)}
        aria-pressed={filterTag === null}
        className={`min-h-11 px-4 py-1.5 rounded-full text-xs font-bold transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          filterTag === null
            ? "bg-primary border-primary text-light-text shadow-lg"
            : "bg-surface border-border text-text-3 hover:border-primary/50 hover:text-primary"
        }`}
      >
        All Tags
      </button>
      {allTags.map((tag) => (
        <button
          type="button"
          key={tag}
          aria-pressed={filterTag === tag}
          onClick={() => setTagFilter(tag === filterTag ? null : tag)}
          className={`min-h-11 flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-w-full ${
            filterTag === tag
              ? "bg-primary border-primary text-light-text shadow-lg"
              : "bg-surface border-border text-text-3 hover:border-primary/50 hover:text-primary"
          }`}
        >
          <Hash size={12} className={filterTag === tag ? "text-light-text shrink-0" : "text-text-4 shrink-0"} aria-hidden="true" />
          <span className="truncate">{tag}</span>
        </button>
      ))}
    </div>
  );
}
