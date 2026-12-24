// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Note } from '@/src/features/notes/types';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/src/lib/db', () => {
  const notesMap = new Map<string, Note>();
  const foldersMap = new Map<string, Record<string, unknown>>();
  return {
    saveNote: vi.fn(async (note: Note) => {
      notesMap.set(note.id, note);
    }),
    getNotes: vi.fn(async () => Array.from(notesMap.values())),
    deleteNote: vi.fn(async (id: string) => {
      notesMap.delete(id);
    }),
    saveFolder: vi.fn(async (folder: Record<string, unknown> & { id: string }) => {
      foldersMap.set(folder.id, folder);
    }),
    getFolders: vi.fn(async () => Array.from(foldersMap.values())),
    deleteFolder: vi.fn(async (id: string) => {
      foldersMap.delete(id);
    }),
    __reset: () => {
      notesMap.clear();
      foldersMap.clear();
    },
  };
});

import * as dbMock from '@/src/lib/db';
import { useNotesStore } from '@/src/features/notes/store';
import { useAutoSave } from '@/src/features/notes/hooks/useAutoSave';

const resetDb = (dbMock as unknown as { __reset: () => void }).__reset;

describe('Notes Store & AutoSave Regressions', () => {
  beforeEach(() => {
    resetDb();
    vi.clearAllMocks();
    useNotesStore.setState({
      notes: [],
      folders: [],
      viewMode: 'grid',
      filter: { search: '', tag: null, folderId: null, sort: 'updatedAt', order: 'desc' },
      isLoading: false,
      selectedNoteId: null,
      notePasswords: {},
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('persists folderId updates on locked encrypted notes without clobbering encryptedData', async () => {
    const lockedNote: Note = {
      id: 'enc-1',
      title: '🔒 Encrypted Note',
      content: 'This note is encrypted.',
      tags: [],
      pinned: false,
      isArchived: false,
      isDeleted: false,
      isChecklist: false,
      checklistItems: [],
      createdAt: 1000,
      updatedAt: 1000,
      isEncrypted: true,
      encryptedData: 'KVSECURE:ciphertext',
      folderId: 'folder-a',
    };

    await dbMock.saveNote(lockedNote);
    useNotesStore.setState({ notes: [lockedNote], notePasswords: {} });

    await useNotesStore.getState().moveToFolder('enc-1', 'folder-b');

    const stored = (await dbMock.getNotes()).find((n) => n.id === 'enc-1');
    expect(stored?.folderId).toBe('folder-b');
    expect(stored?.encryptedData).toBe('KVSECURE:ciphertext');
    expect(stored?.title).toBe('🔒 Encrypted Note');
  });

  it('combines folder and tag filters without clearing each other', () => {
    useNotesStore.getState().setFolderFilter('folder-work');
    useNotesStore.getState().setTagFilter('spec');

    const { filter } = useNotesStore.getState();
    expect(filter.folderId).toBe('folder-work');
    expect(filter.tag).toBe('spec');

    useNotesStore.getState().setFolderFilter('folder-personal');
    expect(useNotesStore.getState().filter.tag).toBe('spec');
  });

  it('clears notePasswords and selectedNoteId on removeNote and emptyTrash', async () => {
    const activeNote: Note = {
      id: 'n-1',
      title: 'Active',
      content: 'Body',
      tags: [],
      pinned: false,
      isArchived: false,
      isDeleted: false,
      isChecklist: false,
      checklistItems: [],
      createdAt: 1000,
      updatedAt: 1000,
    };
    const trashedNote: Note = { ...activeNote, id: 'n-2', title: 'Trash', isDeleted: true };

    await dbMock.saveNote(activeNote);
    await dbMock.saveNote(trashedNote);
    useNotesStore.setState({
      notes: [activeNote, trashedNote],
      notePasswords: { 'n-1': 'pw1', 'n-2': 'pw2' },
      selectedNoteId: 'n-2',
    });

    await useNotesStore.getState().emptyTrash();
    expect(useNotesStore.getState().notes.map((n) => n.id)).toEqual(['n-1']);
    expect(useNotesStore.getState().notePasswords['n-2']).toBeUndefined();
    expect(useNotesStore.getState().selectedNoteId).toBeNull();

    useNotesStore.setState({ selectedNoteId: 'n-1' });
    await useNotesStore.getState().removeNote('n-1');
    expect(useNotesStore.getState().notePasswords['n-1']).toBeUndefined();
    expect(useNotesStore.getState().selectedNoteId).toBeNull();
  });

  it('useAutoSave skips initial render save and flushes pending edits immediately', async () => {
    vi.useFakeTimers();
    const onSave = vi.fn(async () => {});
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);
    let latestFlush: () => Promise<void> = async () => {};
    let latestStatus = 'saved';

    function Harness({ value, id }: { value: { text: string }; id: string }) {
      const { status, flush } = useAutoSave(value, onSave, 1500, id, true);
      latestFlush = flush;
      latestStatus = status;
      return null;
    }

    try {
      await act(async () => {
        root.render(React.createElement(Harness, { value: { text: 'initial' }, id: 'note-1' }));
      });
      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
      expect(onSave).not.toHaveBeenCalled();

      const updated = { text: 'edited' };
      await act(async () => {
        root.render(React.createElement(Harness, { value: updated, id: 'note-1' }));
      });
      expect(onSave).not.toHaveBeenCalled();

      await act(async () => {
        await latestFlush();
      });
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith(updated);
      expect(latestStatus).toBe('saved');

      // Switching identity resets baseline without saving prior note data
      await act(async () => {
        root.render(React.createElement(Harness, { value: { text: 'second' }, id: 'note-2' }));
        vi.advanceTimersByTime(3000);
      });
      expect(onSave).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
