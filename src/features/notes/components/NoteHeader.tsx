'use client';

import React from 'react';
import * as Popover from "@radix-ui/react-popover";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X, Pin, Archive, Trash2, RotateCcw, CheckSquare,
  Type, Eye, Edit3, ChevronLeft, MoreVertical,
  Lock, Unlock, Key, Copy, Folder as FolderIcon
} from "lucide-react";
import { cn } from "@/src/lib/utils";
import { Note } from "../types";
import { useNotesStore } from "../store";
import { NoteExportShareMenu } from "./NoteExportShareMenu";

interface NoteHeaderProps {
  localNote: Note;
  isPreview: boolean;
  setIsPreview: (val: boolean) => void;
  onClose: () => void;
  onUpdate: (updates: Partial<Note>) => void;
  onTogglePin: (id: string) => void;
  onToggleArchive: (id: string) => void;
  onToggleDelete: (id: string) => void;
  onLock: (id: string) => void;
  onEncrypt: () => void;
  onDecrypt: () => void;
  onCopyCiphertext: () => void;
}

export function NoteHeader({
  localNote,
  isPreview,
  setIsPreview,
  onClose,
  onUpdate,
  onTogglePin,
  onToggleArchive,
  onToggleDelete,
  onLock,
  onEncrypt,
  onDecrypt,
  onCopyCiphertext
}: NoteHeaderProps) {
  const folders = useNotesStore(state => state.folders);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 md:px-6 py-3 border-b border-border/50 bg-bg/30 min-w-0">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <button
          type="button"
          onClick={onClose}
          className="min-w-11 min-h-11 flex items-center justify-center p-2 hover:bg-surface rounded-xl text-text-3 hover:text-text transition-all md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Back to notes"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>

        <div className="flex items-center gap-1 bg-surface border border-border rounded-xl p-1">
          <button
            type="button"
            onClick={() => onUpdate({ isChecklist: false })}
            aria-pressed={!localNote.isChecklist}
            className={cn(
              "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              !localNote.isChecklist ? "bg-primary text-light-text shadow-md" : "text-text-3 hover:bg-bg hover:text-text"
            )}
            title="Note Mode"
            aria-label="Switch to note mode"
          >
            <Type size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ isChecklist: true })}
            aria-pressed={localNote.isChecklist}
            className={cn(
              "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              localNote.isChecklist ? "bg-primary text-light-text shadow-md" : "text-text-3 hover:bg-bg hover:text-text"
            )}
            title="Checklist Mode"
            aria-label="Switch to checklist mode"
          >
            <CheckSquare size={16} aria-hidden="true" />
          </button>
        </div>

        {!localNote.isChecklist && (
          <div className="flex items-center gap-1 bg-surface border border-border rounded-xl p-1">
            <button
              type="button"
              onClick={() => setIsPreview(false)}
              aria-pressed={!isPreview}
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                !isPreview ? "bg-primary/10 text-primary" : "text-text-3 hover:bg-bg hover:text-text"
              )}
              title="Edit Markdown"
              aria-label="Edit mode"
            >
              <Edit3 size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsPreview(true)}
              aria-pressed={isPreview}
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                isPreview ? "bg-primary/10 text-primary" : "text-text-3 hover:bg-bg hover:text-text"
              )}
              title="Preview Rendered"
              aria-label="Preview mode"
            >
              <Eye size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 ml-auto">
        <NoteExportShareMenu note={localNote} />

        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className={cn(
                "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-xl transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary",
                localNote.folderId ? "text-primary bg-primary/10" : "text-text-3 hover:bg-surface hover:text-text"
              )}
              aria-label="Move to Folder"
              title="Move to Folder"
            >
              <FolderIcon size={20} className={localNote.folderId ? "fill-current opacity-20" : ""} aria-hidden="true" />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={8} className="z-popover w-56 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-2xl shadow-xl overflow-hidden p-1 max-h-64 overflow-y-auto">
              <button
                type="button"
                aria-pressed={!localNote.folderId}
                onClick={() => onUpdate({ folderId: null })}
                className={cn(
                  "w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  !localNote.folderId ? "bg-primary/10 text-primary" : "text-text-3 hover:text-text hover:bg-bg"
                )}
              >
                No Folder
              </button>
              {folders.length > 0 && <div className="h-px bg-border/50 my-1 mx-2" />}
              {folders.map(f => (
                <button
                  type="button"
                  key={f.id}
                  aria-pressed={localNote.folderId === f.id}
                  onClick={() => onUpdate({ folderId: f.id })}
                  className={cn(
                    "w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold rounded-xl transition-all truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    localNote.folderId === f.id ? "bg-primary/10 text-primary" : "text-text-3 hover:text-text hover:bg-bg"
                  )}
                >
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <Popover.Root>
          <Popover.Trigger asChild>
            <button
              type="button"
              className="min-w-11 min-h-11 flex items-center justify-center p-2 text-text-3 hover:bg-surface hover:text-text rounded-xl transition-all outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="More options"
            >
              <MoreVertical size={20} aria-hidden="true" />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="end" sideOffset={8} className="z-popover w-56 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-2xl shadow-xl overflow-hidden p-1">
              {!localNote.isDeleted && (
                <>
                  <button
                    type="button"
                    onClick={() => onTogglePin(localNote.id)}
                    className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-3 hover:text-text hover:bg-bg rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Pin size={16} fill={localNote.pinned ? "currentColor" : "none"} className={localNote.pinned ? "text-primary" : ""} aria-hidden="true" />
                    {localNote.pinned ? "Unpin Note" : "Pin Note"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleArchive(localNote.id)}
                    className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-3 hover:text-text hover:bg-bg rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Archive size={16} className={localNote.isArchived ? "text-primary" : ""} aria-hidden="true" />
                    {localNote.isArchived ? "Unarchive Note" : "Archive Note"}
                  </button>
                  <div className="h-px bg-border/50 my-1" />
                </>
              )}

              {localNote.isEncrypted ? (
                <>
                  <button
                    type="button"
                    onClick={() => onLock(localNote.id)}
                    className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-3 hover:text-text hover:bg-bg rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Lock size={16} className="text-error" aria-hidden="true" />
                    Lock Note
                  </button>
                  <button
                    type="button"
                    onClick={onDecrypt}
                    className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-3 hover:text-text hover:bg-bg rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Unlock size={16} className="text-success" aria-hidden="true" />
                    Remove Encryption
                  </button>
                  {localNote.encryptedData && (
                    <button
                      type="button"
                      onClick={onCopyCiphertext}
                      className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-3 hover:text-text hover:bg-bg rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Copy size={16} className="text-primary" aria-hidden="true" />
                      Copy Ciphertext
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onEncrypt}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-3 hover:text-text hover:bg-bg rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <Key size={16} className="text-primary" aria-hidden="true" />
                  Encrypt Note
                </button>
              )}

              <div className="h-px bg-border/50 my-1" />

              <button
                type="button"
                onClick={() => onToggleDelete(localNote.id)}
                className={cn(
                  "w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  localNote.isDeleted
                    ? "text-success hover:bg-success/10"
                    : "text-error hover:bg-error/10"
                )}
              >
                {localNote.isDeleted ? (
                  <>
                    <RotateCcw size={16} aria-hidden="true" />
                    Restore from Trash
                  </>
                ) : (
                  <>
                    <Trash2 size={16} aria-hidden="true" />
                    Move to Trash
                  </>
                )}
              </button>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>

        <div className="h-6 w-px bg-border/50 mx-1 hidden md:block" />
        <Dialog.Close
          className="hidden md:flex min-w-11 min-h-11 items-center justify-center p-2 hover:bg-surface hover:text-text rounded-xl text-text-3 transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Close editor"
        >
          <X size={20} aria-hidden="true" />
        </Dialog.Close>
      </div>
    </div>
  );
}
