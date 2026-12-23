import { logger } from '@/src/lib/logger';

/**
 * FIX-1: Worker exception safety boundary.
 * Every worker call in the image compressor feature goes through this.
 */

export type ProcessResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function safeProcessor<T>(
  operation: () => Promise<T>,
  context: string = 'image-compressor'
): Promise<ProcessResult<T>> {
  try {
    const data = await operation();
    return { success: true, data };
  } catch (err: unknown) {
    logger.error('Processor execution failed', { toolId: context, error: err });

    const rawMessage = err instanceof Error ? err.message : '';
    let message = 'An unexpected error occurred.';
    if (rawMessage) {
      if (rawMessage.includes('cancelled') || rawMessage.includes('aborted')) {
        message = 'Operation was cancelled.';
      } else if (rawMessage.includes('memory') || rawMessage.includes('allocation')) {
        message = "Image is too large for this device's memory.";
      } else if (rawMessage.includes('format') || rawMessage.includes('MIME')) {
        message = 'Unsupported or corrupted image format.';
      } else {
        message = rawMessage;
      }
    }

    return { success: false, error: message };
  }
}

/**
 * Backward compatibility alias for safeProcessor.
 */
export const safeImageProcess = safeProcessor;
