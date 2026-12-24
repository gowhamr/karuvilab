'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  X,
  Download,
  FileJson,
  FolderArchive,
  Lock,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useNotesStore } from '../store';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/src/lib/utils';
import {
  downloadNoteArtifact,
  exportNotesZip,
  isNoteLocked,
  notesBackupToJson,
} from '../export';

type ExportScope = 'active' | 'saved' | 'all';

interface NotesExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NotesExportModal({ open, onOpenChange }: NotesExportModalProps) {
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  const notePasswords = useNotesStore((state) => state.notePasswords);
  const { toast } = useToast();

  const [scope, setScope] = useState<ExportScope>('saved');
  const [isZipping, setIsZipping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsZipping(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const scopedNotes = useMemo(() => {
    switch (scope) {
      case 'active':
        return notes.filter((n) => !n.isArchived && !n.isDeleted);
      case 'saved':
        return notes.filter((n) => !n.isDeleted);
      case 'all':
        return notes;
    }
  }, [notes, scope]);

  const lockedCount = useMemo(
    () => scopedNotes.filter((n) => isNoteLocked(n, notePasswords)).length,
    [scopedNotes, notePasswords]
  );

  const unlockedCount = scopedNotes.length - lockedCount;

  const handleDownloadJson = useCallback(() => {
    if (scopedNotes.length === 0) {
      toast('No notes in the selected scope to export.', 'warn');
      return;
    }
    try {
      const json = notesBackupToJson(scopedNotes, folders);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const filename = `karuvilab-notes-backup-${dateStamp}.json`;
      downloadNoteArtifact(json, filename, 'application/json;charset=utf-8');
      toast(`Exported ${scopedNotes.length} notes to ${filename}`, 'success');
      onOpenChange(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to export JSON backup.', 'error');
    }
  }, [scopedNotes, folders, toast, onOpenChange]);

  const handleDownloadZip = useCallback(async () => {
    if (isZipping) return;
    if (unlockedCount === 0) {
      toast(
        lockedCount > 0
          ? 'All selected notes are locked. Unlock them first or download a JSON backup.'
          : 'No notes available to export.',
        'warn'
      );
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsZipping(true);

    try {
      const result = await exportNotesZip(
        scopedNotes,
        folders,
        notePasswords,
        controller.signal
      );
      downloadNoteArtifact(result.blob, result.filename, 'application/zip');

      if (result.skippedEncryptedCount > 0) {
        toast(
          `Exported ${result.exportedCount} Markdown notes (${result.skippedEncryptedCount} locked encrypted notes skipped)`,
          'info'
        );
      } else {
        toast(`Exported ${result.exportedCount} Markdown notes to ${result.filename}`, 'success');
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        toast('ZIP export cancelled', 'info');
      } else {
        toast(err instanceof Error ? err.message : 'Failed to create ZIP archive.', 'error');
      }
    } finally {
      abortRef.current = null;
      setIsZipping(false);
    }
  }, [isZipping, unlockedCount, lockedCount, scopedNotes, folders, notePasswords, toast, onOpenChange]);

  const handleCancelZip = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const scopeOptions: { id: ExportScope; label: string; count: number }[] = [
    {
      id: 'active',
      label: 'Active',
      count: notes.filter((n) => !n.isArchived && !n.isDeleted).length,
    },
    {
      id: 'saved',
      label: 'Active + Archive',
      count: notes.filter((n) => !n.isDeleted).length,
    },
    {
      id: 'all',
      label: 'All (incl. Trash)',
      count: notes.length,
    },
  ];

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-modal-backdrop bg-bg/60 backdrop-blur-sm" />

        <Dialog.Content
          aria-describedby="notes-export-desc"
          className={cn(
            'fixed z-modal bg-surface border border-border shadow-2xl overflow-hidden flex flex-col outline-none',
            'inset-x-4 top-1/2 -translate-y-1/2 max-w-xl mx-auto rounded-3xl max-h-[90dvh]'
          )}
        >
          <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border/50 bg-bg/30">
            <div className="flex items-center gap-2.5">
              <Download className="text-primary shrink-0" size={20} aria-hidden="true" />
              <Dialog.Title className="text-base md:text-lg font-black text-text tracking-tight">
                Export Notes
              </Dialog.Title>
            </div>
            <Dialog.Close
              aria-label="Close export dialog"
              className="min-h-11 min-w-11 flex items-center justify-center hover:bg-surface hover:text-text rounded-xl text-text-3 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X size={20} aria-hidden="true" />
            </Dialog.Close>
          </div>

          <div className="p-4 sm:p-6 space-y-5 overflow-y-auto custom-scrollbar">
            <p id="notes-export-desc" className="text-sm text-text-3 leading-relaxed">
              Download your local notes directly to your device. Everything is packaged in your browser—nothing leaves your device.
            </p>

            {/* Scope Selector */}
            <div className="space-y-2">
              <span className="block text-tiny font-bold uppercase tracking-widest-sm text-text-4">
                Include Notes
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {scopeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScope(opt.id)}
                    aria-pressed={scope === opt.id}
                    className={cn(
                      'min-h-11 px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-between gap-2 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      scope === opt.id
                        ? 'bg-primary/10 border-primary text-primary'
                        : 'bg-bg border-border text-text-3 hover:text-text hover:border-border/80'
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-md text-tiny',
                        scope === opt.id ? 'bg-primary text-light-text' : 'bg-surface text-text-4'
                      )}
                    >
                      {opt.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {lockedCount > 0 && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-bg/70 border border-border text-xs text-text-3 leading-relaxed"
              >
                <Lock size={15} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {lockedCount} encrypted {lockedCount === 1 ? 'note is' : 'notes are'} currently locked. JSON backups preserve encrypted payloads safely; Markdown ZIP export skips locked notes.
                </span>
              </div>
            )}

            {/* Export Options */}
            <div className="grid grid-cols-1 gap-3">
              <div className="p-4 rounded-2xl bg-bg/60 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <FileJson size={18} className="text-primary shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-black text-text">Full JSON Backup</h3>
                  </div>
                  <p className="text-xs text-text-3 leading-relaxed">
                    Preserves folders, tags, checklists, timestamps, and encrypted notes for full restore.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scopedNotes.length === 0 || isZipping}
                  onClick={handleDownloadJson}
                  className="min-h-11 px-4 py-2.5 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all active:scale-95 shadow-lg shadow-primary/20 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>Download JSON</span>
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-bg/60 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <FolderArchive size={18} className="text-primary shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-black text-text">Markdown Bundle (.zip)</h3>
                  </div>
                  <p className="text-xs text-text-3 leading-relaxed">
                    Exports {unlockedCount} unlocked {unlockedCount === 1 ? 'note' : 'notes'} as portable <code>.md</code> files organized by folder.
                  </p>
                </div>
                {isZipping ? (
                  <button
                    type="button"
                    onClick={handleCancelZip}
                    className="min-h-11 px-4 py-2.5 border border-error/40 bg-error/10 text-error hover:bg-error/20 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shrink-0 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                  >
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    <span>Cancel ZIP</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={unlockedCount === 0}
                    onClick={handleDownloadZip}
                    className="min-h-11 px-4 py-2.5 border border-primary/30 bg-primary/10 hover:bg-primary/15 text-primary rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all active:scale-95 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>Download ZIP</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
