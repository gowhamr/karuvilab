import React, { useState } from 'react';
import { useNotesStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { Folder as FolderIcon, Plus, MoreVertical, Trash2, Edit2, FolderOpen } from 'lucide-react';
import { generateId } from '../utils';
import { cn } from '@/src/lib/utils';
import * as Popover from '@radix-ui/react-popover';

export function FolderSidebar() {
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

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    addFolder({
      id: generateId(),
      name: newFolderName.trim(),
      parentId: null,
    });
    setNewFolderName('');
    setIsAdding(false);
  };

  const handleEditSubmit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditingFolderId(null);
      return;
    }
    const folder = folders.find(f => f.id === id);
    if (folder) {
      updateFolder({ ...folder, name: editName.trim() });
    }
    setEditingFolderId(null);
  };

  return (
    <aside className="w-full md:w-64 flex-shrink-0 border-b md:border-b-0 md:border-r border-border bg-surface/50 overflow-y-auto">
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-widest text-text-4 flex items-center gap-2">
            <FolderOpen size={14} aria-hidden="true" /> Folders
          </h2>
          <button 
            type="button"
            onClick={() => setIsAdding(true)}
            className="min-w-11 min-h-11 flex items-center justify-center hover:bg-hover rounded-xl text-text-3 hover:text-text transition-colors"
            title="New Folder"
            aria-label="Create new folder"
          >
            <Plus size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setFolderFilter(null)}
            aria-pressed={filter.folderId === null}
            className={cn(
              "w-full min-h-11 flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all text-left",
              filter.folderId === null ? "bg-primary/10 text-primary font-bold" : "text-text-3 hover:bg-hover hover:text-text"
            )}
          >
            <FolderIcon size={16} className={filter.folderId === null ? "fill-current opacity-20" : ""} aria-hidden="true" />
            All Notes
          </button>

          {folders.map(folder => {
            const isEditing = editingFolderId === folder.id;
            const isActive = filter.folderId === folder.id;

            if (isEditing) {
              return (
                <form key={folder.id} onSubmit={(e) => handleEditSubmit(e, folder.id)} className="px-3 py-1">
                  <label htmlFor={`edit-folder-${folder.id}`} className="sr-only">Rename folder</label>
                  <input
                    id={`edit-folder-${folder.id}`}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={(e) => handleEditSubmit(e, folder.id)}
                    className="w-full min-h-11 bg-elevated border border-border rounded px-2 py-1 text-sm outline-none focus:border-primary"
                  />
                </form>
              );
            }

            return (
              <div 
                key={folder.id}
                className={cn(
                  "group flex items-center justify-between px-3 py-1 rounded-lg text-sm transition-all",
                  isActive ? "bg-primary/10 text-primary font-bold" : "text-text-3 hover:bg-hover hover:text-text"
                )}
              >
                <button 
                  type="button"
                  onClick={() => setFolderFilter(folder.id)}
                  aria-pressed={isActive}
                  className="flex-1 min-h-11 flex items-center gap-3 text-left truncate"
                >
                  <FolderIcon size={16} className={isActive ? "fill-current opacity-20" : ""} aria-hidden="true" />
                  <span className="truncate">{folder.name}</span>
                </button>
                
                <Popover.Root onOpenChange={(open) => { if (!open) setConfirmDeleteId(null); }}>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      aria-label={`Folder options for ${folder.name}`}
                      className="min-w-11 min-h-11 flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:bg-bg rounded-lg transition-all"
                    >
                      <MoreVertical size={14} aria-hidden="true" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Content align="end" className="w-48 bg-surface border border-border shadow-xl rounded-xl p-1 z-popover">
                      <button 
                        type="button"
                        onClick={() => {
                          setEditName(folder.name);
                          setEditingFolderId(folder.id);
                        }}
                        className="w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm text-text-3 hover:bg-hover hover:text-text rounded-lg transition-colors"
                      >
                        <Edit2 size={14} aria-hidden="true" /> Rename
                      </button>
                      {confirmDeleteId === folder.id ? (
                        <div className="p-2 space-y-2 border-t border-border/50 mt-1">
                          <p className="text-tiny text-text-3">Delete folder? Notes inside will stay in All Notes.</p>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="flex-1 min-h-11 px-2 py-1 text-tiny font-bold rounded-lg bg-elevated text-text-3 hover:text-text"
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
                              className="flex-1 min-h-11 px-2 py-1 text-tiny font-bold rounded-lg bg-error text-light-text"
                            >
                              Confirm
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button 
                          type="button"
                          onClick={() => setConfirmDeleteId(folder.id)}
                          className="w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm text-error hover:bg-error/10 rounded-lg transition-colors"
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
            <form onSubmit={handleAddSubmit} className="px-3 py-1 mt-2">
              <label htmlFor="new-folder-name" className="sr-only">New folder name</label>
              <input
                id="new-folder-name"
                placeholder="Folder name..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onBlur={() => { if (!newFolderName.trim()) setIsAdding(false); }}
                className="w-full min-h-11 bg-elevated border border-border rounded px-2 py-1 text-sm outline-none focus:border-primary"
              />
            </form>
          )}
        </div>
      </div>
    </aside>
  );
}
