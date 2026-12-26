/**
 * Pure, zero-dependency Audio DSP & RIFF/WAVE PCM-16 Engine.
 *
 * Operates exclusively on planar `Float32Array[]` channel arrays and a numeric
 * `sampleRate`, so every function runs cleanly in Node (Vitest), Web Workers,
 * and browser Web Audio pipelines without DOM or Node-only APIs.
 *
 * All transforms are pure: inputs are never mutated, and output channel arrays
 * own fresh `Float32Array` buffers safe for worker transfer (`PERF-02`).
 */

export interface AudioChannelsData {
  sampleRate: number;
  channels: Float32Array[];
}

export interface AudioMetadata {
  durationSec: number;
  sampleRate: number;
  channelCount: number;
  frameCount: number;
  peakLinear: number;
  peakDbFs: number;
  rmsDbFs: number;
  /** Count of samples whose absolute value strictly exceeds 1.0 or is non-finite. */
  clippingSamples: number;
}

export interface SilenceRange {
  startSec: number;
  endSec: number;
  durationSec: number;
  startFrame: number;
  endFrame: number;
}

const WAV_HEADER_SIZE = 44;
const WAV_BITS_PER_SAMPLE = 16;
const WAV_BYTES_PER_SAMPLE = WAV_BITS_PER_SAMPLE / 8;
const MAX_UINT16 = 0xffff;
const MAX_UINT32 = 0xffffffff;

function dbToLinear(db: number): number {
  return db === -Infinity ? 0 : Math.pow(10, db / 20);
}

function linearToDb(linear: number): number {
  return linear > 0 ? 20 * Math.log10(linear) : -Infinity;
}

/**
 * Validates an `AudioChannelsData` structure and returns its shared frame count.
 * Throws descriptive errors for missing/empty channel lists, invalid sample rates,
 * non-`Float32Array` channels, or mismatched channel lengths.
 */
function validateAudioData(data: AudioChannelsData): number {
  if (!data || typeof data !== 'object') {
    throw new TypeError('Audio data must be an object with sampleRate and channels.');
  }
  if (!Number.isFinite(data.sampleRate) || data.sampleRate <= 0) {
    throw new RangeError('sampleRate must be a finite positive number.');
  }
  if (!Array.isArray(data.channels) || data.channels.length === 0) {
    throw new RangeError('channels must be a non-empty array of Float32Array.');
  }

  const first = data.channels[0];
  if (!(first instanceof Float32Array)) {
    throw new TypeError('Channel 0 must be a Float32Array.');
  }

  const frameCount = first.length;
  for (let c = 1; c < data.channels.length; c++) {
    const channel = data.channels[c];
    if (!(channel instanceof Float32Array)) {
      throw new TypeError(`Channel ${c} must be a Float32Array.`);
    }
    if (channel.length !== frameCount) {
      throw new Error(
        `Channel length mismatch: channel 0 has ${frameCount} frames, channel ${c} has ${channel.length} frames.`
      );
    }
  }

  return frameCount;
}

function cloneAudioData(data: AudioChannelsData): AudioChannelsData {
  return {
    sampleRate: data.sampleRate,
    channels: data.channels.map((ch) => ch.slice()),
  };
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function clampFloatToInt16(raw: number): number {
  if (!Number.isFinite(raw)) {
    return 0;
  }
  const clamped = Math.max(-1, Math.min(1, raw));
  return clamped < 0
    ? Math.max(-0x8000, Math.round(clamped * 0x8000))
    : Math.min(0x7fff, Math.round(clamped * 0x7fff));
}

function encodeWavPcm16Buffer(data: AudioChannelsData): ArrayBuffer {
  const frameCount = validateAudioData(data);
  const sampleRate = data.sampleRate;
  const numChannels = data.channels.length;

  if (!Number.isInteger(sampleRate) || sampleRate > MAX_UINT32) {
    throw new RangeError(
      `WAV sampleRate must be a positive integer <= ${MAX_UINT32}, received ${sampleRate}.`
    );
  }
  if (numChannels > MAX_UINT16) {
    throw new RangeError(
      `WAV channel count must be <= ${MAX_UINT16}, received ${numChannels}.`
    );
  }

  const blockAlign = numChannels * WAV_BYTES_PER_SAMPLE;
  if (blockAlign > MAX_UINT16) {
    throw new RangeError(`WAV blockAlign (${blockAlign}) exceeds uint16 limit.`);
  }

  const byteRate = sampleRate * blockAlign;
  if (byteRate > MAX_UINT32) {
    throw new RangeError(`WAV byteRate (${byteRate}) exceeds uint32 limit.`);
  }

  const dataSize = frameCount * blockAlign;
  if (dataSize > MAX_UINT32 - (WAV_HEADER_SIZE - 8)) {
    throw new RangeError(`WAV data size (${dataSize} bytes) exceeds 4 GiB RIFF limit.`);
  }

  const buffer = new ArrayBuffer(WAV_HEADER_SIZE + dataSize);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  // fmt subchunk (PCM = 1, 16-bit signed little-endian)
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, WAV_BITS_PER_SAMPLE, true);

  // data subchunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = WAV_HEADER_SIZE;
  for (let frame = 0; frame < frameCount; frame++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const channelData = data.channels[ch];
      const sample = channelData !== undefined ? (channelData[frame] ?? 0) : 0;
      view.setInt16(offset, clampFloatToInt16(sample), true);
      offset += WAV_BYTES_PER_SAMPLE;
    }
  }

  return buffer;
}

/**
 * Inspects core signal metadata for a planar channel-array buffer.
 *
 * `peakDbFs` and `rmsDbFs` return `-Infinity` for silence or empty audio.
 * `clippingSamples` counts samples where `!Number.isFinite(s) || Math.abs(s) > 1.0`.
 */
export function inspectAudioMetadata(data: AudioChannelsData): AudioMetadata {
  const frameCount = validateAudioData(data);
  const channelCount = data.channels.length;
  let peakLinear = 0;
  let sumSquares = 0;
  let finiteCount = 0;
  let clippingSamples = 0;

  for (const channel of data.channels) {
    for (let i = 0; i < frameCount; i++) {
      const sample = channel[i] ?? 0;
      if (!Number.isFinite(sample)) {
        clippingSamples += 1;
        continue;
      }
      finiteCount += 1;
      const abs = Math.abs(sample);
      if (abs > peakLinear) {
        peakLinear = abs;
      }
      if (abs > 1) {
        clippingSamples += 1;
      }
      sumSquares += sample * sample;
    }
  }

  const rmsLinear = finiteCount > 0 ? Math.sqrt(sumSquares / finiteCount) : 0;

  return {
    durationSec: frameCount / data.sampleRate,
    sampleRate: data.sampleRate,
    channelCount,
    frameCount,
    peakLinear,
    peakDbFs: linearToDb(peakLinear),
    rmsDbFs: linearToDb(rmsLinear),
    clippingSamples,
  };
}

/**
 * Encodes planar float samples into a valid 44-byte RIFF/WAVE PCM 16-bit byte array.
 * Out-of-range samples are clamped to `[-1, 1]` and non-finite values encode as `0`.
 */
export function encodeWavPcm16(data: AudioChannelsData): Uint8Array {
  return new Uint8Array(encodeWavPcm16Buffer(data));
}

/**
 * Encodes planar float samples into an `audio/wav` PCM 16-bit `Blob`.
 */
export function audioToWavBlob(data: AudioChannelsData): Blob {
  return new Blob([encodeWavPcm16Buffer(data)], { type: 'audio/wav' });
}

/**
 * Trims audio to `[startSec, endSec)` using nearest-sample rounding.
 * `endSec` is clamped to `durationSec`; if `startSec >= durationSec`, returns a
 * 0-frame `AudioChannelsData` preserving `sampleRate` and `channelCount`.
 */
export function trimAudio(
  data: AudioChannelsData,
  startSec: number,
  endSec: number
): AudioChannelsData {
  const frameCount = validateAudioData(data);
  if (!Number.isFinite(startSec) || startSec < 0) {
    throw new RangeError('startSec must be a finite non-negative number.');
  }
  if (!Number.isFinite(endSec) || endSec <= startSec) {
    throw new RangeError('endSec must be a finite number greater than startSec.');
  }

  const startFrame = Math.min(frameCount, Math.max(0, Math.round(startSec * data.sampleRate)));
  const endFrame = Math.min(frameCount, Math.max(startFrame, Math.round(endSec * data.sampleRate)));

  return {
    sampleRate: data.sampleRate,
    channels: data.channels.map((ch) => ch.slice(startFrame, endFrame)),
  };
}

/**
 * Concatenates one or more audio segments back-to-back.
 *
 * Requires matching `sampleRate` across all segments. When channel counts differ,
 * mono (`1`-channel) segments are duplicated across every output channel to preserve
 * center balance, while missing channels on multi-channel segments are zero-padded.
 */
export function joinAudio(segments: readonly AudioChannelsData[]): AudioChannelsData {
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new RangeError('At least one audio segment is required to join.');
  }

  const first = segments[0];
  if (!first) {
    throw new RangeError('Segment 0 is missing.');
  }
  const firstFrameCount = validateAudioData(first);
  const sampleRate = first.sampleRate;

  let maxChannels = first.channels.length;
  let totalFrames = firstFrameCount;

  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) {
      throw new RangeError(`Segment ${i} is missing.`);
    }
    const segFrames = validateAudioData(seg);
    if (seg.sampleRate !== sampleRate) {
      throw new Error(
        `Sample rate mismatch at segment ${i}: expected ${sampleRate} Hz, received ${seg.sampleRate} Hz.`
      );
    }
    if (seg.channels.length > maxChannels) {
      maxChannels = seg.channels.length;
    }
    totalFrames += segFrames;
    if (!Number.isSafeInteger(totalFrames)) {
      throw new RangeError('Joined audio frame count exceeds safe integer range.');
    }
  }

  const outChannels = Array.from({ length: maxChannels }, () => new Float32Array(totalFrames));
  let offset = 0;

  for (const seg of segments) {
    const firstSegCh = seg.channels[0];
    const segFrames = firstSegCh ? firstSegCh.length : 0;
    const isMono = seg.channels.length === 1;

    for (let c = 0; c < maxChannels; c++) {
      const target = outChannels[c];
      if (!target) continue;
      const source = isMono ? firstSegCh : seg.channels[c];
      if (source) {
        target.set(source, offset);
      }
      // Missing channels on multi-channel segments remain zero-filled (silence).
    }
    offset += segFrames;
  }

  return {
    sampleRate,
    channels: outChannels,
  };
}

/**
 * Applies uniform **peak normalization** — NOT LUFS / integrated loudness normalization.
 *
 * Scales every channel by the same linear factor so the highest finite sample magnitude
 * reaches `targetDbFs` (`<= 0` dBFS). If the buffer is empty or completely silent
 * (peak = 0), returns an unmodified clone without dividing by zero or introducing NaN.
 */
export function normalizeAudioPeak(
  data: AudioChannelsData,
  targetDbFs = -1
): AudioChannelsData {
  const frameCount = validateAudioData(data);
  if (!Number.isFinite(targetDbFs) || targetDbFs > 0) {
    throw new RangeError('targetDbFs must be a finite number <= 0.');
  }
  if (frameCount === 0) {
    return cloneAudioData(data);
  }

  let peakLinear = 0;
  for (const channel of data.channels) {
    for (let i = 0; i < frameCount; i++) {
      const sample = channel[i] ?? 0;
      if (!Number.isFinite(sample)) continue;
      const abs = Math.abs(sample);
      if (abs > peakLinear) {
        peakLinear = abs;
      }
    }
  }

  if (peakLinear === 0) {
    return cloneAudioData(data);
  }

  const multiplier = dbToLinear(targetDbFs) / peakLinear;
  return applyGain(data, multiplier);
}

/**
 * Scales all samples across every channel by a non-negative linear gain `multiplier`.
 * Negative multipliers are rejected to avoid silent polarity inversion or dB/linear misuse.
 */
export function applyGain(data: AudioChannelsData, multiplier: number): AudioChannelsData {
  const frameCount = validateAudioData(data);
  if (!Number.isFinite(multiplier) || multiplier < 0) {
    throw new RangeError('Gain multiplier must be a finite non-negative number.');
  }

  return {
    sampleRate: data.sampleRate,
    channels: data.channels.map((channel) => {
      const out = new Float32Array(frameCount);
      for (let i = 0; i < frameCount; i++) {
        out[i] = (channel[i] ?? 0) * multiplier;
      }
      return out;
    }),
  };
}

/**
 * Applies linear fade-in and fade-out ramps in seconds.
 * When `fadeInSec + fadeOutSec` exceeds clip duration, both envelopes multiply
 * cleanly without discontinuities or gain overshoot.
 */
export function applyFade(
  data: AudioChannelsData,
  fadeInSec: number,
  fadeOutSec: number
): AudioChannelsData {
  const frameCount = validateAudioData(data);
  if (!Number.isFinite(fadeInSec) || fadeInSec < 0) {
    throw new RangeError('fadeInSec must be a finite non-negative number.');
  }
  if (!Number.isFinite(fadeOutSec) || fadeOutSec < 0) {
    throw new RangeError('fadeOutSec must be a finite non-negative number.');
  }

  const fadeInFrames = Math.min(frameCount, Math.round(fadeInSec * data.sampleRate));
  const fadeOutFrames = Math.min(frameCount, Math.round(fadeOutSec * data.sampleRate));

  return {
    sampleRate: data.sampleRate,
    channels: data.channels.map((channel) => {
      const out = channel.slice();
      for (let i = 0; i < frameCount; i++) {
        let envelope = 1;
        if (fadeInFrames > 0 && i < fadeInFrames) {
          envelope *= i / fadeInFrames;
        }
        if (fadeOutFrames > 0 && i >= frameCount - fadeOutFrames) {
          envelope *= (frameCount - 1 - i) / fadeOutFrames;
        }
        if (envelope !== 1) {
          out[i] = (out[i] ?? 0) * envelope;
        }
      }
      return out;
    }),
  };
}

/**
 * Reverses frame order across all channels while preserving channel alignment.
 */
export function reverseAudio(data: AudioChannelsData): AudioChannelsData {
  const frameCount = validateAudioData(data);
  return {
    sampleRate: data.sampleRate,
    channels: data.channels.map((channel) => {
      const out = new Float32Array(frameCount);
      for (let i = 0; i < frameCount; i++) {
        out[i] = channel[frameCount - 1 - i] ?? 0;
      }
      return out;
    }),
  };
}

/**
 * Converts audio channel layout to mono (`1`) or stereo (`2`).
 * - Downmix to mono: equal-weight average across all input channels.
 * - Upmix mono to stereo: duplicates channel 0 into left and right.
 * - Multi-channel (`> 2`) to stereo: retains channels 0 and 1.
 */
export function convertChannels(
  data: AudioChannelsData,
  targetChannels: 1 | 2
): AudioChannelsData {
  const frameCount = validateAudioData(data);
  if (targetChannels !== 1 && targetChannels !== 2) {
    throw new RangeError('targetChannels must be 1 (mono) or 2 (stereo).');
  }

  const sourceCount = data.channels.length;
  if (sourceCount === targetChannels) {
    return cloneAudioData(data);
  }

  if (targetChannels === 1) {
    const mono = new Float32Array(frameCount);
    for (let i = 0; i < frameCount; i++) {
      let sum = 0;
      for (let c = 0; c < sourceCount; c++) {
        const ch = data.channels[c];
        sum += ch !== undefined ? (ch[i] ?? 0) : 0;
      }
      mono[i] = sum / sourceCount;
    }
    return { sampleRate: data.sampleRate, channels: [mono] };
  }

  const leftSource = data.channels[0];
  if (!leftSource) {
    throw new Error('Channel 0 is missing.');
  }
  if (sourceCount === 1) {
    return {
      sampleRate: data.sampleRate,
      channels: [leftSource.slice(), leftSource.slice()],
    };
  }

  const rightSource = data.channels[1];
  if (!rightSource) {
    throw new Error('Channel 1 is missing.');
  }
  return {
    sampleRate: data.sampleRate,
    channels: [leftSource.slice(), rightSource.slice()],
  };
}

/**
 * Detects contiguous silent regions where every channel stays at or below
 * `thresholdDbFs` for at least `minDurationSec`.
 * Pass `thresholdDbFs = -Infinity` to match exact digital zero (`0.0`).
 */
export function detectSilenceRanges(
  data: AudioChannelsData,
  thresholdDbFs = -40,
  minDurationSec = 0.25
): SilenceRange[] {
  const frameCount = validateAudioData(data);
  if (Number.isNaN(thresholdDbFs) || thresholdDbFs > 0) {
    throw new RangeError('thresholdDbFs must be <= 0 (or -Infinity for digital silence).');
  }
  if (!Number.isFinite(minDurationSec) || minDurationSec <= 0) {
    throw new RangeError('minDurationSec must be a finite positive number.');
  }

  if (frameCount === 0) {
    return [];
  }

  const thresholdLinear = dbToLinear(thresholdDbFs);
  const minFrames = Math.max(1, Math.round(minDurationSec * data.sampleRate));
  const ranges: SilenceRange[] = [];
  let runStart: number | null = null;

  for (let frame = 0; frame < frameCount; frame++) {
    let isSilent = true;
    for (const channel of data.channels) {
      const sample = channel[frame] ?? 0;
      if (!Number.isFinite(sample) || Math.abs(sample) > thresholdLinear) {
        isSilent = false;
        break;
      }
    }

    if (isSilent) {
      if (runStart === null) {
        runStart = frame;
      }
    } else if (runStart !== null) {
      const runLength = frame - runStart;
      if (runLength >= minFrames) {
        ranges.push({
          startFrame: runStart,
          endFrame: frame,
          startSec: runStart / data.sampleRate,
          endSec: frame / data.sampleRate,
          durationSec: runLength / data.sampleRate,
        });
      }
      runStart = null;
    }
  }

  if (runStart !== null) {
    const runLength = frameCount - runStart;
    if (runLength >= minFrames) {
      ranges.push({
        startFrame: runStart,
        endFrame: frameCount,
        startSec: runStart / data.sampleRate,
        endSec: frameCount / data.sampleRate,
        durationSec: runLength / data.sampleRate,
      });
    }
  }

  return ranges;
}

/**
 * Removes detected silent regions while preserving `padSec` of silence on each
 * edge adjacent to non-silent audio. If the entire clip is silent, returns a
 * 0-frame `AudioChannelsData` preserving `sampleRate` and `channelCount`.
 */
export function removeSilence(
  data: AudioChannelsData,
  thresholdDbFs = -40,
  minDurationSec = 0.25,
  padSec = 0.05
): AudioChannelsData {
  const frameCount = validateAudioData(data);
  if (!Number.isFinite(padSec) || padSec < 0) {
    throw new RangeError('padSec must be a finite non-negative number.');
  }

  const silentRanges = detectSilenceRanges(data, thresholdDbFs, minDurationSec);
  if (silentRanges.length === 0) {
    return cloneAudioData(data);
  }

  const padFrames = Math.round(padSec * data.sampleRate);
  const keepSegments: Array<{ start: number; end: number }> = [];
  let cursor = 0;

  for (const range of silentRanges) {
    if (range.startFrame === 0 && range.endFrame === frameCount) {
      return {
        sampleRate: data.sampleRate,
        channels: data.channels.map(() => new Float32Array(0)),
      };
    }

    const trimStart = range.startFrame === 0 ? 0 : range.startFrame + padFrames;
    const trimEnd = range.endFrame === frameCount ? frameCount : range.endFrame - padFrames;
    if (trimEnd <= trimStart) {
      continue;
    }

    if (trimStart > cursor) {
      keepSegments.push({ start: cursor, end: trimStart });
    }
    cursor = trimEnd;
  }

  if (cursor < frameCount) {
    keepSegments.push({ start: cursor, end: frameCount });
  }

  const keptFrames = keepSegments.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
  const outChannels = data.channels.map(() => new Float32Array(keptFrames));
  let writeOffset = 0;

  for (const seg of keepSegments) {
    const length = seg.end - seg.start;
    for (let c = 0; c < data.channels.length; c++) {
      const src = data.channels[c];
      const dst = outChannels[c];
      if (src && dst) {
        dst.set(src.subarray(seg.start, seg.end), writeOffset);
      }
    }
    writeOffset += length;
  }

  return {
    sampleRate: data.sampleRate,
    channels: outChannels,
  };
}
