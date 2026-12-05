import { isTauri } from './detection';
import { logger } from '@/src/lib/logger';

/**
 * Safely invokes a Tauri Rust command if running in a native shell.
 *
 * @param cmd The command name registered in src-tauri generate_handler![]
 * @param args Key-value arguments passed to the command
 * @returns The resolved result from Rust, or null if running in browser
 */
export async function invokeCommand<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T | null> {
  if (!isTauri() || typeof window === 'undefined') {
    return null;
  }

  try {
    if (window.__TAURI_INTERNALS__?.invoke) {
      return (await window.__TAURI_INTERNALS__.invoke(cmd, args)) as T;
    }
  } catch (err) {
    logger.error(`[Platform IPC] Error invoking "${cmd}":`, { error: err });
    throw err;
  }

  return null;
}
