import { PlatformCapabilities, PlatformType } from './types';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
    __TAURI__?: Record<string, unknown>;
  }
}

/**
 * Checks whether the current runtime environment is inside a Tauri native shell.
 */
export function isTauri(): boolean {
  if (typeof window === 'undefined') {
    return process.env.NEXT_PUBLIC_IS_TAURI === 'true';
  }
  return (
    '__TAURI_INTERNALS__' in window ||
    '__TAURI__' in window ||
    process.env.NEXT_PUBLIC_IS_TAURI === 'true'
  );
}

/**
 * Detects the client operating system.
 */
export function detectOS(): 'linux' | 'windows' | 'macos' | 'android' | 'ios' | 'unknown' {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unknown';
  }

  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (/ipad|iphone|ipod/.test(ua)) return 'ios';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('linux')) return 'linux';

  return 'unknown';
}

/**
 * Detects the platform target.
 */
export function detectPlatform(): PlatformType {
  const isNative = isTauri();
  const os = detectOS();

  if (!isNative) {
    return 'web';
  }

  switch (os) {
    case 'linux':
      return 'desktop-linux';
    case 'windows':
      return 'desktop-windows';
    case 'macos':
      return 'desktop-macos';
    case 'android':
      return 'mobile-android';
    case 'ios':
      return 'mobile-ios';
    default:
      return 'desktop-linux';
  }
}

/**
 * Inspects all runtime platform capabilities.
 */
export function getPlatformCapabilities(): PlatformCapabilities {
  const isNative = isTauri();
  const os = detectOS();
  const hasIndexedDB = typeof window !== 'undefined' && 'indexedDB' in window;
  const hasWebWorkers = typeof window !== 'undefined' && 'Worker' in window;
  const hasWasm = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';

  return {
    isNative,
    hasFileSystem: isNative,
    hasIndexedDB,
    hasWebWorkers,
    hasWasm,
    os,
  };
}
