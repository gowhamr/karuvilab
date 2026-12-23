/**
 * Shared pure utilities for Image-to-PDF conversion and Document Scanning.
 * Handles magic-byte format detection, JPEG EXIF orientation parsing,
 * PDF page geometry/placement calculations, and image validation.
 */

export type PdfPageSize = "fit" | "a4" | "letter";
export type PdfPageOrientation = "auto" | "portrait" | "landscape";
export type PdfPageMargin = "none" | "small" | "medium";

export interface ImageToPdfOptions {
  orientation?: PdfPageOrientation;
  margin?: PdfPageMargin;
  quality?: number;
}

export interface PdfImageInput {
  buffer: ArrayBuffer;
  mime: string;
  rotation?: number; // 0, 90, 180, 270
}

export type DetectedImageFormat = "png" | "jpeg" | "webp" | "gif" | "bmp" | "unknown";

export const MAX_IMAGE_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB per image

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "avif",
]);

export const PAGE_DIMENSIONS_PT: Record<"a4" | "letter", [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export const MARGIN_POINTS: Record<PdfPageMargin, number> = {
  none: 0,
  small: 18, // 0.25 in
  medium: 36, // 0.5 in
};

/**
 * Normalizes user rotation to 0, 90, 180, or 270 degrees.
 */
export function normalizeRotationDegrees(deg?: number): 0 | 90 | 180 | 270 {
  if (!deg || !Number.isFinite(deg)) return 0;
  const mod = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

/**
 * Validates whether a file is an acceptable image for PDF conversion.
 */
export function validateImageFileForPdf(
  file: Pick<File, "name" | "type" | "size">,
  maxBytes: number = MAX_IMAGE_FILE_SIZE_BYTES
): { valid: boolean; error?: string } {
  if (file.size <= 0) {
    return { valid: false, error: `${file.name} is empty (0 bytes).` };
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return { valid: false, error: `${file.name} exceeds the ${maxMb}MB file size limit.` };
  }

  const mime = (file.type || "").toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  const mimeOk = mime ? ALLOWED_IMAGE_MIME_TYPES.has(mime) : false;
  const extOk = ext ? ALLOWED_IMAGE_EXTENSIONS.has(ext) : false;

  if (!mimeOk && !extOk) {
    return {
      valid: false,
      error: `Unsupported file "${file.name}". Please select JPG, PNG, WebP, GIF, BMP, or AVIF images.`,
    };
  }

  return { valid: true };
}

/**
 * Inspects image magic bytes (falling back to MIME string) to determine format.
 */
export function detectImageFormatFromBytes(
  bytes: Uint8Array,
  fallbackMime?: string
): DetectedImageFormat {
  if (bytes.length >= 4) {
    // PNG: 89 50 4E 47
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    ) {
      return "png";
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "jpeg";
    }
    // GIF: 47 49 46 38 ("GIF8")
    if (
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38
    ) {
      return "gif";
    }
    // BMP: 42 4D ("BM")
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
      return "bmp";
    }
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }

  const mime = (fallbackMime || "").toLowerCase();
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg" || mime === "image/jpg") return "jpeg";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  if (mime === "image/bmp") return "bmp";

  return "unknown";
}

/**
 * Parses the EXIF Orientation tag (0x0112) from a JPEG byte stream.
 * Returns 1 (normal) if missing or invalid, or 1..8 when present.
 */
export function getJpegExifOrientation(bytes: Uint8Array): number {
  if (bytes.length < 12) return 1;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;

  let offset = 2;
  const maxScan = Math.min(bytes.length, 65536);

  while (offset + 4 <= maxScan) {
    if (bytes[offset] !== 0xff) break;
    const marker = (bytes[offset]! << 8) | bytes[offset + 1]!;
    // SOS (Start of Scan) or EOI: stop scanning metadata segments
    if (marker === 0xffda || marker === 0xffd9) break;
    // Standalone markers without length
    if (marker === 0xff00 || (marker >= 0xffd0 && marker <= 0xffd7)) {
      offset += 2;
      continue;
    }

    const segLen = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (segLen < 2) break;

    if (marker === 0xffe1 && offset + 10 <= bytes.length) {
      // Check "Exif\0\0"
      if (
        bytes[offset + 4] === 0x45 &&
        bytes[offset + 5] === 0x78 &&
        bytes[offset + 6] === 0x69 &&
        bytes[offset + 7] === 0x66 &&
        bytes[offset + 8] === 0x00 &&
        bytes[offset + 9] === 0x00
      ) {
        const tiffStart = offset + 10;
        if (tiffStart + 8 > bytes.length) return 1;

        const endian = (bytes[tiffStart]! << 8) | bytes[tiffStart + 1]!;
        if (endian !== 0x4949 && endian !== 0x4d4d) return 1;
        const littleEndian = endian === 0x4949;

        const read16 = (pos: number): number => {
          if (pos + 2 > bytes.length) return 0;
          return littleEndian
            ? bytes[pos]! | (bytes[pos + 1]! << 8)
            : (bytes[pos]! << 8) | bytes[pos + 1]!;
        };

        const read32 = (pos: number): number => {
          if (pos + 4 > bytes.length) return 0;
          return (
            littleEndian
              ? bytes[pos]! |
                (bytes[pos + 1]! << 8) |
                (bytes[pos + 2]! << 16) |
                (bytes[pos + 3]! << 24)
              : (bytes[pos]! << 24) |
                (bytes[pos + 1]! << 16) |
                (bytes[pos + 2]! << 8) |
                bytes[pos + 3]!
          ) >>> 0;
        };

        const ifd0Offset = read32(tiffStart + 4);
        const ifd0Pos = tiffStart + ifd0Offset;
        if (ifd0Offset < 8 || ifd0Pos + 2 > bytes.length) return 1;

        const entryCount = Math.min(read16(ifd0Pos), 500);
        for (let i = 0; i < entryCount; i++) {
          const entryPos = ifd0Pos + 2 + i * 12;
          if (entryPos + 12 > bytes.length) break;
          const tag = read16(entryPos);
          if (tag === 0x0112) {
            const val = read16(entryPos + 8);
            return val >= 1 && val <= 8 ? val : 1;
          }
        }
        return 1;
      }
    }

    offset += 2 + segLen;
  }

  return 1;
}

export interface PdfPagePlacement {
  pageWidth: number;
  pageHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes PDF page dimensions and centered aspect-ratio-preserved image bounds in PDF points.
 */
export function computePdfPagePlacement(
  imgWidth: number,
  imgHeight: number,
  pageSize: PdfPageSize = "fit",
  orientation: PdfPageOrientation = "auto",
  margin: PdfPageMargin = "none"
): PdfPagePlacement {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const marginPt = MARGIN_POINTS[margin] ?? 0;

  let pageWidth = safeImgW;
  let pageHeight = safeImgH;

  if (pageSize === "fit") {
    pageWidth = safeImgW + marginPt * 2;
    pageHeight = safeImgH + marginPt * 2;
  } else {
    const [baseW, baseH] = PAGE_DIMENSIONS_PT[pageSize];
    const shortSide = Math.min(baseW, baseH);
    const longSide = Math.max(baseW, baseH);

    let useLandscape = false;
    if (orientation === "landscape") {
      useLandscape = true;
    } else if (orientation === "portrait") {
      useLandscape = false;
    } else {
      // 'auto': match image aspect ratio
      useLandscape = safeImgW > safeImgH;
    }

    pageWidth = useLandscape ? longSide : shortSide;
    pageHeight = useLandscape ? shortSide : longSide;
  }

  const availW = Math.max(1, pageWidth - marginPt * 2);
  const availH = Math.max(1, pageHeight - marginPt * 2);
  const scale = Math.min(availW / safeImgW, availH / safeImgH);
  const drawW = safeImgW * scale;
  const drawH = safeImgH * scale;

  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - drawW) / 2,
    y: (pageHeight - drawH) / 2,
    width: drawW,
    height: drawH,
  };
}

/**
 * Generates a unique item ID in browser or Node environments.
 */
export function generateItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Decodes an image blob with EXIF orientation applied and rotates it by `rotationDeg`,
 * returning a PNG or JPEG ArrayBuffer compatible with pdf-lib.
 * Uses OffscreenCanvas when available, or HTMLCanvasElement in main-thread browser fallback.
 */
export async function rasterizeImageForPdf(
  buffer: ArrayBuffer,
  mime: string,
  rotationDeg: number = 0,
  quality: number = 0.92
): Promise<{ buffer: ArrayBuffer; mime: "image/png" | "image/jpeg" }> {
  const rotation = normalizeRotationDegrees(rotationDeg);
  const bytes = new Uint8Array(buffer);
  const detected = detectImageFormatFromBytes(bytes, mime);
  const targetMime: "image/png" | "image/jpeg" =
    detected === "jpeg" ? "image/jpeg" : "image/png";

  const blob = new Blob([buffer], {
    type: mime || (detected !== "unknown" ? `image/${detected}` : "image/png"),
  });

  if (typeof createImageBitmap !== "function") {
    throw new Error("Browser image decoder (createImageBitmap) is unavailable.");
  }

  let bitmap: ImageBitmap | null = null;
  try {
    try {
      bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      bitmap = await createImageBitmap(blob);
    }

    const srcW = Math.max(1, bitmap.width);
    const srcH = Math.max(1, bitmap.height);
    const swapDims = rotation === 90 || rotation === 270;
    const outW = swapDims ? srcH : srcW;
    const outH = swapDims ? srcW : srcH;

    if (typeof OffscreenCanvas !== "undefined") {
      const canvas = new OffscreenCanvas(outW, outH);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not acquire OffscreenCanvas 2D context.");

      if (targetMime === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, outW, outH);
      }

      if (rotation !== 0) {
        ctx.translate(outW / 2, outH / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(bitmap, -srcW / 2, -srcH / 2, srcW, srcH);
      } else {
        ctx.drawImage(bitmap, 0, 0, srcW, srcH);
      }

      const encodeOpts: ImageEncodeOptions = { type: targetMime };
      if (targetMime === "image/jpeg") encodeOpts.quality = quality;
      const outBlob = await canvas.convertToBlob(encodeOpts);
      return { buffer: await outBlob.arrayBuffer(), mime: targetMime };
    }

    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not acquire Canvas 2D context.");

      if (targetMime === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, outW, outH);
      }

      if (rotation !== 0) {
        ctx.translate(outW / 2, outH / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.drawImage(bitmap, -srcW / 2, -srcH / 2, srcW, srcH);
      } else {
        ctx.drawImage(bitmap, 0, 0, srcW, srcH);
      }

      const outBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Canvas export returned null."))),
          targetMime,
          targetMime === "image/jpeg" ? quality : undefined
        );
      });
      return { buffer: await outBlob.arrayBuffer(), mime: targetMime };
    }

    throw new Error("No Canvas implementation available to normalize image.");
  } finally {
    if (bitmap) bitmap.close();
  }
}
