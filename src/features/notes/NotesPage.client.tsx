"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNotesStore } from "./store";
import { SearchBar } from "./components/SearchBar";
import { TagFilter } from "./components/TagFilter";
import { NoteEditor } from "./components/NoteEditor";
import { NoteCard } from "./components/NoteCard";
import { ImportNoteModal } from "./components/ImportNoteModal";
import { NotesExportModal } from "./components/NotesExportModal";
import { FolderSidebar } from "./components/FolderSidebar";
import { m, AnimatePresence } from "framer-motion";
import { Plus, Archive, Trash2, Inbox, LucideIcon } from "lucide-react";
import { generateId } from "./utils";
import { Note } from "./types";
import { cn } from "@/src/lib/utils";
import { useShallow } from "zustand/react/shallow";

export type StatusTab = "active" | "archived" | "trash";

const STATUS_TABS: { id: StatusTab; label: string; icon: LucideIcon }[] = [
  { id: "active", label: "Notes", icon: Inbox },
  { id: "archived", label: "Archive", icon: Archive },
  { id: "trash", label: "Trash", icon: Trash2 },
];

export default function NotesPage() {
  const fetchNotes = useNotesStore(state => state.fetchNotes);
  const fetchFolders = useNotesStore(state => state.fetchFolders);
  const addNote = useNotesStore(state => state.addNote);
  const setSelectedNoteId = useNotesStore(state => state.setSelectedNoteId);
  const selectedNoteId = useNotesStore(state => state.selectedNoteId);
  const emptyTrash = useNotesStore(state => state.emptyTrash);
  const notes = useNotesStore(state => state.notes);
  const folderId = useNotesStore(state => state.filter.folderId);

  const [activeTab, setActiveTab] = useState<StatusTab>("active");
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [confirmingEmptyTrash, setConfirmingEmptyTrash] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    fetchNotes();
    fetchFolders();
  }, [fetchNotes, fetchFolders]);

  const handleCreateNote = async () => {
    const id = generateId();
    const newNote: Omit<Note, "createdAt" | "updatedAt"> = {
      id,
      title: "",
      content: "",
      tags: [],
      pinned: false,
      isArchived: false,
      isDeleted: false,
      isChecklist: false,
      checklistItems: [],
      folderId,
    };
    await addNote(newNote);
    if (activeTab !== "active") setActiveTab("active");
    setSelectedNoteId(id);
  };

  // Match tab counts to the active folder filter so counts always reflect the list
  const counts = useMemo(() => {
    const inFolder = folderId ? notes.filter(n => n.folderId === folderId) : notes;
    return {
      active: inFolder.filter(n => !n.isArchived && !n.isDeleted).length,
      archived: inFolder.filter(n => n.isArchived && !n.isDeleted).length,
      trash: inFolder.filter(n => n.isDeleted).length,
    };
  }, [notes, folderId]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % STATUS_TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + STATUS_TABS.length) % STATUS_TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = STATUS_TABS.length - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    const nextTab = STATUS_TABS[nextIdx];
    if (nextTab) {
      setActiveTab(nextTab.id);
      setConfirmingEmptyTrash(false);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const anyModalOpen = Boolean(selectedNoteId) || isImportModalOpen || isExportModalOpen;

  return (
    <div className="flex flex-col md:flex-row min-h-[540px] min-w-0 max-w-full bg-bg border border-border rounded-2xl overflow-hidden">
      <FolderSidebar activeTab={activeTab} />

      <div className="flex-1 min-w-0 max-w-full px-3.5 sm:px-6 md:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6 pb-24">
        {/* Status Tabs */}
        <div className="flex justify-start min-w-0 max-w-full">
          <div
            role="tablist"
            aria-label="Note status"
            className="relative z-base flex items-center gap-1 bg-surface border border-border rounded-2xl p-1 shadow-sm w-full md:w-auto overflow-x-auto no-scrollbar"
          >
            {STATUS_TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  ref={(el) => { tabRefs.current[idx] = el; }}
                  type="button"
                  role="tab"
                  id={`notes-tab-${tab.id}`}
                  aria-controls={`notes-tabpanel-${tab.id}`}
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setConfirmingEmptyTrash(false);
                  }}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={cn(
                    "relative min-h-11 flex-1 md:flex-none flex items-center justify-center gap-1.5 md:gap-2 px-3 md:px-5 py-2 rounded-xl text-xs md:text-tiny font-bold uppercase tracking-widest-sm transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-nowrap",
                    isSelected ? "text-light-text shadow-md" : "text-text-3 hover:text-text hover:bg-bg"
                  )}
                >
                  {isSelected && (
                    <m.div
                      layoutId="activeNotesStatusTab"
                      className="absolute inset-0 bg-primary rounded-xl z-behind"
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                  <Icon size={14} className={cn("relative z-content shrink-0", isSelected ? "text-light-text" : "text-text-3")} aria-hidden="true" />
                  <span className="relative z-content">{tab.label}</span>
                  {counts[tab.id] > 0 && (
                    <span className={cn(
                      "relative z-content px-1.5 py-0.5 rounded-md text-tiny ml-0.5",
                      isSelected ? "bg-light-text/20 text-light-text" : "bg-primary/10 text-primary"
                    )}>
                      {counts[tab.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <SearchBar
          onImportClick={() => setIsImportModalOpen(true)}
          onExportClick={() => setIsExportModalOpen(true)}
        />

        <TagFilter status={activeTab} />

        {/* Persistent inline confirmation for destructive Empty Trash (never auto-dismisses) */}
        {activeTab === "trash" && counts.trash > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 p-3 rounded-2xl bg-error/5 border border-error/20">
            {confirmingEmptyTrash ? (
              <>
                <span className="text-xs font-bold text-error mr-1">
                  Permanently delete {counts.trash} {counts.trash === 1 ? "note" : "notes"}?
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmingEmptyTrash(false)}
                  className="min-h-11 px-4 py-2 rounded-full border border-border bg-surface text-text-2 hover:text-text text-tiny font-bold uppercase tracking-widest-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await emptyTrash();
                    setConfirmingEmptyTrash(false);
                  }}
                  className="min-h-11 px-4 py-2 rounded-full bg-error text-light-text hover:opacity-90 text-tiny font-bold uppercase tracking-widest-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                >
                  Confirm Delete
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingEmptyTrash(true)}
                className="min-h-11 flex items-center gap-2 px-6 py-2 border border-error/30 text-error bg-surface hover:bg-error/10 rounded-full text-tiny font-bold uppercase tracking-widest-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
              >
                <Trash2 size={14} aria-hidden="true" />
                Empty Trash
              </button>
            )}
          </div>
        )}

        <div
          role="tabpanel"
          id={`notes-tabpanel-${activeTab}`}
          aria-labelledby={`notes-tab-${activeTab}`}
          className="min-w-0 max-w-full"
        >
          <NoteListWrapper status={activeTab} />
        </div>

        <NoteEditor />

        <ImportNoteModal open={isImportModalOpen} onOpenChange={setIsImportModalOpen} />
        <NotesExportModal open={isExportModalOpen} onOpenChange={setIsExportModalOpen} />

        {/* Floating Action Button — hidden when any dialog is open; stays below modals */}
        {!anyModalOpen && (
          <m.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleCreateNote}
            className="fixed bottom-24 md:bottom-8 right-5 md:right-8 w-14 h-14 sm:w-16 sm:h-16 bg-primary text-light-text rounded-full flex items-center justify-center shadow-2xl z-nav group hover:bg-primary-hover transition-colors outline-none focus-visible:ring-4 focus-visible:ring-primary/40"
            title="Create New Note"
            aria-label="Create new note"
          >
            <Plus size={28} className="group-hover:rotate-90 transition-transform duration-300" aria-hidden="true" />
          </m.button>
        )}
      </div>
    </div>
  );
}

function NoteListWrapper({ status }: { status: StatusTab }) {
  const notes = useNotesStore(state => state.notes);
  const filter = useNotesStore(useShallow(state => state.filter));
  const viewMode = useNotesStore(state => state.viewMode);
  const setSelectedNoteId = useNotesStore(state => state.setSelectedNoteId);

  const finalNotes = useMemo(() => {
    const byStatus = notes.filter(n => {
      if (status === "active") return !n.isArchived && !n.isDeleted;
      if (status === "archived") return n.isArchived && !n.isDeleted;
      return n.isDeleted;
    });

    const query = filter.search.trim().toLowerCase();

    return byStatus
      .filter(note => {
        if (filter.folderId && note.folderId !== filter.folderId) return false;
        if (filter.tag && !note.tags.includes(filter.tag)) return false;
        if (query) {
          return (
            note.title.toLowerCase().includes(query) ||
            note.content.toLowerCase().includes(query) ||
            note.checklistItems.some(item => item.text.toLowerCase().includes(query)) ||
            note.tags.some(tag => tag.toLowerCase().includes(query))
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        let cmp = 0;
        if (filter.sort === "title") {
          cmp = (a.title || "").localeCompare(b.title || "");
        } else if (filter.sort === "createdAt") {
          cmp = a.createdAt - b.createdAt;
        } else {
          cmp = a.updatedAt - b.updatedAt;
        }
        return filter.order === "asc" ? cmp : -cmp;
      });
  }, [notes, status, filter]);

  if (finalNotes.length === 0) {
    const hasActiveFilter = Boolean(filter.search.trim() || filter.tag || filter.folderId);
    return (
      <div className="flex flex-col items-center justify-center py-16 text-text-3 opacity-80 space-y-3 text-center">
        <Inbox size={56} strokeWidth={1.2} aria-hidden="true" />
        <p className="text-sm font-medium uppercase tracking-widest">
          {hasActiveFilter
            ? `No matching notes in ${status === "active" ? "Notes" : status === "archived" ? "Archive" : "Trash"}`
            : status === "active"
            ? "No notes yet — click + to create one"
            : `Your ${status} is empty`}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "min-w-0 max-w-full",
        viewMode === "grid"
          ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5"
          : "flex flex-col gap-3 sm:gap-4"
      )}
    >
      <AnimatePresence>
        {finalNotes.map((note) => (
          <NoteCard key={note.id} note={note} onClick={() => setSelectedNoteId(note.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}
