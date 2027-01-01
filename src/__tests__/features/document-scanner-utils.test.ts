import fs from "fs";
import path from "path";
import { describe, it, expect } from "vitest";
import {
  applyScanFilterToRgba,
  computeHomography,
  computeTargetDimensionsFromQuad,
  DEFAULT_SCAN_CORNERS,
  detectDocumentQuadFromRgba,
  estimateDeskewAngleFromRgba,
  processScanRgbaPipeline,
  splitSpreadRgba,
  warpPerspectiveAndDeskewRgba,
} from "@/src/lib/document-scanner-utils";
import {
  CAMERA_SCOPED_ROUTES,
  getNextSecurityHeaders,
  getPermissionsPolicyForScope,
} from "@/src/security/csp";

function makeSolidRgba(w: number, h: number, r: number, g: number, b: number): Uint8ClampedArray {
  const arr = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    arr[i * 4] = r;
    arr[i * 4 + 1] = g;
    arr[i * 4 + 2] = b;
    arr[i * 4 + 3] = 255;
  }
  return arr;
}

describe("document-scanner-utils", () => {
  it("computes planar homography and warps a centered rectangle cleanly", () => {
    const H = computeHomography(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
      [
        { x: 10, y: 20 },
        { x: 90, y: 20 },
        { x: 90, y: 80 },
        { x: 10, y: 80 },
      ]
    );
    expect(H).toHaveLength(9);

    const w = 100;
    const h = 100;
    const src = makeSolidRgba(w, h, 20, 30, 40);
    // Paint a bright white inner rectangle [25..75, 25..75]
    for (let y = 25; y < 75; y++) {
      for (let x = 25; x < 75; x++) {
        const idx = (y * w + x) * 4;
        src[idx] = 250;
        src[idx + 1] = 250;
        src[idx + 2] = 250;
      }
    }

    const out = warpPerspectiveAndDeskewRgba(
      src,
      w,
      h,
      [
        { x: 0.28, y: 0.28 },
        { x: 0.72, y: 0.28 },
        { x: 0.72, y: 0.72 },
        { x: 0.28, y: 0.72 },
      ],
      0,
      40,
      40
    );

    // Center pixel of warped output should come from the white paper interior
    const centerIdx = (20 * 40 + 20) * 4;
    expect(out[centerIdx]).toBeGreaterThan(240);
  });

  it("computes bounded target dimensions from quad corners", () => {
    const dims = computeTargetDimensionsFromQuad(
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      4000,
      3000,
      2000
    );
    expect(dims).toEqual({ width: 2000, height: 1500 });
  });

  it("detects a high-contrast paper quad and falls back safely on flat frames", () => {
    const flat = makeSolidRgba(64, 64, 128, 128, 128);
    expect(detectDocumentQuadFromRgba(flat, 64, 64)).toEqual(DEFAULT_SCAN_CORNERS);

    const w = 100;
    const h = 100;
    const doc = makeSolidRgba(w, h, 20, 20, 20);
    for (let y = 15; y < 85; y++) {
      for (let x = 15; x < 85; x++) {
        const idx = (y * w + x) * 4;
        doc[idx] = 240;
        doc[idx + 1] = 240;
        doc[idx + 2] = 240;
      }
    }
    const quad = detectDocumentQuadFromRgba(doc, w, h);
    expect(quad[0].x).toBeLessThan(0.25);
    expect(quad[0].y).toBeLessThan(0.25);
    expect(quad[2].x).toBeGreaterThan(0.75);
    expect(quad[2].y).toBeGreaterThan(0.75);
  });

  it("estimates skew angle for tilted horizontal lines", () => {
    const w = 120;
    const h = 120;
    const img = makeSolidRgba(w, h, 255, 255, 255);
    const angleDeg = 5;
    const slope = Math.tan((angleDeg * Math.PI) / 180);

    // Draw dark horizontal text-like bars tilted by +5 degrees
    for (const baseRow of [25, 45, 65, 85]) {
      for (let x = 15; x < 105; x++) {
        const y = Math.round(baseRow + (x - 60) * slope);
        if (y >= 0 && y < h) {
          for (let dy = 0; dy <= 1; dy++) {
            const yy = Math.min(h - 1, y + dy);
            const idx = (yy * w + x) * 4;
            img[idx] = 10;
            img[idx + 1] = 10;
            img[idx + 2] = 10;
          }
        }
      }
    }

    const estimated = estimateDeskewAngleFromRgba(img, w, h);
    expect(Math.abs(estimated)).toBeGreaterThanOrEqual(3);
    expect(Math.abs(estimated)).toBeLessThanOrEqual(7);
  });

  it("applies grayscale, adaptive B&W threshold, and magic color enhancement", () => {
    const w = 60;
    const h = 60;
    // Shaded paper background (170,170,170) with dark ink stripe at row 30 (30,30,30)
    const img = makeSolidRgba(w, h, 170, 170, 170);
    for (let x = 10; x < 50; x++) {
      const idx = (30 * w + x) * 4;
      img[idx] = 30;
      img[idx + 1] = 30;
      img[idx + 2] = 30;
    }

    const gray = applyScanFilterToRgba(img, w, h, "grayscale");
    expect(gray[0]).toBe(gray[1]);
    expect(gray[0]).toBe(gray[2]);

    const bw = applyScanFilterToRgba(img, w, h, "bw");
    // Background becomes pure white (255), ink becomes pure black (0)
    expect(bw[(5 * w + 5) * 4]).toBe(255);
    expect(bw[(30 * w + 30) * 4]).toBe(0);

    const magic = applyScanFilterToRgba(img, w, h, "magic");
    // Shaded background is brightened significantly toward paper white
    expect(magic[(5 * w + 5) * 4]!).toBeGreaterThan(210);
  });

  it("splits a 2-page book spread in LTR and RTL order", () => {
    const w = 100;
    const h = 40;
    const spread = makeSolidRgba(w, h, 0, 0, 0);
    // Left half red, right half blue
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (x < 45) {
          spread[idx] = 220;
        } else {
          spread[idx + 2] = 220;
        }
      }
    }

    const [p1Ltr, p2Ltr] = splitSpreadRgba(spread, w, h, 0.45, "ltr");
    expect(p1Ltr.width).toBe(45);
    expect(p2Ltr.width).toBe(55);
    expect(p1Ltr.data[0]).toBe(220); // Red page first
    expect(p2Ltr.data[2]).toBe(220); // Blue page second

    const [p1Rtl, p2Rtl] = splitSpreadRgba(spread, w, h, 0.45, "rtl");
    expect(p1Rtl.width).toBe(55);
    expect(p2Rtl.width).toBe(45);
    expect(p1Rtl.data[2]).toBe(220); // Blue page first in RTL
    expect(p2Rtl.data[0]).toBe(220); // Red page second in RTL
  });

  it("runs full scan pipeline in both document (1 page) and book (2 pages) modes", () => {
    const src = makeSolidRgba(80, 60, 230, 230, 230);
    const docOut = processScanRgbaPipeline(src, 80, 60, {
      mode: "document",
      filter: "original",
    });
    expect(docOut.pages).toHaveLength(1);

    const bookOut = processScanRgbaPipeline(src, 80, 60, {
      mode: "book",
      filter: "grayscale",
      bookSplitRatio: 0.5,
      readingOrder: "ltr",
    });
    expect(bookOut.pages).toHaveLength(2);
  });
});

describe("Scoped Camera Permissions-Policy Security Audit", () => {
  it("keeps default security headers locked down with camera=() and microphone=()", () => {
    const headers = getNextSecurityHeaders();
    const policy = headers.find((h) => h.key === "Permissions-Policy")?.value;
    expect(policy).toBe("camera=(), microphone=(), geolocation=()");
    expect(getPermissionsPolicyForScope({ camera: true })).toBe(
      "camera=(self), microphone=(), geolocation=()"
    );
    expect(Object.keys(CAMERA_SCOPED_ROUTES)).toEqual([
      "/pdf-tools/document-scanner",
      "/utilities/barcode-scanner",
      "/utilities/mic-camera-tester",
      "/security-tools/air-gap-transfer",
    ]);
  });

  it("scopes camera=(self) only to camera routes in next.config.mjs and vercel.json", () => {
    const root = path.resolve(__dirname, "../../..");
    const nextCfg = fs.readFileSync(path.join(root, "next.config.mjs"), "utf8");
    const vercelCfg = JSON.parse(
      fs.readFileSync(path.join(root, "vercel.json"), "utf8")
    );

    // Global baseline remains camera=()
    expect(nextCfg).toContain('value: "camera=(), geolocation=(), browsing-topics=()"');
    expect(vercelCfg.headers[0].source).toBe("/(.*)");
    expect(
      vercelCfg.headers[0].headers.find((h: any) => h.key === "Permissions-Policy").value
    ).toBe("camera=(), geolocation=(), browsing-topics=()");

    // Scoped routes exist and image-to-pdf is NOT granted camera=(self)
    expect(nextCfg).toContain('source: "/pdf-tools/document-scanner/:path*"');
    expect(nextCfg).toContain('source: "/utilities/barcode-scanner/:path*"');
    expect(nextCfg).toContain('source: "/utilities/mic-camera-tester/:path*"');
    expect(nextCfg).not.toContain('source: "/pdf-tools/image-to-pdf');

    const vercelSources = vercelCfg.headers.map((r: any) => r.source);
    expect(vercelSources).toContain("/pdf-tools/document-scanner(.*)");
    expect(vercelSources).toContain("/utilities/barcode-scanner(.*)");
    expect(vercelSources).toContain("/utilities/mic-camera-tester(.*)");
    expect(vercelSources).not.toContain("/pdf-tools/image-to-pdf(.*)");
  });
});
