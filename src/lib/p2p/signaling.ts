/**
 * KaruviLab KVP2P1 Manual Signaling Codec & Transport
 *
 * Encodes/decodes WebRTC SDP offers/answers and gathered ICE candidates as a
 * checksummed, expiring single-line token suitable for copy/paste or QR exchange.
 * Zero external signaling server required.
 *
 * Format:
 *   KVP2P1|<sessionId>|<crc32Hex>|<base64urlUtf8Json>
 */

import { computeCrc32Hex } from '../text-airgap';
import {
  P2P_MAX_ICE_CANDIDATES,
  P2P_SIGNAL_DEFAULT_TTL_MS,
  P2P_SIGNAL_MAX_BYTES,
  P2P_SIGNAL_PREFIX,
  P2P_SIGNAL_VERSION,
  type P2PIceCandidatePayload,
  type P2PSignalBundle,
  type P2PSignalRole,
  type SignalingTransport,
} from './types';

const SESSION_ID_RE = /^[a-f0-9]{12,32}$/i;
const CRC32_HEX_RE = /^[a-f0-9]{8}$/i;
const B64URL_RE = /^[A-Za-z0-9_-]+$/;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  if (!B64URL_RE.test(input)) {
    throw new Error('Signaling token contains invalid base64url characters.');
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const rem = padded.length % 4;
  if (rem === 1) {
    throw new Error('Signaling token has invalid base64url length.');
  }
  const normalized = rem === 0 ? padded : padded + '='.repeat(4 - rem);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateP2PSessionId(): string {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('CSPRNG (crypto.getRandomValues) is required to create a P2P session ID.');
  }
  const bytes = new Uint8Array(8);
  cryptoObj.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function sanitizeCandidate(raw: unknown): P2PIceCandidatePayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid ICE candidate entry.');
  }
  const rec = raw as Record<string, unknown>;
  if (typeof rec.candidate !== 'string' || rec.candidate.trim().length === 0 || rec.candidate.length > 2048) {
    throw new Error('Invalid ICE candidate string.');
  }
  const sdpMid =
    rec.sdpMid === null || rec.sdpMid === undefined
      ? null
      : typeof rec.sdpMid === 'string' && rec.sdpMid.length <= 64
        ? rec.sdpMid
        : null;
  const sdpMLineIndex =
    rec.sdpMLineIndex === null || rec.sdpMLineIndex === undefined
      ? null
      : typeof rec.sdpMLineIndex === 'number' && Number.isInteger(rec.sdpMLineIndex) && rec.sdpMLineIndex >= 0 && rec.sdpMLineIndex <= 32
        ? rec.sdpMLineIndex
        : null;
  const out: P2PIceCandidatePayload = {
    candidate: rec.candidate,
    sdpMid,
    sdpMLineIndex,
  };
  if (typeof rec.usernameFragment === 'string' && rec.usernameFragment.length <= 128) {
    out.usernameFragment = rec.usernameFragment;
  }
  return out;
}

export function createSignalBundle(params: {
  sessionId?: string;
  role: P2PSignalRole;
  sdp: string;
  candidates?: P2PIceCandidatePayload[];
  ttlMs?: number;
  now?: number;
}): P2PSignalBundle {
  const sessionId = params.sessionId ?? generateP2PSessionId();
  if (!SESSION_ID_RE.test(sessionId)) {
    throw new Error('Invalid P2P session ID format.');
  }
  if (params.role !== 'offer' && params.role !== 'answer') {
    throw new Error(`Unsupported signaling role: "${String(params.role)}".`);
  }
  if (typeof params.sdp !== 'string' || params.sdp.trim().length === 0) {
    throw new Error('SDP payload must be a non-empty string.');
  }
  const rawCandidates = params.candidates ?? [];
  if (rawCandidates.length > P2P_MAX_ICE_CANDIDATES) {
    throw new Error(`Too many ICE candidates (${rawCandidates.length} > max ${P2P_MAX_ICE_CANDIDATES}).`);
  }
  const createdAt = params.now ?? Date.now();
  const ttlMs = params.ttlMs ?? P2P_SIGNAL_DEFAULT_TTL_MS;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new Error('Signaling TTL must be a positive number of milliseconds.');
  }

  return {
    v: P2P_SIGNAL_VERSION,
    sessionId: sessionId.toLowerCase(),
    role: params.role,
    createdAt,
    expiresAt: createdAt + Math.round(ttlMs),
    sdp: params.sdp,
    candidates: rawCandidates.map(sanitizeCandidate),
  };
}

/**
 * Serializes a P2PSignalBundle into a single-line KVP2P1 token protected by CRC-32.
 */
export function encodeSignalBundle(bundle: P2PSignalBundle): string {
  if (bundle.v !== P2P_SIGNAL_VERSION) {
    throw new Error(`Unsupported signaling version: ${String(bundle.v)}.`);
  }
  if (!SESSION_ID_RE.test(bundle.sessionId)) {
    throw new Error('Invalid P2P session ID format.');
  }
  if (bundle.candidates.length > P2P_MAX_ICE_CANDIDATES) {
    throw new Error(`Too many ICE candidates (max ${P2P_MAX_ICE_CANDIDATES}).`);
  }
  const json = JSON.stringify(bundle);
  const bytes = textEncoder.encode(json);
  if (bytes.byteLength > P2P_SIGNAL_MAX_BYTES) {
    throw new Error(`Signaling bundle exceeds maximum size (${P2P_SIGNAL_MAX_BYTES} bytes).`);
  }
  const payload = bytesToBase64Url(bytes);
  const crc = computeCrc32Hex(payload);
  return `${P2P_SIGNAL_PREFIX}|${bundle.sessionId.toLowerCase()}|${crc}|${payload}`;
}

/**
 * Parses and strictly validates a KVP2P1 signaling token.
 * Checks prefix, size limit, CRC-32 integrity, schema version, role, sessionId,
 * ICE candidate bounds, and expiry timestamp.
 */
export function decodeSignalBundle(
  token: string,
  options?: { expectedRole?: P2PSignalRole; expectedSessionId?: string; now?: number }
): P2PSignalBundle {
  const trimmed = token.trim();
  if (trimmed.length === 0 || textEncoder.encode(trimmed).byteLength > P2P_SIGNAL_MAX_BYTES * 2) {
    throw new Error('Signaling token is empty or exceeds maximum permitted size.');
  }
  const parts = trimmed.split('|');
  if (parts.length !== 4) {
    throw new Error('Malformed KVP2P1 signaling token.');
  }
  const [prefix, sessionId, crcHex, payload] = parts;
  if (prefix !== P2P_SIGNAL_PREFIX) {
    throw new Error(`Unsupported signaling prefix: "${prefix ?? ''}".`);
  }
  if (!sessionId || !SESSION_ID_RE.test(sessionId)) {
    throw new Error('Invalid P2P session ID in signaling token.');
  }
  if (!crcHex || !CRC32_HEX_RE.test(crcHex)) {
    throw new Error('Invalid CRC-32 checksum format in signaling token.');
  }
  if (!payload || payload.length === 0) {
    throw new Error('Missing signaling payload.');
  }
  const actualCrc = computeCrc32Hex(payload);
  if (actualCrc !== crcHex.toLowerCase()) {
    throw new Error('Signaling token checksum mismatch (corrupted or tampered token).');
  }

  let parsed: unknown;
  try {
    const jsonBytes = base64UrlToBytes(payload);
    if (jsonBytes.byteLength > P2P_SIGNAL_MAX_BYTES) {
      throw new Error('Decoded signaling bundle exceeds maximum permitted size.');
    }
    parsed = JSON.parse(textDecoder.decode(jsonBytes));
  } catch (err) {
    if (err instanceof Error && err.message.includes('maximum permitted size')) throw err;
    throw new Error('Signaling payload is not valid UTF-8 JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Signaling payload must be a JSON object.');
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.v !== P2P_SIGNAL_VERSION) {
    throw new Error(`Unsupported signaling bundle version: "${String(rec.v)}".`);
  }
  if (typeof rec.sessionId !== 'string' || rec.sessionId.toLowerCase() !== sessionId.toLowerCase()) {
    throw new Error('Signaling bundle session ID mismatch.');
  }
  if (rec.role !== 'offer' && rec.role !== 'answer') {
    throw new Error(`Invalid signaling role: "${String(rec.role)}".`);
  }
  if (typeof rec.sdp !== 'string' || rec.sdp.trim().length === 0) {
    throw new Error('Signaling bundle is missing SDP text.');
  }
  if (typeof rec.createdAt !== 'number' || typeof rec.expiresAt !== 'number' || !Number.isFinite(rec.createdAt) || !Number.isFinite(rec.expiresAt)) {
    throw new Error('Signaling bundle has invalid timestamps.');
  }
  if (rec.expiresAt <= rec.createdAt) {
    throw new Error('Signaling bundle expiry must be after creation time.');
  }
  const now = options?.now ?? Date.now();
  if (now > rec.expiresAt) {
    throw new Error('Signaling token has expired. Generate a new offer/answer.');
  }
  if (options?.expectedRole && rec.role !== options.expectedRole) {
    throw new Error(`Expected signaling role "${options.expectedRole}", received "${rec.role}".`);
  }
  if (options?.expectedSessionId && rec.sessionId.toLowerCase() !== options.expectedSessionId.toLowerCase()) {
    throw new Error('Signaling token belongs to a different session.');
  }
  if (!Array.isArray(rec.candidates) || rec.candidates.length > P2P_MAX_ICE_CANDIDATES) {
    throw new Error(`Invalid or excessive ICE candidates (max ${P2P_MAX_ICE_CANDIDATES}).`);
  }

  return {
    v: P2P_SIGNAL_VERSION,
    sessionId: rec.sessionId.toLowerCase(),
    role: rec.role,
    createdAt: rec.createdAt,
    expiresAt: rec.expiresAt,
    sdp: rec.sdp,
    candidates: rec.candidates.map(sanitizeCandidate),
  };
}

/**
 * Default manual QR/copy-paste SignalingTransport implementation.
 * Holds zero backend state and transmits nothing over the network.
 */
export class ManualSignalingTransport implements SignalingTransport {
  public readonly kind = 'manual' as const;

  constructor(
    private readonly onOutgoing: (encodedBundle: string, role: P2PSignalRole) => void | Promise<void>,
    private readonly requestIncoming: (role: P2PSignalRole, signal?: AbortSignal) => Promise<string>
  ) {}

  async send(encodedBundle: string, role: P2PSignalRole): Promise<void> {
    await this.onOutgoing(encodedBundle, role);
  }

  async receive(role: P2PSignalRole, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) {
      throw new DOMException('Signaling cancelled.', 'AbortError');
    }
    return this.requestIncoming(role, signal);
  }
}
