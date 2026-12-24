"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useFocusModeIntegration } from '@/src/contexts/FocusModeControlsContext';
import {
  X, Hash, CheckSquare, Trash, Sparkles, Plus, Mic, MicOff, PenTool
} from "lucide-react";
import { Note, ChecklistItem } from "../types";
import { useNotesStore } from "../store";
import { useAutoSave } from "../hooks/useAutoSave";
import { renderMarkdown, generateId, formatFullDate } from "../utils";
import { sanitizeHtml } from "@/src/lib/security";
import { cn } from "@/src/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { copyToClipboard } from "@/src/lib/clipboard";

import { NoteHeader } from "./NoteHeader";
import { NotePasswordGate } from "./NotePasswordGate";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { DrawingModal } from "./DrawingModal";
import { OCRButton } from "./OCRButton";

const EDITOR_FONT_CLASSES: Record<number, string> = {
  12: "text-xs",
  14: "text-sm",
  16: "text-base",
  18: "text-lg",
  20: "text-xl",
  22: "text-xl",
  24: "text-2xl",
};

function getEditorFontClass(fontSize: number): string {
  const nearest = Object.keys(EDITOR_FONT_CLASSES)
    .map(Number)
    .reduce((prev, curr) => (Math.abs(curr - fontSize) < Math.abs(prev - fontSize) ? curr : prev), 14);
  return EDITOR_FONT_CLASSES[nearest] ?? "text-sm";
}

export function NoteEditor() {
  const notes = useNotesStore(state => state.notes);
  const selectedNoteId = useNotesStore(state => state.selectedNoteId);
  const setSelectedNoteId = useNotesStore(state => state.setSelectedNoteId);
  const updateNote = useNotesStore(state => state.updateNote);
  const togglePin = useNotesStore(state => state.togglePin);
  const toggleArchive = useNotesStore(state => state.toggleArchive);
  const toggleDelete = useNotesStore(state => state.toggleDelete);

  const encryptNote = useNotesStore(state => state.encryptNote);
  const decryptNote = useNotesStore(state => state.decryptNote);
  const unlockNote = useNotesStore(state => state.unlockNote);
  const lockNote = useNotesStore(state => state.lockNote);
  const notePasswords = useNotesStore(state => state.notePasswords);

  const initialNote = useMemo(() => {
    return notes.find(n => n.id === selectedNoteId) || null;
  }, [notes, selectedNoteId]);

  const [localNote, setLocalNote] = useState<Note | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [newTag, setNewTag] = useState("");
  const [fontSize, setFontSize] = useState(14);
  const [wordWrap, setWordWrap] = useState(true);

  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [encryptionPassword, setEncryptionPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [encryptionError, setEncryptionError] = useState("");
  const [isDrawingModalOpen, setIsDrawingModalOpen] = useState(false);

  const loadedNoteIdRef = useRef<string | null>(null);
  const wasLockedRef = useRef<boolean>(false);
  const checklistInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusItemIdRef = useRef<string | null>(null);
  const { toast } = useToast();

  const handleChange = useCallback((updates: Partial<Note>) => {
    setLocalNote(prev => (prev ? { ...prev, ...updates } : null));
  }, []);

  const { isListening, toggleListening, stopListening, error: speechError, isSupported: speechSupported } =
    useSpeechRecognition((transcript) => {
      setLocalNote(prev => (prev ? { ...prev, content: prev.content + transcript } : null));
    });

  useEffect(() => {
    if (speechError) {
      toast(`Speech error: ${speechError}`, "error");
    }
  }, [speechError, toast]);

  const isUnlocked = useMemo(() => {
    return localNote ? (!localNote.isEncrypted || !!notePasswords[localNote.id]) : false;
  }, [localNote, notePasswords]);

  const wordCount = useMemo(() => {
    if (!localNote?.content) return 0;
    return localNote.content.trim() ? localNote.content.trim().split(/\s+/).length : 0;
  }, [localNote]);

  const charCount = useMemo(() => localNote?.content?.length || 0, [localNote]);
  const lineCount = useMemo(() => (localNote?.content ? localNote.content.split('\n').length : 0), [localNote]);

  // Only reset full localNote & UI flags when switching selectedNoteId (or lock state transitions),
  // NOT on every background auto-save update to notes[].
  useEffect(() => {
    if (!selectedNoteId || !initialNote) {
      loadedNoteIdRef.current = null;
      wasLockedRef.current = false;
      Promise.resolve().then(() => {
        setLocalNote(null);
        setPreviewHtml("");
        setIsPreview(false);
        setNewTag("");
      });
      return;
    }

    const storeLocked = Boolean(initialNote.isEncrypted && !notePasswords[initialNote.id]);
    const isNewSelection = loadedNoteIdRef.current !== selectedNoteId;
    const lockTransitioned = wasLockedRef.current !== storeLocked;

    if (isNewSelection) {
      loadedNoteIdRef.current = selectedNoteId;
      wasLockedRef.current = storeLocked;
      Promise.resolve().then(() => {
        setLocalNote(initialNote);
        setIsPreview(false);
        setPreviewHtml("");
        setNewTag("");
        setUnlockPassword("");
        setUnlockError("");
        setIsEncrypting(false);
        setEncryptionPassword("");
        setConfirmPassword("");
        setEncryptionError("");
      });
      return;
    }

    if (lockTransitioned) {
      wasLockedRef.current = storeLocked;
      Promise.resolve().then(() => {
        setLocalNote(initialNote);
        if (storeLocked) {
          setIsPreview(false);
          setPreviewHtml("");
        }
      });
      return;
    }

    // Sync non-draft metadata changes (pin, archive, trash, folder, encryption flag, updatedAt)
    // without clobbering active typing, preview mode, or encryption form state.
    Promise.resolve().then(() => {
      setLocalNote(prev => {
        if (!prev || prev.id !== initialNote.id) return initialNote;
        const metadataChanged =
          prev.pinned !== initialNote.pinned ||
          prev.isArchived !== initialNote.isArchived ||
          prev.isDeleted !== initialNote.isDeleted ||
          prev.folderId !== initialNote.folderId ||
          prev.isEncrypted !== initialNote.isEncrypted ||
          prev.encryptedData !== initialNote.encryptedData ||
          prev.updatedAt !== initialNote.updatedAt;
        if (!metadataChanged) return prev;
        return {
          ...prev,
          pinned: initialNote.pinned,
          isArchived: initialNote.isArchived,
          isDeleted: initialNote.isDeleted,
          updatedAt: initialNote.updatedAt,
          ...(initialNote.folderId !== undefined ? { folderId: initialNote.folderId } : {}),
          ...(initialNote.isEncrypted !== undefined ? { isEncrypted: initialNote.isEncrypted } : {}),
          ...(initialNote.encryptedData !== undefined ? { encryptedData: initialNote.encryptedData } : {}),
        };
      });
    });
  }, [selectedNoteId, initialNote, notePasswords]);

  const { status: autoSaveStatus, flush: flushAutoSave } = useAutoSave(
    localNote,
    async (note) => {
      if (note) await updateNote(note);
    },
    undefined,
    selectedNoteId,
    Boolean(localNote && isUnlocked)
  );

  // Focus newly added checklist item after render
  useEffect(() => {
    const targetId = pendingFocusItemIdRef.current;
    if (!targetId) return;
    pendingFocusItemIdRef.current = null;
    const el = checklistInputRefs.current.get(targetId);
    if (el) el.focus();
  }, [localNote?.checklistItems.length]);

  useEffect(() => {
    if (!isPreview || !localNote || localNote.isChecklist) return;
    let cancelled = false;
    renderMarkdown(localNote.content)
      .then((html) => {
        if (!cancelled) setPreviewHtml(html);
      })
      .catch(() => {
        if (!cancelled) setPreviewHtml("");
      });
    return () => {
      cancelled = true;
    };
  }, [isPreview, localNote]);

  useFocusModeIntegration({
    wordCount,
    charCount,
    lineCount,
    onFontSizeChange: setFontSize,
    onWrapToggle: () => setWordWrap(v => !v)
  });

  const handleClose = useCallback(() => {
    stopListening();
    void flushAutoSave();
    setSelectedNoteId(null);
  }, [stopListening, flushAutoSave, setSelectedNoteId]);

  const handleTogglePin = useCallback(async (id: string) => {
    await flushAutoSave();
    await togglePin(id);
  }, [flushAutoSave, togglePin]);

  const handleToggleArchive = useCallback(async (id: string) => {
    await flushAutoSave();
    await toggleArchive(id);
  }, [flushAutoSave, toggleArchive]);

  const handleToggleDelete = useCallback(async (id: string) => {
    const wasDeleted = Boolean(localNote?.isDeleted);
    await flushAutoSave();
    await toggleDelete(id);
    if (!wasDeleted) {
      stopListening();
      setSelectedNoteId(null);
      toast("Note moved to Trash", "info");
    } else {
      toast("Note restored from Trash", "success");
    }
  }, [localNote?.isDeleted, flushAutoSave, toggleDelete, stopListening, setSelectedNoteId, toast]);

  const handleLock = useCallback(async (id: string) => {
    stopListening();
    await flushAutoSave();
    await lockNote(id);
  }, [stopListening, flushAutoSave, lockNote]);

  if (!selectedNoteId || !localNote) return null;

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassword) {
      setUnlockError("Please enter the password.");
      return;
    }
    setUnlockError("");
    const success = await unlockNote(localNote.id, unlockPassword);
    if (success) {
      setUnlockPassword("");
      toast("Note decrypted successfully for session", "info");
    } else {
      setUnlockError("Incorrect password. Please try again.");
    }
  };

  const handleEncryptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!encryptionPassword) {
      setEncryptionError("Please enter a password.");
      return;
    }
    if (encryptionPassword !== confirmPassword) {
      setEncryptionError("Passwords do not match.");
      return;
    }
    setEncryptionError("");
    try {
      await flushAutoSave();
      await encryptNote(localNote.id, encryptionPassword);
      setIsEncrypting(false);
      setEncryptionPassword("");
      setConfirmPassword("");
      toast("Note encrypted and locked with AES-256-GCM", "info");
    } catch {
      setEncryptionError("Encryption failed.");
    }
  };

  const handleDecryptClick = async () => {
    const password = notePasswords[localNote.id];
    if (!password) {
      toast("Please unlock the note first", "warn");
      return;
    }
    try {
      await flushAutoSave();
      await decryptNote(localNote.id, password);
      toast("Encryption removed from note", "info");
    } catch {
      toast("Failed to decrypt note", "error");
    }
  };

  const handleCopyCiphertext = async () => {
    if (!localNote.encryptedData) {
      toast("Note is not encrypted or missing data.", "error");
      return;
    }
    const ok = await copyToClipboard(localNote.encryptedData);
    if (ok) {
      toast("Ciphertext copied to clipboard!", "success");
    } else {
      toast("Clipboard access blocked. Use Export & Share menu to view/copy ciphertext.", "warn");
    }
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && newTag.trim()) {
      e.preventDefault();
      const tag = newTag.trim().toLowerCase();
      if (!localNote.tags.includes(tag)) {
        handleChange({ tags: [...localNote.tags, tag] });
      }
      setNewTag("");
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    handleChange({ tags: localNote.tags.filter(t => t !== tagToRemove) });
  };

  const handleAddChecklistItem = (afterIndex?: number) => {
    const newItem: ChecklistItem = { id: generateId(), text: "", checked: false };
    pendingFocusItemIdRef.current = newItem.id;
    const items = [...localNote.checklistItems];
    if (afterIndex !== undefined && afterIndex >= 0 && afterIndex < items.length) {
      items.splice(afterIndex + 1, 0, newItem);
    } else {
      items.push(newItem);
    }
    handleChange({ checklistItems: items });
  };

  const handleUpdateChecklistItem = (id: string, updates: Partial<ChecklistItem>) => {
    handleChange({
      checklistItems: localNote.checklistItems.map(item =>
        item.id === id ? { ...item, ...updates } : item
      )
    });
  };

  const handleRemoveChecklistItem = (id: string, focusPrevious = false) => {
    const idx = localNote.checklistItems.findIndex(item => item.id === id);
    if (focusPrevious && idx > 0) {
      const prevId = localNote.checklistItems[idx - 1]?.id;
      if (prevId) pendingFocusItemIdRef.current = prevId;
    }
    handleChange({
      checklistItems: localNote.checklistItems.filter(item => item.id !== id)
    });
  };

  return (
    <>
      <Dialog.Root open={!!selectedNoteId} onOpenChange={(open) => { if (!open) handleClose(); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-modal-backdrop bg-bg/60 backdrop-blur-sm" />

          <Dialog.Content className={cn(
            "fixed z-modal bg-surface border border-border shadow-2xl overflow-hidden flex flex-col outline-none",
            "inset-0 md:inset-6 lg:inset-12 md:rounded-4xl md:max-w-4xl md:mx-auto"
          )}>
            <Dialog.Title className="sr-only">
              {localNote.title || "Note Editor"}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Edit note title, content, checklist items, tags, folder assignment, and encryption settings.
            </Dialog.Description>

            {localNote.isEncrypted && !isUnlocked ? (
              <NotePasswordGate
                isEncrypted={true}
                isEncrypting={false}
                unlockPassword={unlockPassword}
                setUnlockPassword={setUnlockPassword}
                unlockError={unlockError}
                onUnlockSubmit={handleUnlockSubmit}
                onCancelUnlock={handleClose}
                encryptionPassword=""
                setEncryptionPassword={() => {}}
                confirmPassword=""
                setConfirmPassword={() => {}}
                encryptionError=""
                onEncryptSubmit={() => {}}
                onCancelEncrypt={() => {}}
              />
            ) : isEncrypting ? (
              <NotePasswordGate
                isEncrypted={false}
                isEncrypting={true}
                unlockPassword=""
                setUnlockPassword={() => {}}
                unlockError=""
                onUnlockSubmit={() => {}}
                onCancelUnlock={() => {}}
                encryptionPassword={encryptionPassword}
                setEncryptionPassword={setEncryptionPassword}
                confirmPassword={confirmPassword}
                setConfirmPassword={setConfirmPassword}
                encryptionError={encryptionError}
                onEncryptSubmit={handleEncryptSubmit}
                onCancelEncrypt={() => {
                  setIsEncrypting(false);
                  setEncryptionPassword("");
                  setConfirmPassword("");
                  setEncryptionError("");
                }}
              />
            ) : (
              <>
                <NoteHeader
                  localNote={localNote}
                  isPreview={isPreview}
                  setIsPreview={setIsPreview}
                  onClose={handleClose}
                  onUpdate={handleChange}
                  onTogglePin={handleTogglePin}
                  onToggleArchive={handleToggleArchive}
                  onToggleDelete={handleToggleDelete}
                  onLock={handleLock}
                  onEncrypt={() => {
                    void flushAutoSave();
                    setIsEncrypting(true);
                  }}
                  onDecrypt={handleDecryptClick}
                  onCopyCiphertext={handleCopyCiphertext}
                />

                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 md:p-10 space-y-6 custom-scrollbar">
                  <label htmlFor="note-editor-title" className="sr-only">Note Title</label>
                  <input
                    id="note-editor-title"
                    type="text"
                    value={localNote.title}
                    onChange={(e) => handleChange({ title: e.target.value })}
                    placeholder="Note Title"
                    className="w-full bg-transparent text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-text placeholder:text-text-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-lg border-none"
                  />

                  <div className="min-h-72">
                    {localNote.isChecklist ? (
                      <div className="space-y-2">
                        {localNote.checklistItems.map((item, idx) => (
                          <div key={item.id} className="flex items-center gap-2 sm:gap-3 group min-w-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateChecklistItem(item.id, { checked: !item.checked })}
                              aria-label={item.checked ? `Uncheck ${item.text || "item"}` : `Check ${item.text || "item"}`}
                              aria-pressed={item.checked}
                              className="min-w-11 min-h-11 shrink-0 flex items-center justify-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <span
                                className={cn(
                                  "w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all",
                                  item.checked ? "bg-primary border-primary text-light-text shadow-md" : "border-border hover:border-primary/50"
                                )}
                              >
                                {item.checked && <CheckSquare size={14} aria-hidden="true" />}
                              </span>
                            </button>
                            <input
                              ref={(el) => {
                                if (el) checklistInputRefs.current.set(item.id, el);
                                else checklistInputRefs.current.delete(item.id);
                              }}
                              type="text"
                              aria-label={`Checklist item ${idx + 1}`}
                              value={item.text}
                              onChange={(e) => handleUpdateChecklistItem(item.id, { text: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddChecklistItem(idx);
                                } else if (e.key === "Backspace" && item.text === "") {
                                  e.preventDefault();
                                  handleRemoveChecklistItem(item.id, true);
                                }
                              }}
                              placeholder="List item..."
                              className={cn(
                                "flex-1 min-w-0 min-h-11 bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-lg px-1 border-none text-base sm:text-lg transition-all",
                                item.checked ? "text-text-4 line-through italic" : "text-text"
                              )}
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveChecklistItem(item.id)}
                              aria-label={`Remove checklist item ${idx + 1}`}
                              className="min-w-11 min-h-11 shrink-0 flex items-center justify-center p-2 text-text-4 hover:text-error opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              <Trash size={14} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleAddChecklistItem()}
                          aria-label="Add new checklist item"
                          className="min-h-11 flex items-center gap-3 text-primary hover:bg-primary/5 px-3 py-2 rounded-xl transition-all w-full text-left font-bold text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Plus size={18} aria-hidden="true" />
                          Add Item
                        </button>
                      </div>
                    ) : isPreview ? (
                      <div
                        className="prose dark:prose-invert max-w-none text-base sm:text-lg text-text-2 break-words"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewHtml || "<p>Nothing to preview...</p>") }}
                      />
                    ) : (
                      <div className="space-y-3">
                        {/* Non-overlapping editor toolbar */}
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {speechSupported && (
                            <button
                              type="button"
                              onClick={toggleListening}
                              aria-label={isListening ? "Stop voice dictation" : "Start voice dictation"}
                              aria-pressed={isListening}
                              className={cn(
                                "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                isListening
                                  ? "bg-error/20 border-error/50 text-error motion-safe:animate-pulse"
                                  : "bg-bg/60 border-border text-text-3 hover:text-text hover:bg-surface"
                              )}
                              title={isListening ? "Stop Voice Note" : "Start Voice Note"}
                            >
                              {isListening ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
                            </button>
                          )}
                          <OCRButton
                            onResult={(text) => {
                              setLocalNote(prev =>
                                prev
                                  ? {
                                      ...prev,
                                      content: prev.content + `\n\n> **OCR Extraction**:\n> ${text.split('\n').join('\n> ')}\n\n`,
                                    }
                                  : null
                              );
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => setIsDrawingModalOpen(true)}
                            aria-label="Add hand-drawn sketch"
                            className="min-w-11 min-h-11 flex items-center justify-center p-2 rounded-xl bg-bg/60 border border-border text-text-3 hover:text-text hover:bg-surface transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            title="Add Sketch"
                          >
                            <PenTool size={16} aria-hidden="true" />
                          </button>
                        </div>

                        <div className="w-full">
                          <label htmlFor="note-editor-content" className="sr-only">Note Content</label>
                          <textarea
                            id="note-editor-content"
                            value={localNote.content}
                            onChange={(e) => handleChange({ content: e.target.value })}
                            placeholder="Start writing your thoughts... (Markdown supported)"
                            className={cn(
                              "w-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg border-none text-text-2 leading-relaxed resize-y min-h-[320px] sm:min-h-[400px]",
                              getEditorFontClass(fontSize),
                              wordWrap ? "" : "whitespace-pre overflow-x-auto"
                            )}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-border/50 bg-bg/30 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Hash size={14} className="text-text-4 shrink-0" aria-hidden="true" />
                    {localNote.tags.map((tag) => (
                      <span
                        key={tag}
                        className="flex items-center gap-1 pl-2.5 pr-1 py-0.5 bg-primary/10 text-primary text-xs font-black rounded-lg uppercase tracking-widest border border-primary/20"
                      >
                        <span className="truncate max-w-36">{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          aria-label={`Remove tag ${tag}`}
                          className="min-w-6 min-h-6 flex items-center justify-center rounded hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    <label htmlFor="note-add-tag" className="sr-only">Add tag</label>
                    <input
                      id="note-add-tag"
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={handleAddTag}
                      placeholder="Add tag..."
                      className="bg-transparent text-tiny font-bold uppercase tracking-widest-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded px-1 w-28 min-h-11 placeholder:text-text-4"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 sm:gap-6 shrink-0">
                    <span className="text-xs font-bold text-text-4 uppercase tracking-widest flex items-center gap-2">
                      <Sparkles size={12} className="text-primary shrink-0" aria-hidden="true" />
                      <span>Updated {formatFullDate(localNote.updatedAt)}</span>
                    </span>
                    <div className="flex items-center gap-1.5 text-text-4" role="status" aria-live="polite">
                      <CheckSquare
                        size={14}
                        className={cn(
                          autoSaveStatus === "error"
                            ? "text-error"
                            : autoSaveStatus === "saving" || autoSaveStatus === "unsaved"
                            ? "text-warning"
                            : "text-success"
                        )}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-bold uppercase tracking-widest">
                        {autoSaveStatus === "saving"
                          ? "Saving..."
                          : autoSaveStatus === "unsaved"
                          ? "Unsaved"
                          : autoSaveStatus === "error"
                          ? "Save Error"
                          : "Saved"}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <DrawingModal
        open={isDrawingModalOpen}
        onOpenChange={setIsDrawingModalOpen}
        onSave={(dataUrl) => {
          setLocalNote(prev =>
            prev
              ? { ...prev, content: prev.content + `\n\n![Sketch](${dataUrl})\n\n` }
              : null
          );
        }}
      />
    </>
  );
}
