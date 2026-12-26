import { describe, it, expect } from "vitest";
import { PDFDocument, PDFName, PDFDict, PDFRawStream, StandardFonts } from "pdf-lib";
import { unzlibSync } from "fflate";
import {
  buildRebuiltPdf,
  clampRenderScale,
  computeBlackoutPixelRects,
  scrubPdfDocumentMetadata,
} from "@/src/features/pdf-editor/utils/raster-redact";
import type { Annotation } from "@/src/features/pdf-editor/store";

// Valid 1x1 black PNG
const TINY_PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
  )
);

function collectInflatedText(doc: PDFDocument): string {
  const parts: string[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream) {
      const filter = obj.dict.get(PDFName.of("Filter"));
      const raw = obj.contents;
      if (filter && filter.toString() === "/FlateDecode") {
        try {
          parts.push(Buffer.from(unzlibSync(raw)).toString("latin1"));
          continue;
        } catch {
          // Image or non-zlib stream; fall through to raw bytes
        }
      }
      parts.push(Buffer.from(raw).toString("latin1"));
    }
  }
  return parts.join("\n");
}

describe("raster-redact PDF true redaction helpers", () => {
  it("computes clamped integer pixel blackout rectangles", () => {
    const anns: Annotation[] = [
      { id: "1", pageIndex: 0, type: "blackout", x: 10, y: 20, width: 30, height: 15 },
      { id: "2", pageIndex: 1, type: "blackout", x: 0, y: 0, width: 50, height: 50 },
      { id: "3", pageIndex: 0, type: "blackout", x: 90, y: 90, width: 20, height: 20 },
    ];
    expect(computeBlackoutPixelRects(anns, 0, 1000, 500)).toEqual([
      { x: 100, y: 100, width: 300, height: 75 },
      { x: 900, y: 450, width: 100, height: 50 },
    ]);
  });

  it("clamps render scale within maxPixels budget", () => {
    expect(clampRenderScale(600, 800, 2.0, 12_000_000)).toBe(2.0);
    const clamped = clampRenderScale(4000, 4000, 2.0, 12_000_000);
    expect(4000 * clamped * (4000 * clamped)).toBeLessThanOrEqual(12_000_001);
  });

  it("rebuilds redacted page strictly from PNG pixels and removes fonts, streams & metadata", async () => {
    const secretText = "TOP_SECRET_SSN_123456789";
    const srcDoc = await PDFDocument.create();
    srcDoc.setTitle("Confidential Q4");
    srcDoc.setAuthor("Alice Secret");
    srcDoc.setSubject("Payroll");
    srcDoc.setKeywords(["ssn", "confidential"]);
    const font = await srcDoc.embedFont(StandardFonts.Helvetica);
    const p1 = srcDoc.addPage([600, 800]);
    p1.drawText(secretText, { x: 50, y: 700, size: 18, font });
    const srcBytes = await srcDoc.save({ useObjectStreams: false });

    // pdf-lib encodes WinAnsi text operands as uppercase hex strings inside FlateDecode streams
    const secretHex = Buffer.from(secretText, "latin1").toString("hex").toUpperCase();
    const parsedSrc = await PDFDocument.load(srcBytes);
    const srcInflated = collectInflatedText(parsedSrc);
    expect(srcInflated.includes(secretText) || srcInflated.includes(secretHex)).toBe(true);
    expect(parsedSrc.getAuthor()).toBe("Alice Secret");
    const srcRes = parsedSrc.getPage(0).node.lookup(PDFName.of("Resources"), PDFDict);
    expect(srcRes?.get(PDFName.of("Font"))).toBeDefined();

    const rebuilt = await buildRebuiltPdf(
      srcBytes,
      [{ pngBytes: TINY_PNG, widthPt: 600, heightPt: 800 }],
      true
    );

    const parsedOut = await PDFDocument.load(rebuilt);
    expect(parsedOut.getPageCount()).toBe(1);
    const outInflated = collectInflatedText(parsedOut);
    expect(outInflated).not.toContain(secretText);
    expect(outInflated).not.toContain(secretHex);
    expect(parsedOut.getTitle() ?? "").toBe("");
    expect(parsedOut.getAuthor() ?? "").toBe("");
    expect(parsedOut.getSubject() ?? "").toBe("");
    expect(parsedOut.getKeywords() ?? "").toBe("");
    const outRes = parsedOut.getPage(0).node.lookup(PDFName.of("Resources"), PDFDict);
    const outFonts = outRes?.lookupMaybe(PDFName.of("Font"), PDFDict);
    expect(outFonts ? outFonts.entries().length : 0).toBe(0);
    const outXObjects = outRes?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    expect(outXObjects ? outXObjects.entries().length : 0).toBeGreaterThan(0);
  });

  it("scrubPdfDocumentMetadata clears Info fields directly", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([100, 100]);
    doc.setTitle("Leaked Title");
    doc.setAuthor("Leaked Author");
    scrubPdfDocumentMetadata(doc);
    expect(doc.getTitle() ?? "").toBe("");
    expect(doc.getAuthor() ?? "").toBe("");
    expect(doc.getProducer() ?? "").toBe("");
  });
});
