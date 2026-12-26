/**
 * Safe SVG Optimizer & Security Inspector
 * Replaces the dead optimizeSvg no-op stub in karuvi.worker.ts without new deps.
 * Note: Any caller rendering SVG markup in DOM must still pass through sanitizeHtml().
 */

export interface SvgSecurityFinding {
  severity: 'high' | 'medium' | 'info';
  code: string;
  message: string;
}

export interface SvgOptimizeResult {
  optimized: string;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  savedPercent: number;
  findings: SvgSecurityFinding[];
  stats: {
    hasViewBox: boolean;
    pathCount: number;
    shapeCount: number;
  };
}

const enc = new TextEncoder();

export function inspectSvgSecurity(svg: string): SvgSecurityFinding[] {
  const findings: SvgSecurityFinding[] = [];
  if (/<script\b/i.test(svg)) {
    findings.push({ severity: 'high', code: 'script-tag', message: 'Contains <script> element (XSS risk).' });
  }
  if (/<foreignObject\b/i.test(svg)) {
    findings.push({ severity: 'high', code: 'foreign-object', message: 'Contains <foreignObject> (arbitrary HTML embedding).' });
  }
  if (/\son[a-z]+\s*=/i.test(svg)) {
    findings.push({ severity: 'high', code: 'event-handler', message: 'Contains inline event handler attribute (on*).' });
  }
  if (/(?:href|src)\s*=\s*["']\s*javascript:/i.test(svg)) {
    findings.push({ severity: 'high', code: 'js-uri', message: 'Contains javascript: URI.' });
  }
  if (/(?:href|src)\s*=\s*["']\s*data:\s*text\/html/i.test(svg)) {
    findings.push({ severity: 'high', code: 'data-html', message: 'Contains data:text/html URI.' });
  }
  if (/(?:xlink:)?href\s*=\s*["']\s*https?:\/\//i.test(svg)) {
    findings.push({ severity: 'medium', code: 'external-ref', message: 'References external HTTP/HTTPS asset (privacy/tracking risk).' });
  }
  if (/<!ENTITY\b/i.test(svg)) {
    findings.push({ severity: 'high', code: 'xml-entity', message: 'Contains XML <!ENTITY> declaration.' });
  }
  return findings;
}

export function optimizeSvgMarkup(
  rawSvg: string,
  options: {
    stripComments?: boolean;
    stripMetadata?: boolean;
    stripEditorAttrs?: boolean;
    roundPrecision?: number;
  } = {}
): SvgOptimizeResult {
  const originalBytes = enc.encode(rawSvg).byteLength;
  const findings = inspectSvgSecurity(rawSvg);

  let out = rawSvg;
  // Remove XML prolog & DOCTYPE safely
  out = out.replace(/<\?xml[\s\S]*?\?>/gi, '');
  out = out.replace(/<!DOCTYPE[^>]*>/gi, '');

  if (options.stripComments !== false) {
    out = out.replace(/<!--[\s\S]*?-->/g, '');
  }
  if (options.stripMetadata !== false) {
    out = out.replace(/<metadata\b[\s\S]*?<\/metadata>/gi, '');
    out = out.replace(/<title\b[\s\S]*?<\/title>/gi, '');
    out = out.replace(/<desc\b[\s\S]*?<\/desc>/gi, '');
  }
  if (options.stripEditorAttrs !== false) {
    out = out.replace(/\s+(?:xmlns:)?(?:inkscape|sodipodi|sketch|illustrator|figma)(?::[a-z0-9_-]+)?="[^"]*"/gi, '');
    out = out.replace(/<(?:sodipodi|inkscape):[^>]*\/>/gi, '');
    out = out.replace(/<(?:sodipodi|inkscape):[\s\S]*?<\/(?:sodipodi|inkscape):[^>]+>/gi, '');
    out = out.replace(/\s+data-name="[^"]*"/gi, '');
  }

  // Round overly precise floating-point coordinates inside numeric attributes
  const precision = options.roundPrecision ?? 2;
  if (Number.isInteger(precision) && precision >= 0 && precision <= 6) {
    const floatRe = /\b(\d+\.\d{4,})\b/g;
    out = out.replace(floatRe, (m) => {
      const n = Number(m);
      return Number.isFinite(n) ? Number(n.toFixed(precision)).toString() : m;
    });
  }

  // Collapse inter-tag whitespace and redundant spaces
  out = out.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();

  const optimizedBytes = enc.encode(out).byteLength;
  const savedBytes = Math.max(0, originalBytes - optimizedBytes);
  const savedPercent = originalBytes === 0 ? 0 : Math.round((savedBytes / originalBytes) * 1000) / 10;

  return {
    optimized: out,
    originalBytes,
    optimizedBytes,
    savedBytes,
    savedPercent,
    findings,
    stats: {
      hasViewBox: /\bviewBox\s*=/i.test(out),
      pathCount: (out.match(/<path\b/gi) ?? []).length,
      shapeCount: (out.match(/<(?:path|circle|rect|ellipse|polygon|polyline|line)\b/gi) ?? []).length,
    },
  };
}
