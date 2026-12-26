import { describe, it, expect } from 'vitest';
import {
  KVENC_HEADER_PREFIX_BYTES,
  KVENC_MAX_ITERATIONS,
  KVENC_MIN_CHUNK_SIZE,
  KVENC_MIN_ITERATIONS,
  decryptFileEnvelope,
  encryptFileEnvelope,
  inspectKvencHeader,
  sanitizeEnvelopeFileName,
} from '@/src/lib/crypto-envelope';

const TEST_ITER = KVENC_MIN_ITERATIONS; // keep test runtime fast while exercising real PBKDF2

describe('crypto-envelope (.kvenc v1)', () => {
  it('round-trips empty, small, and multi-chunk binary files without leaking filename/MIME in outer header', async () => {
    // Empty file
    const emptyBlob = new Blob([], { type: 'application/octet-stream' });
    const encEmpty = await encryptFileEnvelope(emptyBlob, 'pw-empty', {
      fileName: 'empty.txt',
      mimeType: 'text/plain',
      iterations: TEST_ITER,
      chunkSize: KVENC_MIN_CHUNK_SIZE,
    });
    const decEmpty = await decryptFileEnvelope(encEmpty.blob, 'pw-empty');
    expect(decEmpty.size).toBe(0);
    expect(decEmpty.fileName).toBe('empty.txt');
    expect(decEmpty.mimeType).toBe('text/plain');
    expect((await decEmpty.blob.arrayBuffer()).byteLength).toBe(0);

    // Multi-chunk random-ish binary file (40 KiB across 3 chunks of 16 KiB)
    const raw = new Uint8Array(40 * 1024);
    for (let i = 0; i < raw.length; i++) raw[i] = (i * 31 + 17) & 0xff;
    const input = new Blob([raw], { type: 'application/pdf' });

    const progressValues: number[] = [];
    const enc = await encryptFileEnvelope(input, 'secret-passphrase', {
      fileName: '../nested/path/top-secret-payroll.pdf',
      mimeType: 'application/pdf',
      iterations: TEST_ITER,
      chunkSize: KVENC_MIN_CHUNK_SIZE,
      onProgress: (p) => progressValues.push(p.percent),
    });

    expect(enc.outputFileName).toBe('top-secret-payroll.pdf.kvenc');
    expect(enc.header.chunkCount).toBe(3);
    expect(progressValues.at(-1)).toBe(100);
    expect(progressValues.every((p) => p >= 0 && p <= 100)).toBe(true);

    // Outer plaintext header must NOT contain filename or MIME type
    const prefix = new Uint8Array(await enc.blob.slice(0, KVENC_HEADER_PREFIX_BYTES).arrayBuffer());
    const headerLen = new DataView(prefix.buffer).getUint32(6, false);
    const outerHeaderText = new TextDecoder().decode(
      await enc.blob.slice(KVENC_HEADER_PREFIX_BYTES, KVENC_HEADER_PREFIX_BYTES + headerLen).arrayBuffer()
    );
    expect(outerHeaderText).not.toContain('payroll');
    expect(outerHeaderText).not.toContain('application/pdf');

    const inspected = await inspectKvencHeader(enc.blob);
    expect(inspected.alg).toBe('AES-256-GCM');
    expect(inspected.chunkCount).toBe(3);

    const dec = await decryptFileEnvelope(enc.blob, 'secret-passphrase');
    expect(dec.fileName).toBe('top-secret-payroll.pdf');
    expect(dec.mimeType).toBe('application/pdf');
    expect(new Uint8Array(await dec.blob.arrayBuffer())).toEqual(raw);
  });

  it('rejects wrong password, tampered ciphertext, modified header, truncated file, trailing bytes, bad KDF, and unsupported version', async () => {
    const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const enc = await encryptFileEnvelope(new Blob([payload], { type: 'application/octet-stream' }), 'correct-horse', {
      fileName: 'data.bin',
      iterations: TEST_ITER,
      chunkSize: KVENC_MIN_CHUNK_SIZE,
    });
    const fullBytes = new Uint8Array(await enc.blob.arrayBuffer());

    // Wrong password
    await expect(decryptFileEnvelope(enc.blob, 'wrong-password')).rejects.toThrow(/Decryption failed/);

    // Corrupted ciphertext byte
    const tamperedCt = fullBytes.slice();
    tamperedCt[tamperedCt.length - 1] = tamperedCt[tamperedCt.length - 1]! ^ 0xff;
    await expect(decryptFileEnvelope(new Blob([tamperedCt]), 'correct-horse')).rejects.toThrow(/Decryption failed/);

    // Modified header byte (AAD mismatch even if valid JSON)
    const prefixView = new DataView(fullBytes.buffer, fullBytes.byteOffset, fullBytes.byteLength);
    const headerLen = prefixView.getUint32(6, false);
    const headerBytes = fullBytes.slice(KVENC_HEADER_PREFIX_BYTES, KVENC_HEADER_PREFIX_BYTES + headerLen);
    const headerObj = JSON.parse(new TextDecoder().decode(headerBytes));
    const sameLenHeader = JSON.stringify({ ...headerObj, iter: headerObj.iter + 1 });
    const modifiedHeaderBytes = fullBytes.slice();
    modifiedHeaderBytes.set(new TextEncoder().encode(sameLenHeader), KVENC_HEADER_PREFIX_BYTES);
    await expect(decryptFileEnvelope(new Blob([modifiedHeaderBytes]), 'correct-horse')).rejects.toThrow(/Decryption failed/);

    // Truncated file
    await expect(decryptFileEnvelope(enc.blob.slice(0, enc.blob.size - 3), 'correct-horse')).rejects.toThrow(/truncated/i);

    // Trailing garbage byte
    const withGarbage = new Uint8Array(fullBytes.byteLength + 1);
    withGarbage.set(fullBytes, 0);
    withGarbage[withGarbage.length - 1] = 0x42;
    await expect(decryptFileEnvelope(new Blob([withGarbage]), 'correct-horse')).rejects.toThrow(/trailing/i);

    // Unsupported format version
    const badVersion = fullBytes.slice();
    badVersion[5] = 2;
    await expect(decryptFileEnvelope(new Blob([badVersion]), 'correct-horse')).rejects.toThrow(/version/i);

    // Excessive KDF iterations rejected before deriving key
    const hugeIterJson = new TextEncoder().encode(JSON.stringify({ ...headerObj, iter: KVENC_MAX_ITERATIONS + 1 }));
    const hugeIterBuf = new Uint8Array(KVENC_HEADER_PREFIX_BYTES + hugeIterJson.byteLength);
    hugeIterBuf.set(fullBytes.slice(0, 6), 0);
    new DataView(hugeIterBuf.buffer).setUint32(6, hugeIterJson.byteLength, false);
    hugeIterBuf.set(hugeIterJson, KVENC_HEADER_PREFIX_BYTES);
    await expect(inspectKvencHeader(new Blob([hugeIterBuf]))).rejects.toThrow(/iteration/i);
  });

  it('honors AbortSignal and sanitizes filenames safely', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(
      encryptFileEnvelope(new Blob(['hello']), 'pw', { iterations: TEST_ITER, signal: ac.signal })
    ).rejects.toThrow(/abort/i);

    expect(sanitizeEnvelopeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeEnvelopeFileName('C:\\tmp\\a\u0000b.txt')).toBe('ab.txt');
    expect(sanitizeEnvelopeFileName('..')).toBe('decrypted-file.bin');
  });
});
