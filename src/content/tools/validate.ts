import { ToolContent } from '../../registry/types';

export const fileValidator: ToolContent = {
  detailedDescription:
    "<p>The <strong>File Validator</strong> inspects local files inside your browser before you upload them elsewhere or open unknown downloads. Instead of trusting filename extensions alone, it reads the file&apos;s leading binary header bytes (magic bytes and RIFF FourCC headers) to distinguish formats such as JPEG, PNG, GIF, WebP, WAV, AVI, PDF, ZIP/Office packages, MP3, MP4, WebM, JSON, SVG, and executables.</p><p>For every selected file, the inspector checks extension-to-signature consistency, reported browser MIME type, byte size thresholds, PDF page counts via `pdf-lib`, image pixel dimensions, and computes a client-side <strong>SHA-256 digest</strong> inside a dedicated Web Worker (up to 50 MB to preserve browser memory).</p><p>Because analysis reads local file slices directly in browser memory with zero network uploads, sensitive tax forms, contracts, builds, and medical records never leave your device.</p>",
  howTo: [
    "Drop any file onto the File Input zone or browse files from your device.",
    "Inspect the File Information summary including exact filename, formatted byte size, MIME string, and modification date.",
    "Review the File Signature check to confirm whether binary magic bytes match the file extension.",
    "Check image pixel dimensions or PDF page counts automatically when uploading media or PDF documents.",
    "Copy or compare the computed SHA-256 checksum to verify file integrity before archiving or sharing."
  ],
  examples: [
    {
      label: "Detect Renamed Extension Mismatch",
      description: "Spots files whose extension does not match actual binary headers.",
      input: "image.jpg containing PNG magic bytes (89504E47)",
      output: "Warning: Magic bytes suggest png (image/png) but extension is .jpg."
    },
    {
      label: "Inspect PDF Page Count & Hash",
      description: "Verifies PDF readability and computes a SHA-256 checksum locally.",
      input: "contract.pdf (420 KB)",
      output: "Valid PDF signature, exact page count, and 64-character SHA-256 digest."
    },
    {
      label: "Distinguish WebP vs WAV RIFF Containers",
      description: "Checks RIFF FourCC bytes to identify images vs audio accurately.",
      input: "voice-note.wav (RIFF...WAVE)",
      output: "Validates WAVE signature instead of misclassifying as WebP."
    }
  ],
  faq: [
    {
      question: "Are inspected files uploaded to a server?",
      answer: "No. Header slices, PDF parsing, image dimension reads, and Web Worker SHA-256 hashing run entirely in local browser memory."
    },
    {
      question: "What are magic bytes and why check them?",
      answer: "Magic bytes are fixed binary signatures at the beginning of a file format (like 25 50 44 46 for PDF) that reveal true file format even if someone renamed the extension."
    },
    {
      question: "Does it distinguish WAV, AVI, and WebP RIFF files?",
      answer: "Yes. It reads bytes 8 to 11 after the RIFF header to distinguish WEBP images, WAVE audio, and AVI video accurately."
    },
    {
      question: "Why is SHA-256 hashing skipped above 50 MB?",
      answer: "Loading oversized binary blobs into a single ArrayBuffer could exhaust mobile browser RAM; files over 50 MB still get instant header, size, and MIME checks."
    },
    {
      question: "Does File Validator work offline?",
      answer: "Yes. Once loaded, all signature checks, metadata inspection, and hashing operate completely offline."
    }
  ],
  useCases: [
    "Verifying whether a renamed download or attachment actually matches its claimed extension.",
    "Checking PDF page counts and integrity before submitting documents to upload portals.",
    "Computing a fast local SHA-256 digest to verify artifact checksums.",
    "Inspecting image pixel dimensions without opening a heavy graphics editor."
  ],
  commonErrors: [
    {
      error: "No magic byte pattern recognized",
      fix: "Plain text formats such as TXT or CSV lack binary headers; check MIME Type and Size rows instead."
    },
    {
      error: "PDF page count unable to read",
      fix: "The PDF may be corrupted or encrypted with an opening password preventing structure parsing."
    }
  ],
  alternatives: ["File Hash Generator", "PDF Info Viewer", "Image Metadata Viewer"]
};
