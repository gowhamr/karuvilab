/**
 * Zero-dependency CSPRNG Passphrase (compact 256-word list, 8 bits/word exact)
 * and Secret Preset generator.
 *
 * Honesty note: Uses a compact 256-word local wordlist (~1 KB gz) rather than
 * the 7,776-word EFF list (~25 KB gz) to stay within PERF-04 (<20 KB gz).
 * Entropy is strictly reported as `wordCount * Math.log2(256)` = `wordCount * 8`
 * bits (so 8 words = 64 bits, 10 words = 80 bits, 12 words = 96 bits).
 */

export const PASSPHRASE_WORDLIST: readonly string[] = [
  'acorn', 'anchor', 'apple', 'apron', 'arch', 'arrow', 'aspen', 'atlas',
  'attic', 'badge', 'baker', 'bamboo', 'basin', 'beacon', 'bench', 'berry',
  'birch', 'blade', 'blank', 'bloom', 'board', 'boat', 'bolt', 'book',
  'booth', 'branch', 'brass', 'bread', 'brick', 'bridge', 'brook', 'brush',
  'bucket', 'budget', 'bugle', 'cabin', 'cable', 'cactus', 'camel', 'canal',
  'candle', 'cannon', 'canvas', 'canyon', 'carbon', 'carpet', 'castle', 'cedar',
  'cellar', 'chalk', 'charm', 'cherry', 'chime', 'cipher', 'circle', 'clamp',
  'cliff', 'clock', 'cloud', 'clover', 'cobalt', 'coffee', 'collar', 'comet',
  'compass', 'copper', 'coral', 'corner', 'cotton', 'cradle', 'crane', 'crater',
  'creek', 'crest', 'cricket', 'crown', 'crystal', 'cupid', 'dagger', 'daisy',
  'dawn', 'delta', 'denim', 'desert', 'dial', 'docker', 'dolphin', 'domino',
  'dragon', 'drift', 'drum', 'eagle', 'echo', 'ember', 'engine', 'fable',
  'falcon', 'feather', 'fennel', 'ferry', 'field', 'filter', 'finch', 'flame',
  'flannel', 'flask', 'flint', 'flora', 'flute', 'forest', 'fossil', 'fountain',
  'frost', 'galaxy', 'garden', 'garnet', 'gate', 'gazelle', 'geyser', 'ginger',
  'glacier', 'globe', 'grain', 'granite', 'grape', 'gravel', 'grove', 'guitar',
  'harbor', 'harvest', 'haven', 'hazel', 'helmet', 'heron', 'hollow', 'honey',
  'horizon', 'hound', 'icicle', 'indigo', 'inlet', 'island', 'ivory', 'jacket',
  'jasper', 'jewel', 'journal', 'jungle', 'kayak', 'kettle', 'kernel', 'kitten',
  'ladder', 'lagoon', 'lantern', 'larch', 'laurel', 'ledger', 'lemon', 'linen',
  'locket', 'lotus', 'lumber', 'magnet', 'mango', 'maple', 'marble', 'meadow',
  'melon', 'metric', 'mirror', 'mitten', 'monarch', 'mosaic', 'moss', 'mountain',
  'muffin', 'nebula', 'needle', 'nickel', 'nimbus', 'noodle', 'nutmeg', 'oasis',
  'ocean', 'olive', 'onion', 'opal', 'orbit', 'orchid', 'otter', 'paddle',
  'palace', 'panda', 'paper', 'parade', 'parrot', 'pebble', 'pencil', 'pepper',
  'petal', 'pewter', 'piano', 'pickle', 'pigeon', 'pillow', 'pine', 'planet',
  'plaza', 'pocket', 'poplar', 'portal', 'potion', 'prairie', 'prism', 'pulse',
  'pumpkin', 'puzzle', 'quartz', 'quilt', 'rabbit', 'radar', 'radish', 'raisin',
  'ranch', 'raven', 'ribbon', 'ridge', 'ripple', 'river', 'robin', 'rocket',
  'saddle', 'saffron', 'sailor', 'salmon', 'sandal', 'satchel', 'scarf', 'schooner',
  'scroll', 'shadow', 'shell', 'shield', 'signal', 'silver', 'slate', 'socket',
  'sparrow', 'spider', 'spiral', 'sponge', 'spring', 'spruce', 'stable', 'summit',
];

export const PASSPHRASE_BITS_PER_WORD = 8; // Math.log2(256)

export type SecretPresetId = 'api-hex-32' | 'token-b64url-32' | 'signing-b64url-64' | 'recovery-hex-20';

export interface SecretPreset {
  id: SecretPresetId;
  label: string;
  byteLength: number;
  encoding: 'hex' | 'base64url';
  entropyBits: number;
  description: string;
}

export const SECRET_PRESETS: readonly SecretPreset[] = [
  {
    id: 'api-hex-32',
    label: 'API Key (32B Hex)',
    byteLength: 32,
    encoding: 'hex',
    entropyBits: 256,
    description: '64-char lowercase hex key (256 bits).',
  },
  {
    id: 'token-b64url-32',
    label: 'Bearer Token (32B Base64URL)',
    byteLength: 32,
    encoding: 'base64url',
    entropyBits: 256,
    description: 'URL-safe 43-char token without padding (256 bits).',
  },
  {
    id: 'signing-b64url-64',
    label: 'JWT / Webhook Secret (64B Base64URL)',
    byteLength: 64,
    encoding: 'base64url',
    entropyBits: 512,
    description: 'High-entropy 86-char HMAC/signing key (512 bits).',
  },
  {
    id: 'recovery-hex-20',
    label: 'Recovery Secret (20B Hex)',
    byteLength: 20,
    encoding: 'hex',
    entropyBits: 160,
    description: '40-char hex recovery token (160 bits).',
  },
];

function getRandomBytes(length: number): Uint8Array {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('CSPRNG (crypto.getRandomValues) is not available in this environment.');
  }
  const buf = new Uint8Array(length);
  cryptoObj.getRandomValues(buf);
  return buf;
}

function csprngIndex(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let val = 0;
  do {
    globalThis.crypto.getRandomValues(buf);
    val = buf[0]!;
  } while (val >= limit);
  return val % max;
}

export function generatePassphrase(options: {
  wordCount?: number;
  separator?: string;
  capitalize?: boolean;
} = {}): { value: string; entropyBits: number; wordCount: number } {
  const count = Math.max(4, Math.min(16, Math.trunc(options.wordCount ?? 8)));
  const separator = options.separator ?? '-';
  const capitalize = Boolean(options.capitalize);

  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    const raw = PASSPHRASE_WORDLIST[csprngIndex(PASSPHRASE_WORDLIST.length)]!;
    words.push(capitalize ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw);
  }
  return {
    value: words.join(separator),
    entropyBits: count * PASSPHRASE_BITS_PER_WORD,
    wordCount: count,
  };
}

export function generateSecretPreset(presetId: SecretPresetId): { value: string; entropyBits: number } {
  const preset = SECRET_PRESETS.find((p) => p.id === presetId) ?? SECRET_PRESETS[0]!;
  const bytes = getRandomBytes(preset.byteLength);
  if (preset.encoding === 'hex') {
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return { value: hex, entropyBits: preset.entropyBits };
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return { value: b64url, entropyBits: preset.entropyBits };
}
