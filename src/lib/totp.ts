/**
 * RFC 4226 (HOTP) & RFC 6238 (TOTP) 2FA Code Generator (Web Crypto native, zero deps)
 * Security note: Secrets stay strictly in memory/browser — callers must warn users
 * against storing sensitive MFA recovery seeds inside browser storage on shared devices.
 */

export type TotpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface TotpOptions {
  secretBase32: string;
  algorithm?: TotpAlgorithm;
  digits?: 6 | 7 | 8;
  period?: number;
  timestampMs?: number;
}

export interface TotpResult {
  code: string;
  remainingSeconds: number;
  period: number;
  counter: number;
}

export interface ParsedOtpAuthUri {
  type: 'totp' | 'hotp';
  label: string;
  issuer?: string;
  secret: string;
  algorithm: TotpAlgorithm;
  digits: 6 | 7 | 8;
  period: number;
  counter?: number;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function decodeBase32(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/[\s\-=]/g, '');
  if (!cleaned) {
    throw new Error('Base32 secret is empty.');
  }

  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]!);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character "${cleaned[i]}" in secret.`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

export async function generateHotp(
  secretBytes: Uint8Array,
  counter: number | bigint,
  options: { algorithm?: TotpAlgorithm; digits?: 6 | 7 | 8 } = {}
): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) is unavailable.');
  }
  const algorithm: TotpAlgorithm = options.algorithm ?? 'SHA-1';
  const digits = options.digits ?? 6;
  if (digits < 6 || digits > 8) {
    throw new Error('OTP digits must be 6, 7, or 8.');
  }

  let counterBig = BigInt(counter);
  if (counterBig < BigInt(0)) {
    throw new Error('HOTP counter must be non-negative.');
  }
  const counterBytes = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    counterBytes[i] = Number(counterBig & BigInt(0xff));
    counterBig >>= BigInt(8);
  }

  const key = await cryptoObj.subtle.importKey(
    'raw',
    toArrayBuffer(secretBytes),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign']
  );
  const hmac = new Uint8Array(await cryptoObj.subtle.sign('HMAC', key, toArrayBuffer(counterBytes)));
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binCode =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  const mod = 10 ** digits;
  return String(binCode % mod).padStart(digits, '0');
}

export async function generateTotp(options: TotpOptions): Promise<TotpResult> {
  const period = options.period ?? 30;
  if (!Number.isInteger(period) || period < 5 || period > 300) {
    throw new Error('TOTP period must be an integer between 5 and 300 seconds.');
  }
  const timestampSec = Math.floor((options.timestampMs ?? Date.now()) / 1000);
  const counter = Math.floor(timestampSec / period);
  const remainingSeconds = period - (timestampSec % period);
  const secretBytes = decodeBase32(options.secretBase32);
  const code = await generateHotp(secretBytes, counter, {
    algorithm: options.algorithm ?? 'SHA-1',
    digits: options.digits ?? 6,
  });

  return { code, remainingSeconds, period, counter };
}

export function parseOtpAuthUri(uri: string): ParsedOtpAuthUri {
  let url: URL;
  try {
    url = new URL(uri.trim());
  } catch {
    throw new Error('Invalid otpauth:// URI.');
  }
  if (url.protocol !== 'otpauth:') {
    throw new Error('URI must start with otpauth://');
  }
  const type = url.hostname.toLowerCase();
  if (type !== 'totp' && type !== 'hotp') {
    throw new Error(`Unsupported OTP type: "${type}"`);
  }
  const secret = url.searchParams.get('secret') ?? '';
  if (!secret) throw new Error('otpauth:// URI is missing secret parameter.');
  decodeBase32(secret); // validate early

  const rawAlg = (url.searchParams.get('algorithm') ?? 'SHA1').toUpperCase();
  const algorithm: TotpAlgorithm =
    rawAlg === 'SHA256' || rawAlg === 'SHA-256'
      ? 'SHA-256'
      : rawAlg === 'SHA512' || rawAlg === 'SHA-512'
        ? 'SHA-512'
        : 'SHA-1';

  const rawDigits = Number(url.searchParams.get('digits') ?? '6');
  const digits: 6 | 7 | 8 = rawDigits === 7 || rawDigits === 8 ? rawDigits : 6;
  const rawPeriod = Number(url.searchParams.get('period') ?? '30');
  const period = Number.isInteger(rawPeriod) && rawPeriod >= 5 && rawPeriod <= 300 ? rawPeriod : 30;
  const label = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const issuer = url.searchParams.get('issuer') ?? undefined;
  const counterRaw = url.searchParams.get('counter');
  const counter = type === 'hotp' && counterRaw !== null ? Number(counterRaw) : undefined;

  return {
    type,
    label,
    ...(issuer ? { issuer } : {}),
    secret: secret.toUpperCase().replace(/\s/g, ''),
    algorithm,
    digits,
    period,
    ...(counter !== undefined && Number.isInteger(counter) ? { counter } : {}),
  };
}
