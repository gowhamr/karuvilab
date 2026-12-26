import { describe, it, expect } from 'vitest';
import {
  analyzeIpv4Cidr,
  analyzeIpv6Cidr,
  ipv4RangeToCidrs,
  splitIpv4Subnet,
} from '@/src/lib/subnet-cidr';
import { generateHotp, generateTotp, parseOtpAuthUri } from '@/src/lib/totp';
import {
  generateCurlSnippet,
  generateFetchSnippet,
  parseCurlCommand,
  redactApiRequest,
} from '@/src/lib/curl-converter';
import { optimizeSvgMarkup } from '@/src/lib/svg-optimizer';

describe('subnet-cidr engine', () => {
  it('computes IPv4 CIDR, RFC 3021 /31, /32, splits, and range-to-CIDR', () => {
    const net24 = analyzeIpv4Cidr('192.168.1.42/24');
    expect(net24.network).toBe('192.168.1.0');
    expect(net24.broadcast).toBe('192.168.1.255');
    expect(net24.usableHosts).toBe(254);
    expect(net24.isPrivate).toBe(true);

    const net31 = analyzeIpv4Cidr('10.0.0.1/31');
    expect(net31.usableHosts).toBe(2);
    expect(net31.firstHost).toBe('10.0.0.0');
    expect(net31.lastHost).toBe('10.0.0.1');

    const net32 = analyzeIpv4Cidr('8.8.8.8/32');
    expect(net32.usableHosts).toBe(1);
    expect(net32.isPrivate).toBe(false);

    expect(splitIpv4Subnet('10.0.0.0/24', 26)).toEqual([
      '10.0.0.0/26',
      '10.0.0.64/26',
      '10.0.0.128/26',
      '10.0.0.192/26',
    ]);
    expect(ipv4RangeToCidrs('192.168.0.0', '192.168.0.5')).toEqual([
      '192.168.0.0/30',
      '192.168.0.4/31',
    ]);
  });

  it('expands, compresses (RFC 5952), and computes IPv6 CIDR prefixes', () => {
    const v6 = analyzeIpv6Cidr('2001:0db8:0000:0000:0000:0000:0000:0001/64');
    expect(v6.compressed).toBe('2001:db8::1');
    expect(v6.network).toBe('2001:db8::');
    expect(v6.lastAddress).toBe('2001:db8::ffff:ffff:ffff:ffff');
  });
});

describe('totp/hotp engine (RFC 4226 / RFC 6238 official vectors)', () => {
  it('matches official RFC 4226 HOTP vectors and RFC 6238 SHA-1 TOTP vector', async () => {
    const secret = new TextEncoder().encode('12345678901234567890');
    expect(await generateHotp(secret, 0, { algorithm: 'SHA-1', digits: 6 })).toBe('755224');
    expect(await generateHotp(secret, 1, { algorithm: 'SHA-1', digits: 6 })).toBe('287082');

    // RFC 6238 test vector at T=59s with Base32("12345678901234567890")
    const totp = await generateTotp({
      secretBase32: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
      algorithm: 'SHA-1',
      digits: 8,
      period: 30,
      timestampMs: 59_000,
    });
    expect(totp.code).toBe('94287082');
    expect(totp.remainingSeconds).toBe(1);

    const parsed = parseOtpAuthUri(
      'otpauth://totp/KaruviLab:alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=KaruviLab&algorithm=SHA256&digits=6&period=30'
    );
    expect(parsed.issuer).toBe('KaruviLab');
    expect(parsed.algorithm).toBe('SHA-256');
  });
});

describe('curl-converter & API redaction', () => {
  it('parses cURL safely, redacts secrets/tokens by default, and emits fetch/cURL', () => {
    const cmd = `curl -X POST 'https://api.example.com/v1/items?api_key=sk_live_123&page=2' -H 'Authorization: Bearer tok_xyz' -H 'Content-Type: application/json' --data-raw '{"ok":true}'`;
    const parsed = parseCurlCommand(cmd);
    expect(parsed.method).toBe('POST');
    expect(parsed.headers['Content-Type']).toBe('application/json');

    const redacted = redactApiRequest(parsed);
    expect(redacted.redactedHeaders).toEqual(['Authorization']);
    expect(redacted.redactedQueryParams).toEqual(['api_key']);
    expect(redacted.request.headers.Authorization).toBe('<REDACTED>');
    expect(redacted.request.url).toContain('api_key=REDACTED');
    expect(generateFetchSnippet(redacted.request)).toContain('await fetch(');
    expect(generateCurlSnippet(redacted.request)).toContain("curl -X POST");
  });
});

describe('svg-optimizer & security inspector', () => {
  it('strips comments/metadata/editor attrs, rounds decimals, and flags XSS/external refs', () => {
    const dirty = `<?xml version="1.0"?><!-- comment -->
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" inkscape:version="1.2">
        <metadata>author</metadata>
        <path d="M1.123456 2.987654" onclick="alert(1)" />
        <script>alert(1)</script>
        <image href="https://tracker.example.com/p.png" />
      </svg>`;
    const res = optimizeSvgMarkup(dirty);
    expect(res.optimized).not.toContain('<!-- comment -->');
    expect(res.optimized).not.toContain('inkscape:version');
    expect(res.optimized).not.toContain('<metadata>');
    expect(res.optimized).toContain('1.12');
    expect(res.savedBytes).toBeGreaterThan(0);
    expect(res.findings.map((f) => f.code)).toEqual(
      expect.arrayContaining(['script-tag', 'event-handler', 'external-ref'])
    );
  });
});
