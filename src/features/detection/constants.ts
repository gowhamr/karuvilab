/**
 * KaruviLab (KV) Generic Detection Engine - Constants & Manifests
 */

import { getModelManifest } from '@/src/ai/registry';
import type { ExtendedModelManifest } from '@/src/ai/types';

export const YOLO_FACE_MANIFEST: ExtendedModelManifest = getModelManifest('face-blur-yolo');

export type BlurStyle = 'pixelate' | 'gaussian';
