"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { m } from "framer-motion";
import { useFocusModeIntegration } from '@/src/contexts/FocusModeControlsContext';
import { 
  X, Hash, CheckSquare, Trash, Sparkles, Plus
} from "lucide-react";
import { Note, ChecklistItem } from "../types";
import { useNotesStore } from "../store";
import { useAutoSave } from "../hooks/useAutoSave";
import { renderMarkdown, generateId, formatFullDate } from "../utils";
import { cn } from "@/src/lib/utils";
import { useToast } from "@/components/ui/Toast";
import { copyToClipboard } from "@/src/lib/clipboard";

import { NoteHeader } from "./NoteHeader";
import { NotePasswordGate } from "./NotePasswordGate";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { DrawingModal } from "./DrawingModal";
import { OCRButton } from "./OCRButton";
import { Mic, MicOff, PenTool } from "lucide-react";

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
  const { toast } = useToast();

  const [isDrawingModalOpen, setIsDrawingModalOpen] = useState(false);

  const handleChange = useCallback((updates: Partial<Note>) => {
    setLocalNote(prev => prev ? { ...prev, ...updates } : null);
  }, []);

  const { isListening, toggleListening, error: speechError, isSupported: speechSupported } = useSpeechRecognition((transcript) => {
    if (localNote) {
      handleChange({ content: localNote.content + transcript });
    }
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
  const lineCount = useMemo(() => localNote?.content?.split('\n').length || 0, [localNote]);

  useEffect(() => {
    if (initialNote) {
      Promise.resolve().then(() => {
        setLocalNote(initialNote);
        setIsPreview(false);
        setUnlockPassword("");
        setUnlockError("");
        setIsEncrypting(false);
        setEncryptionPassword("");
        setConfirmPassword("");
        setEncryptionError("");
      });
    } else {
      Promise.resolve().then(() => {
        setLocalNote(null);
      });
    }
  }, [initialNote]);

  const autoSaveStatus = useAutoSave(
    localNote,
    async (note) => {
      if (note) await updateNote(note);
    },
    undefined,
    localNote?.id ?? null
  );

  useEffect(() => {
    if (isPreview && localNote && !localNote.isChecklist) {
      renderMarkdown(localNote.content).then(setPreviewHtml);
    }
  }, [isPreview, localNote]);

  useFocusModeIntegration({
    wordCount,
    charCount,
    lineCount,
    onFontSizeChange: setFontSize,
    onWrapToggle: () => setWordWrap(v => !v)
  });

  if (!localNote) return null;

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassword) return;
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
    if (!encryptionPassword) return;
    if (encryptionPassword !== confirmPassword) {
      setEncryptionError("Passwords do not match.");
      return;
    }
    setEncryptionError("");
    try {
      await encryptNote(localNote.id, encryptionPassword);
      setIsEncrypting(false);
      setEncryptionPassword("");
      setConfirmPassword("");
      toast("Note encrypted and locked with AES-256", "info");
    } catch (err) {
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
      await decryptNote(localNote.id, password);
      toast("Encryption removed from note", "info");
    } catch (err) {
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



  const handleAddTag = (e: React.KeyboardEvent) => {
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

  const handleAddChecklistItem = () => {
    const newItem: ChecklistItem = { id: generateId(), text: "", checked: false };
    handleChange({ checklistItems: [...localNote.checklistItems, newItem] });
  };

  const handleUpdateChecklistItem = (id: string, updates: Partial<ChecklistItem>) => {
    handleChange({
      checklistItems: localNote.checklistItems.map(item => 
        item.id === id ? { ...item, ...updates } : item
      )
    });
  };

  const handleRemoveChecklistItem = (id: string) => {
    handleChange({
      checklistItems: localNote.checklistItems.filter(item => item.id !== id)
    });
  };

  return (
    <Dialog.Root open={!!selectedNoteId} onOpenChange={(open) => !open && setSelectedNoteId(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-modal-backdrop bg-bg/60 backdrop-blur-sm" />
        
        <Dialog.Content className={cn(
          "fixed z-modal bg-surface border border-border shadow-2xl overflow-hidden flex flex-col transition-all duration-300 outline-none",
          "inset-0 md:inset-10 lg:inset-20 md:rounded-4xl md:max-w-4xl md:mx-auto"
        )}>
          <Dialog.Title className="sr-only">
            {localNote.title || "Note Editor"}
          </Dialog.Title>
          {localNote.isEncrypted && !isUnlocked ? (
            <NotePasswordGate 
              isEncrypted={true}
              isEncrypting={false}
              unlockPassword={unlockPassword}
              setUnlockPassword={setUnlockPassword}
              unlockError={unlockError}
              onUnlockSubmit={handleUnlockSubmit}
              onCancelUnlock={() => setSelectedNoteId(null)}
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
                onClose={() => setSelectedNoteId(null)}
                onUpdate={handleChange}
                onTogglePin={togglePin}
                onToggleArchive={toggleArchive}
                onToggleDelete={toggleDelete}
                onLock={lockNote}
                onEncrypt={() => setIsEncrypting(true)}
                onDecrypt={handleDecryptClick}
                onCopyCiphertext={handleCopyCiphertext}
              />

              <div className="flex-1 overflow-y-auto p-6 md:p-10 space-y-8 custom-scrollbar">
                <label htmlFor="note-editor-title" className="sr-only">Note Title</label>
                <input
                  id="note-editor-title"
                  type="text"
                  value={localNote.title}
                  onChange={(e) => handleChange({ title: e.target.value })}
                  placeholder="Note Title"
                  className="w-full bg-transparent text-3xl md:text-4xl font-black tracking-tight text-text placeholder:text-text-4 outline-none border-none"
                />

                <div className="min-h-72">
                  {localNote.isChecklist ? (
                    <div className="space-y-3">
                      {localNote.checklistItems.map((item) => (
                        <div key={item.id} className="flex items-center gap-3 group">
                          <button
                            type="button"
                            onClick={() => handleUpdateChecklistItem(item.id, { checked: !item.checked })}
                            aria-label={item.checked ? "Uncheck item" : "Check item"}
                            aria-pressed={item.checked}
                            className={cn(
                              "min-w-11 min-h-11 flex items-center justify-center rounded-xl transition-all"
                            )}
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
                            type="text"
                            aria-label="Checklist item text"
                            value={item.text}
                            onChange={(e) => handleUpdateChecklistItem(item.id, { text: e.target.value })}
                            placeholder="List item..."
                            className={cn(
                              "flex-1 min-h-11 bg-transparent outline-none border-none text-lg transition-all",
                              item.checked ? "text-text-4 line-through italic" : "text-text"
                            )}
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveChecklistItem(item.id)}
                            aria-label="Remove checklist item"
                            className="min-w-11 min-h-11 flex items-center justify-center p-2 text-text-4 hover:text-error opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-all"
                          >
                            <Trash size={14} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={handleAddChecklistItem}
                        aria-label="Add new checklist item"
                        className="min-h-11 flex items-center gap-3 text-primary hover:bg-primary/5 px-3 py-2 rounded-xl transition-all w-full text-left font-bold text-sm"
                      >
                        <Plus size={18} aria-hidden="true" />
                        Add Item
                      </button>
                    </div>
                  ) : isPreview ? (
                    <div 
                      className="prose dark:prose-invert max-w-none text-lg text-text-2"
                      dangerouslySetInnerHTML={{ __html: previewHtml || "Nothing to preview..." }}
                    />
                  ) : (
                    <div className="relative">
                      {/* Editor Toolbar */}
                      <div className="absolute top-2 right-2 flex items-center gap-2 z-content">
                        {speechSupported && (
                          <button
                            type="button"
                            onClick={toggleListening}
                            aria-label={isListening ? "Stop voice dictation" : "Start voice dictation"}
                            aria-pressed={isListening}
                            className={cn(
                              "min-w-11 min-h-11 flex items-center justify-center p-2 rounded-xl backdrop-blur-md border transition-all",
                              isListening 
                                ? "bg-error/20 border-error/50 text-error motion-safe:animate-pulse" 
                                : "bg-surface/50 border-border text-text-3 hover:text-text hover:bg-surface"
                            )}
                            title={isListening ? "Stop Voice Note" : "Start Voice Note"}
                          >
                            {isListening ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
                          </button>
                        )}
                        <OCRButton 
                          onResult={(text) => {
                            if (localNote) {
                              handleChange({ content: localNote.content + `\n\n> **OCR Extraction**:\n> ${text.split('\n').join('\n> ')}\n\n` });
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setIsDrawingModalOpen(true)}
                          aria-label="Add hand-drawn sketch"
                          className="min-w-11 min-h-11 flex items-center justify-center p-2 rounded-xl backdrop-blur-md bg-surface/50 border border-border text-text-3 hover:text-text hover:bg-surface transition-all"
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
                            "w-full h-full bg-transparent outline-none border-none text-text-2 leading-relaxed resize-none min-h-[400px] pt-14",
                            getEditorFontClass(fontSize),
                            wordWrap ? "" : "whitespace-pre overflow-x-auto"
                          )}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-border/50 bg-bg/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Hash size={14} className="text-text-4" aria-hidden="true" />
                  {localNote.tags.map((tag) => (
                    <span 
                      key={tag} 
                      className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary text-xs font-black rounded-lg uppercase tracking-widest border border-primary/20 group"
                    >
                      {tag}
                      <button type="button" onClick={() => handleRemoveTag(tag)} aria-label={`Remove tag ${tag}`} className="hover:text-error p-1">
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
                    className="bg-transparent text-tiny font-bold uppercase tracking-widest-sm text-text outline-none w-24 min-h-11 placeholder:text-text-4"
                  />
                </div>

                <div className="flex items-center justify-between md:justify-end gap-6">
                  <span className="text-xs font-bold text-text-4 uppercase tracking-widest flex items-center gap-2">
                    <Sparkles size={12} className="text-primary" aria-hidden="true" />
                    Updated {formatFullDate(localNote.updatedAt)}
                  </span>
                  <div className="flex items-center gap-1.5 text-text-4" aria-live="polite">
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
      
      {localNote && (
        <DrawingModal
          open={isDrawingModalOpen}
          onOpenChange={setIsDrawingModalOpen}
          onSave={(dataUrl) => {
            handleChange({
              content: localNote.content + `\n\n![Sketch](${dataUrl})\n\n`
            });
          }}
        />
      )}
    </Dialog.Root>
  );
}
