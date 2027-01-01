import { describe, it, expect } from 'vitest';
import {
  generatePassphrase,
  generateSecretPreset,
  PASSPHRASE_BITS_PER_WORD,
  PASSPHRASE_WORDLIST,
  SECRET_PRESETS,
} from '@/src/lib/passphrase';

describe('passphrase and secret preset generator', () => {
  it('uses exactly 256 unique lowercase words (8 bits/word exact)', () => {
    expect(PASSPHRASE_WORDLIST).toHaveLength(256);
    expect(new Set(PASSPHRASE_WORDLIST).size).toBe(256);
    expect(PASSPHRASE_BITS_PER_WORD).toBe(8);
    for (const word of PASSPHRASE_WORDLIST) {
      expect(word).toMatch(/^[a-z]+$/);
    }
  });

  it('generates bounded passphrases with exact entropy math and separator/capitalize options', () => {
    const p1 = generatePassphrase({ wordCount: 8, separator: '-', capitalize: false });
    expect(p1.wordCount).toBe(8);
    expect(p1.entropyBits).toBe(64);
    expect(p1.value.split('-')).toHaveLength(8);

    const p2 = generatePassphrase({ wordCount: 99, separator: '.', capitalize: true });
    expect(p2.wordCount).toBe(16);
    expect(p2.entropyBits).toBe(128);
    for (const part of p2.value.split('.')) {
      expect(part[0]).toMatch(/^[A-Z]$/);
    }

    const p3 = generatePassphrase({ wordCount: 1 });
    expect(p3.wordCount).toBe(4);
    expect(p3.entropyBits).toBe(32);
  });

  it('generates secret presets with exact lengths and encodings', () => {
    for (const preset of SECRET_PRESETS) {
      const res = generateSecretPreset(preset.id);
      expect(res.entropyBits).toBe(preset.entropyBits);
      if (preset.encoding === 'hex') {
        expect(res.value).toMatch(/^[0-9a-f]+$/);
        expect(res.value.length).toBe(preset.byteLength * 2);
      } else {
        expect(res.value).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(res.value.length).toBe(Math.ceil((preset.byteLength * 4) / 3));
      }
    }
  });
});
