import { describe, it, expect } from 'vitest';
import {
  applyFade,
  applyGain,
  audioToWavBlob,
  convertChannels,
  detectSilenceRanges,
  encodeWavPcm16,
  inspectAudioMetadata,
  joinAudio,
  normalizeAudioPeak,
  removeSilence,
  reverseAudio,
  trimAudio,
  type AudioChannelsData,
} from '@/src/lib/audio-engine';

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function makeSine(
  sampleRate: number,
  durationSec: number,
  freqHz: number,
  amplitude = 0.5,
  phaseRad = Math.PI / 4
): Float32Array {
  const frameCount = Math.round(sampleRate * durationSec);
  const out = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    out[i] = amplitude * Math.sin((2 * Math.PI * freqHz * i) / sampleRate + phaseRad);
  }
  return out;
}

describe('audio-engine metadata inspection', () => {
  it('reports duration, peak, RMS dBFS, and clipping count accurately', () => {
    const data: AudioChannelsData = {
      sampleRate: 1000,
      channels: [
        new Float32Array([0, 0.5, -1.0, 1.25]),
        new Float32Array([0, -0.5, 0.5, -1.5]),
      ],
    };

    const meta = inspectAudioMetadata(data);
    expect(meta.sampleRate).toBe(1000);
    expect(meta.channelCount).toBe(2);
    expect(meta.frameCount).toBe(4);
    expect(meta.durationSec).toBeCloseTo(0.004, 8);
    expect(meta.peakLinear).toBeCloseTo(1.5, 6);
    expect(meta.peakDbFs).toBeCloseTo(20 * Math.log10(1.5), 5);
    expect(meta.clippingSamples).toBe(2);

    const expectedRms = Math.sqrt((0 + 0.25 + 1 + 1.5625 + 0 + 0.25 + 0.25 + 2.25) / 8);
    expect(meta.rmsDbFs).toBeCloseTo(20 * Math.log10(expectedRms), 5);
  });

  it('handles empty and all-zero buffers without NaN', () => {
    const empty = inspectAudioMetadata({ sampleRate: 48000, channels: [new Float32Array(0)] });
    expect(empty.durationSec).toBe(0);
    expect(empty.peakLinear).toBe(0);
    expect(empty.peakDbFs).toBe(-Infinity);
    expect(empty.rmsDbFs).toBe(-Infinity);
    expect(empty.clippingSamples).toBe(0);

    const silence = inspectAudioMetadata({
      sampleRate: 44100,
      channels: [new Float32Array(100)],
    });
    expect(silence.peakDbFs).toBe(-Infinity);
    expect(silence.rmsDbFs).toBe(-Infinity);
    expect(silence.clippingSamples).toBe(0);
  });

  it('counts non-finite samples as clipping without corrupting peak/RMS', () => {
    const meta = inspectAudioMetadata({
      sampleRate: 1000,
      channels: [new Float32Array([0.5, Number.NaN, -0.5, Number.POSITIVE_INFINITY])],
    });
    expect(meta.clippingSamples).toBe(2);
    expect(meta.peakLinear).toBeCloseTo(0.5, 6);
    expect(meta.rmsDbFs).toBeCloseTo(20 * Math.log10(0.5), 5);
  });
});

describe('audio-engine WAV PCM-16 encoding', () => {
  it('writes a valid 44-byte RIFF/WAVE header and interleaved clamped Int16 samples', async () => {
    const data: AudioChannelsData = {
      sampleRate: 48000,
      channels: [
        new Float32Array([-1.5, 0.0, 0.5, 1.5]),
        new Float32Array([1.0, -1.0, Number.NaN, -0.5]),
      ],
    };

    const bytes = encodeWavPcm16(data);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    // 4 frames * 2 channels * 2 bytes = 16 bytes data
    expect(bytes.byteLength).toBe(44 + 16);
    expect(readAscii(bytes, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 16);
    expect(readAscii(bytes, 8, 4)).toBe('WAVE');
    expect(readAscii(bytes, 12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16); // PCM subchunk size
    expect(view.getUint16(20, true)).toBe(1); // PCM format
    expect(view.getUint16(22, true)).toBe(2); // channels
    expect(view.getUint32(24, true)).toBe(48000); // sampleRate
    expect(view.getUint32(28, true)).toBe(48000 * 2 * 2); // byteRate
    expect(view.getUint16(32, true)).toBe(4); // blockAlign
    expect(view.getUint16(34, true)).toBe(16); // bitsPerSample
    expect(readAscii(bytes, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(16); // dataSize

    // Interleaved samples: [L0, R0, L1, R1, L2, R2, L3, R3]
    const samples = Array.from({ length: 8 }, (_, idx) => view.getInt16(44 + idx * 2, true));
    expect(samples).toEqual([
      -32768, // L0 (-1.5 clamped to -1)
      32767,  // R0 (1.0)
      0,      // L1 (0.0)
      -32768, // R1 (-1.0)
      16384,  // L2 (0.5)
      0,      // R2 (NaN -> 0)
      32767,  // L3 (1.5 clamped to 1)
      -16384, // R3 (-0.5)
    ]);

    const blob = audioToWavBlob(data);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(bytes.byteLength);
    const blobBytes = new Uint8Array(await blob.arrayBuffer());
    expect(blobBytes).toEqual(bytes);
  });

  it('encodes 0-frame audio as a valid 44-byte empty WAV header', () => {
    const bytes = encodeWavPcm16({ sampleRate: 16000, channels: [new Float32Array(0)] });
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(bytes.byteLength).toBe(44);
    expect(view.getUint32(4, true)).toBe(36);
    expect(view.getUint32(40, true)).toBe(0);
  });
});

describe('audio-engine trim and join', () => {
  it('trims cleanly without mutating input and clamps endSec past duration', () => {
    const input: AudioChannelsData = {
      sampleRate: 10,
      channels: [new Float32Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])],
    };

    const trimmed = trimAudio(input, 0.2, 0.6);
    expect(Array.from(trimmed.channels[0] ?? [])).toEqual([2, 3, 4, 5]);
    // Ensure fresh backing buffer (mutation isolation)
    if (trimmed.channels[0]) trimmed.channels[0][0] = 999;
    expect(input.channels[0]?.[2]).toBe(2);

    const clamped = trimAudio(input, 0.7, 5.0);
    expect(Array.from(clamped.channels[0] ?? [])).toEqual([7, 8, 9]);

    const empty = trimAudio(input, 2.0, 3.0);
    expect(empty.channels[0]?.length).toBe(0);
    expect(empty.channels.length).toBe(1);
  });

  it('joins matching sample rates and pads mismatched channel counts cleanly', () => {
    const mono: AudioChannelsData = {
      sampleRate: 100,
      channels: [new Float32Array([0.2, 0.4])],
    };
    const stereo: AudioChannelsData = {
      sampleRate: 100,
      channels: [new Float32Array([0.6, 0.8]), new Float32Array([-0.6, -0.8])],
    };

    const joined = joinAudio([mono, stereo]);
    expect(joined.sampleRate).toBe(100);
    expect(joined.channels.length).toBe(2);
    expect(Array.from(joined.channels[0] ?? [])).toEqual([
      expect.closeTo(0.2, 6),
      expect.closeTo(0.4, 6),
      expect.closeTo(0.6, 6),
      expect.closeTo(0.8, 6),
    ]);
    // Mono duplicated into right channel to keep center balance
    expect(Array.from(joined.channels[1] ?? [])).toEqual([
      expect.closeTo(0.2, 6),
      expect.closeTo(0.4, 6),
      expect.closeTo(-0.6, 6),
      expect.closeTo(-0.8, 6),
    ]);

    // Multi-channel mismatch zero-pads missing channels
    const quad: AudioChannelsData = {
      sampleRate: 100,
      channels: [
        new Float32Array([1]),
        new Float32Array([1]),
        new Float32Array([0.5]),
        new Float32Array([-0.5]),
      ],
    };
    const joinedMulti = joinAudio([stereo, quad]);
    expect(joinedMulti.channels.length).toBe(4);
    expect(Array.from(joinedMulti.channels[2] ?? [])).toEqual([0, 0, 0.5]);
    expect(Array.from(joinedMulti.channels[3] ?? [])).toEqual([0, 0, -0.5]);
  });

  it('rejects sample rate mismatches and empty segment arrays', () => {
    const a: AudioChannelsData = { sampleRate: 44100, channels: [new Float32Array([0.1])] };
    const b: AudioChannelsData = { sampleRate: 48000, channels: [new Float32Array([0.1])] };

    expect(() => joinAudio([])).toThrow();
    expect(() => joinAudio([a, b])).toThrow(/Sample rate mismatch/i);
  });
});

describe('audio-engine normalize, gain, fade, reverse, channels', () => {
  it('peak-normalizes accurately to target dBFS and preserves channel ratios', () => {
    const input: AudioChannelsData = {
      sampleRate: 44100,
      channels: [
        new Float32Array([0, 0.25, -0.5, 0.1]),
        new Float32Array([0, 0.125, -0.25, 0.05]),
      ],
    };

    const normalized = normalizeAudioPeak(input, -1);
    const meta = inspectAudioMetadata(normalized);
    expect(meta.peakDbFs).toBeCloseTo(-1, 4);
    expect(meta.peakLinear).toBeCloseTo(Math.pow(10, -1 / 20), 5);
    // Relative balance between L and R stays 2:1
    expect((normalized.channels[0]?.[2] ?? 0) / (normalized.channels[1]?.[2] ?? 1)).toBeCloseTo(
      2,
      5
    );

    const zeroDb = normalizeAudioPeak(input, 0);
    expect(inspectAudioMetadata(zeroDb).peakDbFs).toBeCloseTo(0, 5);
  });

  it('handles all-zero and empty signals safely during peak normalization', () => {
    const silence: AudioChannelsData = {
      sampleRate: 44100,
      channels: [new Float32Array(16)],
    };
    const out = normalizeAudioPeak(silence, -3);
    expect(out.channels[0]).toEqual(silence.channels[0]);
    expect(out.channels[0]).not.toBe(silence.channels[0]);
    expect(Array.from(out.channels[0] ?? []).every((v) => Number.isFinite(v) && v === 0)).toBe(
      true
    );

    const empty = normalizeAudioPeak({ sampleRate: 44100, channels: [new Float32Array(0)] }, -1);
    expect(empty.channels[0]?.length).toBe(0);
  });

  it('applies linear gain and linear fade-in/fade-out (including overlapping fades)', () => {
    const input: AudioChannelsData = {
      sampleRate: 10,
      channels: [new Float32Array(10).fill(1)],
    };

    const gained = applyGain(input, 0.25);
    expect(Array.from(gained.channels[0] ?? [])).toEqual(Array(10).fill(0.25));

    const faded = applyFade(input, 0.4, 0.4);
    const values = Array.from(faded.channels[0] ?? []);
    expect(values[0]).toBeCloseTo(0, 6);
    expect(values[1]).toBeCloseTo(0.25, 6);
    expect(values[2]).toBeCloseTo(0.5, 6);
    expect(values[3]).toBeCloseTo(0.75, 6);
    expect(values[4]).toBeCloseTo(1, 6);
    expect(values[5]).toBeCloseTo(1, 6);
    expect(values[6]).toBeCloseTo(0.75, 6);
    expect(values[7]).toBeCloseTo(0.5, 6);
    expect(values[8]).toBeCloseTo(0.25, 6);
    expect(values[9]).toBeCloseTo(0, 6);

    const overlap = applyFade(input, 0.8, 0.8);
    expect(overlap.channels[0]?.[0]).toBeCloseTo(0, 6);
    expect(overlap.channels[0]?.[9]).toBeCloseTo(0, 6);
    expect((overlap.channels[0]?.[4] ?? 0) > 0).toBe(true);
    expect((overlap.channels[0]?.[4] ?? 0) <= 1).toBe(true);
  });

  it('reverses audio frame order across channels without mutating input', () => {
    const input: AudioChannelsData = {
      sampleRate: 1000,
      channels: [
        new Float32Array([1, 2, 3, 4]),
        new Float32Array([10, 20, 30, 40]),
      ],
    };

    const rev = reverseAudio(input);
    expect(Array.from(rev.channels[0] ?? [])).toEqual([4, 3, 2, 1]);
    expect(Array.from(rev.channels[1] ?? [])).toEqual([40, 30, 20, 10]);
    expect(Array.from(input.channels[0] ?? [])).toEqual([1, 2, 3, 4]);
  });

  it('converts stereo to mono and mono to stereo accurately', () => {
    const stereo: AudioChannelsData = {
      sampleRate: 44100,
      channels: [new Float32Array([1, 0, -0.5]), new Float32Array([0, 1, 0.5])],
    };
    const mono = convertChannels(stereo, 1);
    expect(mono.channels.length).toBe(1);
    expect(Array.from(mono.channels[0] ?? [])).toEqual([
      expect.closeTo(0.5, 6),
      expect.closeTo(0.5, 6),
      expect.closeTo(0, 6),
    ]);

    const upmixed = convertChannels(mono, 2);
    expect(upmixed.channels.length).toBe(2);
    expect(upmixed.channels[0]).toEqual(mono.channels[0]);
    expect(upmixed.channels[1]).toEqual(mono.channels[0]);
    expect(upmixed.channels[0]).not.toBe(upmixed.channels[1]);

    // Multi-channel (>2) to stereo keeps channels 0 and 1
    const tri: AudioChannelsData = {
      sampleRate: 44100,
      channels: [
        new Float32Array([0.1]),
        new Float32Array([0.2]),
        new Float32Array([0.9]),
      ],
    };
    const triStereo = convertChannels(tri, 2);
    expect(triStereo.channels.length).toBe(2);
    expect(triStereo.channels[0]?.[0]).toBeCloseTo(0.1, 6);
    expect(triStereo.channels[1]?.[0]).toBeCloseTo(0.2, 6);
  });
});

describe('audio-engine silence detection and removal', () => {
  it('detects leading, middle, and trailing silence ranges ignoring short gaps', () => {
    const sampleRate = 100;
    const tone = makeSine(sampleRate, 0.4, 25, 0.8);
    const shortGap = new Float32Array(10); // 0.1s (< 0.25s minDuration)
    const leadSilence = new Float32Array(30); // 0.3s
    const midSilence = new Float32Array(40); // 0.4s
    const tailSilence = new Float32Array(35); // 0.35s

    const joined = joinAudio([
      { sampleRate, channels: [leadSilence] },
      { sampleRate, channels: [tone] },
      { sampleRate, channels: [shortGap] },
      { sampleRate, channels: [tone] },
      { sampleRate, channels: [midSilence] },
      { sampleRate, channels: [tone] },
      { sampleRate, channels: [tailSilence] },
    ]);

    const ranges = detectSilenceRanges(joined, -40, 0.25);
    expect(ranges.length).toBe(3);

    expect(ranges[0]?.startFrame).toBe(0);
    expect(ranges[0]?.endFrame).toBe(30);
    expect(ranges[0]?.durationSec).toBeCloseTo(0.3, 6);

    expect(ranges[1]?.startFrame).toBe(120);
    expect(ranges[1]?.endFrame).toBe(160);
    expect(ranges[1]?.durationSec).toBeCloseTo(0.4, 6);

    expect(ranges[2]?.startFrame).toBe(200);
    expect(ranges[2]?.endFrame).toBe(235);
    expect(ranges[2]?.durationSec).toBeCloseTo(0.35, 6);
  });

  it('removes silence while keeping padSec around audible regions', () => {
    const sampleRate = 100;
    const tone = makeSine(sampleRate, 0.3, 25, 0.8); // 30 frames
    const lead = new Float32Array(50); // 0.5s
    const mid = new Float32Array(50); // 0.5s
    const tail = new Float32Array(50); // 0.5s

    const joined = joinAudio([
      { sampleRate, channels: [lead] },
      { sampleRate, channels: [tone] },
      { sampleRate, channels: [mid] },
      { sampleRate, channels: [tone] },
      { sampleRate, channels: [tail] },
    ]);

    // padSec = 0.05s = 5 frames on each edge of each removed silent span:
    // lead keeps 5, tone1=30, mid keeps 5+5=10, tone2=30, tail keeps 5 => 80 frames
    const compact = removeSilence(joined, -40, 0.25, 0.05);
    expect(compact.channels[0]?.length).toBe(80);
    expect(inspectAudioMetadata(compact).durationSec).toBeCloseTo(0.8, 6);

    // Entirely silent input collapses to 0 frames
    const allSilent = removeSilence(
      { sampleRate, channels: [new Float32Array(100)] },
      -40,
      0.25,
      0.05
    );
    expect(allSilent.channels[0]?.length).toBe(0);
  });

  it('supports -Infinity threshold to match exact digital zero only', () => {
    const data: AudioChannelsData = {
      sampleRate: 10,
      channels: [new Float32Array([0, 0, 0, 0.0001, 0, 0, 0])],
    };
    const ranges = detectSilenceRanges(data, -Infinity, 0.25);
    expect(ranges).toHaveLength(2);
    expect(ranges[0]?.startFrame).toBe(0);
    expect(ranges[0]?.endFrame).toBe(3);
    expect(ranges[1]?.startFrame).toBe(4);
    expect(ranges[1]?.endFrame).toBe(7);
  });
});

describe('audio-engine invalid input guards', () => {
  const valid: AudioChannelsData = {
    sampleRate: 44100,
    channels: [new Float32Array([0.1, 0.2, 0.3])],
  };

  it('rejects malformed AudioChannelsData structures', () => {
    expect(() => inspectAudioMetadata({ sampleRate: 0, channels: [new Float32Array(4)] })).toThrow();
    expect(() => inspectAudioMetadata({ sampleRate: -44100, channels: [new Float32Array(4)] })).toThrow();
    expect(() => inspectAudioMetadata({ sampleRate: 44100, channels: [] })).toThrow();
    expect(() =>
      inspectAudioMetadata({
        sampleRate: 44100,
        channels: [new Float32Array(4), new Float32Array(3)],
      })
    ).toThrow(/mismatch/i);
  });

  it('rejects out-of-range parameters across DSP functions', () => {
    expect(() => encodeWavPcm16({ sampleRate: 44100.5, channels: [new Float32Array(4)] })).toThrow();
    expect(() => trimAudio(valid, -1, 1)).toThrow(RangeError);
    expect(() => trimAudio(valid, 2, 1)).toThrow(RangeError);
    expect(() => trimAudio(valid, Number.NaN, 1)).toThrow(RangeError);
    expect(() => normalizeAudioPeak(valid, 1)).toThrow(RangeError);
    expect(() => normalizeAudioPeak(valid, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => applyGain(valid, -0.5)).toThrow(RangeError);
    expect(() => applyGain(valid, Number.NaN)).toThrow(RangeError);
    expect(() => applyFade(valid, -0.1, 0)).toThrow(RangeError);
    expect(() => applyFade(valid, 0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => convertChannels(valid, 3 as 1)).toThrow(RangeError);
    expect(() => detectSilenceRanges(valid, 3, 0.25)).toThrow(RangeError);
    expect(() => detectSilenceRanges(valid, -40, 0)).toThrow(RangeError);
    expect(() => removeSilence(valid, -40, 0.25, -0.01)).toThrow(RangeError);
  });
});
