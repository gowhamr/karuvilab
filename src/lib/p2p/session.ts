/**
 * KaruviLab Browser-Native WebRTC P2P Transfer Session
 *
 * Security & privacy invariants:
 * - Zero hardcoded public TURN credentials. Callers supply optional ICE servers.
 * - Explicitly reports whether the active candidate pair is 'direct' or 'relayed'
 *   so the UI never claims direct P2P connectivity when a TURN relay is used.
 * - Streams file slices through DataChannel with backpressure, pause/resume,
 *   AbortSignal cancellation, duplicate/out-of-order rejection, and SHA-256 check.
 * - Cleans up RTCPeerConnection and RTCDataChannel deterministically on close/error.
 */

import { sanitizeEnvelopeFileName } from '../crypto-envelope';
import {
  encodeChunkFrame,
  decodeChunkFrame,
  hashBlobSha256,
  parseControlMessage,
  sanitizeP2PMimeType,
} from './protocol';
import {
  createSignalBundle,
  decodeSignalBundle,
  encodeSignalBundle,
  generateP2PSessionId,
} from './signaling';
import {
  P2P_BUFFERED_AMOUNT_LOW_THRESHOLD,
  P2P_DEFAULT_CHUNK_SIZE,
  P2P_DEFAULT_MAX_FILE_BYTES,
  P2P_HIGH_WATER_MARK,
  type P2PConnectionRoute,
  type P2PControlMessage,
  type P2PIceCandidatePayload,
  type P2PIceServerConfig,
  type P2PManifest,
  type P2PProgress,
  type P2PReceiveResult,
  type P2PTransferState,
} from './types';

export interface WebRtcSessionOptions {
  /** Optional user-supplied STUN/TURN configuration. Default: empty (host/local candidates only). */
  iceServers?: P2PIceServerConfig[];
  /** Maximum file size accepted when receiving. Default: 500 MiB. */
  maxFileBytes?: number;
  /** Timeout for ICE gathering before exporting manual signaling token. Default: 5000ms. */
  iceGatherTimeoutMs?: number;
  /** Custom RTCPeerConnection constructor (used for unit tests). */
  peerConnectionFactory?: (config: RTCConfiguration) => RTCPeerConnection;
  onStateChange?: (state: P2PTransferState) => void;
  onProgress?: (progress: P2PProgress) => void;
  onRouteChange?: (route: P2PConnectionRoute) => void;
  onReceivedFile?: (result: P2PReceiveResult) => void;
  onError?: (err: Error) => void;
}

export class WebRtcTransferSession {
  public readonly sessionId: string;
  private readonly iceServers: P2PIceServerConfig[];
  private readonly maxFileBytes: number;
  private readonly iceGatherTimeoutMs: number;
  private readonly pcFactory: (config: RTCConfiguration) => RTCPeerConnection;
  private readonly opts: WebRtcSessionOptions;

  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private state: P2PTransferState = 'idle';
  private route: P2PConnectionRoute = 'unknown';
  private paused = false;
  private resumeResolvers: Array<() => void> = [];
  private gatheredCandidates: P2PIceCandidatePayload[] = [];
  private activeAbort: AbortController | null = null;

  // Receiver state
  private rxManifest: P2PManifest | null = null;
  private rxChunks = new Map<number, Uint8Array>();
  private rxBytes = 0;

  constructor(options: WebRtcSessionOptions = {}, existingSessionId?: string) {
    this.sessionId = existingSessionId ?? generateP2PSessionId();
    this.iceServers = options.iceServers ?? [];
    this.maxFileBytes = options.maxFileBytes ?? P2P_DEFAULT_MAX_FILE_BYTES;
    this.iceGatherTimeoutMs = options.iceGatherTimeoutMs ?? 5000;
    this.pcFactory =
      options.peerConnectionFactory ??
      ((cfg) => {
        if (typeof RTCPeerConnection === 'undefined') {
          throw new Error('WebRTC (RTCPeerConnection) is not available in this browser.');
        }
        return new RTCPeerConnection(cfg);
      });
    this.opts = options;
  }

  public getState(): P2PTransferState {
    return this.state;
  }

  public getRoute(): P2PConnectionRoute {
    return this.route;
  }

  private setState(next: P2PTransferState): void {
    this.state = next;
    this.opts.onStateChange?.(next);
  }

  private setRoute(next: P2PConnectionRoute): void {
    if (this.route !== next) {
      this.route = next;
      this.opts.onRouteChange?.(next);
    }
  }

  private ensurePeerConnection(): RTCPeerConnection {
    if (this.pc) return this.pc;
    const pc = this.pcFactory({
      iceServers: this.iceServers.map((s) => ({ ...s })),
    });
    this.gatheredCandidates = [];

    pc.onicecandidate = (event: RTCPeerConnectionIceEvent) => {
      if (event.candidate && this.gatheredCandidates.length < 32) {
        this.gatheredCandidates.push({
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? null,
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
          ...(event.candidate.usernameFragment ? { usernameFragment: event.candidate.usernameFragment } : {}),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        void this.refreshConnectionRoute();
        if (this.state === 'connecting' || this.state === 'waiting-answer') {
          this.setState('connected');
        }
      } else if (pc.connectionState === 'failed') {
        this.setState('failed');
        this.opts.onError?.(
          new Error(
            'WebRTC connection failed. Direct peer-to-peer connectivity may be blocked by NAT/firewall without a configured TURN relay.'
          )
        );
      } else if (pc.connectionState === 'closed' && this.state !== 'completed' && this.state !== 'cancelled') {
        this.setState('cancelled');
      }
    };

    pc.ondatachannel = (event: RTCDataChannelEvent) => {
      this.attachChannel(event.channel);
    };

    this.pc = pc;
    return pc;
  }

  private attachChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.binaryType = 'arraybuffer';
    if ('bufferedAmountLowThreshold' in channel) {
      channel.bufferedAmountLowThreshold = P2P_BUFFERED_AMOUNT_LOW_THRESHOLD;
    }

    channel.onopen = () => {
      void this.refreshConnectionRoute();
      if (this.state !== 'transferring' && this.state !== 'completed') {
        this.setState('connected');
      }
    };

    channel.onmessage = (event: MessageEvent) => {
      if (typeof event.data === 'string') {
        this.handleControlMessage(event.data);
      } else if (event.data instanceof ArrayBuffer || event.data instanceof Uint8Array) {
        void this.handleBinaryChunk(event.data);
      }
    };

    channel.onerror = () => {
      if (this.state !== 'cancelled' && this.state !== 'completed') {
        this.setState('failed');
        this.opts.onError?.(new Error('WebRTC DataChannel error encountered.'));
      }
    };

    channel.onclose = () => {
      if (this.state === 'transferring' || this.state === 'paused') {
        this.setState('cancelled');
      }
    };
  }

  private async waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, this.iceGatherTimeoutMs);
      const prev = pc.onicegatheringstatechange;
      pc.onicegatheringstatechange = (ev) => {
        if (typeof prev === 'function') prev.call(pc, ev);
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          resolve();
        }
      };
    });
  }

  /**
   * Sender Step 1: Creates an offer and returns an encoded KVP2P1 manual signaling token.
   */
  public async createOfferToken(): Promise<string> {
    this.setState('creating-offer');
    const pc = this.ensurePeerConnection();
    const channel = pc.createDataChannel('karuvilab-p2p-v1', { ordered: true });
    this.attachChannel(channel);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);

    const localSdp = pc.localDescription?.sdp ?? offer.sdp ?? '';
    const bundle = createSignalBundle({
      sessionId: this.sessionId,
      role: 'offer',
      sdp: localSdp,
      candidates: this.gatheredCandidates,
    });
    this.setState('waiting-answer');
    return encodeSignalBundle(bundle);
  }

  /**
   * Receiver Step 1: Consumes an offer KVP2P1 token and returns an encoded answer token.
   */
  public async acceptOfferAndCreateAnswerToken(offerToken: string): Promise<string> {
    this.setState('creating-answer');
    const offerBundle = decodeSignalBundle(offerToken, {
      expectedRole: 'offer',
      expectedSessionId: this.sessionId,
    });
    const pc = this.ensurePeerConnection();
    await pc.setRemoteDescription({ type: 'offer', sdp: offerBundle.sdp });
    for (const c of offerBundle.candidates) {
      await pc.addIceCandidate(c);
    }

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);

    const localSdp = pc.localDescription?.sdp ?? answer.sdp ?? '';
    const answerBundle = createSignalBundle({
      sessionId: this.sessionId,
      role: 'answer',
      sdp: localSdp,
      candidates: this.gatheredCandidates,
    });
    this.setState('connecting');
    return encodeSignalBundle(answerBundle);
  }

  /**
   * Sender Step 2: Applies the receiver's KVP2P1 answer token.
   */
  public async acceptAnswerToken(answerToken: string): Promise<void> {
    const pc = this.ensurePeerConnection();
    const answerBundle = decodeSignalBundle(answerToken, {
      expectedRole: 'answer',
      expectedSessionId: this.sessionId,
    });
    this.setState('connecting');
    await pc.setRemoteDescription({ type: 'answer', sdp: answerBundle.sdp });
    for (const c of answerBundle.candidates) {
      await pc.addIceCandidate(c);
    }
  }

  /**
   * Inspects WebRTC stats to distinguish direct P2P from TURN-relayed traffic.
   */
  public async refreshConnectionRoute(): Promise<P2PConnectionRoute> {
    if (!this.pc || typeof this.pc.getStats !== 'function') {
      this.setRoute('unknown');
      return 'unknown';
    }
    try {
      const stats = await this.pc.getStats();
      let selectedPair: { localCandidateId?: string; remoteCandidateId?: string } | null = null;
      const candidates = new Map<string, { candidateType?: string }>();

      stats.forEach((report: Record<string, unknown>) => {
        if (report.type === 'candidate-pair' && (report.selected === true || report.state === 'succeeded')) {
          if (!selectedPair || report.selected === true) {
            selectedPair = {
              ...(typeof report.localCandidateId === 'string' ? { localCandidateId: report.localCandidateId } : {}),
              ...(typeof report.remoteCandidateId === 'string' ? { remoteCandidateId: report.remoteCandidateId } : {}),
            };
          }
        }
        if ((report.type === 'local-candidate' || report.type === 'remote-candidate') && typeof report.id === 'string') {
          candidates.set(report.id, {
            ...(typeof report.candidateType === 'string' ? { candidateType: report.candidateType } : {}),
          });
        }
      });

      if (!selectedPair) {
        this.setRoute('unknown');
        return 'unknown';
      }
      const pair = selectedPair as { localCandidateId?: string; remoteCandidateId?: string };
      const localType = pair.localCandidateId ? candidates.get(pair.localCandidateId)?.candidateType : undefined;
      const remoteType = pair.remoteCandidateId ? candidates.get(pair.remoteCandidateId)?.candidateType : undefined;
      const route: P2PConnectionRoute =
        localType === 'relay' || remoteType === 'relay'
          ? 'relayed'
          : localType || remoteType
            ? 'direct'
            : 'unknown';
      this.setRoute(route);
      return route;
    } catch {
      this.setRoute('unknown');
      return 'unknown';
    }
  }

  public pause(): void {
    this.paused = true;
    if (this.state === 'transferring') {
      this.setState('paused');
      this.sendControl({ type: 'pause' });
    }
  }

  public resume(): void {
    this.paused = false;
    if (this.state === 'paused') {
      this.setState('transferring');
      this.sendControl({ type: 'resume' });
    }
    const pending = this.resumeResolvers.splice(0);
    for (const resolve of pending) resolve();
  }

  public cancel(reason: string = 'Cancelled by user'): void {
    this.paused = false;
    this.activeAbort?.abort();
    const pending = this.resumeResolvers.splice(0);
    for (const resolve of pending) resolve();
    try {
      this.sendControl({ type: 'cancel', reason });
    } catch {
      // Channel may already be closed
    }
    this.setState('cancelled');
    this.close();
  }

  public close(): void {
    this.rxChunks.clear();
    this.rxManifest = null;
    this.rxBytes = 0;
    if (this.channel) {
      this.channel.onmessage = null;
      this.channel.onopen = null;
      this.channel.onerror = null;
      this.channel.onclose = null;
      try {
        this.channel.close();
      } catch {
        // Ignore close errors
      }
      this.channel = null;
    }
    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.ondatachannel = null;
      try {
        this.pc.close();
      } catch {
        // Ignore close errors
      }
      this.pc = null;
    }
  }

  private sendControl(msg: P2PControlMessage): void {
    if (!this.channel || this.channel.readyState !== 'open') return;
    this.channel.send(JSON.stringify(msg));
  }

  private async waitIfPaused(signal?: AbortSignal): Promise<void> {
    while (this.paused) {
      if (signal?.aborted) {
        throw new DOMException('Transfer cancelled.', 'AbortError');
      }
      await new Promise<void>((resolve) => {
        this.resumeResolvers.push(resolve);
      });
    }
  }

  private async waitForBufferDrain(channel: RTCDataChannel, signal?: AbortSignal): Promise<void> {
    if (channel.bufferedAmount < P2P_HIGH_WATER_MARK) return;
    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        channel.removeEventListener('bufferedamountlow', onLow);
        signal?.removeEventListener('abort', onAbort);
      };
      const onLow = () => {
        cleanup();
        resolve();
      };
      const onAbort = () => {
        cleanup();
        reject(new DOMException('Transfer cancelled.', 'AbortError'));
      };
      channel.addEventListener('bufferedamountlow', onLow);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  /**
   * Streams a Blob over the open DataChannel using chunked KVP2 binary frames.
   */
  public async sendFile(
    file: Blob,
    options?: {
      fileName?: string;
      mimeType?: string;
      chunkSize?: number;
      signal?: AbortSignal;
    }
  ): Promise<P2PManifest> {
    if (!this.channel || this.channel.readyState !== 'open') {
      throw new Error('DataChannel is not open yet.');
    }
    if (file.size > this.maxFileBytes) {
      throw new Error(`File exceeds maximum P2P transfer limit (${this.maxFileBytes} bytes).`);
    }

    const chunkSize = options?.chunkSize ?? P2P_DEFAULT_CHUNK_SIZE;
    const controller = new AbortController();
    this.activeAbort = controller;
    const signal = options?.signal;
    const abortHandler = () => controller.abort();
    signal?.addEventListener('abort', abortHandler, { once: true });

    try {
      this.setState('transferring');
      const sha256 = await hashBlobSha256(file, 1024 * 1024, controller.signal);
      const totalChunks = file.size === 0 ? 0 : Math.ceil(file.size / chunkSize);
      const manifest: P2PManifest = {
        v: 1,
        sessionId: this.sessionId,
        fileName: sanitizeEnvelopeFileName(options?.fileName ?? (file instanceof File ? file.name : 'transfer.bin')),
        mimeType: sanitizeP2PMimeType(options?.mimeType ?? file.type),
        size: file.size,
        chunkSize,
        totalChunks,
        sha256,
      };

      this.sendControl({ type: 'manifest', manifest });

      let bytesTransferred = 0;
      for (let seq = 0; seq < totalChunks; seq++) {
        if (controller.signal.aborted) {
          throw new DOMException('Transfer cancelled.', 'AbortError');
        }
        await this.waitIfPaused(controller.signal);
        await this.waitForBufferDrain(this.channel, controller.signal);

        const start = seq * chunkSize;
        const end = Math.min(start + chunkSize, file.size);
        const slice = new Uint8Array(await file.slice(start, end).arrayBuffer());
        const frame = encodeChunkFrame(seq, totalChunks, slice);
        this.channel.send(frame);

        bytesTransferred += slice.byteLength;
        this.opts.onProgress?.({
          state: this.state,
          bytesTransferred,
          totalBytes: file.size,
          chunksTransferred: seq + 1,
          totalChunks,
          percent: file.size === 0 ? 100 : Math.round((bytesTransferred / file.size) * 100),
          route: this.route,
        });
      }

      if (totalChunks === 0) {
        this.opts.onProgress?.({
          state: this.state,
          bytesTransferred: 0,
          totalBytes: 0,
          chunksTransferred: 0,
          totalChunks: 0,
          percent: 100,
          route: this.route,
        });
      }

      this.setState('completed');
      return manifest;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        this.setState('cancelled');
      } else {
        this.setState('failed');
        this.opts.onError?.(err instanceof Error ? err : new Error(String(err)));
      }
      throw err;
    } finally {
      signal?.removeEventListener('abort', abortHandler);
      if (this.activeAbort === controller) {
        this.activeAbort = null;
      }
    }
  }

  private handleControlMessage(rawJson: string): void {
    try {
      const msg = parseControlMessage(rawJson);
      switch (msg.type) {
        case 'manifest':
          if (msg.manifest.sessionId !== this.sessionId) {
            throw new Error('Manifest sessionId mismatch.');
          }
          if (msg.manifest.size > this.maxFileBytes) {
            throw new Error('Incoming file exceeds configured size limit.');
          }
          this.rxManifest = msg.manifest;
          this.rxChunks.clear();
          this.rxBytes = 0;
          this.setState('transferring');
          if (msg.manifest.totalChunks === 0) {
            void this.finalizeReceivedFile();
          }
          break;
        case 'pause':
          this.paused = true;
          if (this.state === 'transferring') this.setState('paused');
          break;
        case 'resume':
          this.paused = false;
          if (this.state === 'paused') this.setState('transferring');
          for (const resolve of this.resumeResolvers.splice(0)) resolve();
          break;
        case 'cancel':
          this.paused = false;
          this.activeAbort?.abort();
          this.setState('cancelled');
          this.close();
          break;
        case 'complete':
          if (!msg.verified) {
            this.setState('failed');
            this.opts.onError?.(new Error('Peer reported SHA-256 verification failure.'));
          }
          break;
        case 'ack':
          break;
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.setState('failed');
      this.opts.onError?.(error);
    }
  }

  private async handleBinaryChunk(raw: ArrayBuffer | Uint8Array): Promise<void> {
    try {
      if (!this.rxManifest) {
        throw new Error('Received data chunk before manifest.');
      }
      const frame = decodeChunkFrame(raw);
      if (frame.totalChunks !== this.rxManifest.totalChunks) {
        throw new Error('Data chunk totalChunks does not match manifest.');
      }
      if (this.rxChunks.has(frame.seq)) {
        return; // Ignore duplicate frame cleanly
      }
      if (this.rxBytes + frame.payload.byteLength > this.rxManifest.size) {
        throw new Error('Incoming data exceeds declared manifest file size.');
      }

      this.rxChunks.set(frame.seq, frame.payload);
      this.rxBytes += frame.payload.byteLength;

      this.opts.onProgress?.({
        state: 'transferring',
        bytesTransferred: this.rxBytes,
        totalBytes: this.rxManifest.size,
        chunksTransferred: this.rxChunks.size,
        totalChunks: this.rxManifest.totalChunks,
        percent: this.rxManifest.size === 0 ? 100 : Math.round((this.rxBytes / this.rxManifest.size) * 100),
        route: this.route,
      });

      if (this.rxChunks.size === this.rxManifest.totalChunks) {
        await this.finalizeReceivedFile();
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.setState('failed');
      this.opts.onError?.(error);
    }
  }

  private async finalizeReceivedFile(): Promise<void> {
    const manifest = this.rxManifest;
    if (!manifest) return;
    this.setState('verifying');

    const orderedParts: BlobPart[] = [];
    for (let seq = 0; seq < manifest.totalChunks; seq++) {
      const part = this.rxChunks.get(seq);
      if (!part) {
        throw new Error(`Missing chunk ${seq} during reassembly.`);
      }
      orderedParts.push(part as unknown as BlobPart);
    }

    const blob = new Blob(orderedParts, { type: manifest.mimeType });
    this.rxChunks.clear();

    if (blob.size !== manifest.size) {
      this.sendControl({ type: 'complete', sha256: '', verified: false });
      throw new Error(`Reassembled size mismatch (expected ${manifest.size}, got ${blob.size}).`);
    }

    const actualSha256 = await hashBlobSha256(blob);
    const verified = actualSha256 === manifest.sha256;
    this.sendControl({ type: 'complete', sha256: actualSha256, verified });

    if (!verified) {
      this.setState('failed');
      this.opts.onError?.(new Error('SHA-256 verification failed for received P2P file.'));
      return;
    }

    this.setState('completed');
    this.opts.onReceivedFile?.({
      blob,
      fileName: manifest.fileName,
      mimeType: manifest.mimeType,
      size: blob.size,
      sha256: actualSha256,
      route: this.route,
    });
  }
}
