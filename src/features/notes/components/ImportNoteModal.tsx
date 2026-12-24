"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, KeyRound, Clipboard, CheckCircle2, ChevronRight, Download, Upload, FileUp } from "lucide-react";
import { decryptData } from "../crypto";
import { generateId } from "../utils";
import { parseImportedNotesFile } from "../export";
import { readFileAsText } from "@/src/lib/file-utils";
import { ChecklistItem } from "../types";
import { useNotesStore } from "../store";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/src/lib/utils";
import { logger } from "@/src/lib/logger";

interface ImportNoteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ImportNoteModal({ open, onOpenChange }: ImportNoteModalProps) {
  const addNote = useNotesStore(state => state.addNote);
  const importNotesBatch = useNotesStore(state => state.importNotesBatch);
  const encryptNote = useNotesStore(state => state.encryptNote);
  const { toast } = useToast();

  const [importMode, setImportMode] = useState<"decrypt" | "file">("decrypt");
  const [ciphertext, setCiphertext] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const [isImportingFile, setIsImportingFile] = useState(false);

  const [decryptedNote, setDecryptedNote] = useState<{
    title: string;
    content: string;
    tags: string[];
    isChecklist: boolean;
    checklistItems: ChecklistItem[];
  } | null>(null);

  const resetModal = () => {
    setCiphertext("");
    setPassword("");
    setError("");
    setFileError("");
    setDecryptedNote(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetModal();
    onOpenChange(nextOpen);
  };

  const handleDecrypt = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setDecryptedNote(null);

    if (!ciphertext.trim()) {
      setError("Please paste the encrypted ciphertext.");
      return;
    }
    if (!password) {
      setError("Please enter the decryption password.");
      return;
    }

    try {
      const decryptedString = await decryptData(ciphertext.trim(), password);
      const parsed = JSON.parse(decryptedString);

      if (typeof parsed.title !== "string" || typeof parsed.content !== "string") {
        throw new Error("Invalid note data structure");
      }

      setDecryptedNote(parsed);
      toast("Note decrypted successfully!", "success");
    } catch (err: unknown) {
      logger.error("Failed to decrypt shared note:", { error: String(err) });
      setError(err instanceof Error ? err.message : "Decryption failed. Check the password or ciphertext.");
    }
  };

  const handleImport = async (saveEncrypted: boolean) => {
    if (!decryptedNote) return;

    try {
      const id = generateId();
      await addNote({
        id,
        title: decryptedNote.title,
        content: decryptedNote.content,
        tags: Array.isArray(decryptedNote.tags) ? decryptedNote.tags : [],
        isChecklist: Boolean(decryptedNote.isChecklist),
        checklistItems: Array.isArray(decryptedNote.checklistItems) ? decryptedNote.checklistItems : [],
        pinned: false,
        isArchived: false,
        isDeleted: false,
      });

      if (saveEncrypted) {
        await encryptNote(id, password);
        toast("Imported note securely (encrypted)", "success");
      } else {
        toast("Imported note (unencrypted)", "success");
      }

      resetModal();
      onOpenChange(false);
    } catch {
      toast("Failed to import note", "error");
    }
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError("");
    setIsImportingFile(true);

    try {
      const content = await readFileAsText(file);
      const parsed = parseImportedNotesFile(content, file.name);
      await importNotesBatch(parsed.notes, parsed.folders);
      toast(
        `Imported ${parsed.notes.length} ${parsed.notes.length === 1 ? "note" : "notes"}${
          parsed.folders.length > 0 ? ` and ${parsed.folders.length} folders` : ""
        }`,
        "success"
      );
      resetModal();
      onOpenChange(false);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Failed to import file.");
    } finally {
      setIsImportingFile(false);
      e.target.value = "";
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setCiphertext(text);
        toast("Clipboard text pasted!", "info");
      }
    } catch {
      toast("Clipboard access blocked. Please paste manually.", "warn");
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-modal-backdrop bg-bg/60 backdrop-blur-sm" />

        <Dialog.Content
          aria-describedby="notes-import-desc"
          className={cn(
            "fixed z-modal bg-surface border border-border shadow-2xl overflow-hidden flex flex-col outline-none",
            "inset-x-4 top-1/2 -translate-y-1/2 max-w-2xl mx-auto rounded-3xl max-h-[90dvh]"
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border/50 bg-bg/30 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {importMode === "decrypt" ? (
                <KeyRound className="text-primary shrink-0" size={20} aria-hidden="true" />
              ) : (
                <Upload className="text-primary shrink-0" size={20} aria-hidden="true" />
              )}
              <Dialog.Title className="text-base md:text-lg font-black text-text uppercase tracking-wider truncate">
                {importMode === "decrypt" ? "Decrypt & Import Note" : "Import Notes Backup"}
              </Dialog.Title>
            </div>
            <Dialog.Close
              aria-label="Close import modal"
              className="min-h-11 min-w-11 shrink-0 flex items-center justify-center hover:bg-surface hover:text-text rounded-xl text-text-3 transition-all active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X size={20} aria-hidden="true" />
            </Dialog.Close>
          </div>

          <div className="p-4 sm:p-6 space-y-5 overflow-y-auto custom-scrollbar">
            <Dialog.Description id="notes-import-desc" className="text-sm text-text-3 leading-relaxed">
              Decrypt a shared KVSECURE ciphertext package or import a JSON backup, Markdown, or plain text file locally.
            </Dialog.Description>

            {!decryptedNote && (
              <div className="grid grid-cols-2 gap-2 p-1 bg-bg border border-border rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setImportMode("decrypt");
                    setFileError("");
                  }}
                  aria-pressed={importMode === "decrypt"}
                  className={cn(
                    "min-h-11 px-3 py-2 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    importMode === "decrypt"
                      ? "bg-primary text-light-text shadow-md"
                      : "text-text-3 hover:text-text"
                  )}
                >
                  <KeyRound size={14} aria-hidden="true" />
                  <span>Decrypt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportMode("file");
                    setError("");
                  }}
                  aria-pressed={importMode === "file"}
                  className={cn(
                    "min-h-11 px-3 py-2 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    importMode === "file"
                      ? "bg-primary text-light-text shadow-md"
                      : "text-text-3 hover:text-text"
                  )}
                >
                  <FileUp size={14} aria-hidden="true" />
                  <span>Import File</span>
                </button>
              </div>
            )}

            {importMode === "file" && !decryptedNote ? (
              <div className="space-y-4">
                <label htmlFor="notes-import-file" className="flex flex-col items-center justify-center gap-3 p-6 sm:p-8 rounded-2xl border-2 border-dashed border-border hover:border-primary/50 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40 bg-bg/50 cursor-pointer transition-colors text-center">
                  <FileUp size={28} className="text-primary" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-text">
                      {isImportingFile ? "Importing notes..." : "Choose a backup or note file"}
                    </p>
                    <p className="text-xs text-text-4">
                      Supports KaruviLab <code>.json</code> backups, Markdown (<code>.md</code>), and plain text (<code>.txt</code>)
                    </p>
                  </div>
                  <input
                    id="notes-import-file"
                    type="file"
                    accept=".json,.md,.markdown,.txt,application/json,text/markdown,text/plain"
                    onChange={handleFileImport}
                    disabled={isImportingFile}
                    className="sr-only"
                  />
                </label>

                {fileError && (
                  <p role="alert" className="text-xs text-error font-semibold">
                    {fileError}
                  </p>
                )}
              </div>
            ) : !decryptedNote ? (
              <form onSubmit={handleDecrypt} className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label htmlFor="import-note-ciphertext" className="text-tiny font-bold uppercase tracking-widest-sm text-text-3">Ciphertext</label>
                    <button
                      type="button"
                      onClick={handlePaste}
                      className="min-h-11 px-2 flex items-center gap-1.5 text-xs text-primary hover:underline font-bold rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Clipboard size={14} aria-hidden="true" />
                      Paste
                    </button>
                  </div>
                  <textarea
                    id="import-note-ciphertext"
                    autoComplete="off"
                    value={ciphertext}
                    onChange={(e) => setCiphertext(e.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "import-note-error" : undefined}
                    placeholder="Paste the 'KVSECURE:...' encrypted text here"
                    className="w-full h-32 bg-bg border border-border rounded-2xl p-4 text-sm font-mono focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 transition-all resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="import-note-password" className="text-tiny font-bold uppercase tracking-widest-sm text-text-3">Decryption Password</label>
                  <input
                    id="import-note-password"
                    name="password"
                    autoComplete="current-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "import-note-error" : undefined}
                    placeholder="Enter the password used to encrypt the note"
                    className="w-full min-h-11 bg-bg border border-border rounded-2xl py-3 px-4 text-sm focus:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 transition-all"
                  />
                </div>

                {error && (
                  <p id="import-note-error" role="alert" className="text-xs text-error font-semibold">{error}</p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-11 py-3 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shadow-lg flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  Decrypt Note
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="bg-bg/50 border border-border rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-start gap-2 border-b border-border/30 pb-3">
                    <CheckCircle2 className="text-success shrink-0 mt-0.5" size={18} aria-hidden="true" />
                    <div className="min-w-0">
                      <h4 className="text-sm font-black uppercase tracking-wider text-text-3">Decrypted Note Preview</h4>
                      <h3 className="text-xl font-bold text-text mt-1 break-words">{decryptedNote.title || "Untitled Note"}</h3>
                    </div>
                  </div>

                  <div className="text-sm text-text-2 max-h-48 overflow-y-auto custom-scrollbar leading-relaxed whitespace-pre-wrap break-words">
                    {decryptedNote.isChecklist ? (
                      <div className="space-y-1.5">
                        {decryptedNote.checklistItems.map((item, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-xs">
                            <input type="checkbox" checked={item.checked} readOnly aria-label={item.text} className="pointer-events-none rounded" />
                            <span className={cn(item.checked && "line-through italic text-text-4")}>{item.text}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      decryptedNote.content || "No content"
                    )}
                  </div>

                  {decryptedNote.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {decryptedNote.tags.map(tag => (
                        <span key={tag} className="px-2 py-0.5 bg-primary/10 text-primary text-xs font-bold rounded uppercase tracking-wider">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDecryptedNote(null)}
                    className="flex-1 min-h-11 py-3 border border-border bg-transparent text-text-3 hover:text-text hover:bg-bg/50 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => handleImport(false)}
                    className="flex-1 min-h-11 py-3 border border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    Import Decrypted
                  </button>
                  <button
                    type="button"
                    onClick={() => handleImport(true)}
                    className="flex-1 min-h-11 py-3 bg-primary hover:bg-primary-hover text-light-text rounded-xl text-tiny font-bold uppercase tracking-widest-sm transition-all shadow-lg flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    <Download size={14} aria-hidden="true" />
                    Import Encrypted
                  </button>
                </div>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
