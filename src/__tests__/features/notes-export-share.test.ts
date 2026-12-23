import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  sanitizeFilename,
  isNoteLocked,
  noteToMarkdown,
  noteToPlainText,
  noteToHtml,
  noteToJson,
  notesBackupToJson,
  sanitizeNoteForBackup,
  buildNoteDownload,
  downloadNoteArtifact,
  exportNotesZip,
  shareNote,
  parseImportedNotesFile,
} from '@/src/features/notes/export';
import { Note, Folder } from '@/src/features/notes/types';
import { blobManager } from '@/src/lib/blob-manager';
import { workerManager } from '@/src/workers/manager';

const sampleFolder: Folder = {
  id: 'folder-1',
  name: 'Work / Specs',
  parentId: null,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const sampleNote: Note = {
  id: 'note-1',
  title: 'Architecture: Notes Export & Share',
  content: 'Hello **world**!\n\n- Point A\n- Point B',
  tags: ['design', 'privacy'],
  pinned: true,
  isArchived: false,
  isDeleted: false,
  isChecklist: false,
  checklistItems: [],
  createdAt: 1700000000000,
  updatedAt: 1700001000000,
  folderId: 'folder-1',
};

const checklistNote: Note = {
  id: 'note-2',
  title: 'Release Checklist',
  content: '',
  tags: ['qa'],
  pinned: false,
  isArchived: false,
  isDeleted: false,
  isChecklist: true,
  checklistItems: [
    { id: 'c1', text: 'Run typecheck', checked: true },
    { id: 'c2', text: 'Verify mobile layout', checked: false },
  ],
  createdAt: 1700000000000,
  updatedAt: 1700002000000,
  folderId: null,
};

const encryptedNote: Note = {
  id: 'note-3',
  title: 'Secret Unlocked Title',
  content: 'Top secret plaintext in memory',
  tags: ['secret'],
  pinned: false,
  isArchived: false,
  isDeleted: false,
  isChecklist: false,
  checklistItems: [],
  createdAt: 1700000000000,
  updatedAt: 1700003000000,
  isEncrypted: true,
  encryptedData: 'KVSECURE:abc123payload',
  folderId: null,
};

describe('Notes Export & Share', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sanitizes filenames safely and handles empty input', () => {
    expect(sanitizeFilename('Q1/Q2: Spec*?"<>| Notes')).toBe('Q1-Q2-Spec-Notes');
    expect(sanitizeFilename('   ---   ')).toBe('untitled-note');
    expect(sanitizeFilename('')).toBe('untitled-note');
  });

  it('detects locked vs unlocked encrypted notes accurately', () => {
    expect(isNoteLocked(sampleNote, {})).toBe(false);
    expect(isNoteLocked(encryptedNote, {})).toBe(true);
    expect(isNoteLocked(encryptedNote, { 'note-3': 'pw123' })).toBe(false);
  });

  it('serializes markdown with frontmatter and checklist syntax, and blocks locked notes', () => {
    const md = noteToMarkdown(sampleNote, { folderName: sampleFolder.name });
    expect(md).toContain('title: "Architecture: Notes Export & Share"');
    expect(md).toContain('tags: ["design", "privacy"]');
    expect(md).toContain('folder: "Work / Specs"');
    expect(md).toContain('# Architecture: Notes Export & Share');
    expect(md).toContain('Hello **world**!');

    const checklistMd = noteToMarkdown(checklistNote);
    expect(checklistMd).toContain('type: checklist');
    expect(checklistMd).toContain('- [x] Run typecheck');
    expect(checklistMd).toContain('- [ ] Verify mobile layout');

    expect(() => noteToMarkdown(encryptedNote, { notePasswords: {} })).toThrow(/Unlock/);
  });

  it('serializes plain text cleanly and blocks locked notes', () => {
    const txt = noteToPlainText(checklistNote);
    expect(txt).toContain('Release Checklist');
    expect(txt).toContain('[x] Run typecheck');
    expect(txt).toContain('[ ] Verify mobile layout');

    expect(() => noteToPlainText(encryptedNote, { notePasswords: {} })).toThrow(/Unlock/);
  });

  it('renders XSS-safe standalone HTML documents', async () => {
    const xssNote: Note = {
      ...sampleNote,
      title: '<script>alert(1)</script>Safe Title',
      content: 'Hello <img src="x" onerror="alert(1)"> [link](javascript:alert(1))',
    };
    const html = await noteToHtml(xssNote);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;Safe Title');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('onerror=');
    expect(html).not.toContain('javascript:');
  });

  it('strips decrypted in-memory plaintext from encrypted notes in JSON backups', () => {
    const sanitized = sanitizeNoteForBackup(encryptedNote);
    expect(sanitized.isEncrypted).toBe(true);
    expect(sanitized.encryptedData).toBe('KVSECURE:abc123payload');
    expect(sanitized.title).toBe('🔒 Encrypted Note');
    expect(sanitized.content).not.toContain('Top secret plaintext');
    expect(sanitized.tags).toEqual([]);

    const backup = JSON.parse(notesBackupToJson([sampleNote, encryptedNote], [sampleFolder]));
    expect(backup.app).toBe('karuvilab-notes');
    expect(backup.version).toBe(1);
    expect(backup.folders).toHaveLength(1);
    expect(backup.notes).toHaveLength(2);
    expect(backup.notes[1].content).toBe('This note is encrypted.');

    const single = JSON.parse(noteToJson(encryptedNote));
    expect(single.note.content).toBe('This note is encrypted.');
  });

  it('builds downloads for every format and delegates to blobManager.download', async () => {
    const mdArtifact = await buildNoteDownload(sampleNote, 'md', { folderName: sampleFolder.name });
    expect(mdArtifact.filename).toBe('Architecture-Notes-Export-Share.md');
    expect(mdArtifact.mimeType).toContain('text/markdown');

    const jsonLocked = await buildNoteDownload(encryptedNote, 'json', { notePasswords: {} });
    expect(jsonLocked.filename).toContain('-encrypted.json');

    const downloadSpy = vi.spyOn(blobManager, 'download').mockImplementation(() => {});
    downloadNoteArtifact(mdArtifact.content, mdArtifact.filename, mdArtifact.mimeType);
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0]?.[1]).toBe('Architecture-Notes-Export-Share.md');
  });

  it('exports Markdown ZIP via workerManager.runZip, skips locked notes, and honors AbortSignal', async () => {
    const runZipSpy = vi
      .spyOn(workerManager, 'runZip')
      .mockResolvedValue(new Uint8Array([80, 75, 3, 4]));

    const duplicateNote: Note = {
      ...sampleNote,
      id: 'note-dup',
    };

    const result = await exportNotesZip(
      [sampleNote, duplicateNote, checklistNote, encryptedNote],
      [sampleFolder],
      {}
    );

    expect(result.exportedCount).toBe(3);
    expect(result.skippedEncryptedCount).toBe(1);
    expect(result.filename).toMatch(/^karuvilab-notes-\d{4}-\d{2}-\d{2}\.zip$/);

    const passedFiles = runZipSpy.mock.calls[0]?.[0] as Record<string, Uint8Array>;
    expect(Object.keys(passedFiles)).toEqual([
      'Work-Specs/Architecture-Notes-Export-Share.md',
      'Work-Specs/Architecture-Notes-Export-Share-2.md',
      'Release-Checklist.md',
    ]);

    const controller = new AbortController();
    controller.abort();
    await expect(
      exportNotesZip([sampleNote], [sampleFolder], {}, controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('handles Web Share API availability, file sharing, cancellation, and ciphertext sharing', async () => {
    vi.stubGlobal('navigator', {});
    const unsupported = await shareNote(sampleNote, 'system');
    expect(unsupported.status).toBe('unsupported');

    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    vi.stubGlobal('navigator', { share: shareMock, canShare: canShareMock });

    const sharedFile = await shareNote(sampleNote, 'file');
    expect(sharedFile.status).toBe('shared');
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: sampleNote.title,
        files: expect.any(Array),
      })
    );

    const sharedCipher = await shareNote(encryptedNote, 'ciphertext');
    expect(sharedCipher.status).toBe('shared');
    expect(shareMock).toHaveBeenLastCalledWith({
      title: 'Encrypted KV Note',
      text: 'KVSECURE:abc123payload',
    });

    const abortErr = new Error('User cancelled');
    abortErr.name = 'AbortError';
    shareMock.mockRejectedValueOnce(abortErr);
    const cancelled = await shareNote(sampleNote, 'system');
    expect(cancelled.status).toBe('cancelled');
  });

  it('parses JSON backups, Markdown frontmatter/checklists, and plain text on import', () => {
    const jsonString = notesBackupToJson([sampleNote, checklistNote], [sampleFolder]);
    const parsedJson = parseImportedNotesFile(jsonString, 'backup.json');
    expect(parsedJson.sourceFormat).toBe('json');
    expect(parsedJson.folders).toHaveLength(1);
    expect(parsedJson.notes).toHaveLength(2);
    expect(parsedJson.notes[0]?.folderId).toBe(parsedJson.folders[0]?.id);

    const mdString = noteToMarkdown(checklistNote);
    const parsedMd = parseImportedNotesFile(mdString, 'checklist.md');
    expect(parsedMd.sourceFormat).toBe('md');
    expect(parsedMd.notes[0]?.isChecklist).toBe(true);
    expect(parsedMd.notes[0]?.checklistItems).toHaveLength(2);
    expect(parsedMd.notes[0]?.checklistItems[0]?.checked).toBe(true);
    expect(parsedMd.notes[0]?.tags).toEqual(['qa']);

    const parsedTxt = parseImportedNotesFile('Plain line 1\nPlain line 2', 'quick-note.txt');
    expect(parsedTxt.sourceFormat).toBe('txt');
    expect(parsedTxt.notes[0]?.title).toBe('quick-note');
    expect(parsedTxt.notes[0]?.content).toBe('Plain line 1\nPlain line 2');

    expect(() => parseImportedNotesFile('{"bad":true}', 'broken.json')).toThrow();
  });
});
