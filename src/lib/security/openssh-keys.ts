/**
 * Zero-dependency OpenSSH key wire-format encoder and Web Crypto key converter.
 *
 * Implements:
 * - RFC 4251 §5 data type representations (`uint32`, `string`, `mpint`)
 * - RFC 4253 §6.6 (`ssh-rsa`) and RFC 5656 §3.1 (`ecdsa-sha2-nistp*`) public key blobs
 * - OpenSSH `openssh-key-v1` private key container (`PROTOCOL.key`)
 * - SHA-256 OpenSSH public key fingerprints (`SHA256:<unpadded-base64>`)
 *
 * Strictly client-side: no network calls, no storage access, no external dependencies.
 *
 * SECURITY NOTE: Exported `OPENSSH PRIVATE KEY` PEM blocks use cipher `"none"` and
 * kdf `"none"` (unencrypted plaintext key material) because the Web Crypto API does
 * not provide native `bcrypt-pbkdf`. Users MUST encrypt private keys with a passphrase
 * before saving them to disk or sharing them, e.g.:
 *   `ssh-keygen -p -f <keyfile>`
 */

export type EcdsaNamedCurve = 'P-256' | 'P-384' | 'P-521';

export interface ConvertRsaPemToOpenSshInput {
  publicKeyPem: string;
  privateKeyPem?: string | undefined;
  comment?: string | undefined;
}

export interface ConvertRsaPemToOpenSshResult {
  publicKey: string;
  privateKey?: string;
  fingerprintSha256: string;
}

export interface ConvertEcdsaPemToOpenSshInput {
  publicKeyPem: string;
  privateKeyPem?: string | undefined;
  comment?: string | undefined;
}

export interface ConvertEcdsaPemToOpenSshResult {
  publicKey: string;
  privateKey?: string;
  curve: EcdsaNamedCurve;
  fingerprintSha256: string;
}

export interface DecodedPem {
  label: string;
  bytes: Uint8Array;
}

interface EcdsaCurveSpec {
  readonly keyType: 'ecdsa-sha2-nistp256' | 'ecdsa-sha2-nistp384' | 'ecdsa-sha2-nistp521';
  readonly curveId: 'nistp256' | 'nistp384' | 'nistp521';
  readonly coordLen: 32 | 48 | 66;
}

const ECDSA_CURVES: Readonly<Record<EcdsaNamedCurve, EcdsaCurveSpec>> = {
  'P-256': {
    keyType: 'ecdsa-sha2-nistp256',
    curveId: 'nistp256',
    coordLen: 32,
  },
  'P-384': {
    keyType: 'ecdsa-sha2-nistp384',
    curveId: 'nistp384',
    coordLen: 48,
  },
  'P-521': {
    keyType: 'ecdsa-sha2-nistp521',
    curveId: 'nistp521',
    coordLen: 66,
  },
};

const ECDSA_CURVE_ORDER: readonly EcdsaNamedCurve[] = ['P-256', 'P-384', 'P-521'];

const OPENSSH_AUTH_MAGIC = new Uint8Array([
  0x6f, 0x70, 0x65, 0x6e, 0x73, 0x73, 0x68, 0x2d,
  0x6b, 0x65, 0x79, 0x2d, 0x76, 0x31, 0x00,
]); // "openssh-key-v1\0"

const OPENSSH_PRIVATE_KEY_LABEL = 'OPENSSH PRIVATE KEY';
const OPENSSH_PRIVATE_KEY_LINE_LENGTH = 70;
const PEM_DEFAULT_LINE_LENGTH = 64;
const OPENSSH_NONE_CIPHER_BLOCK_SIZE = 8;

const BASE64_CHUNK_SIZE = 0x8000;
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]*={0,2}$/;
const PEM_BLOCK_RE = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END ([A-Z0-9 ]+)-----/g;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getWebCrypto(): Crypto {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function' || !cryptoApi.subtle) {
    throw new Error('Web Crypto API is not available in this environment.');
  }
  return cryptoApi;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function stripLeadingZeroBytes(bytes: Uint8Array): Uint8Array {
  let start = 0;
  while (start < bytes.byteLength && bytes[start] === 0x00) {
    start += 1;
  }
  return start === 0 ? bytes : bytes.subarray(start);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) {
    return false;
  }
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function normalizeComment(comment?: string | undefined): string {
  if (comment === undefined) {
    return '';
  }
  if (comment.includes('\r') || comment.includes('\n')) {
    throw new Error('OpenSSH key comment must not contain newline characters.');
  }
  return comment.trim();
}

function requirePositiveJwkInt(value: unknown, fieldName: string): Uint8Array {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Missing or invalid JWK parameter "${fieldName}".`);
  }
  const bytes = decodeBase64Url(value);
  const stripped = stripLeadingZeroBytes(bytes);
  if (stripped.byteLength === 0) {
    throw new Error(`JWK parameter "${fieldName}" must be a positive integer.`);
  }
  return stripped;
}

function padFixedLengthBigEndian(bytes: Uint8Array, targetLength: number, fieldName: string): Uint8Array {
  const stripped = stripLeadingZeroBytes(bytes);
  if (stripped.byteLength > targetLength) {
    throw new Error(
      `EC coordinate "${fieldName}" exceeds expected curve byte length (${targetLength} bytes).`
    );
  }
  const out = new Uint8Array(targetLength);
  out.set(stripped, targetLength - stripped.byteLength);
  return out;
}

function decodeBase64Url(base64url: string): Uint8Array {
  if (!BASE64URL_RE.test(base64url)) {
    throw new Error('Invalid base64url encoding.');
  }
  const unpadded = base64url.replace(/=+$/, '');
  if (unpadded.length % 4 === 1) {
    throw new Error('Invalid base64url length.');
  }
  const standard = unpadded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard.padEnd(standard.length + ((4 - (standard.length % 4)) % 4), '=');
  return decodeBase64(padded);
}

function wrapLines(value: string, lineLength: number): string {
  if (!Number.isInteger(lineLength) || lineLength <= 0) {
    throw new RangeError('PEM line length must be a positive integer.');
  }
  if (value.length === 0) {
    return '';
  }
  const lines: string[] = [];
  for (let i = 0; i < value.length; i += lineLength) {
    lines.push(value.slice(i, i + lineLength));
  }
  return lines.join('\n');
}

function getEcdsaCurveSpec(curve: unknown): { curve: EcdsaNamedCurve; spec: EcdsaCurveSpec } {
  if (curve === 'P-256' || curve === 'P-384' || curve === 'P-521') {
    return { curve, spec: ECDSA_CURVES[curve] };
  }
  throw new Error(
    `Unsupported EC curve "${String(curve)}". Supported curves are P-256, P-384, and P-521.`
  );
}

function encodeUncompressedEcPoint(jwk: JsonWebKey, coordLen: number): Uint8Array {
  if (typeof jwk.x !== 'string' || jwk.x.length === 0) {
    throw new Error('Missing or invalid EC JWK parameter "x".');
  }
  if (typeof jwk.y !== 'string' || jwk.y.length === 0) {
    throw new Error('Missing or invalid EC JWK parameter "y".');
  }
  const xBytes = padFixedLengthBigEndian(decodeBase64Url(jwk.x), coordLen, 'x');
  const yBytes = padFixedLengthBigEndian(decodeBase64Url(jwk.y), coordLen, 'y');
  return concatBytes(new Uint8Array([0x04]), xBytes, yBytes);
}

function buildRsaPublicBlob(jwk: JsonWebKey): Uint8Array {
  if (jwk.kty !== 'RSA') {
    throw new Error(`Expected RSA JWK (kty="RSA"), got "${String(jwk.kty)}".`);
  }
  const e = requirePositiveJwkInt(jwk.e, 'e');
  const n = requirePositiveJwkInt(jwk.n, 'n');
  return concatBytes(writeSshString('ssh-rsa'), writeSshMpint(e), writeSshMpint(n));
}

function buildEcdsaPublicBlob(jwk: JsonWebKey): {
  curve: EcdsaNamedCurve;
  spec: EcdsaCurveSpec;
  point: Uint8Array;
  blob: Uint8Array;
} {
  if (jwk.kty !== 'EC') {
    throw new Error(`Expected EC JWK (kty="EC"), got "${String(jwk.kty)}".`);
  }
  const { curve, spec } = getEcdsaCurveSpec(jwk.crv);
  const point = encodeUncompressedEcPoint(jwk, spec.coordLen);
  const blob = concatBytes(
    writeSshString(spec.keyType),
    writeSshString(spec.curveId),
    writeSshString(point)
  );
  return { curve, spec, point, blob };
}

function buildOpenSshPrivateKeyPem(
  publicKeyBlob: Uint8Array,
  privateKeyFields: Uint8Array,
  comment: string
): string {
  const cryptoApi = getWebCrypto();
  const checkintArray = new Uint32Array(1);
  cryptoApi.getRandomValues(checkintArray);
  const checkint = checkintArray[0] ?? 0;
  const checkintBytes = writeUint32BE(checkint);

  const unpaddedPrivate = concatBytes(
    checkintBytes,
    checkintBytes,
    privateKeyFields,
    writeSshString(comment)
  );

  const remainder = unpaddedPrivate.byteLength % OPENSSH_NONE_CIPHER_BLOCK_SIZE;
  const padLen = remainder === 0 ? 0 : OPENSSH_NONE_CIPHER_BLOCK_SIZE - remainder;
  const padding = new Uint8Array(padLen);
  for (let i = 0; i < padLen; i += 1) {
    padding[i] = (i + 1) & 0xff;
  }

  const paddedPrivate = concatBytes(unpaddedPrivate, padding);
  const packet = concatBytes(
    OPENSSH_AUTH_MAGIC,
    writeSshString('none'),
    writeSshString('none'),
    writeSshString(new Uint8Array(0)),
    writeUint32BE(1),
    writeSshString(publicKeyBlob),
    writeSshString(paddedPrivate)
  );

  return encodePem(OPENSSH_PRIVATE_KEY_LABEL, packet, OPENSSH_PRIVATE_KEY_LINE_LENGTH);
}

function formatOpenSshPublicKeyLine(keyType: string, blob: Uint8Array, comment: string): string {
  const encoded = encodeBase64(blob);
  return comment.length > 0 ? `${keyType} ${encoded} ${comment}` : `${keyType} ${encoded}`;
}

/**
 * Concatenates zero or more Uint8Array chunks into a single Uint8Array.
 */
export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let totalLength = 0;
  for (const part of parts) {
    totalLength += part.byteLength;
  }
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.byteLength;
  }
  return result;
}

/**
 * Encodes an unsigned 32-bit integer in big-endian byte order (RFC 4251 §5 `uint32`).
 */
export function writeUint32BE(n: number): Uint8Array {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) {
    throw new RangeError(`Expected unsigned 32-bit integer, got ${n}.`);
  }
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(0, n, false);
  return bytes;
}

/**
 * Encodes arbitrary bytes or a UTF-8 string as an RFC 4251 §5 `string`
 * (`uint32 BE length || data`).
 */
export function writeSshString(data: Uint8Array | string): Uint8Array {
  const bytes = typeof data === 'string' ? textEncoder.encode(data) : data;
  return concatBytes(writeUint32BE(bytes.byteLength), bytes);
}

/**
 * Encodes a non-negative big-endian unsigned integer as an RFC 4251 §5 `mpint`.
 *
 * Rules:
 * - Strip all leading `0x00` bytes.
 * - If empty (value 0), emit length `0` (`00 00 00 00`).
 * - If the most significant bit of the first remaining byte is set (`>= 0x80`),
 *   prepend a single `0x00` byte so the two's-complement representation stays positive.
 * - Emit `uint32 BE length || bytes`.
 */
export function writeSshMpint(bytes: Uint8Array): Uint8Array {
  const stripped = stripLeadingZeroBytes(bytes);
  if (stripped.byteLength === 0) {
    return writeUint32BE(0);
  }
  const firstByte = stripped[0] ?? 0;
  if ((firstByte & 0x80) !== 0) {
    return concatBytes(writeUint32BE(stripped.byteLength + 1), new Uint8Array([0x00]), stripped);
  }
  return concatBytes(writeUint32BE(stripped.byteLength), stripped);
}

/**
 * Encodes binary bytes to standard RFC 4648 Base64.
 */
export function encodeBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + BASE64_CHUNK_SIZE, bytes.byteLength));
    let binary = '';
    for (let j = 0; j < slice.byteLength; j += 1) {
      binary += String.fromCharCode(slice[j] ?? 0);
    }
    chunks.push(binary);
  }
  return btoa(chunks.join(''));
}

/**
 * Decodes standard RFC 4648 Base64 (ignoring ASCII whitespace) into bytes.
 */
export function decodeBase64(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  if (cleaned.length === 0) {
    return new Uint8Array(0);
  }
  if (cleaned.length % 4 !== 0 || !BASE64_RE.test(cleaned)) {
    throw new Error('Invalid Base64 input.');
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes DER/binary bytes into a PEM block with configurable line wrapping
 * (default 64 chars per RFC 7468; OpenSSH private keys use 70 chars).
 */
export function encodePem(
  label: string,
  derBytes: Uint8Array,
  lineLength: number = PEM_DEFAULT_LINE_LENGTH
): string {
  const normalizedLabel = label.trim();
  if (!/^[A-Z0-9 ]+$/.test(normalizedLabel)) {
    throw new Error(`Invalid PEM label "${label}".`);
  }
  const body = wrapLines(encodeBase64(derBytes), lineLength);
  return body.length > 0
    ? `-----BEGIN ${normalizedLabel}-----\n${body}\n-----END ${normalizedLabel}-----\n`
    : `-----BEGIN ${normalizedLabel}-----\n-----END ${normalizedLabel}-----\n`;
}

/**
 * Decodes a single PEM block (e.g. `PUBLIC KEY` SPKI or `PRIVATE KEY` PKCS#8).
 */
export function decodePem(pem: string, expectedLabel?: string | undefined): DecodedPem {
  const trimmed = pem.trim();
  if (trimmed.length === 0) {
    throw new Error('PEM input is empty.');
  }

  const matches = Array.from(trimmed.matchAll(PEM_BLOCK_RE));
  const match = matches[0];
  if (matches.length !== 1 || !match) {
    throw new Error('Invalid PEM format: expected exactly one BEGIN/END block.');
  }

  const fullMatch = match[0];
  const beginLabel = match[1]?.trim() ?? '';
  const body = match[2] ?? '';
  const endLabel = match[3]?.trim() ?? '';

  if (trimmed !== fullMatch.trim()) {
    throw new Error('Invalid PEM format: unexpected data outside the PEM block.');
  }
  if (beginLabel !== endLabel) {
    throw new Error(`Mismatched PEM labels: BEGIN "${beginLabel}" vs END "${endLabel}".`);
  }
  if (expectedLabel !== undefined && beginLabel !== expectedLabel) {
    throw new Error(`Expected PEM label "${expectedLabel}", but found "${beginLabel}".`);
  }

  const cleanedBody = body.replace(/\s+/g, '');
  if (cleanedBody.length === 0) {
    throw new Error(`PEM block "${beginLabel}" has an empty body.`);
  }

  const bytes = decodeBase64(cleanedBody);
  return { label: beginLabel, bytes };
}

/**
 * Exports an RSA Web Crypto JWK to an OpenSSH `ssh-rsa` public key line.
 */
export function exportRsaJwkToOpenSshPublic(jwk: JsonWebKey, comment?: string | undefined): string {
  const blob = buildRsaPublicBlob(jwk);
  return formatOpenSshPublicKeyLine('ssh-rsa', blob, normalizeComment(comment));
}

/**
 * Exports an RSA Web Crypto private JWK to an OpenSSH v1 private key PEM (`openssh-key-v1`).
 *
 * SECURITY NOTE: Uses cipher `"none"` / kdf `"none"` (unencrypted) because Web Crypto
 * lacks native `bcrypt-pbkdf`. Encrypt with `ssh-keygen -p -f <keyfile>` before saving to disk.
 */
export function exportRsaJwkToOpenSshPrivate(jwk: JsonWebKey, comment?: string | undefined): string {
  const publicKeyBlob = buildRsaPublicBlob(jwk);
  const n = requirePositiveJwkInt(jwk.n, 'n');
  const e = requirePositiveJwkInt(jwk.e, 'e');
  const d = requirePositiveJwkInt(jwk.d, 'd');
  const qi = requirePositiveJwkInt(jwk.qi, 'qi');
  const p = requirePositiveJwkInt(jwk.p, 'p');
  const q = requirePositiveJwkInt(jwk.q, 'q');

  const privateFields = concatBytes(
    writeSshString('ssh-rsa'),
    writeSshMpint(n),
    writeSshMpint(e),
    writeSshMpint(d),
    writeSshMpint(qi),
    writeSshMpint(p),
    writeSshMpint(q)
  );

  return buildOpenSshPrivateKeyPem(publicKeyBlob, privateFields, normalizeComment(comment));
}

/**
 * Exports an ECDSA Web Crypto JWK (`P-256`, `P-384`, or `P-521`) to an OpenSSH public key line.
 */
export function exportEcdsaJwkToOpenSshPublic(jwk: JsonWebKey, comment?: string | undefined): string {
  const { spec, blob } = buildEcdsaPublicBlob(jwk);
  return formatOpenSshPublicKeyLine(spec.keyType, blob, normalizeComment(comment));
}

/**
 * Exports an ECDSA Web Crypto private JWK (`P-256`, `P-384`, or `P-521`) to an OpenSSH v1
 * private key PEM (`openssh-key-v1`).
 *
 * SECURITY NOTE: Uses cipher `"none"` / kdf `"none"` (unencrypted) because Web Crypto
 * lacks native `bcrypt-pbkdf`. Encrypt with `ssh-keygen -p -f <keyfile>` before saving to disk.
 */
export function exportEcdsaJwkToOpenSshPrivate(jwk: JsonWebKey, comment?: string | undefined): string {
  const { spec, point, blob } = buildEcdsaPublicBlob(jwk);
  const d = requirePositiveJwkInt(jwk.d, 'd');
  if (d.byteLength > spec.coordLen) {
    throw new Error(
      `EC private scalar "d" exceeds expected curve byte length (${spec.coordLen} bytes).`
    );
  }

  const privateFields = concatBytes(
    writeSshString(spec.keyType),
    writeSshString(spec.curveId),
    writeSshString(point),
    writeSshMpint(d)
  );

  return buildOpenSshPrivateKeyPem(blob, privateFields, normalizeComment(comment));
}

/**
 * Computes the OpenSSH SHA-256 fingerprint (`SHA256:<unpadded-base64>`) for an
 * OpenSSH public key line.
 */
export async function computeOpenSshFingerprintSha256(opensshPublicKeyLine: string): Promise<string> {
  const trimmed = opensshPublicKeyLine.trim();
  if (trimmed.length === 0) {
    throw new Error('OpenSSH public key line is empty.');
  }
  const parts = trimmed.split(/\s+/);
  const keyType = parts[0];
  const base64Blob = parts[1];
  if (!keyType || !base64Blob) {
    throw new Error('Invalid OpenSSH public key line: expected "<type> <base64> [comment]".');
  }

  const blob = decodeBase64(base64Blob);
  if (blob.byteLength < 4) {
    throw new Error('Invalid OpenSSH public key blob: truncated header.');
  }

  const declaredTypeLen = new DataView(blob.buffer, blob.byteOffset, 4).getUint32(0, false);
  if (4 + declaredTypeLen > blob.byteLength) {
    throw new Error('Invalid OpenSSH public key blob: declared key type length out of bounds.');
  }

  const embeddedKeyType = textDecoder.decode(blob.subarray(4, 4 + declaredTypeLen));
  if (embeddedKeyType !== keyType) {
    throw new Error(
      `OpenSSH public key type mismatch: header "${keyType}" vs blob "${embeddedKeyType}".`
    );
  }

  const cryptoApi = getWebCrypto();
  const digest = await cryptoApi.subtle.digest('SHA-256', toArrayBuffer(blob));
  const fingerprint = encodeBase64(new Uint8Array(digest)).replace(/=+$/, '');
  return `SHA256:${fingerprint}`;
}

/**
 * Converts an RSA SPKI public key PEM (and optional matching PKCS#8 private key PEM)
 * into OpenSSH format via Web Crypto.
 *
 * SECURITY NOTE: Any exported `privateKey` uses cipher `"none"` / kdf `"none"` (unencrypted)
 * because Web Crypto lacks native `bcrypt-pbkdf`. Run `ssh-keygen -p -f <keyfile>` to encrypt
 * with a passphrase before saving to disk.
 */
export async function convertRsaPemToOpenSsh(
  input: ConvertRsaPemToOpenSshInput
): Promise<ConvertRsaPemToOpenSshResult> {
  const cryptoApi = getWebCrypto();
  const spki = decodePem(input.publicKeyPem, 'PUBLIC KEY');

  let publicCryptoKey: CryptoKey;
  try {
    publicCryptoKey = await cryptoApi.subtle.importKey(
      'spki',
      toArrayBuffer(spki.bytes),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      true,
      ['verify']
    );
  } catch (err) {
    throw new Error(
      `Failed to import RSA SPKI public key: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const publicJwk = await cryptoApi.subtle.exportKey('jwk', publicCryptoKey);
  const publicKey = exportRsaJwkToOpenSshPublic(publicJwk, input.comment);
  const fingerprintSha256 = await computeOpenSshFingerprintSha256(publicKey);

  if (input.privateKeyPem === undefined) {
    return { publicKey, fingerprintSha256 };
  }

  const pkcs8 = decodePem(input.privateKeyPem, 'PRIVATE KEY');
  let privateCryptoKey: CryptoKey;
  try {
    privateCryptoKey = await cryptoApi.subtle.importKey(
      'pkcs8',
      toArrayBuffer(pkcs8.bytes),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      true,
      ['sign']
    );
  } catch (err) {
    throw new Error(
      `Failed to import RSA PKCS#8 private key: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const privateJwk = await cryptoApi.subtle.exportKey('jwk', privateCryptoKey);
  if (privateJwk.kty !== 'RSA') {
    throw new Error(`Expected RSA private key, got "${String(privateJwk.kty)}".`);
  }

  const pubN = requirePositiveJwkInt(publicJwk.n, 'n');
  const pubE = requirePositiveJwkInt(publicJwk.e, 'e');
  const privN = requirePositiveJwkInt(privateJwk.n, 'n');
  const privE = requirePositiveJwkInt(privateJwk.e, 'e');
  if (!bytesEqual(pubN, privN) || !bytesEqual(pubE, privE)) {
    throw new Error('RSA public key and private key do not match (modulus or exponent mismatch).');
  }

  const privateKey = exportRsaJwkToOpenSshPrivate(privateJwk, input.comment);
  return { publicKey, privateKey, fingerprintSha256 };
}

/**
 * Converts an ECDSA (`P-256`, `P-384`, or `P-521`) SPKI public key PEM (and optional matching
 * PKCS#8 private key PEM) into OpenSSH format via Web Crypto.
 *
 * SECURITY NOTE: Any exported `privateKey` uses cipher `"none"` / kdf `"none"` (unencrypted)
 * because Web Crypto lacks native `bcrypt-pbkdf`. Run `ssh-keygen -p -f <keyfile>` to encrypt
 * with a passphrase before saving to disk.
 */
export async function convertEcdsaPemToOpenSsh(
  input: ConvertEcdsaPemToOpenSshInput
): Promise<ConvertEcdsaPemToOpenSshResult> {
  const cryptoApi = getWebCrypto();
  const spki = decodePem(input.publicKeyPem, 'PUBLIC KEY');
  const spkiBuffer = toArrayBuffer(spki.bytes);

  let detectedCurve: EcdsaNamedCurve | undefined;
  let publicCryptoKey: CryptoKey | undefined;
  for (const candidate of ECDSA_CURVE_ORDER) {
    try {
      publicCryptoKey = await cryptoApi.subtle.importKey(
        'spki',
        spkiBuffer,
        { name: 'ECDSA', namedCurve: candidate },
        true,
        ['verify']
      );
      detectedCurve = candidate;
      break;
    } catch {
      // Try next supported NIST curve.
    }
  }

  if (!detectedCurve || !publicCryptoKey) {
    throw new Error(
      'Failed to import ECDSA SPKI public key (expected NIST curve P-256, P-384, or P-521).'
    );
  }

  const publicJwk = await cryptoApi.subtle.exportKey('jwk', publicCryptoKey);
  const publicKey = exportEcdsaJwkToOpenSshPublic(publicJwk, input.comment);
  const fingerprintSha256 = await computeOpenSshFingerprintSha256(publicKey);

  if (input.privateKeyPem === undefined) {
    return { publicKey, curve: detectedCurve, fingerprintSha256 };
  }

  const pkcs8 = decodePem(input.privateKeyPem, 'PRIVATE KEY');
  let privateCryptoKey: CryptoKey;
  try {
    privateCryptoKey = await cryptoApi.subtle.importKey(
      'pkcs8',
      toArrayBuffer(pkcs8.bytes),
      { name: 'ECDSA', namedCurve: detectedCurve },
      true,
      ['sign']
    );
  } catch (err) {
    throw new Error(
      `Failed to import ECDSA (${detectedCurve}) PKCS#8 private key: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }

  const privateJwk = await cryptoApi.subtle.exportKey('jwk', privateCryptoKey);
  if (privateJwk.kty !== 'EC' || privateJwk.crv !== detectedCurve) {
    throw new Error(
      `ECDSA private key does not match public key curve "${detectedCurve}".`
    );
  }

  const { coordLen } = ECDSA_CURVES[detectedCurve];
  const pubPoint = encodeUncompressedEcPoint(publicJwk, coordLen);
  const privPoint = encodeUncompressedEcPoint(privateJwk, coordLen);
  if (!bytesEqual(pubPoint, privPoint)) {
    throw new Error('ECDSA public key and private key do not match (public point mismatch).');
  }

  const privateKey = exportEcdsaJwkToOpenSshPrivate(privateJwk, input.comment);
  return { publicKey, privateKey, curve: detectedCurve, fingerprintSha256 };
}
