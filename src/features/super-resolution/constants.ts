/**
 * KaruviLab (KV) AI Super Resolution - Constants & Config
 */

import { getModelManifest } from '@/src/ai/registry';
import type { ExtendedModelManifest } from '@/src/ai/types';

export const ESRGAN_MODEL_MANIFEST: ExtendedModelManifest = getModelManifest('super-resolution-esrgan');

export type ScaleFactor = 2 | 4;
