import { describe, it, expect } from 'vitest';
import {
  computeEan13CheckDigit,
  computeUpcaCheckDigit,
  encodeCode128B,
  encodeEan13,
  encodeUpca,
  renderBarcodeSvg,
} from '@/src/lib/barcode-1d';
import {
  compareSemver,
  formatChmodSymbolic,
  inspectUnicodeText,
  parseChmodOctal,
  parseChmodSymbolic,
  parseSemver,
  passesLuhnCheck,
  redactPiiText,
  satisfiesSemverRange,
} from '@/src/lib/dev-utilities';

describe('barcode-1d engine', () => {
  it('computes EAN-13 check digits, encodes 12/13-digit inputs, and rejects bad check digits', () => {
    expect(computeEan13CheckDigit('400638133393')).toBe(1);
    expect(computeEan13CheckDigit('590123412345')).toBe(7);

    const from12 = encodeEan13('400638133393');
    const from13 = encodeEan13('4006381333931');
    expect(from12).toEqual(from13);
    expect(from12.symbology).toBe('ean13');
    expect(from12.value).toBe('4006381333931');
    expect(from12.checkDigit).toBe(1);
    expect(from12.modules).toBe(95);
    expect(from12.pattern.startsWith('101')).toBe(true);
    expect(from12.pattern.slice(45, 50)).toBe('01010');
    expect(from12.pattern.endsWith('101')).toBe(true);
    expect(/^[01]{95}$/.test(from12.pattern)).toBe(true);

    expect(() => encodeEan13('4006381333939')).toThrow(/check digit/i);
    expect(() => encodeEan13('12345')).toThrow();
  });

  it('computes UPC-A check digits, matches EAN-13 leading-zero encoding, and rejects bad check digits', () => {
    expect(computeUpcaCheckDigit('03600029145')).toBe(2);

    const from11 = encodeUpca('03600029145');
    const from12 = encodeUpca('036000291452');
    expect(from11).toEqual(from12);
    expect(from11.modules).toBe(95);
    expect(from11.value).toBe('036000291452');
    expect(from11.pattern).toBe(encodeEan13('0036000291452').pattern);

    expect(() => encodeUpca('036000291459')).toThrow(/check digit/i);
    expect(() => computeUpcaCheckDigit('0360002914')).toThrow();
  });

  it('encodes Code 128B with Start B (104), modulo-103 checksum, Stop (106), and expected length', () => {
    // "Code 128": Start B(104) + [35,79,68,69,0,17,18,24]
    // weightedSum = 104 + 1*35 + 2*79 + 3*68 + 4*69 + 5*0 + 6*17 + 7*18 + 8*24 = 1197
    // 1197 % 103 = 64
    const encoded = encodeCode128B('Code 128');
    expect(encoded.symbology).toBe('code128b');
    expect(encoded.checkDigit).toBe(64);
    expect(encoded.modules).toBe(11 * 'Code 128'.length + 35);
    expect(encoded.pattern.startsWith('11010010000')).toBe(true); // Start B (104)
    expect(encoded.pattern.endsWith('1100011101011')).toBe(true); // Stop (106)
    expect(/^[01]+$/.test(encoded.pattern)).toBe(true);

    expect(() => encodeCode128B('')).toThrow(/empty/i);
    expect(() => encodeCode128B('line\nbreak')).toThrow(/printable ASCII/i);
    expect(() => encodeCode128B('café')).toThrow(/printable ASCII/i);

    // Every printable ASCII character (32..126) must produce a unique 11-module data symbol
    // with even dark-bar count and odd light-space count (ISO/IEC 15417 parity invariant).
    const seenSymbols = new Set<string>();
    for (let code = 32; code <= 126; code++) {
      const sym = encodeCode128B(String.fromCharCode(code));
      expect(sym.modules).toBe(46);
      const dataBits = sym.pattern.slice(11, 22);
      expect(seenSymbols.has(dataBits)).toBe(false);
      seenSymbols.add(dataBits);
      const ones = dataBits.split('').filter((b) => b === '1').length;
      expect(ones % 2).toBe(0);
    }
    expect(seenSymbols.size).toBe(95);
  });

  it('renders crisp SVG with quiet zones and strictly XML-escapes unsafe labels', () => {
    const encoded = encodeCode128B('KV-123');
    const malicious = '<script>alert("xss" & \'1\')</script>';
    const svg = renderBarcodeSvg(encoded.pattern, malicious, {
      moduleWidth: 2,
      barHeight: 50,
      quietZone: 10,
    });

    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain(`width="${(encoded.modules + 20) * 2}"`);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain(
      '&lt;script&gt;alert(&quot;xss&quot; &amp; &apos;1&apos;)&lt;/script&gt;'
    );
    expect(svg).toContain('<rect ');

    const boolPattern = encoded.pattern.split('').map((b) => b === '1');
    const svgFromBool = renderBarcodeSvg(boolPattern, 'OK', { showLabel: false });
    expect(svgFromBool).not.toContain('<text ');
  });
});

describe('dev-utilities: SemVer 2.0.0', () => {
  it('parses versions and enforces SemVer 2.0.0 §11 pre-release precedence', () => {
    const parsed = parseSemver('v1.2.3-alpha.1+build.456');
    expect(parsed.major).toBe(1);
    expect(parsed.minor).toBe(2);
    expect(parsed.patch).toBe(3);
    expect(parsed.prerelease).toEqual(['alpha', 1]);
    expect(parsed.build).toEqual(['build', '456']);

    const ordered = [
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
    ];
    for (let i = 0; i < ordered.length - 1; i++) {
      const a = ordered[i]!;
      const b = ordered[i + 1]!;
      expect(compareSemver(a, b)).toBe(-1);
      expect(compareSemver(b, a)).toBe(1);
    }
    expect(compareSemver('1.0.0+exp.sha.5114f85', '1.0.0+21AF26D3')).toBe(0);
    expect(() => parseSemver('01.2.3')).toThrow();
    expect(() => parseSemver('1.2')).toThrow();
  });

  it('evaluates *, exact, ^, ~, comparators, space-AND, and ||-OR ranges', () => {
    expect(satisfiesSemverRange('1.2.3', '*')).toBe(true);
    expect(satisfiesSemverRange('1.2.3', '1.2.3')).toBe(true);
    expect(satisfiesSemverRange('1.2.4', '1.2.3')).toBe(false);

    expect(satisfiesSemverRange('1.9.9', '^1.2.3')).toBe(true);
    expect(satisfiesSemverRange('2.0.0', '^1.2.3')).toBe(false);
    expect(satisfiesSemverRange('2.0.0-alpha.1', '^1.2.3')).toBe(false);
    expect(satisfiesSemverRange('0.2.9', '^0.2.3')).toBe(true);
    expect(satisfiesSemverRange('0.3.0', '^0.2.3')).toBe(false);
    expect(satisfiesSemverRange('0.0.3', '^0.0.3')).toBe(true);
    expect(satisfiesSemverRange('0.0.4', '^0.0.3')).toBe(false);

    expect(satisfiesSemverRange('1.2.9', '~1.2.3')).toBe(true);
    expect(satisfiesSemverRange('1.3.0', '~1.2.3')).toBe(false);
    expect(satisfiesSemverRange('1.3.0-alpha.1', '~1.2.3')).toBe(false);

    expect(satisfiesSemverRange('1.5.0', '>=1.2.0 <2.0.0')).toBe(true);
    expect(satisfiesSemverRange('2.0.0', '>=1.2.0 <2.0.0')).toBe(false);
    expect(satisfiesSemverRange('3.1.0', '>=1.0.0 <2.0.0 || >=3.0.0')).toBe(true);
    expect(satisfiesSemverRange('2.5.0', '>=1.0.0 <2.0.0 || >=3.0.0')).toBe(false);
  });
});

describe('dev-utilities: Unix chmod', () => {
  it('converts 3/4-digit octal and symbolic modes including setuid/setgid/sticky', () => {
    const info755 = parseChmodOctal('0755');
    expect(info755.mode).toBe(0o755);
    expect(info755.octal).toBe('0755');
    expect(info755.octalShort).toBe('755');
    expect(info755.symbolic).toBe('rwxr-xr-x');
    expect(info755.special).toEqual({ setuid: false, setgid: false, sticky: false });

    const info4755 = parseChmodOctal('4755');
    expect(info4755.symbolic).toBe('rwsr-xr-x');
    expect(info4755.special.setuid).toBe(true);
    expect(formatChmodSymbolic(0o4644)).toBe('rwSr--r--');
    expect(formatChmodSymbolic(0o2755)).toBe('rwxr-sr-x');
    expect(formatChmodSymbolic(0o1777)).toBe('rwxrwxrwt');
    expect(formatChmodSymbolic(0o1666)).toBe('rw-rw-rwT');

    expect(parseChmodSymbolic('rwxr-xr-x').octal).toBe('0755');
    expect(parseChmodSymbolic('-rwsr-xr-x').octal).toBe('4755');
    expect(parseChmodSymbolic('drwxrwxrwt').octal).toBe('1777');

    expect(() => parseChmodOctal('0899')).toThrow();
    expect(() => parseChmodSymbolic('rwxabcxyz')).toThrow();
  });
});

describe('dev-utilities: PII text redactor', () => {
  it('redacts emails, IPv4, Luhn-valid cards, API secrets, and best-effort phones while preserving non-Luhn digits', () => {
    expect(passesLuhnCheck('4111111111111111')).toBe(true);
    expect(passesLuhnCheck('4111111111111112')).toBe(false);

    const ghp = 'ghp_1234567890abcdef1234567890';
    const stripe = 'sk_live_abcdefgh1234567890';
    const aws = 'AKIAIOSFODNN7EXAMPLE';
    const slack = 'xoxb-1234567890-abcdef';

    const sample = [
      'Contact alice@example.com from 192.168.10.25.',
      'Valid card: 4111-1111-1111-1111',
      'Non-Luhn ref: 4111-1111-1111-1112',
      'Non-Luhn spaced: 4111 1111 1111 1112',
      'Invalid IP: 999.999.999.999 and 1.2.3.4.5',
      `Tokens: ${ghp} ${stripe} ${aws} ${slack}`,
      'Call +1 (555) 123-4567 or leave date 2026-12-25',
    ].join('\n');

    const res = redactPiiText(sample);
    expect(res.phoneBestEffort).toBe(true);
    expect(res.counts).toEqual({
      email: 1,
      ipv4: 1,
      card: 1,
      secret: 4,
      phone: 1,
    });
    expect(res.totalRedactions).toBe(8);
    expect(res.redactedText).not.toContain('alice@example.com');
    expect(res.redactedText).not.toContain('192.168.10.25');
    expect(res.redactedText).not.toContain('4111-1111-1111-1111');
    expect(res.redactedText).toContain('4111-1111-1111-1112');
    expect(res.redactedText).toContain('4111 1111 1111 1112');
    expect(res.redactedText).toContain('999.999.999.999');
    expect(res.redactedText).toContain('1.2.3.4.5');
    expect(res.redactedText).not.toContain(ghp);
    expect(res.redactedText).not.toContain(stripe);
    expect(res.redactedText).not.toContain(aws);
    expect(res.redactedText).not.toContain(slack);
    expect(res.redactedText).toContain('2026-12-25');
  });
});

describe('dev-utilities: Unicode / Invisible / Bidi inspector', () => {
  it('flags Bidi Trojan-Source controls (U+202E), zero-width chars, NBSP, controls, and UTF-8 vs UTF-16 lengths', () => {
    const input = 'a\u202Eb\u200B\uFEFF\u00A0\u0007😀';
    const res = inspectUnicodeText(input);

    expect(res.hasBidiTrojanSource).toBe(true);
    expect(res.hasZeroWidth).toBe(true);
    expect(res.hasNbsp).toBe(true);
    expect(res.hasControlChars).toBe(true);

    // UTF-16: 'a'(1) + RLO(1) + 'b'(1) + ZWSP(1) + BOM(1) + NBSP(1) + BEL(1) + 😀(2) = 9
    expect(res.utf16Length).toBe(9);
    // Code points: 8
    expect(res.codePointCount).toBe(8);
    // UTF-8: 1 + 3 + 1 + 3 + 3 + 2 + 1 + 4 = 18
    expect(res.utf8Bytes).toBe(18);

    expect(res.counts['bidi-control']).toBe(1);
    expect(res.counts['zero-width']).toBe(2);
    expect(res.counts.nbsp).toBe(1);
    expect(res.counts.control).toBe(1);
    expect(res.flagged.map((entry) => entry.hex)).toEqual([
      'U+202E',
      'U+200B',
      'U+FEFF',
      'U+00A0',
      'U+0007',
    ]);
  });

  it('detects Bidi isolate controls (U+2066..U+2069) without flagging normal ASCII/newlines', () => {
    const res = inspectUnicodeText('ok\n\u2066text\u2069');
    expect(res.hasBidiTrojanSource).toBe(true);
    expect(res.counts['bidi-control']).toBe(2);
    expect(res.hasControlChars).toBe(false);
    expect(res.hasZeroWidth).toBe(false);
    expect(res.hasNbsp).toBe(false);
  });
});
