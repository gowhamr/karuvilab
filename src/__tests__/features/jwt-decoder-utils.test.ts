import { describe, it, expect } from 'vitest';
import {
  b64urlDecode,
  base64UrlToBuffer,
  tryBase64UrlToBuffer,
  bufferToHex,
} from '@/app/(tools)/security-tools/jwt-decoder/utils';
import { base64UrlEncode, verifyJwtSignature } from '@/src/lib/security/tokens';

function arrayBufferToPem(spki: ArrayBuffer): string {
  const bytes = new Uint8Array(spki);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  const b64 = btoa(binary).match(/.{1,64}/g)?.join('\n') ?? '';
  return `-----BEGIN PUBLIC KEY-----\n${b64}\n-----END PUBLIC KEY-----`;
}

async function signHmacJwt(alg: 'HS256' | 'HS384' | 'HS512', payload: Record<string, unknown>, secret: string): Promise<string> {
  const hash = alg === 'HS256' ? 'SHA-256' : alg === 'HS384' ? 'SHA-384' : 'SHA-512';
  const headerB64 = base64UrlEncode(JSON.stringify({ alg, typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;
}

describe('jwt-decoder utils', () => {
  it('decodes UTF-8 base64url strings without deprecated escape()', () => {
    // {"name":"José"} -> eyJuYW1lIjoiSm9zw6kifQ
    expect(b64urlDecode('eyJuYW1lIjoiSm9zw6kifQ')).toBe('{"name":"José"}');
  });

  it('converts valid base64url to Uint8Array and hex', () => {
    const buf = base64UrlToBuffer('AQID');
    expect(Array.from(buf)).toEqual([1, 2, 3]);
    expect(bufferToHex(buf)).toBe('01 02 03');
  });

  it('tryBase64UrlToBuffer returns bytes for valid input and null for malformed input', () => {
    const valid = tryBase64UrlToBuffer('AQID');
    expect(valid).not.toBeNull();
    expect(Array.from(valid!)).toEqual([1, 2, 3]);

    expect(tryBase64UrlToBuffer('!invalid!base64*')).toBeNull();
    expect(tryBase64UrlToBuffer('a')).toBeNull();
  });
});

describe('verifyJwtSignature', () => {
  it('verifies HS256 and HS384 tokens and preserves whitespace in secrets', async () => {
    const secret = '  my-secret-with-spaces  ';
    const hs256 = await signHmacJwt('HS256', { sub: 'alice' }, secret);
    const ok = await verifyJwtSignature(hs256, secret);
    expect(ok).toEqual({ valid: true, algorithm: 'HS256' });

    const wrongTrimmed = await verifyJwtSignature(hs256, secret.trim());
    expect(wrongTrimmed).toEqual({ valid: false, algorithm: 'HS256' });

    const hs384 = await signHmacJwt('HS384', { sub: 'bob' }, 'key384');
    expect(await verifyJwtSignature(hs384, 'key384')).toEqual({ valid: true, algorithm: 'HS384' });

    const tamperedPayload = base64UrlEncode(JSON.stringify({ sub: 'mallory' }));
    const [h, , s] = hs256.split('.');
    expect(await verifyJwtSignature(`${h}.${tamperedPayload}.${s}`, secret)).toEqual({ valid: false, algorithm: 'HS256' });
  });

  it('verifies RS256, PS384 (saltLength 48), PS512 (saltLength 64), and ES256 tokens', async () => {
    // RS256
    const rsKeys = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify']
    );
    const rsHeader = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const rsPayload = base64UrlEncode(JSON.stringify({ role: 'reader' }));
    const rsSig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', rsKeys.privateKey, new TextEncoder().encode(`${rsHeader}.${rsPayload}`));
    const rsToken = `${rsHeader}.${rsPayload}.${base64UrlEncode(new Uint8Array(rsSig))}`;
    const rsPem = arrayBufferToPem(await crypto.subtle.exportKey('spki', rsKeys.publicKey));
    expect(await verifyJwtSignature(rsToken, rsPem)).toEqual({ valid: true, algorithm: 'RS256' });

    // PS384 (saltLength MUST be 48)
    const ps384Keys = await crypto.subtle.generateKey(
      { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-384' },
      true,
      ['sign', 'verify']
    );
    const ps384Header = base64UrlEncode(JSON.stringify({ alg: 'PS384', typ: 'JWT' }));
    const ps384Input = `${ps384Header}.${rsPayload}`;
    const ps384Sig = await crypto.subtle.sign({ name: 'RSA-PSS', saltLength: 48 }, ps384Keys.privateKey, new TextEncoder().encode(ps384Input));
    const ps384Pem = arrayBufferToPem(await crypto.subtle.exportKey('spki', ps384Keys.publicKey));
    expect(await verifyJwtSignature(`${ps384Input}.${base64UrlEncode(new Uint8Array(ps384Sig))}`, ps384Pem)).toEqual({ valid: true, algorithm: 'PS384' });

    // PS512 (saltLength MUST be 64)
    const ps512Keys = await crypto.subtle.generateKey(
      { name: 'RSA-PSS', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-512' },
      true,
      ['sign', 'verify']
    );
    const ps512Header = base64UrlEncode(JSON.stringify({ alg: 'PS512', typ: 'JWT' }));
    const ps512Input = `${ps512Header}.${rsPayload}`;
    const ps512Sig = await crypto.subtle.sign({ name: 'RSA-PSS', saltLength: 64 }, ps512Keys.privateKey, new TextEncoder().encode(ps512Input));
    const ps512Pem = arrayBufferToPem(await crypto.subtle.exportKey('spki', ps512Keys.publicKey));
    expect(await verifyJwtSignature(`${ps512Input}.${base64UrlEncode(new Uint8Array(ps512Sig))}`, ps512Pem)).toEqual({ valid: true, algorithm: 'PS512' });

    // ES256
    const esKeys = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const esHeader = base64UrlEncode(JSON.stringify({ alg: 'ES256', typ: 'JWT' }));
    const esInput = `${esHeader}.${rsPayload}`;
    const esSig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, esKeys.privateKey, new TextEncoder().encode(esInput));
    const esPem = arrayBufferToPem(await crypto.subtle.exportKey('spki', esKeys.publicKey));
    expect(await verifyJwtSignature(`${esInput}.${base64UrlEncode(new Uint8Array(esSig))}`, esPem)).toEqual({ valid: true, algorithm: 'ES256' });
  });

  it('rejects missing alg, alg:none, unknown/spoofed algs, 2-part tokens, empty signatures, and aborted signals', async () => {
    const payload = base64UrlEncode(JSON.stringify({ sub: '1' }));

    const noAlg = `${base64UrlEncode(JSON.stringify({ typ: 'JWT' }))}.${payload}.${base64UrlEncode('sig')}`;
    expect((await verifyJwtSignature(noAlg, 'secret')).algorithm).toBe('MISSING');

    const algNone = `${base64UrlEncode(JSON.stringify({ alg: 'none' }))}.${payload}.${base64UrlEncode('sig')}`;
    expect((await verifyJwtSignature(algNone, 'secret')).algorithm).toBe('none');
    expect((await verifyJwtSignature(algNone, 'secret')).valid).toBe(false);

    for (const badAlg of ['HS999', 'RS999', 'PS999', 'ES999', 'constructor', 'toString']) {
      const badTok = `${base64UrlEncode(JSON.stringify({ alg: badAlg }))}.${payload}.${base64UrlEncode('sig')}`;
      const res = await verifyJwtSignature(badTok, 'secret');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('Unsupported algorithm');
    }

    const twoPart = `${base64UrlEncode(JSON.stringify({ alg: 'HS256' }))}.${payload}`;
    expect((await verifyJwtSignature(twoPart, 'secret')).valid).toBe(false);

    const emptySig = `${base64UrlEncode(JSON.stringify({ alg: 'HS256' }))}.${payload}.`;
    expect((await verifyJwtSignature(emptySig, 'secret')).error).toContain('empty');

    const ac = new AbortController();
    ac.abort();
    const aborted = await verifyJwtSignature(await signHmacJwt('HS256', { sub: '1' }, 's'), 's', { signal: ac.signal });
    expect(aborted.valid).toBe(false);
    expect(aborted.error).toContain('aborted');
  });
});
