/**
 * Client-Side Web Crypto JWT Signer (RFC 7515 / RFC 7518)
 * 100% Browser-Native, Zero-Dependency, No Network, No Storage.
 *
 * Mirrors the algorithm allowlist in `tokens.ts` (`SUPPORTED_JWT_ALGS` is
 * module-private there) so signed tokens verify identically with
 * `verifyJwtSignature`.
 */

import { base64UrlEncode } from "./tokens";

export type JwtSignAlgorithm =
  | "HS256"
  | "HS384"
  | "HS512"
  | "RS256"
  | "RS384"
  | "RS512"
  | "PS256"
  | "PS384"
  | "PS512"
  | "ES256"
  | "ES384"
  | "ES512";

export interface SignJwtOptions {
  alg: JwtSignAlgorithm;
  payload: Record<string, unknown>;
  headerExtra?: Record<string, unknown> | undefined;
  secret?: string | undefined;
  privateKeyPem?: string | undefined;
  signal?: AbortSignal | undefined;
}

export interface SignJwtResult {
  token: string;
  headerJson: string;
  payloadJson: string;
  alg: JwtSignAlgorithm;
  signingInput: string;
}

type JwtHash = "SHA-256" | "SHA-384" | "SHA-512";

type JwtSignAlgConfig =
  | { kind: "hmac"; hash: JwtHash }
  | { kind: "rsa-pkcs1"; hash: JwtHash }
  | { kind: "rsa-pss"; hash: JwtHash; saltLength: 32 | 48 | 64 }
  | { kind: "ecdsa"; hash: JwtHash; namedCurve: "P-256" | "P-384" | "P-521" };

const JWT_SIGN_ALGS: Record<JwtSignAlgorithm, JwtSignAlgConfig> = {
  HS256: { kind: "hmac", hash: "SHA-256" },
  HS384: { kind: "hmac", hash: "SHA-384" },
  HS512: { kind: "hmac", hash: "SHA-512" },
  RS256: { kind: "rsa-pkcs1", hash: "SHA-256" },
  RS384: { kind: "rsa-pkcs1", hash: "SHA-384" },
  RS512: { kind: "rsa-pkcs1", hash: "SHA-512" },
  PS256: { kind: "rsa-pss", hash: "SHA-256", saltLength: 32 },
  PS384: { kind: "rsa-pss", hash: "SHA-384", saltLength: 48 },
  PS512: { kind: "rsa-pss", hash: "SHA-512", saltLength: 64 },
  ES256: { kind: "ecdsa", hash: "SHA-256", namedCurve: "P-256" },
  ES384: { kind: "ecdsa", hash: "SHA-384", namedCurve: "P-384" },
  ES512: { kind: "ecdsa", hash: "SHA-512", namedCurve: "P-521" },
};

const FORBIDDEN_HEADER_KEYS = new Set(["alg", "typ", "__proto__", "constructor", "prototype"]);

const PKCS8_PEM_PATTERN = /^\s*-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----\s*$/;

const RSA_PUBLIC_EXPONENT = new Uint8Array([1, 0, 1]);
const RSA_MODULUS_LENGTH = 2048;

function getSubtleCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
    throw new Error("Web Crypto API (crypto.subtle) is unavailable in this environment.");
  }
  return globalThis.crypto.subtle;
}

function assertNotAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  if (typeof DOMException !== "undefined") {
    throw new DOMException("JWT signing aborted", "AbortError");
  }
  throw new Error("JWT signing aborted");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function getAlgConfig(alg: string): JwtSignAlgConfig {
  if (typeof alg !== "string" || !alg.trim()) {
    throw new Error("JWT signing algorithm is required.");
  }
  if (alg.toLowerCase() === "none") {
    throw new Error('Refusing to sign unsigned JWT (alg: "none").');
  }
  if (!Object.prototype.hasOwnProperty.call(JWT_SIGN_ALGS, alg)) {
    throw new Error(`Unsupported JWT signing algorithm: ${alg}`);
  }
  const config = JWT_SIGN_ALGS[alg as JwtSignAlgorithm];
  if (!config) {
    throw new Error(`Unsupported JWT signing algorithm: ${alg}`);
  }
  return config;
}

function parsePkcs8Pem(pem: string): Uint8Array {
  if (pem.includes("-----BEGIN PUBLIC KEY-----")) {
    throw new Error("Expected a PKCS#8 private key PEM, received a public key PEM.");
  }
  if (pem.includes("-----BEGIN RSA PRIVATE KEY-----") || pem.includes("-----BEGIN EC PRIVATE KEY-----")) {
    throw new Error("Expected a PKCS#8 private key PEM (BEGIN PRIVATE KEY), not PKCS#1 or SEC1 format.");
  }
  if (pem.includes("-----BEGIN ENCRYPTED PRIVATE KEY-----")) {
    throw new Error("Encrypted PKCS#8 private keys are not supported.");
  }

  const match = PKCS8_PEM_PATTERN.exec(pem);
  const body = match?.[1];
  if (!body) {
    throw new Error("Invalid PKCS#8 private key PEM format. Expected a -----BEGIN PRIVATE KEY----- block.");
  }

  const b64 = body.replace(/\s+/g, "");
  if (!b64 || b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) {
    throw new Error("Invalid base64 payload in PKCS#8 private key PEM.");
  }

  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToPem(bytes: Uint8Array, label: string): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64 = btoa(binary);
  const lines = b64.match(/.{1,64}/g)?.join("\n") ?? "";
  return `-----BEGIN ${label}-----\n${lines}\n-----END ${label}-----`;
}

function buildHeader(alg: JwtSignAlgorithm, headerExtra?: Record<string, unknown>): Record<string, unknown> {
  const header: Record<string, unknown> = { alg, typ: "JWT" };
  if (headerExtra !== undefined) {
    if (headerExtra === null || typeof headerExtra !== "object" || Array.isArray(headerExtra)) {
      throw new Error("JWT headerExtra must be a JSON object.");
    }
    for (const [key, value] of Object.entries(headerExtra)) {
      if (FORBIDDEN_HEADER_KEYS.has(key)) continue;
      header[key] = value;
    }
  }
  return header;
}

/**
 * Signs a JWT strictly in the browser using Web Crypto API.
 * Refuses `alg: "none"`, enforces the explicit 12-algorithm allowlist, and
 * strips any `alg`/`typ` overrides passed through `headerExtra`.
 */
export async function signJwt(options: SignJwtOptions): Promise<SignJwtResult> {
  assertNotAborted(options.signal);

  const algConfig = getAlgConfig(options.alg);
  if (!options.payload || typeof options.payload !== "object" || Array.isArray(options.payload)) {
    throw new Error("JWT payload must be a JSON object.");
  }

  const header = buildHeader(options.alg, options.headerExtra);
  const headerJson = JSON.stringify(header);
  const payloadJson = JSON.stringify(options.payload);
  const signingInput = `${base64UrlEncode(headerJson)}.${base64UrlEncode(payloadJson)}`;
  const dataBuffer = toArrayBuffer(new TextEncoder().encode(signingInput));
  const subtle = getSubtleCrypto();

  let signatureBuffer: ArrayBuffer;

  if (algConfig.kind === "hmac") {
    if (typeof options.secret !== "string" || options.secret.length === 0) {
      throw new Error("A non-empty HMAC secret is required.");
    }
    const secretBuffer = toArrayBuffer(new TextEncoder().encode(options.secret));
    const key = await subtle.importKey("raw", secretBuffer, { name: "HMAC", hash: algConfig.hash }, false, ["sign"]);
    assertNotAborted(options.signal);
    signatureBuffer = await subtle.sign("HMAC", key, dataBuffer);
  } else {
    if (typeof options.privateKeyPem !== "string" || options.privateKeyPem.trim().length === 0) {
      throw new Error("A PKCS#8 PEM private key is required.");
    }
    const keyBuffer = toArrayBuffer(parsePkcs8Pem(options.privateKeyPem));

    if (algConfig.kind === "rsa-pkcs1") {
      const key = await subtle.importKey(
        "pkcs8",
        keyBuffer,
        { name: "RSASSA-PKCS1-v1_5", hash: algConfig.hash },
        false,
        ["sign"]
      );
      assertNotAborted(options.signal);
      signatureBuffer = await subtle.sign("RSASSA-PKCS1-v1_5", key, dataBuffer);
    } else if (algConfig.kind === "rsa-pss") {
      const key = await subtle.importKey("pkcs8", keyBuffer, { name: "RSA-PSS", hash: algConfig.hash }, false, ["sign"]);
      assertNotAborted(options.signal);
      signatureBuffer = await subtle.sign({ name: "RSA-PSS", saltLength: algConfig.saltLength }, key, dataBuffer);
    } else {
      const key = await subtle.importKey(
        "pkcs8",
        keyBuffer,
        { name: "ECDSA", namedCurve: algConfig.namedCurve },
        false,
        ["sign"]
      );
      assertNotAborted(options.signal);
      // Web Crypto outputs IEEE P1363 raw (r || s) bytes, matching RFC 7518 JWS format.
      signatureBuffer = await subtle.sign({ name: "ECDSA", hash: algConfig.hash }, key, dataBuffer);
    }
  }

  assertNotAborted(options.signal);

  const signatureB64Url = base64UrlEncode(new Uint8Array(signatureBuffer));
  return {
    token: `${signingInput}.${signatureB64Url}`,
    headerJson,
    payloadJson,
    alg: options.alg,
    signingInput,
  };
}

/**
 * Generates an ephemeral in-memory asymmetric test key pair via Web Crypto and
 * exports it as PKCS#8 (private) and SPKI (public) PEM strings.
 */
export async function generateJwtTestKeyPair<T extends Exclude<JwtSignAlgorithm, "HS256" | "HS384" | "HS512">>(
  alg: T
): Promise<{ privateKeyPem: string; publicKeyPem: string; alg: T }> {
  const algConfig = getAlgConfig(alg);
  if (algConfig.kind === "hmac") {
    throw new Error(`Cannot generate an asymmetric key pair for HMAC algorithm: ${alg}`);
  }

  const subtle = getSubtleCrypto();
  let keyPair: CryptoKeyPair;

  if (algConfig.kind === "rsa-pkcs1") {
    keyPair = await subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: RSA_MODULUS_LENGTH,
        publicExponent: RSA_PUBLIC_EXPONENT,
        hash: algConfig.hash,
      },
      true,
      ["sign", "verify"]
    );
  } else if (algConfig.kind === "rsa-pss") {
    keyPair = await subtle.generateKey(
      {
        name: "RSA-PSS",
        modulusLength: RSA_MODULUS_LENGTH,
        publicExponent: RSA_PUBLIC_EXPONENT,
        hash: algConfig.hash,
      },
      true,
      ["sign", "verify"]
    );
  } else {
    keyPair = await subtle.generateKey(
      {
        name: "ECDSA",
        namedCurve: algConfig.namedCurve,
      },
      true,
      ["sign", "verify"]
    );
  }

  const [pkcs8Buffer, spkiBuffer] = await Promise.all([
    subtle.exportKey("pkcs8", keyPair.privateKey),
    subtle.exportKey("spki", keyPair.publicKey),
  ]);

  return {
    privateKeyPem: bytesToPem(new Uint8Array(pkcs8Buffer), "PRIVATE KEY"),
    publicKeyPem: bytesToPem(new Uint8Array(spkiBuffer), "PUBLIC KEY"),
    alg,
  };
}
