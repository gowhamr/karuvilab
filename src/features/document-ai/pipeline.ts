/**
 * KaruviLab (KV) AI Document Intelligence - Orchestration Pipeline
 */

import { applyDocumentCleanup, CleanupOptions } from './cleanup';
import { DocumentBlock } from './layout';

export interface DocumentPipelineResult {
  cleanedCanvas: HTMLCanvasElement;
  blocks: DocumentBlock[];
  extractedText: string;
}

export async function runDocumentAiPipeline(
  inputCanvas: HTMLCanvasElement,
  options: CleanupOptions,
  signal?: AbortSignal
): Promise<DocumentPipelineResult> {
  if (signal?.aborted) {
    throw new DOMException('Operation aborted', 'AbortError');
  }

  const cleanedCanvas = applyDocumentCleanup(inputCanvas, options);

  if (signal?.aborted) {
    throw new DOMException('Operation aborted', 'AbortError');
  }

  return {
    cleanedCanvas,
    blocks: [],
    extractedText: '',
  };
}
