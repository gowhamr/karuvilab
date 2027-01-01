import { describe, it, expect } from 'vitest';
import {
  createSignalBundle,
  decodeChunkFrame,
  decodeSignalBundle,
  encodeChunkFrame,
  encodeSignalBundle,
  generateP2PSessionId,
  hashBlobSha256,
  ManualSignalingTransport,
  parseControlMessage,
  P2P_MAX_ICE_CANDIDATES,
  P2P_MIN_CHUNK_SIZE,
  validateP2PManifest,
  WebRtcTransferSession,
  type P2PReceiveResult,
} from '@/src/lib/p2p';

class MockDataChannel {
  public binaryType: BinaryType = 'arraybuffer';
  public readyState: RTCDataChannelState = 'open';
  public bufferedAmount = 0;
  public bufferedAmountLowThreshold = 0;
  public onopen: (() => void) | null = null;
  public onmessage: ((ev: MessageEvent) => void) | null = null;
  public onerror: (() => void) | null = null;
  public onclose: (() => void) | null = null;
  public peer: MockDataChannel | null = null;
  private listeners = new Map<string, Set<() => void>>();

  addEventListener(event: string, cb: () => void) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(cb);
  }
  removeEventListener(event: string, cb: () => void) {
    this.listeners.get(event)?.delete(cb);
  }
  send(data: string | ArrayBuffer) {
    if (this.readyState !== 'open') throw new Error('Channel not open');
    const copy = data instanceof ArrayBuffer ? data.slice(0) : data;
    queueMicrotask(() => {
      this.peer?.onmessage?.({ data: copy } as MessageEvent);
    });
  }
  close() {
    this.readyState = 'closed';
    this.onclose?.();
  }
}

class MockPeerConnection {
  public iceGatheringState: RTCIceGatheringState = 'complete';
  public connectionState: RTCPeerConnectionState = 'connected';
  public localDescription: RTCSessionDescriptionInit | null = null;
  public remoteDescription: RTCSessionDescriptionInit | null = null;
  public onicecandidate: ((ev: RTCPeerConnectionIceEvent) => void) | null = null;
  public onicegatheringstatechange: (() => void) | null = null;
  public onconnectionstatechange: (() => void) | null = null;
  public ondatachannel: ((ev: RTCDataChannelEvent) => void) | null = null;
  public channel: MockDataChannel | null = null;
  public remotePeer: MockPeerConnection | null = null;
  public candidateType: 'host' | 'relay' = 'host';

  createDataChannel(_label: string) {
    const ch = new MockDataChannel();
    this.channel = ch;
    return ch as unknown as RTCDataChannel;
  }
  async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\n' };
  }
  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'answer', sdp: 'v=0\r\no=- 2 1 IN IP4 127.0.0.1\r\ns=-\r\n' };
  }
  async setLocalDescription(desc: RTCSessionDescriptionInit) {
    this.localDescription = desc;
  }
  async setRemoteDescription(desc: RTCSessionDescriptionInit) {
    this.remoteDescription = desc;
    if (desc.type === 'answer' && this.remotePeer && this.channel && this.remotePeer.channel) {
      this.channel.peer = this.remotePeer.channel;
      this.remotePeer.channel.peer = this.channel;
      this.onconnectionstatechange?.();
      this.channel.onopen?.();
      this.remotePeer.channel.onopen?.();
    }
    if (desc.type === 'offer' && this.remotePeer?.channel && !this.channel) {
      const rxChannel = new MockDataChannel();
      this.channel = rxChannel;
      this.ondatachannel?.({ channel: rxChannel } as unknown as RTCDataChannelEvent);
    }
  }
  async addIceCandidate() {}
  async getStats() {
    const records = [
      { type: 'candidate-pair', selected: true, state: 'succeeded', localCandidateId: 'loc-1', remoteCandidateId: 'rem-1' },
      { type: 'local-candidate', id: 'loc-1', candidateType: this.candidateType },
      { type: 'remote-candidate', id: 'rem-1', candidateType: 'host' },
    ];
    return { forEach: (cb: (val: Record<string, unknown>) => void) => records.forEach(cb) };
  }
  close() {
    this.connectionState = 'closed';
  }
}

describe('P2P WebRTC manual signaling (KVP2P1)', () => {
  it('round-trips offers, rejects tampering, wrong role, mismatched session, expiry, and excessive candidates', () => {
    const sid = generateP2PSessionId();
    const now = 1_700_000_000_000;
    const bundle = createSignalBundle({
      sessionId: sid,
      role: 'offer',
      sdp: 'v=0\r\no=- 123 1 IN IP4 127.0.0.1\r\n',
      candidates: [{ candidate: 'candidate:1 1 udp 2122260223 127.0.0.1 54321 typ host', sdpMid: '0', sdpMLineIndex: 0 }],
      ttlMs: 60_000,
      now,
    });
    const token = encodeSignalBundle(bundle);
    expect(token.startsWith('KVP2P1|')).toBe(true);

    const decoded = decodeSignalBundle(token, { expectedRole: 'offer', expectedSessionId: sid, now: now + 1000 });
    expect(decoded.sessionId).toBe(sid);
    expect(decoded.candidates).toHaveLength(1);

    // Tampered payload
    const tampered = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
    expect(() => decodeSignalBundle(tampered, { now })).toThrow(/checksum mismatch|invalid base64url/i);

    // Expired token
    expect(() => decodeSignalBundle(token, { now: now + 61_000 })).toThrow(/expired/i);

    // Wrong role / session
    expect(() => decodeSignalBundle(token, { expectedRole: 'answer', now })).toThrow(/Expected signaling role/);
    expect(() => decodeSignalBundle(token, { expectedSessionId: '0000000000000000', now })).toThrow(/different session/);

    // Excessive candidates
    expect(() =>
      createSignalBundle({
        role: 'offer',
        sdp: 'v=0',
        candidates: Array.from({ length: P2P_MAX_ICE_CANDIDATES + 1 }, () => ({
          candidate: 'candidate:1 1 udp 1 127.0.0.1 9 typ host',
          sdpMid: '0',
          sdpMLineIndex: 0,
        })),
      })
    ).toThrow(/Too many ICE candidates/);
  });

  it('supports ManualSignalingTransport abort handling', async () => {
    const sent: string[] = [];
    const transport = new ManualSignalingTransport(
      (bundle) => { sent.push(bundle); },
      async () => 'incoming-token'
    );
    await transport.send('tok-1', 'offer');
    expect(sent).toEqual(['tok-1']);
    expect(await transport.receive('answer')).toBe('incoming-token');

    const ac = new AbortController();
    ac.abort();
    await expect(transport.receive('answer', ac.signal)).rejects.toThrow(/cancelled/i);
  });
});

describe('P2P binary framing (KVP2) & manifest validation', () => {
  it('round-trips chunk frames and rejects bad magic, truncation, or out-of-bounds sequence', () => {
    const payload = new Uint8Array([1, 2, 3, 4, 5]);
    const frame = encodeChunkFrame(1, 3, payload);
    const decoded = decodeChunkFrame(frame);
    expect(decoded.seq).toBe(1);
    expect(decoded.totalChunks).toBe(3);
    expect(decoded.payload).toEqual(payload);

    const bad = new Uint8Array(frame);
    bad[0] = 0x00;
    expect(() => decodeChunkFrame(bad)).toThrow(/magic/i);
    expect(() => decodeChunkFrame(new Uint8Array(4))).toThrow(/Truncated/i);
    expect(() => encodeChunkFrame(3, 3, payload)).toThrow(/out of bounds/i);
  });

  it('sanitizes peer-provided filenames and rejects forged manifest chunk counts', () => {
    const manifest = validateP2PManifest({
      v: 1,
      sessionId: 'abcdef0123456789',
      fileName: '../../../etc/passwd',
      mimeType: 'text/plain; charset=utf-8',
      size: 2048,
      chunkSize: P2P_MIN_CHUNK_SIZE,
      totalChunks: 2,
      sha256: 'a'.repeat(64),
    });
    expect(manifest.fileName).toBe('passwd');
    expect(manifest.mimeType).toBe('text/plain');

    expect(() =>
      parseControlMessage(
        JSON.stringify({
          type: 'manifest',
          manifest: {
            v: 1,
            sessionId: 'abcdef0123456789',
            fileName: 'x.bin',
            mimeType: 'application/octet-stream',
            size: 2048,
            chunkSize: P2P_MIN_CHUNK_SIZE,
            totalChunks: 99,
            sha256: 'a'.repeat(64),
          },
        })
      )
    ).toThrow(/totalChunks mismatch/i);
  });
});

describe('WebRtcTransferSession end-to-end (mocked RTCPeerConnection)', () => {
  it('transfers multi-chunk files over manual signaling, verifies SHA-256, reports relay vs direct route, and cleans up', async () => {
    const senderPc = new MockPeerConnection();
    const receiverPc = new MockPeerConnection();
    senderPc.remotePeer = receiverPc;
    receiverPc.remotePeer = senderPc;

    let received: P2PReceiveResult | null = null;
    const sid = generateP2PSessionId();

    const sender = new WebRtcTransferSession(
      { peerConnectionFactory: () => senderPc as unknown as RTCPeerConnection },
      sid
    );
    const receiver = new WebRtcTransferSession(
      {
        peerConnectionFactory: () => receiverPc as unknown as RTCPeerConnection,
        onReceivedFile: (res) => {
          received = res;
        },
      },
      sid
    );

    const offerToken = await sender.createOfferToken();
    const answerToken = await receiver.acceptOfferAndCreateAnswerToken(offerToken);
    await sender.acceptAnswerToken(answerToken);

    expect(await sender.refreshConnectionRoute()).toBe('direct');
    senderPc.candidateType = 'relay';
    expect(await sender.refreshConnectionRoute()).toBe('relayed');

    const data = new Uint8Array(4096);
    for (let i = 0; i < data.length; i++) data[i] = (i * 13 + 3) & 0xff;
    const blob = new Blob([data], { type: 'application/octet-stream' });
    const expectedHash = await hashBlobSha256(blob);

    await sender.sendFile(blob, {
      fileName: '../secret/report.bin',
      mimeType: 'application/octet-stream',
      chunkSize: P2P_MIN_CHUNK_SIZE,
    });

    await new Promise((r) => setTimeout(r, 30));
    expect(received).not.toBeNull();
    expect(received!.fileName).toBe('report.bin');
    expect(received!.sha256).toBe(expectedHash);
    expect(new Uint8Array(await received!.blob.arrayBuffer())).toEqual(data);
    expect(receiver.getState()).toBe('completed');

    sender.close();
    receiver.close();
  });

  it('cancels active transfer cleanly and disposes resources', () => {
    const pc = new MockPeerConnection();
    const session = new WebRtcTransferSession({ peerConnectionFactory: () => pc as unknown as RTCPeerConnection });
    session.cancel('User cancelled');
    expect(session.getState()).toBe('cancelled');
  });
});
