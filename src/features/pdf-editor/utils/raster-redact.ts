import { PDFDocument, PDFName, degrees } from "pdf-lib";
import type { Annotation } from "../store";

export interface RedactPageDescriptor {
  originalIndex: number;
  rotation: number;
}

export interface RedactProgress {
  percent: number;
  message: string;
}

export interface RasterRedactOptions {
  /** Render every active page to pixels, not only pages containing blackout boxes. */
  rasterizeAllPages?: boolean;
  /** Strip Info dictionary, XMP Metadata stream, bookmarks, and embedded attachments. */
  stripDocumentMetadata?: boolean;
  /** Target render scale (automatically clamped to stay within maxPixels). */
  scale?: number;
  /** Maximum canvas pixel budget per page (PERF-05 mobile safety). */
  maxPixels?: number;
  signal?: AbortSignal;
  onProgress?: (p: RedactProgress) => void;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_REDACT_SCALE = 2.0;
export const DEFAULT_REDACT_MAX_PIXELS = 12_000_000;

/** Converts percentage-based blackout annotations into integer canvas pixel rectangles. */
export function computeBlackoutPixelRects(
  annotations: Annotation[],
  pageIndex: number,
  canvasWidth: number,
  canvasHeight: number
): PixelRect[] {
  const rects: PixelRect[] = [];
  for (const ann of annotations) {
    if (ann.pageIndex !== pageIndex || ann.type !== "blackout") continue;
    const x = Math.max(0, Math.floor((ann.x / 100) * canvasWidth));
    const y = Math.max(0, Math.floor((ann.y / 100) * canvasHeight));
    const right = Math.min(canvasWidth, Math.ceil(((ann.x + ann.width) / 100) * canvasWidth));
    const bottom = Math.min(canvasHeight, Math.ceil(((ann.y + ann.height) / 100) * canvasHeight));
    const width = right - x;
    const height = bottom - y;
    if (width > 0 && height > 0) {
      rects.push({ x, y, width, height });
    }
  }
  return rects;
}

/** Clamps render scale so width*height stays inside maxPixels. */
export function clampRenderScale(
  baseWidth: number,
  baseHeight: number,
  desiredScale: number,
  maxPixels: number
): number {
  const safeBaseW = Math.max(1, baseWidth);
  const safeBaseH = Math.max(1, baseHeight);
  const safeMax = Math.max(100_000, maxPixels);
  const desiredPixels = safeBaseW * desiredScale * (safeBaseH * desiredScale);
  if (desiredPixels <= safeMax) return desiredScale;
  return Math.max(0.5, Math.sqrt(safeMax / (safeBaseW * safeBaseH)));
}

/** Removes Info dictionary fields, XMP metadata, outlines, and embedded file trees. */
export function scrubPdfDocumentMetadata(doc: PDFDocument): void {
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setProducer("");
  doc.setCreator("");

  try {
    doc.catalog.delete(PDFName.of("Metadata"));
    doc.catalog.delete(PDFName.of("Outlines"));
    doc.catalog.delete(PDFName.of("Names"));
    doc.catalog.delete(PDFName.of("OpenAction"));
    doc.catalog.delete(PDFName.of("AcroForm"));
  } catch {
    // Non-fatal: catalog dictionary entries may already be absent.
  }
}

export interface RebuiltPageInput {
  /** Present when the page was rasterized to PNG pixels (no original content stream survives). */
  pngBytes?: Uint8Array;
  /** Target PDF page dimensions in points. */
  widthPt: number;
  heightPt: number;
  /** Present when copying an untouched non-redacted page from sourceBytes. */
  copyFromOriginalIndex?: number;
  rotation?: number;
}

/**
 * Pure pdf-lib builder testable in Node/Vitest without a browser canvas.
 * Constructs a fresh PDFDocument from rasterized PNG pages (and optionally copied
 * non-redacted pages), stripping Info/XMP/Outlines/AcroForm/Names by default.
 */
export async function buildRebuiltPdf(
  sourceBytes: ArrayBuffer | Uint8Array | null,
  pages: RebuiltPageInput[],
  stripDocumentMetadata = true
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const hasCopies = pages.some((p) => p.copyFromOriginalIndex !== undefined);
  const srcDoc = hasCopies && sourceBytes ? await PDFDocument.load(sourceBytes, { ignoreEncryption: false }) : null;

  for (const pageSpec of pages) {
    if (pageSpec.pngBytes) {
      const embedded = await outDoc.embedPng(pageSpec.pngBytes);
      const page = outDoc.addPage([pageSpec.widthPt, pageSpec.heightPt]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: pageSpec.widthPt,
        height: pageSpec.heightPt,
      });
    } else if (srcDoc && pageSpec.copyFromOriginalIndex !== undefined) {
      const [copied] = await outDoc.copyPages(srcDoc, [pageSpec.copyFromOriginalIndex]);
      if (copied) {
        if (pageSpec.rotation) {
          const existing = copied.getRotation().angle;
          copied.setRotation(degrees((existing + pageSpec.rotation) % 360));
        }
        outDoc.addPage(copied);
      }
    }
  }

  if (stripDocumentMetadata) {
    scrubPdfDocumentMetadata(outDoc);
  }

  return outDoc.save({ useObjectStreams: true });
}

interface PdfJsPageLike {
  getViewport: (opts: { scale: number; rotation?: number }) => { width: number; height: number };
  render: (params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
    canvas?: HTMLCanvasElement;
  }) => { promise: Promise<void> };
  rotate?: number;
}

interface PdfJsDocLike {
  getPage: (pageNum1Based: number) => Promise<PdfJsPageLike>;
}

/**
 * Draws non-blackout visual annotations onto the canvas before burning solid blackout boxes
 * so user edits (text, highlights, draw, shapes, arrows, images, signatures) remain visible
 * on rasterized pages while redacted regions are strictly opaque #000000 pixels.
 */
async function drawAnnotationsOnCanvas(
  ctx: CanvasRenderingContext2D,
  annotations: Annotation[],
  pageIndex: number,
  w: number,
  h: number
): Promise<void> {
  const pageAnns = annotations.filter((a) => a.pageIndex === pageIndex && a.type !== "blackout");
  for (const ann of pageAnns) {
    ctx.save();
    if (ann.type === "highlight") {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ann.color || "#ffff00";
      for (const r of ann.rects) {
        ctx.fillRect((r.x / 100) * w, (r.y / 100) * h, (r.width / 100) * w, (r.height / 100) * h);
      }
    } else if (ann.type === "draw" && ann.points.length > 1) {
      ctx.strokeStyle = ann.color || "#000000";
      ctx.lineWidth = Math.max(1, (ann.strokeWidth / 100) * w);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo((ann.points[0]!.x / 100) * w, (ann.points[0]!.y / 100) * h);
      for (let i = 1; i < ann.points.length; i++) {
        ctx.lineTo((ann.points[i]!.x / 100) * w, (ann.points[i]!.y / 100) * h);
      }
      ctx.stroke();
    } else if (ann.type === "shape") {
      const rx = (ann.x / 100) * w;
      const ry = (ann.y / 100) * h;
      const rw = (ann.width / 100) * w;
      const rh = (ann.height / 100) * h;
      ctx.strokeStyle = ann.color || "#000000";
      ctx.lineWidth = Math.max(1, (ann.strokeWidth / 100) * w);
      if (ann.fill && ann.fill !== "transparent") {
        ctx.fillStyle = ann.fill;
      }
      if (ann.shapeType === "circle") {
        ctx.beginPath();
        ctx.ellipse(rx + rw / 2, ry + rh / 2, Math.abs(rw / 2), Math.abs(rh / 2), 0, 0, Math.PI * 2);
        if (ann.fill && ann.fill !== "transparent") ctx.fill();
        ctx.stroke();
      } else {
        if (ann.fill && ann.fill !== "transparent") ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }
    } else if (ann.type === "arrow") {
      const sx = (ann.x / 100) * w;
      const sy = (ann.y / 100) * h;
      const ex = (ann.endX / 100) * w;
      const ey = (ann.endY / 100) * h;
      const lw = Math.max(1.5, (ann.strokeWidth / 100) * w);
      ctx.strokeStyle = ann.color || "#000000";
      ctx.fillStyle = ann.color || "#000000";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = Math.max(8, lw * 4);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (ann.type === "text" && ann.content) {
      const pxSize = Math.max(10, (ann.fontSize / 100) * h);
      ctx.font = `${pxSize}px sans-serif`;
      ctx.fillStyle = ann.color || "#000000";
      ctx.textBaseline = "top";
      const lines = ann.content.split(/\r?\n/);
      const tx = (ann.x / 100) * w;
      let ty = (ann.y / 100) * h;
      for (const line of lines) {
        ctx.fillText(line, tx, ty);
        ty += pxSize * 1.25;
      }
    } else if (ann.type === "image" && ann.dataUrl) {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Failed to render embedded image during rasterization."));
        el.src = ann.dataUrl;
      });
      ctx.drawImage(
        img,
        (ann.x / 100) * w,
        (ann.y / 100) * h,
        (ann.width / 100) * w,
        (ann.height / 100) * h
      );
    }
    ctx.restore();
  }
}

/**
 * Browser-side true rasterize-and-rebuild PDF redaction pipeline.
 * Any rasterized page is converted exclusively to opaque PNG pixels (plus solid #000000
 * blackout rectangles), discarding the original content stream, fonts, XObjects, links,
 * and hidden text on that page.
 */
export async function exportRasterRedactedPdf(
  pdfDoc: PdfJsDocLike,
  sourceBytes: ArrayBuffer,
  activePages: RedactPageDescriptor[],
  annotations: Annotation[],
  options: RasterRedactOptions = {}
): Promise<Uint8Array> {
  const {
    rasterizeAllPages = false,
    stripDocumentMetadata = true,
    scale = DEFAULT_REDACT_SCALE,
    maxPixels = DEFAULT_REDACT_MAX_PIXELS,
    signal,
    onProgress,
  } = options;

  const redactedIndices = new Set(
    annotations.filter((a) => a.type === "blackout").map((a) => a.pageIndex)
  );
  const rebuiltPages: RebuiltPageInput[] = [];
  const total = Math.max(1, activePages.length);

  for (let i = 0; i < activePages.length; i++) {
    if (signal?.aborted) {
      const abortErr = new Error("Task cancelled");
      abortErr.name = "AbortError";
      throw abortErr;
    }

    const descriptor = activePages[i]!;
    const shouldRasterize = rasterizeAllPages || redactedIndices.has(descriptor.originalIndex);

    onProgress?.({
      percent: Math.round((i / total) * 85),
      message: shouldRasterize
        ? `Rasterizing redacted page ${i + 1} of ${activePages.length}...`
        : `Copying page ${i + 1} of ${activePages.length}...`,
    });

    if (!shouldRasterize) {
      rebuiltPages.push({
        widthPt: 0,
        heightPt: 0,
        copyFromOriginalIndex: descriptor.originalIndex,
        rotation: descriptor.rotation,
      });
      continue;
    }

    const page = await pdfDoc.getPage(descriptor.originalIndex + 1);
    const baseRotation = ((page.rotate ?? 0) + descriptor.rotation) % 360;
    const baseViewport = page.getViewport({ scale: 1.0, rotation: baseRotation });
    const clampedScale = clampRenderScale(baseViewport.width, baseViewport.height, scale, maxPixels);
    const renderViewport = page.getViewport({ scale: clampedScale, rotation: baseRotation });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));

    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Unable to initialize 2D canvas context for PDF redaction.");
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: renderViewport, canvas }).promise;
      if (signal?.aborted) {
        const abortErr = new Error("Task cancelled");
        abortErr.name = "AbortError";
        throw abortErr;
      }

      await drawAnnotationsOnCanvas(ctx, annotations, descriptor.originalIndex, canvas.width, canvas.height);

      // Burn opaque #000000 blackout rectangles strictly last (cannot be covered or made translucent).
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000000";
      const blackouts = computeBlackoutPixelRects(
        annotations,
        descriptor.originalIndex,
        canvas.width,
        canvas.height
      );
      for (const rect of blackouts) {
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
      }

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) {
        throw new Error("Failed to encode rasterized PDF page as PNG.");
      }
      const pngBytes = new Uint8Array(await blob.arrayBuffer());
      rebuiltPages.push({
        pngBytes,
        widthPt: baseViewport.width,
        heightPt: baseViewport.height,
      });
    } finally {
      // Immediately free backing bitmap memory (E-010 / PERF-05).
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  onProgress?.({ percent: 92, message: "Rebuilding clean PDF & stripping metadata..." });
  const outBytes = await buildRebuiltPdf(sourceBytes, rebuiltPages, stripDocumentMetadata);
  onProgress?.({ percent: 100, message: "Redacted PDF ready" });
  return outBytes;
}
