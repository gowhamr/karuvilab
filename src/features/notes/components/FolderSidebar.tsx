"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNotesStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { Folder as FolderIcon, Plus, MoreVertical, Trash2, Edit2, FolderOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { generateId } from '../utils';
import { cn } from '@/src/lib/utils';
import * as Popover from '@radix-ui/react-popover';
import type { StatusTab } from '../NotesPage.client';

interface FolderSidebarProps {
  activeTab: StatusTab;
}

export function FolderSidebar({ activeTab }: FolderSidebarProps) {
  const notes = useNotesStore(state => state.notes);
  const folders = useNotesStore(state => state.folders);
  const filter = useNotesStore(useShallow(state => state.filter));
  const setFolderFilter = useNotesStore(state => state.setFolderFilter);
  const addFolder = useNotesStore(state => state.addFolder);
  const updateFolder = useNotesStore(state => state.updateFolder);
  const removeFolder = useNotesStore(state => state.removeFolder);

  const [isAdding, setIsAdding] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const newInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const cancelledEditRef = useRef(false);
  const cancelledAddRef = useRef(false);

  useEffect(() => {
    if (isAdding) newInputRef.current?.focus();
  }, [isAdding]);

  useEffect(() => {
    if (editingFolderId) editInputRef.current?.focus();
  }, [editingFolderId]);

  const tabCountsByFolder = useMemo(() => {
    const statusNotes = notes.filter(n => {
      if (activeTab === "active") return !n.isArchived && !n.isDeleted;
      if (activeTab === "archived") return n.isArchived && !n.isDeleted;
      return n.isDeleted;
    });
    const map = new Map<string, number>();
    for (const note of statusNotes) {
      if (note.folderId) {
        map.set(note.folderId, (map.get(note.folderId) ?? 0) + 1);
      }
    }
    return { total: statusNotes.length, map };
  }, [notes, activeTab]);

  const activeFolderLabel = filter.folderId
    ? folders.find(f => f.id === filter.folderId)?.name ?? "All Notes"
    : "All Notes";

  const handleAddSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (cancelledAddRef.current) {
      cancelledAddRef.current = false;
      return;
    }
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setIsAdding(false);
      return;
    }
    addFolder({
      id: generateId(),
      name: trimmed,
      parentId: null,
    });
    setNewFolderName('');
    setIsAdding(false);
  };

  const handleEditSubmit = (e: React.FormEvent | React.FocusEvent, id: string) => {
    e.preventDefault();
    if (cancelledEditRef.current) {
      cancelledEditRef.current = false;
      return;
    }
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditingFolderId(null);
      return;
    }
    const folder = folders.find(f => f.id === id);
    if (folder && folder.name !== trimmed) {
      updateFolder({ ...folder, name: trimmed });
    }
    setEditingFolderId(null);
  };

  return (
    <aside className="w-full md:w-60 shrink-0 min-w-0 border-b md:border-b-0 md:border-r border-border bg-surface/50 md:overflow-y-auto">
      <div className="p-3.5 sm:p-4 md:p-5 space-y-3 md:space-y-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileExpanded(v => !v)}
            aria-expanded={mobileExpanded}
            className="md:hidden min-h-11 flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-bg border border-border text-xs font-bold uppercase tracking-widest text-text-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="flex items-center gap-2 truncate">
              <FolderOpen size={14} className="shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">{activeFolderLabel}</span>
            </span>
            {mobileExpanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>

          <h2 className="hidden md:flex text-xs font-bold uppercase tracking-widest text-text-4 items-center gap-2">
            <FolderOpen size={14} aria-hidden="true" /> Folders
          </h2>
          <button
            type="button"
            onClick={() => {
              cancelledAddRef.current = false;
              setMobileExpanded(true);
              setIsAdding(true);
            }}
            className="min-w-11 min-h-11 shrink-0 flex items-center justify-center hover:bg-hover rounded-xl text-text-3 hover:text-text transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            title="New Folder"
            aria-label="Create new folder"
          >
            <Plus size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={cn("space-y-1", mobileExpanded ? "block" : "hidden md:block")}>
          <button
            type="button"
            onClick={() => {
              setFolderFilter(null);
              setMobileExpanded(false);
            }}
            aria-pressed={filter.folderId === null}
            className={cn(
              "w-full min-h-11 flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              filter.folderId === null ? "bg-primary/10 text-primary font-bold" : "text-text-3 hover:bg-hover hover:text-text"
            )}
          >
            <span className="flex items-center gap-3 min-w-0 truncate">
              <FolderIcon size={16} className={cn("shrink-0", filter.folderId === null ? "fill-current opacity-20" : "")} aria-hidden="true" />
              <span className="truncate">All Notes</span>
            </span>
            <span className="text-tiny text-text-4 font-bold shrink-0">{tabCountsByFolder.total}</span>
          </button>

          {folders.map(folder => {
            const isEditing = editingFolderId === folder.id;
            const isActive = filter.folderId === folder.id;
            const folderCount = tabCountsByFolder.map.get(folder.id) ?? 0;

            if (isEditing) {
              return (
                <form key={folder.id} onSubmit={(e) => handleEditSubmit(e, folder.id)} className="px-2 py-1">
                  <label htmlFor={`edit-folder-${folder.id}`} className="sr-only">Rename folder</label>
                  <input
                    ref={editInputRef}
                    id={`edit-folder-${folder.id}`}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        cancelledEditRef.current = true;
                        setEditingFolderId(null);
                      }
                    }}
                    onBlur={(e) => handleEditSubmit(e, folder.id)}
                    className="w-full min-h-11 bg-elevated border border-border rounded-lg px-2.5 py-1 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40"
                  />
                </form>
              );
            }

            return (
              <div
                key={folder.id}
                className={cn(
                  "group flex items-center justify-between gap-1 px-2 py-0.5 rounded-lg text-sm transition-all min-w-0",
                  isActive ? "bg-primary/10 text-primary font-bold" : "text-text-3 hover:bg-hover hover:text-text"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setFolderFilter(folder.id);
                    setMobileExpanded(false);
                  }}
                  aria-pressed={isActive}
                  className="flex-1 min-w-0 min-h-11 flex items-center justify-between gap-2 px-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <FolderIcon size={16} className={cn("shrink-0", isActive ? "fill-current opacity-20" : "")} aria-hidden="true" />
                    <span className="truncate">{folder.name}</span>
                  </span>
                  <span className="text-tiny text-text-4 font-bold shrink-0">{folderCount}</span>
                </button>

                <Popover.Root onOpenChange={(open) => { if (!open) setConfirmDeleteId(null); }}>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      aria-label={`Folder options for ${folder.name}`}
                      className="min-w-11 min-h-11 shrink-0 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:bg-bg rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <MoreVertical size={14} aria-hidden="true" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content align="end" className="w-48 max-w-[calc(100vw-2rem)] bg-surface border border-border shadow-xl rounded-xl p-1 z-popover">
                      <button
                        type="button"
                        onClick={() => {
                          cancelledEditRef.current = false;
                          setEditName(folder.name);
                          setEditingFolderId(folder.id);
                        }}
                        className="w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm text-text-3 hover:bg-hover hover:text-text rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Edit2 size={14} aria-hidden="true" /> Rename
                      </button>
                      {confirmDeleteId === folder.id ? (
                        <div className="p-2 space-y-2 border-t border-border/50 mt-1">
                          <p className="text-tiny text-text-3">Delete folder? Notes stay in All Notes.</p>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="flex-1 min-h-11 px-2 py-1 text-tiny font-bold rounded-lg bg-elevated text-text-3 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                removeFolder(folder.id);
                                if (filter.folderId === folder.id) setFolderFilter(null);
                                setConfirmDeleteId(null);
                              }}
                              className="flex-1 min-h-11 px-2 py-1 text-tiny font-bold rounded-lg bg-error text-light-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                            >
                              Confirm
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(folder.id)}
                          className="w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm text-error hover:bg-error/10 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                        >
                          <Trash2 size={14} aria-hidden="true" /> Delete
                        </button>
                      )}
                    </Popover.Content>
                  </Popover.Portal>
                </Popover.Root>
              </div>
            );
          })}

          {isAdding && (
            <form onSubmit={handleAddSubmit} className="px-2 py-1 mt-1">
              <label htmlFor="new-folder-name" className="sr-only">New folder name</label>
              <input
                ref={newInputRef}
                id="new-folder-name"
                placeholder="Folder name..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    cancelledAddRef.current = true;
                    setNewFolderName('');
                    setIsAdding(false);
                  }
                }}
                onBlur={() => handleAddSubmit()}
                className="w-full min-h-11 bg-elevated border border-border rounded-lg px-2.5 py-1 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40"
              />
            </form>
          )}
        </div>
      </div>
    </aside>
  );
}
