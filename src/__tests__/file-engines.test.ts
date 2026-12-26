import { describe, it, expect } from 'vitest';
import {
  detectMagicSignature,
  getStrictMagicPrefixesForExtension,
} from '@/src/lib/file-magic';
import {
  MIN_SPLIT_CHUNK_SIZE,
  joinFileChunks,
  parseSplitManifest,
  splitFileIntoChunks,
} from '@/src/lib/file-split-join';
import {
  AIRGAP_WARN_BYTES,
  AirGapReassembler,
  encodeAirGapFrames,
} from '@/src/lib/text-airgap';

describe('file-magic unified signatures', () => {
  it('detects PDF, PNG, JPEG, RIFF WebP/WAV/AVI, and KVENC v1 envelopes', () => {
    expect(detectMagicSignature(new Uint8Array([0x25, 0x50, 0x44, 0x46]))?.mime).toBe('application/pdf');
    expect(detectMagicSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))?.mime).toBe('image/png');
    expect(detectMagicSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe1]))?.mime).toBe('image/jpeg');
    expect(detectMagicSignature(new Uint8Array([0x4b, 0x56, 0x45, 0x4e, 0x43, 0x01]))?.mime).toBe(
      'application/vnd.karuvilab.kvenc'
    );

    // RIFF....WEBP
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectMagicSignature(webp)?.mime).toBe('image/webp');
    // RIFF....WAVE
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
    expect(detectMagicSignature(wav)?.mime).toBe('audio/wav');

    expect(getStrictMagicPrefixesForExtension('kvenc')).toEqual(['4B56454E4301']);
    expect(getStrictMagicPrefixesForExtension('constructor')).toEqual([]);
  });
});

describe('file-split-join engine', () => {
  it('splits and joins binary files with verified per-chunk and total SHA-256', async () => {
    const data = new Uint8Array(MIN_SPLIT_CHUNK_SIZE * 2 + 321);
    for (let i = 0; i < data.length; i++) data[i] = (i * 19 + 7) & 0xff;
    const file = new Blob([data], { type: 'application/octet-stream' });

    const split = await splitFileIntoChunks(file, {
      fileName: '../dir/sample.bin',
      mimeType: 'application/octet-stream',
      chunkSize: MIN_SPLIT_CHUNK_SIZE,
    });

    expect(split.manifest.fileName).toBe('sample.bin');
    expect(split.chunks).toHaveLength(3);
    const parsedManifest = parseSplitManifest(await split.manifestBlob.text());

    // Supply out of order
    const reversedInputs = [...split.chunks].reverse().map((c) => ({ name: c.name, blob: c.blob }));
    const joined = await joinFileChunks(parsedManifest, reversedInputs);
    expect(joined.fileName).toBe('sample.bin');
    expect(joined.sha256).toBe(split.manifest.totalSha256);
    expect(new Uint8Array(await joined.blob.arrayBuffer())).toEqual(data);
  });

  it('rejects missing, duplicate, extra, corrupted chunks, and aborted signals', async () => {
    const data = new Uint8Array(MIN_SPLIT_CHUNK_SIZE + 50);
    data.fill(0xab);
    const split = await splitFileIntoChunks(new Blob([data]), {
      fileName: 'archive.dat',
      chunkSize: MIN_SPLIT_CHUNK_SIZE,
    });
    const manifest = split.manifest;

    // Missing
    await expect(
      joinFileChunks(manifest, [{ name: split.chunks[0]!.name, blob: split.chunks[0]!.blob }])
    ).rejects.toThrow(/Missing chunk/);

    // Duplicate
    await expect(
      joinFileChunks(manifest, [
        { name: split.chunks[0]!.name, blob: split.chunks[0]!.blob },
        { name: split.chunks[0]!.name, blob: split.chunks[0]!.blob },
        { name: split.chunks[1]!.name, blob: split.chunks[1]!.blob },
      ])
    ).rejects.toThrow(/Duplicate chunk/);

    // Extra
    await expect(
      joinFileChunks(manifest, [
        ...split.chunks.map((c) => ({ name: c.name, blob: c.blob })),
        { name: 'unexpected.part', blob: new Blob(['x']) },
      ])
    ).rejects.toThrow(/Unexpected extra/);

    // Corrupted chunk byte
    const badChunkBytes = new Uint8Array(await split.chunks[1]!.blob.arrayBuffer());
    badChunkBytes[0] = badChunkBytes[0]! ^ 0xff;
    await expect(
      joinFileChunks(manifest, [
        { name: split.chunks[0]!.name, blob: split.chunks[0]!.blob },
        { name: split.chunks[1]!.name, blob: new Blob([badChunkBytes]) },
      ])
    ).rejects.toThrow(/checksum mismatch/);

    const ac = new AbortController();
    ac.abort();
    await expect(
      splitFileIntoChunks(new Blob([data]), { signal: ac.signal, chunkSize: MIN_SPLIT_CHUNK_SIZE })
    ).rejects.toThrow(/abort/i);
  });
});

describe('text-airgap KVA1 framing engine', () => {
  it('encodes & reassembles Base64 and Hex frames out of order with duplicates and warnings', async () => {
    const raw = new Uint8Array(256);
    for (let i = 0; i < raw.length; i++) raw[i] = i;

    for (const encoding of ['B64', 'HEX'] as const) {
      const encoded = await encodeAirGapFrames(raw, {
        fileName: 'secret|keys.bin',
        mimeType: 'application/octet-stream',
        encoding,
        framePayloadBytes: 64,
        sessionId: 'abcd1234',
      });
      expect(encoded.manifest.name).toBe('secretkeys.bin');
      expect(encoded.frames).toHaveLength(5); // 1 manifest + 4 data

      const reassembler = new AirGapReassembler();
      // Feed reversed + duplicate frame + ignored noise prose
      const noisy = [
        'Here are your transfer frames:',
        encoded.frames[4]!,
        encoded.frames[2]!,
        encoded.frames[2]!, // duplicate
        encoded.frames[0]!, // manifest
        encoded.frames[3]!,
      ];
      const added = reassembler.addTextBlock(noisy.join('\n'));
      expect(added.accepted).toBe(4);
      expect(added.duplicates).toBe(1);
      expect(added.rejected).toBe(0);
      expect(reassembler.getStatus().missingSeqs).toEqual([1]);

      await expect(reassembler.finalize()).rejects.toThrow(/missing frame/);

      expect(reassembler.addFrame(encoded.frames[1]!).status).toBe('accepted');
      expect(reassembler.getStatus().complete).toBe(true);

      const final = await reassembler.finalize();
      expect(final.bytes).toEqual(raw);
      expect(final.sha256).toBe(encoded.manifest.sha256);
    }

    // Warn above 64 KiB
    const large = new Uint8Array(AIRGAP_WARN_BYTES + 1);
    const largeEnc = await encodeAirGapFrames(large, { framePayloadBytes: 8192 });
    expect(largeEnc.warnings.length).toBeGreaterThan(0);
  });

  it('rejects CRC-corrupted frames and mismatched sessions', async () => {
    const encoded = await encodeAirGapFrames(new TextEncoder().encode('hello air-gap'), {
      framePayloadBytes: 64,
      sessionId: '11223344',
    });
    const other = await encodeAirGapFrames(new TextEncoder().encode('other'), {
      framePayloadBytes: 64,
      sessionId: '99887766',
    });

    const reassembler = new AirGapReassembler();
    expect(reassembler.addFrame(encoded.frames[0]!).status).toBe('accepted');
    expect(reassembler.addFrame(other.frames[1]!).status).toBe('session_mismatch');

    const corrupted = encoded.frames[1]!.slice(0, -1) + (encoded.frames[1]!.endsWith('A') ? 'B' : 'A');
    expect(reassembler.addFrame(corrupted).status).toBe('crc_mismatch');
  });
});
