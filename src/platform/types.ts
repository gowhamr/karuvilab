/**
 * KaruviLab Platform Abstraction Layer — Types & Contracts
 *
 * Defines unified interfaces for storage, file operations, and capability detection
 * across Web (PWA / Vercel), Desktop (Linux / Windows / macOS via Tauri), and Mobile.
 */

export type PlatformType =
  | 'web'
  | 'desktop-linux'
  | 'desktop-windows'
  | 'desktop-macos'
  | 'mobile-android'
  | 'mobile-ios';

export interface PlatformCapabilities {
  /** Whether the runtime is a native desktop or mobile application */
  isNative: boolean;
  /** Whether direct native filesystem access is available */
  hasFileSystem: boolean;
  /** Whether IndexedDB is available */
  hasIndexedDB: boolean;
  /** Whether Web Workers are available */
  hasWebWorkers: boolean;
  /** Whether WebAssembly is supported */
  hasWasm: boolean;
  /** Operating system name if detectable */
  os: 'linux' | 'windows' | 'macos' | 'android' | 'ios' | 'unknown';
}

/**
 * Common key-value storage contract for both Web (IndexedDB) and Native (Persistent app data).
 */
export interface IStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  clear(): Promise<void>;
  keys(): Promise<string[]>;
}

export interface PlatformFileInfo {
  name: string;
  size: number;
  type: string;
  lastModified?: number;
  /** Path on native platforms (undefined on web due to browser sandbox) */
  path?: string;
}

export interface FileDialogOptions {
  multiple?: boolean;
  accept?: string;
  title?: string;
}

export interface SaveDialogOptions {
  defaultName?: string;
  accept?: string;
  title?: string;
}

/**
 * Common file operations contract across Web and Native.
 */
export interface IFileOperationsAdapter {
  readText(file: File | string): Promise<string>;
  readBinary(file: File | string): Promise<Uint8Array>;
  writeText(pathOrFilename: string, content: string): Promise<void>;
  writeBinary(pathOrFilename: string, data: Uint8Array, mimeType?: string): Promise<void>;
  pickFiles(options?: FileDialogOptions): Promise<File[]>;
  saveFile(defaultName: string, data: Blob | Uint8Array | string, mimeType?: string): Promise<void>;
}
