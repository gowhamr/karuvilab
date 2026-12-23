import { describe, it, expect, vi, afterEach } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  computePdfPagePlacement,
  detectImageFormatFromBytes,
  getJpegExifOrientation,
  normalizeRotationDegrees,
  rasterizeImageForPdf,
  validateImageFileForPdf,
} from "@/src/lib/pdf-image-utils";

/**
 * Minimal 1x1 transparent PNG bytes.
 */
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

/**
 * Builds a synthetic JPEG byte stream containing an APP1 EXIF IFD0 Orientation tag.
 */
function buildSyntheticExifJpeg(orientation: number, littleEndian: boolean): Uint8Array {
  const buf = new Uint8Array(46);
  // SOI
  buf[0] = 0xff;
  buf[1] = 0xd8;
  // APP1 marker + length (42 bytes including length field)
  buf[2] = 0xff;
  buf[3] = 0xe1;
  buf[4] = 0x00;
  buf[5] = 0x28;
  // "Exif\0\0"
  buf[6] = 0x45;
  buf[7] = 0x78;
  buf[8] = 0x69;
  buf[9] = 0x66;
  buf[10] = 0x00;
  buf[11] = 0x00;

  const tiff = 12;
  if (littleEndian) {
    buf[tiff] = 0x49;
    buf[tiff + 1] = 0x49; // II
    buf[tiff + 2] = 0x2a;
    buf[tiff + 3] = 0x00;
    // IFD0 offset = 8
    buf[tiff + 4] = 0x08;
    // Entry count = 1
    buf[tiff + 8] = 0x01;
    // Tag 0x0112 (Orientation)
    buf[tiff + 10] = 0x12;
    buf[tiff + 11] = 0x01;
    // Type 3 (SHORT)
    buf[tiff + 12] = 0x03;
    // Count 1
    buf[tiff + 14] = 0x01;
    // Value
    buf[tiff + 18] = orientation & 0xff;
  } else {
    buf[tiff] = 0x4d;
    buf[tiff + 1] = 0x4d; // MM
    buf[tiff + 2] = 0x00;
    buf[tiff + 3] = 0x2a;
    // IFD0 offset = 8
    buf[tiff + 7] = 0x08;
    // Entry count = 1
    buf[tiff + 9] = 0x01;
    // Tag 0x0112
    buf[tiff + 10] = 0x01;
    buf[tiff + 11] = 0x12;
    // Type 3 (SHORT)
    buf[tiff + 13] = 0x03;
    // Count 1
    buf[tiff + 17] = 0x01;
    // Value
    buf[tiff + 19] = orientation & 0xff;
  }
  return buf;
}

describe("pdf-image-utils", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects PNG, JPEG, WebP, GIF, BMP from magic bytes", () => {
    expect(detectImageFormatFromBytes(TINY_PNG)).toBe("png");
    expect(detectImageFormatFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(
      detectImageFormatFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
      )
    ).toBe("webp");
    expect(detectImageFormatFromBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBe("gif");
    expect(detectImageFormatFromBytes(new Uint8Array([0x42, 0x4d, 0x00, 0x00]))).toBe("bmp");
    expect(detectImageFormatFromBytes(new Uint8Array([0x00, 0x01]), "image/webp")).toBe("webp");
  });

  it("parses JPEG EXIF orientation in little-endian and big-endian headers", () => {
    expect(getJpegExifOrientation(buildSyntheticExifJpeg(6, true))).toBe(6);
    expect(getJpegExifOrientation(buildSyntheticExifJpeg(8, false))).toBe(8);
    expect(getJpegExifOrientation(buildSyntheticExifJpeg(3, true))).toBe(3);
    // Missing EXIF falls back to 1
    expect(getJpegExifOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBe(1);
    expect(getJpegExifOrientation(TINY_PNG)).toBe(1);
  });

  it("normalizes rotation degrees cleanly", () => {
    expect(normalizeRotationDegrees(0)).toBe(0);
    expect(normalizeRotationDegrees(90)).toBe(90);
    expect(normalizeRotationDegrees(360)).toBe(0);
    expect(normalizeRotationDegrees(-90)).toBe(270);
  });

  it("validates image files by size, mime, and extension", () => {
    expect(
      validateImageFileForPdf({ name: "photo.webp", type: "image/webp", size: 1024 }).valid
    ).toBe(true);
    expect(
      validateImageFileForPdf({ name: "scan.jpg", type: "", size: 2048 }).valid
    ).toBe(true);
    expect(
      validateImageFileForPdf({ name: "empty.png", type: "image/png", size: 0 }).valid
    ).toBe(false);
    expect(
      validateImageFileForPdf({ name: "huge.jpg", type: "image/jpeg", size: 60 * 1024 * 1024 }).valid
    ).toBe(false);
    expect(
      validateImageFileForPdf({ name: "doc.pdf", type: "application/pdf", size: 1024 }).valid
    ).toBe(false);
  });

  it("computes PDF page placement for fit, a4 portrait/landscape/auto, and margins", () => {
    const fitNoMargin = computePdfPagePlacement(800, 600, "fit", "auto", "none");
    expect(fitNoMargin).toEqual({
      pageWidth: 800,
      pageHeight: 600,
      x: 0,
      y: 0,
      width: 800,
      height: 600,
    });

    // Auto orientation chooses landscape for wide images on A4
    const a4AutoWide = computePdfPagePlacement(2000, 1000, "a4", "auto", "small");
    expect(a4AutoWide.pageWidth).toBeCloseTo(841.89, 2);
    expect(a4AutoWide.pageHeight).toBeCloseTo(595.28, 2);
    expect(a4AutoWide.x).toBeCloseTo(18, 2);
    expect(a4AutoWide.width).toBeCloseTo(841.89 - 36, 2);

    // Forced portrait keeps portrait bounds on Letter
    const letterPortrait = computePdfPagePlacement(2000, 1000, "letter", "portrait", "medium");
    expect(letterPortrait.pageWidth).toBe(612);
    expect(letterPortrait.pageHeight).toBe(792);
    expect(letterPortrait.width).toBe(612 - 72);
    expect(letterPortrait.height).toBeCloseTo((612 - 72) / 2, 2);
  });

  it("rasterizes WebP/rotated images via OffscreenCanvas and closes ImageBitmap", async () => {
    const closeSpy = vi.fn();
    const drawImageSpy = vi.fn();
    const translateSpy = vi.fn();
    const rotateSpy = vi.fn();
    const convertToBlobSpy = vi
      .fn()
      .mockResolvedValue(new Blob([TINY_PNG], { type: "image/png" }));

    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 100, height: 50, close: closeSpy })
    );

    class MockOffscreenCanvas {
      width: number;
      height: number;
      constructor(w: number, h: number) {
        this.width = w;
        this.height = h;
      }
      getContext() {
        return {
          fillStyle: "",
          fillRect: vi.fn(),
          translate: translateSpy,
          rotate: rotateSpy,
          drawImage: drawImageSpy,
        };
      }
      convertToBlob = convertToBlobSpy;
    }

    vi.stubGlobal("OffscreenCanvas", MockOffscreenCanvas);

    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    ]);
    const res = await rasterizeImageForPdf(webpBytes.buffer, "image/webp", 90);

    expect(res.mime).toBe("image/png");
    expect(res.buffer.byteLength).toBe(TINY_PNG.byteLength);
    expect(translateSpy).toHaveBeenCalledWith(25, 50); // swapped 50x100 canvas center
    expect(rotateSpy).toHaveBeenCalledWith(Math.PI / 2);
    expect(drawImageSpy).toHaveBeenCalled();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("embeds normalized PNG bytes into a valid multi-page PDF via pdf-lib", async () => {
    const pdf = await PDFDocument.create();
    const img1 = await pdf.embedPng(TINY_PNG);
    const p1 = computePdfPagePlacement(img1.width, img1.height, "a4", "portrait", "small");
    const page1 = pdf.addPage([p1.pageWidth, p1.pageHeight]);
    page1.drawImage(img1, { x: p1.x, y: p1.y, width: p1.width, height: p1.height });

    const img2 = await pdf.embedPng(TINY_PNG);
    const p2 = computePdfPagePlacement(img2.width, img2.height, "letter", "landscape", "none");
    const page2 = pdf.addPage([p2.pageWidth, p2.pageHeight]);
    page2.drawImage(img2, { x: p2.x, y: p2.y, width: p2.width, height: p2.height });

    const out = await pdf.save();
    const header = new TextDecoder().decode(out.slice(0, 5));
    expect(header).toBe("%PDF-");

    const parsed = await PDFDocument.load(out);
    expect(parsed.getPageCount()).toBe(2);
    expect(parsed.getPage(0).getWidth()).toBeCloseTo(595.28, 1);
    expect(parsed.getPage(1).getWidth()).toBe(792);
    expect(parsed.getPage(1).getHeight()).toBe(612);
  });
});
