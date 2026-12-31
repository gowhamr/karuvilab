import { beforeAll, describe, expect, it } from 'vitest';
import {
  computeOpenSshFingerprintSha256,
  concatBytes,
  convertEcdsaPemToOpenSsh,
  convertRsaPemToOpenSsh,
  decodeBase64,
  decodePem,
  encodeBase64,
  encodePem,
  exportEcdsaJwkToOpenSshPrivate,
  exportEcdsaJwkToOpenSshPublic,
  exportRsaJwkToOpenSshPrivate,
  exportRsaJwkToOpenSshPublic,
  writeSshMpint,
  writeSshString,
  writeUint32BE,
  type EcdsaNamedCurve,
} from '@/src/lib/security/openssh-keys';

const textDecoder = new TextDecoder();

class SshReader {
  private offset = 0;

  constructor(private readonly data: Uint8Array) {}

  get remaining(): number {
    return this.data.byteLength - this.offset;
  }

  readBytes(length: number): Uint8Array {
    if (length < 0 || this.offset + length > this.data.byteLength) {
      throw new Error(`SSH reader out of bounds: need ${length}, have ${this.remaining}`);
    }
    const slice = this.data.subarray(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }

  readUint32BE(): number {
    const bytes = this.readBytes(4);
    return new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, false);
  }

  readStringBytes(): Uint8Array {
    const length = this.readUint32BE();
    return this.readBytes(length);
  }

  readStringUtf8(): string {
    return textDecoder.decode(this.readStringBytes());
  }

  readMpint(): Uint8Array {
    const raw = this.readStringBytes();
    if (raw.byteLength === 0) {
      return raw;
    }
    if (((raw[0] ?? 0) & 0x80) !== 0) {
      throw new Error('Encountered negative mpint encoding.');
    }
    if (raw.byteLength > 1 && raw[0] === 0x00 && ((raw[1] ?? 0) & 0x80) === 0) {
      throw new Error('Encountered non-minimal mpint encoding.');
    }
    return raw[0] === 0x00 ? raw.subarray(1) : raw;
  }

  readRemaining(): Uint8Array {
    return this.readBytes(this.remaining);
  }
}

function jwkIntToStrippedBytes(value: string | undefined): Uint8Array {
  expect(typeof value).toBe('string');
  const b64url = value ?? '';
  const standard = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = standard.padEnd(standard.length + ((4 - (standard.length % 4)) % 4), '=');
  const raw = decodeBase64(padded);
  let start = 0;
  while (start < raw.byteLength && raw[start] === 0x00) {
    start += 1;
  }
  return raw.subarray(start);
}

function assertValidOpenSshPemWrapping(pem: string): Uint8Array {
  expect(pem.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----\n')).toBe(true);
  expect(pem.endsWith('\n-----END OPENSSH PRIVATE KEY-----\n')).toBe(true);
  const lines = pem.trimEnd().split('\n');
  const bodyLines = lines.slice(1, -1);
  expect(bodyLines.length).toBeGreaterThan(0);
  for (let i = 0; i < bodyLines.length - 1; i += 1) {
    expect(bodyLines[i]?.length).toBe(70);
  }
  const lastLine = bodyLines[bodyLines.length - 1] ?? '';
  expect(lastLine.length).toBeGreaterThan(0);
  expect(lastLine.length).toBeLessThanOrEqual(70);

  const decoded = decodePem(pem, 'OPENSSH PRIVATE KEY');
  return decoded.bytes;
}

function decodePrivateContainer(packet: Uint8Array): {
  publicBlob: Uint8Array;
  privateReader: SshReader;
} {
  const reader = new SshReader(packet);
  const magic = reader.readBytes(15);
  expect(textDecoder.decode(magic)).toBe('openssh-key-v1\0');
  expect(reader.readStringUtf8()).toBe('none');
  expect(reader.readStringUtf8()).toBe('none');
  expect(reader.readStringBytes().byteLength).toBe(0);
  expect(reader.readUint32BE()).toBe(1);
  const publicBlob = reader.readStringBytes();
  const privateBlock = reader.readStringBytes();
  expect(reader.remaining).toBe(0);
  expect(privateBlock.byteLength % 8).toBe(0);
  return { publicBlob, privateReader: new SshReader(privateBlock) };
}

function assertSequentialPadding(padding: Uint8Array): void {
  expect(padding.byteLength).toBeLessThan(8);
  for (let i = 0; i < padding.byteLength; i += 1) {
    expect(padding[i]).toBe(i + 1);
  }
}

async function exportKeyPairPems(pair: CryptoKeyPair): Promise<{
  publicKeyPem: string;
  privateKeyPem: string;
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
}> {
  const [spki, pkcs8, publicJwk, privateJwk] = await Promise.all([
    crypto.subtle.exportKey('spki', pair.publicKey),
    crypto.subtle.exportKey('pkcs8', pair.privateKey),
    crypto.subtle.exportKey('jwk', pair.publicKey),
    crypto.subtle.exportKey('jwk', pair.privateKey),
  ]);
  return {
    publicKeyPem: encodePem('PUBLIC KEY', new Uint8Array(spki)),
    privateKeyPem: encodePem('PRIVATE KEY', new Uint8Array(pkcs8)),
    publicJwk,
    privateJwk,
  };
}

describe('openssh-keys wire primitives', () => {
  it('encodes uint32 BE, SSH strings, and concatenates bytes accurately', () => {
    expect(writeUint32BE(0)).toEqual(new Uint8Array([0, 0, 0, 0]));
    expect(writeUint32BE(0x01020304)).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(writeUint32BE(0xffffffff)).toEqual(new Uint8Array([255, 255, 255, 255]));
    expect(() => writeUint32BE(-1)).toThrow(RangeError);
    expect(() => writeUint32BE(1.5)).toThrow(RangeError);

    expect(writeSshString('ssh-rsa')).toEqual(
      new Uint8Array([0, 0, 0, 7, 0x73, 0x73, 0x68, 0x2d, 0x72, 0x73, 0x61])
    );
    expect(concatBytes(new Uint8Array([1, 2]), new Uint8Array([]), new Uint8Array([3]))).toEqual(
      new Uint8Array([1, 2, 3])
    );
  });

  it('handles RFC 4251 §5 writeSshMpint edge cases', () => {
    expect(writeSshMpint(new Uint8Array([]))).toEqual(new Uint8Array([0, 0, 0, 0]));
    expect(writeSshMpint(new Uint8Array([0x00]))).toEqual(new Uint8Array([0, 0, 0, 0]));
    expect(writeSshMpint(new Uint8Array([0x00, 0x00, 0x05]))).toEqual(
      new Uint8Array([0, 0, 0, 1, 0x05])
    );
    expect(writeSshMpint(new Uint8Array([0x80]))).toEqual(
      new Uint8Array([0, 0, 0, 2, 0x00, 0x80])
    );
    expect(writeSshMpint(new Uint8Array([0x00, 0x80]))).toEqual(
      new Uint8Array([0, 0, 0, 2, 0x00, 0x80])
    );
    expect(writeSshMpint(new Uint8Array([0x7f, 0xff]))).toEqual(
      new Uint8Array([0, 0, 0, 2, 0x7f, 0xff])
    );
  });

  it('round-trips Base64 and PEM encoding/decoding', () => {
    const sample = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
    expect(decodeBase64(encodeBase64(sample))).toEqual(sample);
    const pem = encodePem('PUBLIC KEY', sample);
    expect(decodePem(pem, 'PUBLIC KEY')).toEqual({ label: 'PUBLIC KEY', bytes: sample });
  });
});

describe('openssh-keys RSA & ECDSA export', () => {
  let rsaPairA: Awaited<ReturnType<typeof exportKeyPairPems>>;
  let rsaPairB: Awaited<ReturnType<typeof exportKeyPairPems>>;
  let ecPairs: Record<EcdsaNamedCurve, Awaited<ReturnType<typeof exportKeyPairPems>>>;
  let ecPairP256Alt: Awaited<ReturnType<typeof exportKeyPairPems>>;

  beforeAll(async () => {
    const [rawRsaA, rawRsaB, rawP256, rawP256Alt, rawP384, rawP521] = await Promise.all([
      crypto.subtle.generateKey(
        {
          name: 'RSASSA-PKCS1-v1_5',
          modulusLength: 2048,
          publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
          hash: 'SHA-256',
        },
        true,
        ['sign', 'verify']
      ),
      crypto.subtle.generateKey(
        {
          name: 'RSASSA-PKCS1-v1_5',
          modulusLength: 2048,
          publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
          hash: 'SHA-256',
        },
        true,
        ['sign', 'verify']
      ),
      crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']),
      crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']),
      crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, true, ['sign', 'verify']),
      crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-521' }, true, ['sign', 'verify']),
    ]);

    const [pRsaA, pRsaB, p256, p256Alt, p384, p521] = await Promise.all([
      exportKeyPairPems(rawRsaA),
      exportKeyPairPems(rawRsaB),
      exportKeyPairPems(rawP256),
      exportKeyPairPems(rawP256Alt),
      exportKeyPairPems(rawP384),
      exportKeyPairPems(rawP521),
    ]);

    rsaPairA = pRsaA;
    rsaPairB = pRsaB;
    ecPairP256Alt = p256Alt;
    ecPairs = { 'P-256': p256, 'P-384': p384, 'P-521': p521 };
  });

  it('exports RSA public key matching wire format and JWK parameters', () => {
    const pubLine = exportRsaJwkToOpenSshPublic(rsaPairA.publicJwk, 'alice@karuvilab.local');
    const parts = pubLine.split(' ');
    expect(parts[0]).toBe('ssh-rsa');
    expect(parts[2]).toBe('alice@karuvilab.local');

    const reader = new SshReader(decodeBase64(parts[1] ?? ''));
    expect(reader.readStringUtf8()).toBe('ssh-rsa');
    expect(reader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.publicJwk.e));
    expect(reader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.publicJwk.n));
    expect(reader.remaining).toBe(0);

    const noComment = exportRsaJwkToOpenSshPublic(rsaPairA.publicJwk, '   ');
    expect(noComment.split(' ').length).toBe(2);
  });

  it('exports RSA private key as valid openssh-key-v1 container', () => {
    const comment = 'rsa-deploy-key';
    const pubLine = exportRsaJwkToOpenSshPublic(rsaPairA.publicJwk, comment);
    const privPem = exportRsaJwkToOpenSshPrivate(rsaPairA.privateJwk, comment);

    const packet = assertValidOpenSshPemWrapping(privPem);
    const { publicBlob, privateReader } = decodePrivateContainer(packet);
    expect(publicBlob).toEqual(decodeBase64(pubLine.split(' ')[1] ?? ''));

    const check1 = privateReader.readUint32BE();
    const check2 = privateReader.readUint32BE();
    expect(check1).toBe(check2);

    expect(privateReader.readStringUtf8()).toBe('ssh-rsa');
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.privateJwk.n));
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.privateJwk.e));
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.privateJwk.d));
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.privateJwk.qi));
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.privateJwk.p));
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(rsaPairA.privateJwk.q));
    expect(privateReader.readStringUtf8()).toBe(comment);
    assertSequentialPadding(privateReader.readRemaining());
  });

  it.each([
    { curve: 'P-256' as const, keyType: 'ecdsa-sha2-nistp256', curveId: 'nistp256', coordLen: 32 },
    { curve: 'P-384' as const, keyType: 'ecdsa-sha2-nistp384', curveId: 'nistp384', coordLen: 48 },
    { curve: 'P-521' as const, keyType: 'ecdsa-sha2-nistp521', curveId: 'nistp521', coordLen: 66 },
  ])('exports ECDSA $curve public and private keys with uncompressed EC point', ({
    curve,
    keyType,
    curveId,
    coordLen,
  }) => {
    const pair = ecPairs[curve];
    const comment = `ec-${curve}`;
    const pubLine = exportEcdsaJwkToOpenSshPublic(pair.publicJwk, comment);
    const privPem = exportEcdsaJwkToOpenSshPrivate(pair.privateJwk, comment);

    const parts = pubLine.split(' ');
    expect(parts[0]).toBe(keyType);
    expect(parts[2]).toBe(comment);

    const pubBlob = decodeBase64(parts[1] ?? '');
    const pubReader = new SshReader(pubBlob);
    expect(pubReader.readStringUtf8()).toBe(keyType);
    expect(pubReader.readStringUtf8()).toBe(curveId);
    const pubPoint = pubReader.readStringBytes();
    expect(pubReader.remaining).toBe(0);
    expect(pubPoint.byteLength).toBe(1 + coordLen * 2);
    expect(pubPoint[0]).toBe(0x04);

    const packet = assertValidOpenSshPemWrapping(privPem);
    const { publicBlob: containerPubBlob, privateReader } = decodePrivateContainer(packet);
    expect(containerPubBlob).toEqual(pubBlob);

    expect(privateReader.readUint32BE()).toBe(privateReader.readUint32BE());
    expect(privateReader.readStringUtf8()).toBe(keyType);
    expect(privateReader.readStringUtf8()).toBe(curveId);
    const privPoint = privateReader.readStringBytes();
    expect(privPoint).toEqual(pubPoint);
    expect(privateReader.readMpint()).toEqual(jwkIntToStrippedBytes(pair.privateJwk.d));
    expect(privateReader.readStringUtf8()).toBe(comment);
    assertSequentialPadding(privateReader.readRemaining());
  });

  it('left-pads short P-521 coordinates to 66 bytes (133-byte uncompressed point)', () => {
    const shortJwk: JsonWebKey = {
      kty: 'EC',
      crv: 'P-521',
      x: 'AQ', // 1 byte: 0x01
      y: 'Ag', // 1 byte: 0x02
    };
    const pubLine = exportEcdsaJwkToOpenSshPublic(shortJwk);
    const reader = new SshReader(decodeBase64(pubLine.split(' ')[1] ?? ''));
    expect(reader.readStringUtf8()).toBe('ecdsa-sha2-nistp521');
    expect(reader.readStringUtf8()).toBe('nistp521');
    const point = reader.readStringBytes();
    expect(point.byteLength).toBe(133);
    expect(point[0]).toBe(0x04);
    expect(point[66]).toBe(0x01);
    expect(point[132]).toBe(0x02);
    expect(point.slice(1, 66).every((b) => b === 0)).toBe(true);
    expect(point.slice(67, 132).every((b) => b === 0)).toBe(true);
  });

  it('converts RSA and ECDSA SPKI/PKCS#8 PEMs end-to-end and computes SHA256 fingerprints', async () => {
    const rsaPubOnly = await convertRsaPemToOpenSsh({
      publicKeyPem: rsaPairA.publicKeyPem,
      comment: 'pub-only',
    });
    expect(rsaPubOnly.privateKey).toBeUndefined();
    expect(rsaPubOnly.publicKey.startsWith('ssh-rsa ')).toBe(true);
    expect(rsaPubOnly.fingerprintSha256).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);

    const rsaFull = await convertRsaPemToOpenSsh({
      publicKeyPem: rsaPairA.publicKeyPem,
      privateKeyPem: rsaPairA.privateKeyPem,
      comment: 'full-pair',
    });
    expect(rsaFull.privateKey).toBeDefined();
    expect(rsaFull.fingerprintSha256).toBe(rsaPubOnly.fingerprintSha256);

    const rawBlob = decodeBase64(rsaFull.publicKey.split(' ')[1] ?? '');
    const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(rawBlob));
    const expectedFp = `SHA256:${encodeBase64(new Uint8Array(digest)).replace(/=+$/, '')}`;
    expect(rsaFull.fingerprintSha256).toBe(expectedFp);
    expect(await computeOpenSshFingerprintSha256(rsaFull.publicKey)).toBe(expectedFp);

    for (const curve of ['P-256', 'P-384', 'P-521'] as const) {
      const converted = await convertEcdsaPemToOpenSsh({
        publicKeyPem: ecPairs[curve].publicKeyPem,
        privateKeyPem: ecPairs[curve].privateKeyPem,
        comment: `pem-${curve}`,
      });
      expect(converted.curve).toBe(curve);
      expect(converted.privateKey).toBeDefined();
      expect(converted.fingerprintSha256).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
    }
  });

  it('rejects malformed, mismatched, and unsupported inputs cleanly', async () => {
    await expect(
      convertRsaPemToOpenSsh({
        publicKeyPem: rsaPairA.publicKeyPem,
        privateKeyPem: rsaPairB.privateKeyPem,
      })
    ).rejects.toThrow(/do not match/i);

    await expect(
      convertEcdsaPemToOpenSsh({
        publicKeyPem: ecPairs['P-256'].publicKeyPem,
        privateKeyPem: ecPairP256Alt.privateKeyPem,
      })
    ).rejects.toThrow(/do not match/i);

    await expect(
      convertEcdsaPemToOpenSsh({
        publicKeyPem: ecPairs['P-256'].publicKeyPem,
        privateKeyPem: ecPairs['P-384'].privateKeyPem,
      })
    ).rejects.toThrow(/Failed to import ECDSA/i);

    await expect(
      convertRsaPemToOpenSsh({
        publicKeyPem: ecPairs['P-256'].publicKeyPem,
      })
    ).rejects.toThrow(/Failed to import RSA/i);

    await expect(
      convertEcdsaPemToOpenSsh({
        publicKeyPem: rsaPairA.publicKeyPem,
      })
    ).rejects.toThrow(/Failed to import ECDSA/i);

    expect(() =>
      decodePem(encodePem('RSA PRIVATE KEY', new Uint8Array([1, 2, 3])), 'PRIVATE KEY')
    ).toThrow(/Expected PEM label "PRIVATE KEY"/);

    expect(() => exportRsaJwkToOpenSshPrivate(rsaPairA.publicJwk)).toThrow(/parameter "d"/);
    expect(() => exportEcdsaJwkToOpenSshPrivate(ecPairs['P-256'].publicJwk)).toThrow(
      /parameter "d"/
    );
    expect(() =>
      exportEcdsaJwkToOpenSshPublic({ kty: 'EC', crv: 'secp256k1', x: 'AQ', y: 'Ag' })
    ).toThrow(/Unsupported EC curve/);
    expect(() => exportRsaJwkToOpenSshPublic(rsaPairA.publicJwk, 'line1\nline2')).toThrow(
      /newline/i
    );
    expect(() =>
      exportEcdsaJwkToOpenSshPublic({
        kty: 'EC',
        crv: 'P-256',
        x: encodeBase64(new Uint8Array(33).fill(1)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
        y: 'Ag',
      })
    ).toThrow(/exceeds expected curve byte length/);

    await expect(computeOpenSshFingerprintSha256('ssh-rsa')).rejects.toThrow(/expected/i);
    await expect(
      computeOpenSshFingerprintSha256(
        `ssh-ed25519 ${exportRsaJwkToOpenSshPublic(rsaPairA.publicJwk).split(' ')[1] ?? ''}`
      )
    ).rejects.toThrow(/mismatch/i);
    await expect(computeOpenSshFingerprintSha256('ssh-rsa !!!invalid!!!')).rejects.toThrow(
      /Invalid Base64/i
    );
  });
});
