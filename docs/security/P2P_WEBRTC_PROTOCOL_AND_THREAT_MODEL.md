# KaruviLab WebRTC P2P Protocol (`KVP2P1` / `KVP2`) & Threat Model

**Version:** 1.0 | **Status:** Core Library Implemented & Unit-Tested (`src/lib/p2p/*`, `src/__tests__/lib/p2p-transfer.test.ts`) | **Updated:** 2027-01-01

> **UI & Infrastructure Note:** The reusable browser-native engine (`src/lib/p2p/`) is implemented and tested with zero external dependencies and zero backend signaling servers. No external signaling/TURN service is deployed, and **no public TURN credentials are hardcoded**. Real cross-NAT browser verification remains pending a headed-browser dual-peer test environment (`TD-062`).

---

## 1. Architecture Overview
1. **Manual Signaling (`KVP2P1`):** SDP offers/answers and gathered ICE candidates are serialized into single-line expiring CRC-32-protected tokens exchanged via copy/paste or QR codes behind the replaceable `SignalingTransport` interface (`ManualSignalingTransport`).
2. **DataChannel Transfer (`KVP2`):** Binary chunks stream directly peer-to-peer over an ordered `RTCDataChannel` (`karuvilab-p2p-v1`) with DTLS encryption (mandatory in WebRTC), `bufferedAmountLowThreshold` backpressure (`256 KiB` low / `1 MiB` high), pause/resume, `AbortSignal` cancellation, and streaming `hash-wasm` SHA-256 verification.
3. **STUN / TURN Policy:**
   - Default `iceServers` is `[]` (local/host candidates only — zero third-party network metadata leakage).
   - Callers/users may optionally supply STUN or TURN server URLs/credentials at runtime.
   - `refreshConnectionRoute()` inspects `RTCPeerConnection.getStats()` (`candidate-pair` `local`/`remote` `candidateType === 'relay'`) and reports **`direct`**, **`relayed`**, or **`unknown`** honestly. The UI must never claim direct P2P connectivity when traffic traverses a TURN relay.

---

## 2. Signaling Format (`KVP2P1`)
```text
KVP2P1|<sessionId>|<crc32Hex>|<base64urlUtf8Json>
```
- `sessionId`: `12–32` hex characters generated via `crypto.getRandomValues` (16 hex chars default).
- `crc32Hex`: 8-char lowercase IEEE 802.3 CRC-32 over `<base64urlUtf8Json>`.
- `P2PSignalBundle`: `{ v: 1, sessionId, role: 'offer'|'answer', createdAt, expiresAt, sdp, candidates[] }`.
- Limits: max `128 KiB` JSON payload, max `32` ICE candidates, default TTL `10 minutes` (`P2P_SIGNAL_DEFAULT_TTL_MS`).

## 3. Binary DataChannel Frame (`KVP2`)
```text
[0..3]   ASCII magic "KVP2" (0x4B 0x56 0x50 0x32)
[4..7]   uint32 BE seq (0-based chunk index)
[8..11]  uint32 BE totalChunks
[12..]   Raw payload slice (1 KiB..64 KiB; default 16 KiB)
```
Control messages are JSON strings (`<= 64 KiB`) supporting `manifest`, `pause`, `resume`, `cancel`, `ack`, and `complete`.

---

## 4. Security Threat Model (Phase D6)

| # | Threat | Vector | Mitigation Implemented / Required |
| --- | --- | --- | --- |
| 1 | **Malicious peers** | Path-traversal filenames (`../../../etc/passwd`), fake MIME types, bogus chunk counts | `sanitizeEnvelopeFileName()`, `sanitizeP2PMimeType()`, and `validateP2PManifest()` recompute `Math.ceil(size / chunkSize)` and enforce strict bounds. |
| 2 | **Malformed signaling** | Oversized SDP, invalid JSON, wrong role, prototype keys, excessive ICE candidates | `decodeSignalBundle()` enforces size caps, CRC-32, `v === 1`, role/session matching, strict candidate field whitelisting, and `<= 32` candidates. |
| 3 | **Data-channel abuse** | Chunks before manifest, unexpected totalChunks, oversize payloads, unknown control types | `handleBinaryChunk()` rejects pre-manifest chunks, mismatched `totalChunks`, and cumulative bytes `> manifest.size`; `parseControlMessage()` allowlists message types. |
| 4 | **QR manipulation** | Corrupted or altered single/multi-frame QR tokens | Both `KVA1` and `KVP2P1` reject altered payloads via IEEE 802.3 CRC-32; final file bytes are verified via SHA-256. |
| 5 | **Replay attempts** | Re-used old signaling tokens or duplicated chunk frames | `KVP2P1` enforces `expiresAt` TTL and per-session `sessionId`; duplicate chunks are ignored idempotently. |
| 6 | **Unauthorized session access** | Cross-session token injection | Receiver validates `expectedSessionId` and `expectedRole` on signaling tokens and `manifest.sessionId === this.sessionId` on the channel. |
| 7 | **File corruption** | Silent truncation or bit flips | Full-blob streaming SHA-256 computed on both sender and receiver; receiver emits `complete { verified: false }` and fails without exposing corrupted output on mismatch. |
| 8 | **Key exposure** | Passphrases/keys leaked in QR codes or logs | Never transmit passphrases/keys in `KVP2P1` or `KVA1` frames; encrypt files first with `.kvenc v1` over an out-of-band passphrase. Zero logging of SDP/credentials. |
| 9 | **Metadata leakage** | Plaintext filenames/MIME leaked over signaling or relays | `KVP2P1` carries SDP/ICE only — **no** filename/size/MIME metadata. For full metadata confidentiality against peers/relays, transfer `.kvenc v1` envelopes (outer header omits filename/MIME). |
| 10 | **Resource exhaustion** | Huge declared files, memory spikes, unclosed connections | `maxFileBytes` (`500 MiB` default), `P2P_MAX_CHUNK_SIZE` (`64 KiB`), backpressure drain (`bufferedAmountLowThreshold`), streaming SHA-256, and deterministic `close()` teardown. |
| 11 | **Relay-server privacy** | Traffic passing through TURN server without user awareness | WebRTC DTLS encrypts DataChannel contents end-to-end, though TURN sees peer IPs, timing, and byte counts. `refreshConnectionRoute()` explicitly detects `'relayed'` candidate pairs so UIs can disclose relay usage. |

## 5. Verification Status
- **Implemented:** `src/lib/p2p/{types,signaling,protocol,session,index}.ts` and **Direct P2P** tab in `app/(tools)/pdf-tools/pdf-share/PdfShareP2PPanel.tsx` (`PdfShareClient.tsx`)
- **Tested (Node/Vitest, mocked `RTCPeerConnection`):** `src/__tests__/lib/p2p-transfer.test.ts`
- **Pending Approval / Hardware:** Real dual-browser WebRTC connection test (`TD-062`) and any future external signaling/TURN backend deployment (§12).
