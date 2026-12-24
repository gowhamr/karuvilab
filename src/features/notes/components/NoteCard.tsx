"use client";

import React, { useState } from "react";
import { Note } from "../types";
import { useNotesStore } from "../store";
import { formatNoteDate } from "../utils";
import { buildNoteDownload, downloadNoteArtifact, isNoteLocked } from "../export";
import { useToast } from "@/components/ui/Toast";
import { m } from "framer-motion";
import { Pin, Archive, Trash2, RotateCcw, Hash, CheckSquare, Lock, Unlock, Download } from "lucide-react";
import { cn } from "@/src/lib/utils";

interface NoteCardProps {
  note: Note;
  onClick: () => void;
}

export function NoteCard({ note, onClick }: NoteCardProps) {
  const togglePin = useNotesStore(state => state.togglePin);
  const toggleArchive = useNotesStore(state => state.toggleArchive);
  const toggleDelete = useNotesStore(state => state.toggleDelete);
  const removeNote = useNotesStore(state => state.removeNote);
  const viewMode = useNotesStore(state => state.viewMode);
  const notePasswords = useNotesStore(state => state.notePasswords);
  const folders = useNotesStore(state => state.folders);
  const { toast } = useToast();
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);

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
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      className={cn(
        "group relative min-w-0 max-w-full bg-surface/60 backdrop-blur-xl border border-border rounded-2xl p-4 sm:p-5 hover:border-primary/40 hover:shadow-lg transition-all flex",
        viewMode === "list"
          ? "flex-col sm:flex-row sm:items-center gap-3 sm:gap-6"
          : "flex-col h-full"
      )}
    >
      {/* Pin Badge */}
      {note.pinned && !note.isDeleted && (
        <div className="absolute -top-2 -right-2 bg-primary text-light-text p-1.5 rounded-full shadow-lg z-content pointer-events-none">
          <Pin size={12} fill="currentColor" aria-hidden="true" />
        </div>
      )}

      <button
        type="button"
        onClick={onClick}
        aria-label={`Open note ${note.title || "Untitled Note"}${note.isEncrypted ? (isUnlocked ? " (encrypted, unlocked)" : " (encrypted, locked)") : ""}`}
        className={cn(
          "flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl",
          viewMode === "list"
            ? "flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6"
            : "flex flex-col h-full"
        )}
      >
        <div className="flex-1 min-w-0 w-full">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <span className="text-base sm:text-lg font-black text-text leading-tight group-hover:text-primary transition-colors flex items-center gap-1.5 min-w-0">
              {note.isEncrypted && (
                isUnlocked ? (
                  <>
                    <Unlock size={14} className="text-success shrink-0" aria-hidden="true" />
                    <span className="sr-only">Unlocked</span>
                  </>
                ) : (
                  <>
                    <Lock size={14} className="text-error shrink-0" aria-hidden="true" />
                    <span className="sr-only">Locked</span>
                  </>
                )
              )}
              <span className="truncate">{note.title || "Untitled Note"}</span>
            </span>
            {note.isChecklist && (
              <CheckSquare size={16} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
            )}
          </div>

          <p className={cn(
            "text-sm text-text-3 leading-relaxed opacity-85 break-words",
            viewMode === "list" ? "line-clamp-2" : "line-clamp-3 mb-4"
          )}>
            {note.isChecklist
              ? (note.checklistItems.length > 0
                  ? note.checklistItems.map(item => `${item.checked ? '✓' : '○'} ${item.text}`).join(' ')
                  : "Empty checklist...")
              : note.content || "No content..."}
          </p>
        </div>

        <div className={cn(
          "flex flex-wrap items-center justify-between gap-2",
          viewMode === "list" ? "shrink-0 sm:gap-4" : "w-full mt-auto pt-3 border-t border-border/50"
        )}>
          <div className="flex flex-wrap gap-1.5 min-w-0">
            {note.tags.slice(0, 2).map((tag) => (
              <span key={tag} className="flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary text-xs font-bold rounded-md uppercase tracking-wider max-w-full">
                <Hash size={10} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{tag}</span>
              </span>
            ))}
            {note.tags.length > 2 && (
              <span className="text-xs text-text-4 font-bold self-center">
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
      <div className={cn(
        "flex items-center gap-1 shrink-0",
        viewMode === "list"
          ? "justify-end border-t border-border/30 pt-2 sm:border-t-0 sm:pt-0"
          : "mt-3 pt-2 border-t border-border/30 justify-end md:mt-0 md:pt-0 md:border-t-0 md:absolute md:top-3 md:right-3 md:bg-surface/95 md:backdrop-blur-md md:rounded-xl md:p-0.5 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity"
      )}>
        {note.isDeleted ? (
          confirmPermanentDelete ? (
            <div className="flex items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => setConfirmPermanentDelete(false)}
                className="min-h-11 px-3 py-1 rounded-xl bg-elevated text-text-2 hover:text-text text-tiny font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await removeNote(note.id);
                  toast("Note permanently deleted", "info");
                }}
                className="min-h-11 px-3 py-1 rounded-xl bg-error text-light-text text-tiny font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
              >
                Delete
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={async () => {
                  await toggleDelete(note.id);
                  toast("Note restored from Trash", "success");
                }}
                className="min-w-11 min-h-11 flex items-center justify-center text-success hover:bg-success/10 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Restore note"
                aria-label="Restore note from trash"
              >
                <RotateCcw size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmPermanentDelete(true)}
                className="min-w-11 min-h-11 flex items-center justify-center text-error hover:bg-error/10 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                title="Delete permanently"
                aria-label="Delete note permanently"
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </>
          )
        ) : (
          <>
            <button
              type="button"
              onClick={handleQuickDownload}
              className="min-w-11 min-h-11 flex items-center justify-center text-text-4 hover:bg-hover hover:text-primary rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              title={isLocked ? "Download Encrypted Backup (.json)" : "Download Markdown (.md)"}
              aria-label={isLocked ? "Download encrypted note backup" : "Download note as Markdown"}
            >
              <Download size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => togglePin(note.id)}
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                note.pinned ? 'text-primary bg-primary/10' : 'text-text-4 hover:bg-hover hover:text-primary'
              )}
              title={note.pinned ? "Unpin" : "Pin"}
              aria-label={note.pinned ? "Unpin note" : "Pin note"}
              aria-pressed={note.pinned}
            >
              <Pin size={16} fill={note.pinned ? "currentColor" : "none"} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => toggleArchive(note.id)}
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                note.isArchived ? 'text-primary bg-primary/10' : 'text-text-4 hover:bg-hover hover:text-primary'
              )}
              title={note.isArchived ? "Unarchive" : "Archive"}
              aria-label={note.isArchived ? "Unarchive note" : "Archive note"}
            >
              <Archive size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => toggleDelete(note.id)}
              className="min-w-11 min-h-11 flex items-center justify-center text-text-4 hover:bg-error/10 hover:text-error rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
              title="Move to Trash"
              aria-label="Move note to trash"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </m.article>
  );
}
