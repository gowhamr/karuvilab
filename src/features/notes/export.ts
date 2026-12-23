import { Note, Folder, ChecklistItem } from './types';
import { blobManager } from '@/src/lib/blob-manager';
import { parseAndSanitizeMarkdown, sanitizeHtml } from '@/src/lib/security';
import { workerManager } from '@/src/workers/manager';
import { generateId } from './utils';

export type NoteExportFormat = 'md' | 'txt' | 'html' | 'json';
export type ShareNoteMode = 'system' | 'file' | 'ciphertext';

export interface NoteBackupPayload {
  app: 'karuvilab-notes';
  version: 1;
  exportedAt: string;
  folders: Folder[];
  notes: Note[];
}

export interface SingleNoteBackupPayload {
  app: 'karuvilab-notes';
  version: 1;
  exportedAt: string;
  folderName: string | null;
  note: Note;
}

export interface ZipExportResult {
  blob: Blob;
  filename: string;
  exportedCount: number;
  skippedEncryptedCount: number;
}

export interface ParsedNotesImport {
  notes: Omit<Note, 'createdAt' | 'updatedAt'>[];
  folders: Omit<Folder, 'createdAt' | 'updatedAt'>[];
  sourceFormat: 'json' | 'md' | 'txt';
}

export interface ShareResult {
  status: 'shared' | 'cancelled' | 'unsupported' | 'error';
  message?: string;
}

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|&\u0000-\u001f]+/g;

/**
 * Checks whether an encrypted note is currently locked (no session password in memory).
 */
export function isNoteLocked(note: Note, notePasswords: Record<string, string>): boolean {
  return Boolean(note.isEncrypted && !notePasswords[note.id]);
}

/**
 * Produces a filesystem-safe filename stem from a note or folder title.
 */
export function sanitizeFilename(rawName: string, fallback = 'untitled-note'): string {
  const cleaned = rawName
    .trim()
    .replace(INVALID_FILENAME_CHARS, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return cleaned || fallback;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeYamlString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function checklistToMarkdown(items: ChecklistItem[]): string {
  if (items.length === 0) return '';
  return items
    .map((item) => `- [${item.checked ? 'x' : ' '}] ${item.text}`)
    .join('\n');
}

function checklistToPlainText(items: ChecklistItem[]): string {
  if (items.length === 0) return '';
  return items
    .map((item) => `[${item.checked ? 'x' : ' '}] ${item.text}`)
    .join('\n');
}

function throwIfLocked(note: Note, notePasswords?: Record<string, string>): void {
  if (note.isEncrypted && notePasswords && !notePasswords[note.id]) {
    throw new Error('Unlock this encrypted note before exporting plaintext content.');
  }
}

/**
 * Serializes an unlocked or plaintext note to clean Markdown with optional YAML frontmatter.
 */
export function noteToMarkdown(
  note: Note,
  options?: {
    folderName?: string | null | undefined;
    includeFrontmatter?: boolean | undefined;
    notePasswords?: Record<string, string> | undefined;
  }
): string {
  throwIfLocked(note, options?.notePasswords);

  const title = note.title.trim() || 'Untitled Note';
  const body = note.isChecklist
    ? checklistToMarkdown(note.checklistItems)
    : note.content.trimEnd();

  const lines: string[] = [];

  if (options?.includeFrontmatter !== false) {
    lines.push('---');
    lines.push(`title: ${escapeYamlString(title)}`);
    if (note.tags.length > 0) {
      lines.push(`tags: [${note.tags.map((t) => escapeYamlString(t)).join(', ')}]`);
    }
    if (options?.folderName) {
      lines.push(`folder: ${escapeYamlString(options.folderName)}`);
    }
    if (note.isChecklist) {
      lines.push('type: checklist');
    }
    lines.push(`createdAt: ${new Date(note.createdAt).toISOString()}`);
    lines.push(`updatedAt: ${new Date(note.updatedAt).toISOString()}`);
    lines.push('---', '');
  }

  lines.push(`# ${title}`);
  if (body) {
    lines.push('', body);
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Serializes an unlocked or plaintext note to clean plain text.
 */
export function noteToPlainText(
  note: Note,
  options?: { folderName?: string | null | undefined; notePasswords?: Record<string, string> | undefined }
): string {
  throwIfLocked(note, options?.notePasswords);

  const title = note.title.trim() || 'Untitled Note';
  const body = note.isChecklist
    ? checklistToPlainText(note.checklistItems)
    : note.content.trimEnd();

  const header: string[] = [title, '='.repeat(Math.min(title.length, 60))];
  if (options?.folderName) {
    header.push(`Folder: ${options.folderName}`);
  }
  if (note.tags.length > 0) {
    header.push(`Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`);
  }

  return body ? `${header.join('\n')}\n\n${body}\n` : `${header.join('\n')}\n`;
}

/**
 * Serializes an unlocked or plaintext note into a sanitized standalone HTML document.
 */
export async function noteToHtml(
  note: Note,
  options?: { folderName?: string | null | undefined; notePasswords?: Record<string, string> | undefined }
): Promise<string> {
  throwIfLocked(note, options?.notePasswords);

  const title = note.title.trim() || 'Untitled Note';
  const safeTitle = escapeHtml(title);

  let rawBodyHtml = '';
  if (note.isChecklist) {
    const itemsHtml = note.checklistItems
      .map((item) => {
        const checkedMark = item.checked ? '&#9745;' : '&#9744;';
        const textStyle = item.checked ? ' style="text-decoration:line-through;color:#64748b;"' : '';
        return `<li><span>${checkedMark}</span> <span${textStyle}>${escapeHtml(item.text || '(empty item)')}</span></li>`;
      })
      .join('\n');
    rawBodyHtml = sanitizeHtml(`<ul class="checklist">${itemsHtml}</ul>`);
  } else {
    rawBodyHtml = await parseAndSanitizeMarkdown(note.content || '');
  }

  const metaParts: string[] = [];
  if (options?.folderName) {
    metaParts.push(`<span>Folder: ${escapeHtml(options.folderName)}</span>`);
  }
  metaParts.push(`<span>Updated: ${escapeHtml(new Date(note.updatedAt).toLocaleString())}</span>`);

  const tagsHtml = note.tags.length > 0
    ? `<div class="tags">${note.tags.map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`).join('')}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle} — KaruviLab Notes</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      max-width: 780px;
      margin: 40px auto;
      padding: 0 20px;
      line-height: 1.65;
      color: #0f172a;
      background: #ffffff;
    }
    @media (prefers-color-scheme: dark) {
      body { color: #f8fafc; background: #090d16; }
      .meta { color: #94a3b8; border-color: #1e293b; }
      .tag { background: #1e293b; color: #60a5fa; }
      pre, code { background: #111827; }
      blockquote { border-color: #2563eb; color: #cbd5e1; }
    }
    h1 { font-size: 2rem; margin-bottom: 0.4rem; line-height: 1.2; }
    .meta { font-size: 0.85rem; color: #475569; border-bottom: 1px solid #e2e8f0; padding-bottom: 1rem; margin-bottom: 1.5rem; display: flex; gap: 1rem; flex-wrap: wrap; }
    .tags { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
    .tag { font-size: 0.75rem; font-weight: 600; padding: 0.2rem 0.6rem; border-radius: 999px; background: #eff6ff; color: #1d4ed8; }
    .checklist { list-style: none; padding-left: 0; }
    .checklist li { padding: 0.35rem 0; display: flex; gap: 0.5rem; align-items: baseline; }
    pre { padding: 1rem; border-radius: 12px; overflow-x: auto; background: #f1f5f9; }
    code { padding: 0.15rem 0.35rem; border-radius: 6px; background: #f1f5f9; font-size: 0.9em; }
    pre code { padding: 0; background: transparent; }
    blockquote { border-left: 3px solid #2563eb; margin: 1rem 0; padding-left: 1rem; color: #475569; }
    img { max-width: 100%; height: auto; border-radius: 12px; }
  </style>
</head>
<body>
  <article>
    <h1>${safeTitle}</h1>
    <div class="meta">${metaParts.join('')}</div>
    ${tagsHtml}
    <main>${rawBodyHtml || '<p><em>Empty note</em></p>'}</main>
  </article>
</body>
</html>
`;
}

/**
 * Strips decrypted in-memory fields from encrypted notes so backups never leak unlocked plaintext.
 */
export function sanitizeNoteForBackup(note: Note): Note {
  if (!note.isEncrypted) {
    return { ...note };
  }

  return {
    ...note,
    title: '🔒 Encrypted Note',
    content: 'This note is encrypted.',
    tags: [],
    isChecklist: false,
    checklistItems: [],
  };
}

/**
 * Serializes a single note (and optional folder name) into a lossless JSON backup string.
 */
export function noteToJson(note: Note, folderName: string | null = null): string {
  const payload: SingleNoteBackupPayload = {
    app: 'karuvilab-notes',
    version: 1,
    exportedAt: new Date().toISOString(),
    folderName,
    note: sanitizeNoteForBackup(note),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Serializes a collection of notes and folders into a KaruviLab JSON backup string.
 */
export function notesBackupToJson(notes: Note[], folders: Folder[]): string {
  const payload: NoteBackupPayload = {
    app: 'karuvilab-notes',
    version: 1,
    exportedAt: new Date().toISOString(),
    folders: folders.map((f) => ({ ...f })),
    notes: notes.map(sanitizeNoteForBackup),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Triggers a client-side file download via blobManager (KL-01 compliant).
 */
export function downloadNoteArtifact(content: string | Blob, filename: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  blobManager.download(blob, filename);
}

/**
 * Builds a single-note download Blob/content and filename for the chosen format.
 */
export async function buildNoteDownload(
  note: Note,
  format: NoteExportFormat,
  options?: { folderName?: string | null | undefined; notePasswords?: Record<string, string> | undefined }
): Promise<{ filename: string; content: string; mimeType: string }> {
  const stem = sanitizeFilename(note.title || '', 'untitled-note');

  switch (format) {
    case 'md':
      return {
        filename: `${stem}.md`,
        content: noteToMarkdown(note, options),
        mimeType: 'text/markdown;charset=utf-8',
      };
    case 'txt':
      return {
        filename: `${stem}.txt`,
        content: noteToPlainText(note, options),
        mimeType: 'text/plain;charset=utf-8',
      };
    case 'html':
      return {
        filename: `${stem}.html`,
        content: await noteToHtml(note, options),
        mimeType: 'text/html;charset=utf-8',
      };
    case 'json':
      return {
        filename: `${stem}${note.isEncrypted ? '-encrypted' : ''}.json`,
        content: noteToJson(note, options?.folderName ?? null),
        mimeType: 'application/json;charset=utf-8',
      };
  }
}

/**
 * Bundles unlocked/plaintext notes into a ZIP archive of Markdown files via Web Worker (PERF-01, KL-05).
 */
export async function exportNotesZip(
  notes: Note[],
  folders: Folder[],
  notePasswords: Record<string, string>,
  signal?: AbortSignal
): Promise<ZipExportResult> {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }

  const folderMap = new Map<string, string>(
    folders.map((folder) => [folder.id, sanitizeFilename(folder.name, 'folder')])
  );
  const usedPaths = new Set<string>();
  const zipData: Record<string, Uint8Array> = {};
  const encoder = new TextEncoder();

  let exportedCount = 0;
  let skippedEncryptedCount = 0;

  for (const note of notes) {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }

    if (isNoteLocked(note, notePasswords)) {
      skippedEncryptedCount += 1;
      continue;
    }

    const folderName = note.folderId ? folders.find((f) => f.id === note.folderId)?.name ?? null : null;
    const markdown = noteToMarkdown(note, { folderName, notePasswords });
    const folderDir = note.folderId ? folderMap.get(note.folderId) : undefined;
    const baseStem = sanitizeFilename(note.title || '', 'untitled-note');

    let candidatePath = folderDir ? `${folderDir}/${baseStem}.md` : `${baseStem}.md`;
    let suffix = 2;
    while (usedPaths.has(candidatePath.toLowerCase())) {
      candidatePath = folderDir
        ? `${folderDir}/${baseStem}-${suffix}.md`
        : `${baseStem}-${suffix}.md`;
      suffix += 1;
    }
    usedPaths.add(candidatePath.toLowerCase());
    zipData[candidatePath] = encoder.encode(markdown);
    exportedCount += 1;
  }

  if (exportedCount === 0) {
    throw new Error(
      skippedEncryptedCount > 0
        ? 'All selected notes are locked. Unlock them or use JSON Backup instead.'
        : 'No notes available to export.'
    );
  }

  const zipBytes = await workerManager.runZip(zipData, undefined, signal);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });

  return {
    blob,
    filename: `karuvilab-notes-${dateStamp}.zip`,
    exportedCount,
    skippedEncryptedCount,
  };
}

/**
 * Checks whether the Web Share API is available in the current browser context.
 */
export function canUseWebShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/**
 * Shares a note via the native Web Share API (file or text), handling user cancellation cleanly.
 */
export async function shareNote(
  note: Note,
  mode: ShareNoteMode,
  options?: { folderName?: string | null | undefined; notePasswords?: Record<string, string> | undefined }
): Promise<ShareResult> {
  if (!canUseWebShare()) {
    return { status: 'unsupported', message: 'System sharing is not supported in this browser.' };
  }

  try {
    if (mode === 'ciphertext') {
      if (!note.encryptedData) {
        return { status: 'error', message: 'Note does not contain encrypted ciphertext.' };
      }
      await navigator.share({
        title: 'Encrypted KV Note',
        text: note.encryptedData,
      });
      return { status: 'shared' };
    }

    throwIfLocked(note, options?.notePasswords);
    const title = note.title.trim() || 'Untitled Note';
    const markdown = noteToMarkdown(note, {
      folderName: options?.folderName,
      includeFrontmatter: false,
      notePasswords: options?.notePasswords,
    });

    if (mode === 'file' && typeof File !== 'undefined') {
      const file = new File([markdown], `${sanitizeFilename(title)}.md`, { type: 'text/markdown' });
      const canShareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({ title, files: [file] });
        return { status: 'shared' };
      }
    }

    await navigator.share({
      title,
      text: noteToPlainText(note, options),
    });
    return { status: 'shared' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Unable to share note.',
    };
  }
}

function normalizeImportedNote(raw: unknown): Omit<Note, 'createdAt' | 'updatedAt'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.title !== 'string' && typeof record.content !== 'string') {
    return null;
  }

  const checklistItems: ChecklistItem[] = Array.isArray(record.checklistItems)
    ? record.checklistItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          id: typeof item.id === 'string' && item.id ? item.id : generateId(),
          text: typeof item.text === 'string' ? item.text : '',
          checked: Boolean(item.checked),
        }))
    : [];

  const isEncrypted = Boolean(record.isEncrypted && typeof record.encryptedData === 'string');

  const note: Omit<Note, 'createdAt' | 'updatedAt'> = {
    id: generateId(),
    title: typeof record.title === 'string' ? record.title : 'Untitled Note',
    content: typeof record.content === 'string' ? record.content : '',
    tags: Array.isArray(record.tags)
      ? record.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [],
    pinned: Boolean(record.pinned),
    isArchived: Boolean(record.isArchived),
    isDeleted: false,
    isChecklist: Boolean(record.isChecklist),
    checklistItems,
    folderId: typeof record.folderId === 'string' ? record.folderId : null,
  };

  if (isEncrypted) {
    note.isEncrypted = true;
    note.encryptedData = record.encryptedData as string;
  }

  return note;
}

function parseMarkdownFrontmatter(text: string): {
  title: string | undefined;
  tags: string[];
  isChecklist: boolean;
  body: string;
} {
  const normalized = text.replace(/\r\n/g, '\n');
  let body = normalized;
  let title: string | undefined;
  let tags: string[] = [];
  let isChecklist = false;

  if (normalized.startsWith('---\n')) {
    const endIdx = normalized.indexOf('\n---\n', 4);
    if (endIdx !== -1) {
      const frontmatter = normalized.slice(4, endIdx);
      body = normalized.slice(endIdx + 5).trimStart();
      for (const line of frontmatter.split('\n')) {
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) continue;
        const key = line.slice(0, colonIdx).trim();
        const rawValue = line.slice(colonIdx + 1).trim();
        if (key === 'title') {
          title = rawValue.replace(/^["']|["']$/g, '').replace(/\\"/g, '"');
        } else if (key === 'tags' && rawValue.startsWith('[') && rawValue.endsWith(']')) {
          tags = rawValue
            .slice(1, -1)
            .split(',')
            .map((t) => t.trim().replace(/^["']|["']$/g, '').toLowerCase())
            .filter(Boolean);
        } else if (key === 'type' && rawValue === 'checklist') {
          isChecklist = true;
        }
      }
    }
  }

  const h1Match = body.match(/^#\s+(.+?)(?:\n+|$)/);
  if (h1Match && h1Match[1]) {
    if (!title) {
      title = h1Match[1].trim();
      body = body.slice(h1Match[0].length);
    } else if (h1Match[1].trim() === title.trim()) {
      body = body.slice(h1Match[0].length);
    }
  }

  return { title, tags, isChecklist, body: body.trim() };
}

/**
 * Parses an imported .json backup, single-note .json, .md, or .txt file into notes and folders.
 */
export function parseImportedNotesFile(fileText: string, filename: string): ParsedNotesImport {
  const ext = filename.split('.').pop()?.toLowerCase();

  if (ext === 'json') {
    const parsed: unknown = JSON.parse(fileText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON note backup format.');
    }
    const obj = parsed as Record<string, unknown>;

    // Single-note export wrapper
    if (obj.note && typeof obj.note === 'object') {
      const single = normalizeImportedNote(obj.note);
      if (!single) throw new Error('Invalid single-note JSON structure.');
      return { notes: [{ ...single, folderId: null }], folders: [], sourceFormat: 'json' };
    }

    // Full backup wrapper or raw array
    const rawNotes = Array.isArray(parsed) ? parsed : Array.isArray(obj.notes) ? obj.notes : null;
    if (!rawNotes) {
      throw new Error('JSON file does not contain a notes list.');
    }

    const folderIdMap = new Map<string, string>();
    const folders: Omit<Folder, 'createdAt' | 'updatedAt'>[] = [];

    if (Array.isArray(obj.folders)) {
      for (const rawFolder of obj.folders) {
        if (!rawFolder || typeof rawFolder !== 'object') continue;
        const folderRec = rawFolder as Record<string, unknown>;
        if (typeof folderRec.id === 'string' && typeof folderRec.name === 'string' && folderRec.name.trim()) {
          const newId = generateId();
          folderIdMap.set(folderRec.id, newId);
          folders.push({
            id: newId,
            name: folderRec.name.trim(),
            parentId: null,
            ...(typeof folderRec.color === 'string' ? { color: folderRec.color } : {}),
          });
        }
      }
    }

    const notes: Omit<Note, 'createdAt' | 'updatedAt'>[] = [];
    for (const rawNote of rawNotes) {
      const normalized = normalizeImportedNote(rawNote);
      if (!normalized) continue;
      const mappedFolderId = normalized.folderId ? (folderIdMap.get(normalized.folderId) ?? null) : null;
      notes.push({ ...normalized, folderId: mappedFolderId });
    }

    if (notes.length === 0) {
      throw new Error('No valid notes found in the JSON file.');
    }

    return { notes, folders, sourceFormat: 'json' };
  }

  const fallbackTitle = filename.replace(/\.[^/.]+$/, '') || 'Imported Note';
  if (ext === 'md' || ext === 'markdown') {
    const { title, tags, isChecklist, body } = parseMarkdownFrontmatter(fileText);
    const lines = body.split('\n').filter((l) => l.trim().length > 0);
    const looksLikeChecklist =
      isChecklist || (lines.length > 0 && lines.every((l) => /^-\s+\[[ xX]\]\s+/.test(l)));

    if (looksLikeChecklist) {
      const checklistItems: ChecklistItem[] = lines.map((line) => {
        const match = line.match(/^-\s+\[([ xX])\]\s*(.*)$/);
        return {
          id: generateId(),
          checked: Boolean(match && match[1]?.toLowerCase() === 'x'),
          text: match ? (match[2] ?? '').trim() : line.trim(),
        };
      });
      return {
        sourceFormat: 'md',
        folders: [],
        notes: [{
          id: generateId(),
          title: title || fallbackTitle,
          content: '',
          tags,
          pinned: false,
          isArchived: false,
          isDeleted: false,
          isChecklist: true,
          checklistItems,
          folderId: null,
        }],
      };
    }

    return {
      sourceFormat: 'md',
      folders: [],
      notes: [{
        id: generateId(),
        title: title || fallbackTitle,
        content: body,
        tags,
        pinned: false,
        isArchived: false,
        isDeleted: false,
        isChecklist: false,
        checklistItems: [],
        folderId: null,
      }],
    };
  }

  return {
    sourceFormat: 'txt',
    folders: [],
    notes: [{
      id: generateId(),
      title: fallbackTitle,
      content: fileText.replace(/\r\n/g, '\n').trimEnd(),
      tags: [],
      pinned: false,
      isArchived: false,
      isDeleted: false,
      isChecklist: false,
      checklistItems: [],
      folderId: null,
    }],
  };
}
