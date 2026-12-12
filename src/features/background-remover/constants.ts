/**
 * KaruviLab (KV) AI Background Remover - Constants & Model Config
 * Rule AI-01: Framework owns infrastructure, features own intelligence
 */

import { ModelManifest } from '@/src/ai/types';
import { getModelManifest } from '@/src/ai/registry';

export const RMBG_MODEL_MANIFEST: ModelManifest = getModelManifest('background-removal-rmbg');
export const U2NETP_MODEL_MANIFEST: ModelManifest = getModelManifest('u2netp-mobile');
