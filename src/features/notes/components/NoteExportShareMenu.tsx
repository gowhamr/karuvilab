'use client';

import React, { useState, useCallback, useMemo } from 'react';
import * as Popover from '@radix-ui/react-popover';
import {
  Share2,
  Download,
  FileText,
  FileCode2,
  FileJson,
  Copy,
  Check,
  Lock,
  Send,
} from 'lucide-react';
import { Note } from '../types';
import { useNotesStore } from '../store';
import { cn } from '@/src/lib/utils';
import { useToast } from '@/components/ui/Toast';
import { copyToClipboard } from '@/src/lib/clipboard';
import { ClipboardFallbackModal } from '@/components/ui/ClipboardFallbackModal';
import {
  buildNoteDownload,
  canUseWebShare,
  downloadNoteArtifact,
  isNoteLocked,
  noteToMarkdown,
  noteToPlainText,
  shareNote,
  NoteExportFormat,
} from '../export';

interface NoteExportShareMenuProps {
  note: Note;
}

export function NoteExportShareMenu({ note }: NoteExportShareMenuProps) {
  const folders = useNotesStore((state) => state.folders);
  const notePasswords = useNotesStore((state) => state.notePasswords);
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [copiedMode, setCopiedMode] = useState<string | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [fallbackTitle, setFallbackTitle] = useState('Copy Note');
  const [isBusy, setIsBusy] = useState(false);

  const locked = isNoteLocked(note, notePasswords);
  const nativeShareAvailable = canUseWebShare();

  const folderName = useMemo(() => {
    if (!note.folderId) return null;
    return folders.find((f) => f.id === note.folderId)?.name ?? null;
  }, [folders, note.folderId]);

  const copiedTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const markCopied = useCallback((key: string) => {
    setCopiedMode(key);
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      setCopiedMode((prev) => (prev === key ? null : prev));
    }, 1800);
  }, []);

  const handleDownload = useCallback(
    async (format: NoteExportFormat) => {
      if (isBusy) return;
      setIsBusy(true);
      try {
        const artifact = await buildNoteDownload(note, format, {
          folderName,
          notePasswords,
        });
        downloadNoteArtifact(artifact.content, artifact.filename, artifact.mimeType);
        toast(`Downloaded ${artifact.filename}`, 'success');
        setOpen(false);
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to export note.', 'error');
      } finally {
        setIsBusy(false);
      }
    },
    [isBusy, note, folderName, notePasswords, toast]
  );

  const handleCopy = useCallback(
    async (mode: 'md' | 'txt' | 'ciphertext') => {
      let text = '';
      let label = 'Copy Note';

      try {
        if (mode === 'ciphertext') {
          if (!note.encryptedData) {
            toast('Encrypted payload is not available.', 'error');
            return;
          }
          text = note.encryptedData;
          label = 'Copy Encrypted Ciphertext';
        } else if (mode === 'md') {
          text = noteToMarkdown(note, {
            folderName,
            includeFrontmatter: false,
            notePasswords,
          });
          label = 'Copy Note as Markdown';
        } else {
          text = noteToPlainText(note, { folderName, notePasswords });
          label = 'Copy Note as Plain Text';
        }
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Failed to prepare note text.', 'error');
        return;
      }

      const ok = await copyToClipboard(text);
      if (ok) {
        markCopied(mode);
        toast(
          mode === 'ciphertext'
            ? 'Encrypted ciphertext copied to clipboard'
            : `Copied ${mode === 'md' ? 'Markdown' : 'plain text'} to clipboard`,
          'success'
        );
        setOpen(false);
      } else {
        setFallbackTitle(label);
        setFallbackText(text);
        setOpen(false);
      }
    },
    [note, folderName, notePasswords, markCopied, toast]
  );

  const handleSystemShare = useCallback(
    async (mode: 'file' | 'system' | 'ciphertext') => {
      const result = await shareNote(note, mode, { folderName, notePasswords });
      if (result.status === 'shared') {
        toast('Note shared', 'success');
        setOpen(false);
      } else if (result.status === 'error' || result.status === 'unsupported') {
        toast(result.message || 'Unable to share note.', 'warn');
      }
    },
    [note, folderName, notePasswords, toast]
  );

  return (
    <>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label="Export or share note"
            title="Export or share note"
            className={cn(
              'min-h-11 min-w-11 flex items-center justify-center rounded-xl transition-all active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-primary',
              open
                ? 'text-primary bg-primary/10'
                : 'text-text-3 hover:bg-surface hover:text-text'
            )}
          >
            <Share2 size={18} aria-hidden="true" />
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            className="z-popover w-64 max-w-[calc(100vw-2rem)] bg-surface border border-border rounded-2xl shadow-2xl overflow-hidden p-1.5"
          >
            <div className="px-3 py-1.5 text-tiny font-bold uppercase tracking-widest-sm text-text-4">
              Download Note
            </div>

            {!locked && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDownload('md')}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left disabled:opacity-50"
                >
                  <FileText size={16} className="text-primary shrink-0" aria-hidden="true" />
                  <span className="flex-1">Download Markdown</span>
                  <span className="text-tiny font-mono text-text-4">.md</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDownload('txt')}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left disabled:opacity-50"
                >
                  <Download size={16} className="text-text-3 shrink-0" aria-hidden="true" />
                  <span className="flex-1">Download Plain Text</span>
                  <span className="text-tiny font-mono text-text-4">.txt</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDownload('html')}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left disabled:opacity-50"
                >
                  <FileCode2 size={16} className="text-text-3 shrink-0" aria-hidden="true" />
                  <span className="flex-1">Download HTML</span>
                  <span className="text-tiny font-mono text-text-4">.html</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleDownload('json')}
              className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left disabled:opacity-50"
            >
              <FileJson size={16} className="text-text-3 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                {note.isEncrypted ? 'Download Encrypted' : 'Download JSON'}
              </span>
              <span className="text-tiny font-mono text-text-4">.json</span>
            </button>

            <div className="h-px bg-border/60 my-1.5 mx-2" />

            <div className="px-3 py-1.5 text-tiny font-bold uppercase tracking-widest-sm text-text-4">
              Share &amp; Copy
            </div>

            {!locked && (
              <>
                {nativeShareAvailable && (
                  <button
                    type="button"
                    onClick={() => handleSystemShare('file')}
                    className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left"
                  >
                    <Send size={16} className="text-primary shrink-0" aria-hidden="true" />
                    <span>Share via System</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleCopy('md')}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left"
                >
                  {copiedMode === 'md' ? (
                    <Check size={16} className="text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy size={16} className="text-text-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{copiedMode === 'md' ? 'Copied Markdown!' : 'Copy Markdown'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCopy('txt')}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left"
                >
                  {copiedMode === 'txt' ? (
                    <Check size={16} className="text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Copy size={16} className="text-text-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{copiedMode === 'txt' ? 'Copied Text!' : 'Copy Plain Text'}</span>
                </button>
              </>
            )}

            {note.isEncrypted && note.encryptedData && (
              <>
                <button
                  type="button"
                  onClick={() => handleCopy('ciphertext')}
                  className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left"
                >
                  {copiedMode === 'ciphertext' ? (
                    <Check size={16} className="text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock size={16} className="text-primary shrink-0" aria-hidden="true" />
                  )}
                  <span>Copy Encrypted Ciphertext</span>
                </button>

                {nativeShareAvailable && (
                  <button
                    type="button"
                    onClick={() => handleSystemShare('ciphertext')}
                    className="w-full min-h-11 flex items-center gap-3 px-3 py-2 text-sm font-bold text-text-2 hover:text-text hover:bg-bg rounded-xl transition-colors text-left"
                  >
                    <Send size={16} className="text-primary shrink-0" aria-hidden="true" />
                    <span>Share Ciphertext</span>
                  </button>
                )}
              </>
            )}

            {note.isEncrypted && (
              <div className="mt-1 px-3 py-2 border-t border-border/50 flex items-start gap-2 text-tiny text-text-4 leading-relaxed">
                <Lock size={12} className="shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {locked
                    ? 'Note is locked. Unlock to export Markdown, HTML, or plain text.'
                    : 'JSON backups preserve encryption. Markdown/Text exports contain decrypted content.'}
                </span>
              </div>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <ClipboardFallbackModal
        isOpen={fallbackText !== null}
        text={fallbackText ?? ''}
        title={fallbackTitle}
        onClose={() => setFallbackText(null)}
      />
    </>
  );
}
