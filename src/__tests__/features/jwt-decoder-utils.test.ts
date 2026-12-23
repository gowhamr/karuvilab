import { describe, it, expect } from 'vitest';
import {
  b64urlDecode,
  base64UrlToBuffer,
  tryBase64UrlToBuffer,
  bufferToHex,
} from '@/app/(tools)/security-tools/jwt-decoder/utils';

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
