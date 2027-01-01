# KaruviLab Encrypted File Container (`.kvenc v1`) — Specification

**Version:** 1.0 | **Status:** Implemented & Unit-Tested (`src/lib/crypto-envelope.ts`, `src/__tests__/crypto-envelope.test.ts`) | **Updated:** 2027-01-01

## 1. Design Principles
- Uses **only** native Web Crypto API primitives (`crypto.subtle`, `crypto.getRandomValues`) — zero custom ciphers and zero third-party crypto dependencies.
- Encrypts both **file bytes** and **file metadata** (`name`, `mime`, `size`) so the outer plaintext header leaks zero filename or MIME type information.
- Enforces strict bounds **before** key derivation to mitigate header/memory/CPU denial-of-service.

## 2. Binary Layout (Big-Endian)

```text
Offset      Length       Field
[0..4]      5 bytes      ASCII magic "KVENC" (0x4B 0x56 0x45 0x4E 0x43)
[5]         1 byte       Format version = 0x01
[6..9]      4 bytes      uint32 BE outerHeaderLen (1..16384 bytes)
[10..]      headerLen    UTF-8 JSON KvencHeaderV1
[10+hdr..]  variable     chunkCount framed AEAD records:
                           uint32 BE ciphertextLen (plaintextSliceLen + 16-byte GCM tag)
                           AES-256-GCM ciphertext || 16-byte authentication tag
```

## 3. Outer Plaintext Header (`KvencHeaderV1`)
Contains cryptographic parameters **only**:

```json
{
  "v": 1,
  "alg": "AES-256-GCM",
  "kdf": "PBKDF2-SHA256",
  "iter": 600000,
  "saltB64": "<base64 random salt>",
  "baseNonceB64": "<base64 12-byte random base nonce>",
  "chunkSize": 1048576,
  "chunkCount": 1,
  "totalPlainBytes": 12345
}
```

## 4. Plaintext Stream Inside Encrypted Chunks
```text
[0..3]      uint32 BE metaLen (1..4096 bytes)
[4..]       UTF-8 JSON { "name": "<sanitized>", "mime": "<sanitized>", "size": <bytes> }
[4+meta..]  Raw file bytes
```

## 5. Key Derivation & Per-Chunk AEAD Construction
- **KDF:** `PBKDF2` with `SHA-256`, output `AES-GCM` 256-bit non-extractable `CryptoKey` (`extractable: false`).
  - Default iterations: `600,000` (`KVENC_DEFAULT_ITERATIONS`)
  - Permitted bounds: `100,000` .. `2,000,000` (`KVENC_MIN_ITERATIONS` .. `KVENC_MAX_ITERATIONS`)
- **Per-Chunk Nonce (12 bytes):** `baseNonce` with big-endian `uint32(chunkIndex)` XORed into bytes `[8..11]`, preventing nonce reuse across chunks under the same key.
- **Per-Chunk AAD:** `prefixAndHeaderBytes || uint32BE(chunkIndex) || uint8(isLast ? 1 : 0)`. Binds magic, version, KDF parameters, chunk ordering, and stream termination against truncation, reordering, or extension attacks.
- **Rejection Rules:** Rejects wrong passwords, modified outer headers, tampered ciphertext/tags, truncated files, trailing bytes, invalid Base64, out-of-range iterations/chunk sizes, and unsupported format versions.

## 6. Bounds Constants (`src/lib/crypto-envelope.ts`)
- `KVENC_DEFAULT_CHUNK_SIZE`: `1 MiB` (`16 KiB` .. `8 MiB`)
- `KVENC_MAX_HEADER_BYTES`: `16 KiB`
- `KVENC_MAX_META_BYTES`: `4 KiB`
- `KVENC_DEFAULT_MAX_FILE_BYTES`: `250 MiB`

## 7. Filename & MIME Sanitization
`sanitizeEnvelopeFileName()` strips control chars, normalizes path separators (`\` → `/`), keeps only basename, rejects dot-only names (`.` / `..`), truncates to 255 chars, and falls back to `'decrypted-file.bin'`. MIME types are validated against a strict `type/subtype` regex, falling back to `'application/octet-stream'`.

## 8. Implementation & Verification Status
- **Implemented:** `src/lib/crypto-envelope.ts`, `src/lib/vault-store.ts`, `app/(tools)/security-tools/aes-encrypt-decrypt/`, `app/(tools)/security-tools/file-vault/`, `app/(tools)/pdf-tools/pdf-share/`
- **Tested (Node/Vitest):** `src/__tests__/crypto-envelope.test.ts`, `src/__tests__/vault-store.test.ts`
- **Production Readiness:** Cryptographic format is frozen (changes require explicit approval per §12). Browser memory behavior for files near the `250 MiB` cap should be profiled on target mobile devices (`PERF-05`).
