"use client";

import React from "react";
import { Note } from "../types";
import { useNotesStore } from "../store";
import { formatNoteDate } from "../utils";
import { buildNoteDownload, downloadNoteArtifact, isNoteLocked } from "../export";
import { useToast } from "@/components/ui/Toast";
import { m } from "framer-motion";
import { Pin, Archive, Trash2, Hash, CheckSquare, Lock, Unlock, Download } from "lucide-react";

interface NoteCardProps {
  note: Note;
  onClick: () => void;
}

export function NoteCard({ note, onClick }: NoteCardProps) {
  const togglePin = useNotesStore(state => state.togglePin);
  const toggleArchive = useNotesStore(state => state.toggleArchive);
  const toggleDelete = useNotesStore(state => state.toggleDelete);
  const viewMode = useNotesStore(state => state.viewMode);
  const notePasswords = useNotesStore(state => state.notePasswords);
  const folders = useNotesStore(state => state.folders);
  const { toast } = useToast();

  const isUnlocked = note.isEncrypted && !!notePasswords[note.id];
  const isLocked = isNoteLocked(note, notePasswords);

  const handleQuickDownload = async () => {
    try {
      const folderName = note.folderId ? folders.find(f => f.id === note.folderId)?.name ?? null : null;
      const format = isLocked ? "json" : "md";
      const artifact = await buildNoteDownload(note, format, { folderName, notePasswords });
      downloadNoteArtifact(artifact.content, artifact.filename, artifact.mimeType);
      toast(`Downloaded ${artifact.filename}`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to download note.", "error");
    }
  };

  return (
    <m.article
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      whileHover={{ y: -4 }}
      className={`group relative bg-surface/50 backdrop-blur-xl border border-border rounded-2xl p-5 hover:border-primary/40 hover:shadow-xl transition-all flex flex-col ${
        viewMode === "list" ? "flex-row items-center gap-6" : "h-full"
      }`}
    >
      {/* Pin Badge */}
      {note.pinned && (
        <div className="absolute -top-2 -right-2 bg-primary text-light-text p-1.5 rounded-full shadow-lg z-content pointer-events-none">
          <Pin size={12} fill="currentColor" aria-hidden="true" />
        </div>
      )}

      <button
        type="button"
        onClick={onClick}
        aria-label={`Open note ${note.title || "Untitled Note"}`}
        className={`flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl ${
          viewMode === "list" ? "flex items-center gap-6" : "flex flex-col h-full"
        }`}
      >
        <div className="flex-1 min-w-0 w-full">
          <div className="flex items-start justify-between gap-3 mb-2">
            <h3 className="text-lg font-black text-text truncate leading-tight group-hover:text-primary transition-colors flex items-center gap-1.5">
              {note.isEncrypted && (
                isUnlocked 
                  ? <Unlock size={14} className="text-success shrink-0" aria-hidden="true" />
                  : <Lock size={14} className="text-error shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{note.title || "Untitled Note"}</span>
            </h3>
            {note.isChecklist && (
              <CheckSquare size={16} className="text-primary shrink-0 mt-1" aria-hidden="true" />
            )}
          </div>

          <p className="text-sm text-text-3 line-clamp-3 mb-4 leading-relaxed opacity-80">
            {note.isChecklist 
              ? note.checklistItems.map(item => `${item.checked ? '✓' : '○'} ${item.text}`).join(' ')
              : note.content || "No content..."}
          </p>
        </div>

        <div className={`w-full flex items-center justify-between ${viewMode === "list" ? "shrink-0 gap-8 w-auto" : "mt-auto pt-4 border-t border-border/50"}`}>
          <div className="flex flex-wrap gap-1.5">
            {note.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary text-xs font-bold rounded-md uppercase tracking-wider">
                <Hash size={10} aria-hidden="true" />
                {tag}
              </span>
            ))}
            {note.tags.length > 2 && (
              <span className="text-xs text-text-4 font-bold mt-1">
                +{note.tags.length - 2}
              </span>
            )}
          </div>
          <span className="text-xs font-bold text-text-4 uppercase tracking-widest whitespace-nowrap">
            {formatNoteDate(note.updatedAt)}
          </span>
        </div>
      </button>

      {/* Card Actions */}
      <div className={`flex items-center gap-1 shrink-0 ${viewMode === "list" ? "" : "mt-3 pt-2 border-t border-border/30 justify-end md:mt-0 md:pt-0 md:border-t-0 md:absolute md:top-3 md:right-3 md:bg-surface/90 md:backdrop-blur-md md:rounded-xl md:p-0.5 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity"}`}>
        <button
          type="button"
          onClick={handleQuickDownload}
          className="min-w-11 min-h-11 flex items-center justify-center text-text-4 hover:bg-hover hover:text-primary rounded-xl transition-all"
          title={isLocked ? "Download Encrypted Backup (.json)" : "Download Markdown (.md)"}
          aria-label={isLocked ? "Download encrypted note backup" : "Download note as Markdown"}
        >
          <Download size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => togglePin(note.id)}
          className={`min-w-11 min-h-11 flex items-center justify-center rounded-xl transition-all ${note.pinned ? 'text-primary bg-primary/10' : 'text-text-4 hover:bg-hover hover:text-primary'}`}
          title={note.pinned ? "Unpin" : "Pin"}
          aria-label={note.pinned ? "Unpin note" : "Pin note"}
          aria-pressed={note.pinned}
        >
          <Pin size={16} fill={note.pinned ? "currentColor" : "none"} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => toggleArchive(note.id)}
          className="min-w-11 min-h-11 flex items-center justify-center text-text-4 hover:bg-hover hover:text-primary rounded-xl transition-all"
          title="Archive"
          aria-label={note.isArchived ? "Unarchive note" : "Archive note"}
        >
          <Archive size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => toggleDelete(note.id)}
          className="min-w-11 min-h-11 flex items-center justify-center text-text-4 hover:bg-error/10 hover:text-error rounded-xl transition-all"
          title="Move to Trash"
          aria-label={note.isDeleted ? "Restore note from trash" : "Move note to trash"}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    </m.article>
  );
}
