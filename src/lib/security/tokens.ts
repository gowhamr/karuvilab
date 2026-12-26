/**
 * JWT, OAuth, SAML, and Base64URL Token Processing Utilities
 * 100% Browser-Native & Zero-Dependency
 */

export interface JwtParsed {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureHex: string;
  signatureB64Url: string;
  rawHeaderB64: string;
  rawPayloadB64: string;
  signingInput: string;
  isExpired?: boolean | undefined;
  issuedAtDate?: string | undefined;
  expirationDate?: string | undefined;
}

export function base64UrlEncode(str: string | Uint8Array): string {
  let b64 = "";
  if (typeof str === "string") {
    b64 = btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => String.fromCharCode(parseInt(p1, 16))));
  } else {
    let binary = "";
    for (let i = 0; i < str.length; i++) binary += String.fromCharCode(str[i]!);
    b64 = btoa(binary);
  }
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

export function base64UrlDecode(b64url: string): string {
  let b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const binary = atob(b64);
  try {
    return decodeURIComponent(
      Array.from(binary)
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    );
  } catch {
    return binary;
  }
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  let b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function parseJwt(token: string): JwtParsed {
  const parts = token.trim().split(".");
  if (parts.length < 2 || parts.length > 3) {
    throw new Error("Invalid JWT token format. Must contain 2 or 3 dot-separated parts.");
  }

  const [headerB64, payloadB64, sigB64 = ""] = parts;
  const headerStr = base64UrlDecode(headerB64!);
  const payloadStr = base64UrlDecode(payloadB64!);

  let header: Record<string, unknown> = {};
  let payload: Record<string, unknown> = {};

  try {
    header = JSON.parse(headerStr);
  } catch {
    throw new Error("Failed to parse JWT Header JSON");
  }

  try {
    payload = JSON.parse(payloadStr);
  } catch {
    throw new Error("Failed to parse JWT Payload JSON");
  }

  const sigBytes = base64UrlToBytes(sigB64);
  const sigHex = Array.from(sigBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  const nowSec = Math.floor(Date.now() / 1000);
  let isExpired: boolean | undefined = undefined;
  let expirationDate: string | undefined = undefined;
  let issuedAtDate: string | undefined = undefined;

  if (typeof payload.exp === "number") {
    isExpired = payload.exp < nowSec;
    expirationDate = new Date(payload.exp * 1000).toISOString();
  }

  if (typeof payload.iat === "number") {
    issuedAtDate = new Date(payload.iat * 1000).toISOString();
  }

  return {
    header,
    payload,
    signatureHex: sigHex,
    signatureB64Url: sigB64,
    rawHeaderB64: headerB64!,
    rawPayloadB64: payloadB64!,
    signingInput: `${headerB64}.${payloadB64}`,
    isExpired,
    issuedAtDate,
    expirationDate,
  };
}

type JwtAlgConfig =
  | { kind: "hmac"; hash: "SHA-256" | "SHA-384" | "SHA-512" }
  | { kind: "rsa-pkcs1"; hash: "SHA-256" | "SHA-384" | "SHA-512" }
  | { kind: "rsa-pss"; hash: "SHA-256" | "SHA-384" | "SHA-512"; saltLength: 32 | 48 | 64 }
  | { kind: "ecdsa"; hash: "SHA-256" | "SHA-384" | "SHA-512"; namedCurve: "P-256" | "P-384" | "P-521" };

const SUPPORTED_JWT_ALGS: Record<string, JwtAlgConfig> = {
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

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

/**
 * Verifies JWT signature using Web Crypto API natively.
 * Enforces an explicit algorithm allowlist (rejects missing/none/unknown algs)
 * and copies byte views before passing them to SubtleCrypto.
 */
export async function verifyJwtSignature(
  token: string,
  secretOrPublicKeyPem: string,
  options?: { signal?: AbortSignal }
): Promise<{ valid: boolean; algorithm: string; error?: string }> {
  const signal = options?.signal;
  if (signal?.aborted) {
    return { valid: false, algorithm: "UNKNOWN", error: "Verification aborted" };
  }

  try {
    const trimmedToken = token.trim();
    const parts = trimmedToken.split(".");
    if (parts.length !== 3 || !parts[0] || !parts[1]) {
      return {
        valid: false,
        algorithm: "UNKNOWN",
        error: "Invalid JWT format. Expected 3 dot-separated parts (header.payload.signature).",
      };
    }

    const { header, signingInput, signatureB64Url } = parseJwt(trimmedToken);
    if (!header || typeof header !== "object" || Array.isArray(header)) {
      return { valid: false, algorithm: "UNKNOWN", error: "JWT header must be a JSON object." };
    }

    if (typeof header.alg !== "string" || !header.alg.trim()) {
      return { valid: false, algorithm: "MISSING", error: "Missing JWT alg header." };
    }

    const alg = header.alg;
    if (alg === "none") {
      return { valid: false, algorithm: "none", error: "Unsigned JWT (alg: none) cannot be verified." };
    }

    if (!Object.prototype.hasOwnProperty.call(SUPPORTED_JWT_ALGS, alg)) {
      return { valid: false, algorithm: alg, error: `Unsupported algorithm: ${alg}` };
    }

    if (!signatureB64Url) {
      return { valid: false, algorithm: alg, error: "JWT signature segment is empty." };
    }

    const algConfig = SUPPORTED_JWT_ALGS[alg]!;
    const sigBytes = base64UrlToBytes(signatureB64Url);
    if (sigBytes.byteLength === 0) {
      return { valid: false, algorithm: alg, error: "JWT signature segment is empty." };
    }
    const dataBytes = new TextEncoder().encode(signingInput);
    const sigBuffer = toArrayBuffer(sigBytes);
    const dataBuffer = toArrayBuffer(dataBytes);

    if (algConfig.kind === "hmac") {
      if (!secretOrPublicKeyPem) {
        return { valid: false, algorithm: alg, error: "HMAC secret is required." };
      }
      const key = await crypto.subtle.importKey(
        "raw",
        toArrayBuffer(new TextEncoder().encode(secretOrPublicKeyPem)),
        { name: "HMAC", hash: algConfig.hash },
        false,
        ["verify"]
      );
      if (signal?.aborted) {
        return { valid: false, algorithm: alg, error: "Verification aborted" };
      }
      const valid = await crypto.subtle.verify("HMAC", key, sigBuffer, dataBuffer);
      return { valid, algorithm: alg };
    }

    const pemB64 = secretOrPublicKeyPem.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
    if (!pemB64) {
      return { valid: false, algorithm: alg, error: "SPKI PEM public key is required." };
    }
    const keyBuffer = toArrayBuffer(base64ToBytes(pemB64));

    if (algConfig.kind === "rsa-pkcs1") {
      const key = await crypto.subtle.importKey(
        "spki",
        keyBuffer,
        { name: "RSASSA-PKCS1-v1_5", hash: algConfig.hash },
        false,
        ["verify"]
      );
      if (signal?.aborted) {
        return { valid: false, algorithm: alg, error: "Verification aborted" };
      }
      const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, sigBuffer, dataBuffer);
      return { valid, algorithm: alg };
    }

    if (algConfig.kind === "rsa-pss") {
      const key = await crypto.subtle.importKey(
        "spki",
        keyBuffer,
        { name: "RSA-PSS", hash: algConfig.hash },
        false,
        ["verify"]
      );
      if (signal?.aborted) {
        return { valid: false, algorithm: alg, error: "Verification aborted" };
      }
      const valid = await crypto.subtle.verify(
        { name: "RSA-PSS", saltLength: algConfig.saltLength },
        key,
        sigBuffer,
        dataBuffer
      );
      return { valid, algorithm: alg };
    }

    const key = await crypto.subtle.importKey(
      "spki",
      keyBuffer,
      { name: "ECDSA", namedCurve: algConfig.namedCurve },
      false,
      ["verify"]
    );
    if (signal?.aborted) {
      return { valid: false, algorithm: alg, error: "Verification aborted" };
    }
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: algConfig.hash },
      key,
      sigBuffer,
      dataBuffer
    );
    return { valid, algorithm: alg };
  } catch (err) {
    return { valid: false, algorithm: "UNKNOWN", error: err instanceof Error ? err.message : String(err) };
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// ─── SAML DECODER ───────────────────────────────────────────────────────────

export interface SamlParsed {
  rawInput: string;
  decodedXml: string;
  issuer?: string | undefined;
  nameId?: string | undefined;
  destination?: string | undefined;
  issueInstant?: string | undefined;
  attributes: Record<string, string>;
  isResponse: boolean;
  isRequest: boolean;
}

export function parseSaml(input: string): SamlParsed {
  let cleaned = input.trim();
  if (cleaned.startsWith("SAMLRequest=") || cleaned.startsWith("SAMLResponse=")) {
    cleaned = decodeURIComponent(cleaned.split("=")[1]!);
  }

  let xmlStr = "";
  if (cleaned.startsWith("<")) {
    xmlStr = cleaned;
  } else {
    try {
      xmlStr = base64UrlDecode(cleaned);
    } catch {
      xmlStr = atob(cleaned.replace(/\s/g, ""));
    }
  }

  // Parse XML elements
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, "application/xml");
  const parserError = doc.querySelector("parsererror");
  if (parserError) {
    throw new Error(`SAML XML Parsing Error: ${parserError.textContent}`);
  }

  const isResponse = Boolean(doc.querySelector("Response, samlp\\:Response, saml\\:Response"));
  const isRequest = Boolean(
    doc.querySelector("AuthnRequest, samlp\\:AuthnRequest, LogoutRequest, samlp\\:LogoutRequest")
  );

  const issuerEl = doc.querySelector("Issuer, saml\\:Issuer");
  const nameIdEl = doc.querySelector("NameID, saml\\:NameID");
  const rootEl = doc.documentElement;

  const issuer = issuerEl?.textContent?.trim() || undefined;
  const nameId = nameIdEl?.textContent?.trim() || undefined;
  const destination = rootEl?.getAttribute("Destination") || undefined;
  const issueInstant = rootEl?.getAttribute("IssueInstant") || undefined;

  const attributes: Record<string, string> = {};
  const attrEls = doc.querySelectorAll("Attribute, saml\\:Attribute");
  attrEls.forEach((el) => {
    const name = el.getAttribute("Name") || el.getAttribute("FriendlyName") || "Attribute";
    const valEl = el.querySelector("AttributeValue, saml\\:AttributeValue");
    if (valEl) {
      attributes[name] = valEl.textContent?.trim() || "";
    }
  });

  return {
    rawInput: input,
    decodedXml: formatXml(xmlStr),
    issuer,
    nameId,
    destination,
    issueInstant,
    attributes,
    isResponse,
    isRequest,
  };
}

function formatXml(xml: string): string {
  let formatted = "";
  const reg = /(>)(<)(\/*)/g;
  const xmlCleaned = xml.replace(reg, "$1\r\n$2$3");
  let pad = 0;
  xmlCleaned.split("\r\n").forEach((node) => {
    let indent = 0;
    if (node.match(/.+<\/\w[^>]*>$/)) {
      indent = 0;
    } else if (node.match(/^<\/\w/)) {
      if (pad !== 0) pad -= 1;
    } else if (node.match(/^<\w[^>]*[^\/]>.*$/)) {
      indent = 1;
    }
    formatted += "  ".repeat(pad) + node + "\n";
    pad += indent;
  });
  return formatted.trim();
}
