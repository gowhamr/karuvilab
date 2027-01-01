/**
 * KaruviLab Browser-Native WebRTC P2P Transfer Types (KVP2P1)
 *
 * Zero external dependencies. Supports manual QR/text signaling behind a
 * replaceable SignalingTransport interface and honest direct-vs-relayed
 * connection reporting.
 */

export const P2P_SIGNAL_PREFIX = 'KVP2P1';
export const P2P_SIGNAL_VERSION = 1;
export const P2P_SIGNAL_DEFAULT_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const P2P_SIGNAL_MAX_BYTES = 128 * 1024; // 128 KiB
export const P2P_MAX_ICE_CANDIDATES = 32;
export const P2P_DEFAULT_CHUNK_SIZE = 16 * 1024; // 16 KiB safe across SCTP stacks
export const P2P_MIN_CHUNK_SIZE = 1024; // 1 KiB
export const P2P_MAX_CHUNK_SIZE = 64 * 1024; // 64 KiB
export const P2P_DEFAULT_MAX_FILE_BYTES = 500 * 1024 * 1024; // 500 MiB
export const P2P_BUFFERED_AMOUNT_LOW_THRESHOLD = 256 * 1024; // 256 KiB
export const P2P_HIGH_WATER_MARK = 1024 * 1024; // 1 MiB

export type P2PSignalRole = 'offer' | 'answer';

export interface P2PIceCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
  usernameFragment?: string | null;
}

export interface P2PSignalBundle {
  v: 1;
  sessionId: string;
  role: P2PSignalRole;
  createdAt: number;
  expiresAt: number;
  sdp: string;
  candidates: P2PIceCandidatePayload[];
}

export type P2PTransferState =
  | 'idle'
  | 'creating-offer'
  | 'waiting-answer'
  | 'creating-answer'
  | 'connecting'
  | 'connected'
  | 'transferring'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type P2PConnectionRoute = 'direct' | 'relayed' | 'unknown';

export interface P2PIceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface P2PManifest {
  v: 1;
  sessionId: string;
  fileName: string;
  mimeType: string;
  size: number;
  chunkSize: number;
  totalChunks: number;
  sha256: string;
}

export type P2PControlMessage =
  | { type: 'manifest'; manifest: P2PManifest }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'cancel'; reason?: string }
  | { type: 'ack'; seq: number }
  | { type: 'complete'; sha256: string; verified: boolean };

export interface P2PProgress {
  state: P2PTransferState;
  bytesTransferred: number;
  totalBytes: number;
  chunksTransferred: number;
  totalChunks: number;
  percent: number;
  route: P2PConnectionRoute;
}

export interface P2PReceiveResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
  route: P2PConnectionRoute;
}

/**
 * Replaceable signaling transport interface.
 * Default implementation uses manual QR/text exchange (zero backend required).
 * Future approved signaling backends may implement this interface without
 * modifying WebRtcTransferSession.
 */
export interface SignalingTransport {
  readonly kind: 'manual' | 'custom';
  send(encodedBundle: string, role: P2PSignalRole): Promise<void>;
  receive(role: P2PSignalRole, signal?: AbortSignal): Promise<string>;
}
