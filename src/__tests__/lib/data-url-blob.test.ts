import { describe, it, expect } from 'vitest';
import { base64ToBlob, dataUrlToBlob } from '@/src/lib/utils';

describe('base64ToBlob and dataUrlToBlob (CSP-safe conversion)', () => {
  it('decodes standard Base64 payloads into a binary Blob', async () => {
    const raw = 'hello-karuvilab-2026';
    const b64 = Buffer.from(raw, 'utf8').toString('base64');
    const blob = base64ToBlob(b64, 'application/octet-stream');

    expect(blob.type).toBe('application/octet-stream');
    expect(blob.size).toBe(raw.length);
    const decoded = Buffer.from(await blob.arrayBuffer()).toString('utf8');
    expect(decoded).toBe(raw);
  });

  it('decodes URL-safe unpadded Base64 with whitespace', async () => {
    const raw = new Uint8Array([0xfb, 0xff, 0x3f, 0x00, 0x41]);
    const urlSafe = Buffer.from(raw).toString('base64url');
    const blob = base64ToBlob(`  ${urlSafe}\n `, 'application/octet-stream');

    const actual = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(actual)).toEqual(Array.from(raw));
  });

  it('throws on malformed Base64 strings', () => {
    expect(() => base64ToBlob('!!!not-base64!!!')).toThrow('Invalid Base64 data');
    expect(() => base64ToBlob('')).toThrow('Invalid Base64 data');
  });

  it('converts a PNG base64 data URL into a PNG Blob without fetch()', async () => {
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const dataUrl = `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`;
    const blob = dataUrlToBlob(dataUrl);

    expect(blob.type).toBe('image/png');
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual(Array.from(pngBytes));
  });

  it('converts a plain percent-encoded data URL and rejects non-data URLs', async () => {
    const blob = dataUrlToBlob('data:text/plain,hello%20world');
    expect(blob.type).toBe('text/plain');
    expect(await blob.text()).toBe('hello world');

    expect(() => dataUrlToBlob('https://karuvilab.com/test.png')).toThrow('Invalid data URL');
  });
});
