# KaruviLab Air-Gap Transfer Framing Protocol (`KVA1`) — Specification

**Version:** 1.0 | **Status:** Implemented & Unit-Tested (`src/lib/text-airgap.ts`, `src/__tests__/file-engines.test.ts`) | **Updated:** 2027-01-01

## 1. Purpose
`KVA1` is KaruviLab's deterministic, single-line framing protocol for transferring small binary or text payloads across air-gapped channels (animated QR codes, copy/paste text blocks, optical bridges) without network connectivity.

## 2. Frame Syntax
Every frame is a single line with **8 pipe-delimited (`|`) fields**:

```text
KVA1|<sessionId>|<seq>/<total>|<M|D>|<B64|HEX>|<payloadLen>|<crc32Hex>|<payload>
```

| Field | Constraints / Semantics |
| --- | --- |
| Prefix | Literal ASCII `KVA1` |
| `sessionId` | Random session identifier separating concurrent/interleaved transfers |
| `seq/total` | `seq = 0` is the manifest frame (`M`); `seq = 1..total` are ordered data frames (`D`) |
| Kind | `M` (manifest metadata JSON) or `D` (encoded payload slice) |
| Encoding | `B64` (standard Base64) or `HEX` (lowercase hexadecimal) |
| `payloadLen` | Exact UTF-8 character length of `<payload>` |
| `crc32Hex` | Lowercase 8-char IEEE 802.3 CRC-32 hex checksum computed over `<payload>` (`computeCrc32Hex`) |
| `payload` | Manifest JSON (`seq = 0`) or encoded byte slice (`seq >= 1`) |

## 3. Manifest Payload (`seq = 0`, kind `M`)
```json
{
  "v": 1,
  "name": "sanitized-filename.bin",
  "mime": "application/octet-stream",
  "size": 1234,
  "sha256": "<64-char lowercase hex SHA-256 of raw payload bytes>",
  "encoding": "B64",
  "totalFrames": 2
}
```

## 4. Bounds & Safety Constants (`src/lib/text-airgap.ts`)
- `AIRGAP_WARN_BYTES`: `64 KiB` (UI warns before exceeding practical QR animation durations)
- `AIRGAP_DEFAULT_MAX_BYTES`: `1 MiB`
- `AIRGAP_DEFAULT_FRAME_BYTES`: `900` bytes
- `AIRGAP_MIN_FRAME_BYTES`: `32` bytes
- `AIRGAP_MAX_FRAME_BYTES`: `65,536` bytes
- `AIRGAP_MAX_TOTAL_FRAMES`: `4,096`

## 5. Receiver State Machine (`AirGapReassembler`)
Every incoming frame is classified into:
- `accepted` — valid CRC-32, valid length, matching `sessionId`, new sequence index
- `duplicate` — already received sequence index (ignored safely)
- `invalid` — malformed frame syntax, invalid kind/encoding, or out-of-bounds sequence
- `session_mismatch` — frame belongs to a different transfer session
- `crc_mismatch` — IEEE 802.3 CRC-32 failed
- `length_mismatch` — declared `payloadLen` does not match actual `<payload>` length

Final assembly occurs **only** when the manifest (`seq = 0`) and all data frames (`1..total`) are present, after which the full decoded byte stream is verified against `manifest.sha256` using `hash-wasm` `createSHA256()`.

## 6. Security Notes
- **Never** display unencrypted private keys, passwords, or sensitive plaintext inside public QR frames. Encrypt sensitive payloads first using `.kvenc v1` (`docs/security/KVENC_V1_SPEC.md`).
- QR receivers must treat `manifest.name` and `manifest.mime` as untrusted peer input.
- Headed camera-to-screen optical QR testing remains pending physical hardware (`TD-064`).

## 7. Implementation & Verification Status
- **Implemented:** `src/lib/text-airgap.ts`, `app/(tools)/security-tools/air-gap-transfer/*`, `app/(tools)/pdf-tools/pdf-share/PdfShareClient.tsx`
- **Tested (Node/Vitest):** `src/__tests__/file-engines.test.ts` (encode, out-of-order, duplicate, CRC-32, session mismatch, SHA-256 verification)
- **Not Verified in Physical Browser/Camera:** `TD-064`
