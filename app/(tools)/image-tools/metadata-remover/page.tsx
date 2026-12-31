import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import MetadataRemoverClientWrapper from "./MetadataRemoverClientWrapper";

const toolId = "metadata-remover";
const cat = CATEGORIES.find((c) => c.id === "image");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function MetadataRemoverPage() {
  return (
    <ToolShell
      title="Image Metadata Remover"
      description="Losslessly strip EXIF, GPS, XMP, IPTC, and text metadata from JPEG (APPn/COM), PNG (tEXt/iTXt/zTXt/eXIf/tIME), and WebP (EXIF/XMP ) images in your browser with optional ICC/color profile preservation, zero re-encoding, and zero uploads."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription: `This client-side **Image Metadata Remover** performs lossless binary stripping directly inside a browser Web Worker — zero canvas re-encoding, zero quality loss, and zero file uploads. Instead of decoding your image to pixels and exporting a new compressed file, the parser walks the container structure of **JPEG**, **PNG**, and **WebP** files byte by byte, removes metadata segments or chunks, and copies the compressed pixel data verbatim.

Cameras, smartphones, screenshots, and editing apps routinely embed private details inside image headers: precise GPS coordinates, timestamps, camera serial numbers, lens settings, editing software histories, author names, IPTC captions, XMP packets, PNG text annotations, and even extra data appended after the end-of-file marker. Removing those segments before sharing photos publicly prevents accidental disclosure without softening details or creating generation loss.

### Exact Container Rules Per Format
- **JPEG:** Keeps \`APP0\` (JFIF), \`APP14\` (Adobe color transform), optional \`APP2 ICC_PROFILE\`, and the entropy-coded pixel scan starting at \`SOS\` verbatim. Strips \`APP1\` (EXIF, GPS, and XMP), non-ICC \`APP2\`, \`APP3\` through \`APP13\` (including Photoshop/IPTC \`APP13\`), \`APP15\`, comment segments (\`COM\`), and any trailing bytes appended after \`EOI\`.
- **PNG:** Keeps critical chunks (\`IHDR\`, \`PLTE\`, \`IDAT\`, \`IEND\`), transparency and layout/animation chunks (\`tRNS\`, \`pHYs\`, \`acTL\`, \`fcTL\`, \`fdAT\`), and optional color chunks (\`iCCP\`, \`sRGB\`, \`gAMA\`, \`cHRM\`). Strips \`tEXt\`, \`iTXt\`, \`zTXt\`, \`eXIf\`, \`tIME\`, unallowlisted ancillary chunks, and trailing bytes after \`IEND\`.
- **WebP:** Walks RIFF chunks, strips \`EXIF\` and \`XMP \` chunks (plus optional \`ICCP\`), clears the corresponding \`VP8X\` extended header flags, and rewrites the 32-bit RIFF container size field.

### Color Profile Trade-Off & Limitations
**Preserve Color Profile** is enabled by default so wide-gamut Display P3 and calibrated images continue rendering with accurate colors. Unchecking it removes \`ICC_PROFILE\`, \`iCCP\`/\`sRGB\`/\`gAMA\`/\`cHRM\`, and WebP \`ICCP\` metadata as well. Because EXIF Orientation tags live inside EXIF, removing EXIF also removes that rotation hint — check sideways smartphone photos before posting them. This tool does **not** alter visible watermarks, burned-in text, or pixel-domain steganography, and currently supports JPEG, PNG, and WebP only (GIF, HEIC, AVIF, and truncated files are rejected with clear errors).

### Local Browser Privacy Boundary
Every file is read and stripped locally inside a Web Worker with zero network uploads and zero browser storage persistence. Clicking **Clear All** cancels active work, revokes tracked preview object URLs, and drops state references (JavaScript garbage-collection timing is managed by the browser).`,
        howTo: [
          "Drop one or more JPEG, PNG, or WebP images (up to 50 MB each) onto the upload zone, or click to select files from your device.",
          "Leave **Preserve Color Profile (ICC / sRGB / gAMA / cHRM)** checked to retain color accuracy on wide-gamut photos, or uncheck it to remove embedded color profiles too.",
          "Click **Strip Metadata** to run lossless binary parsing inside the background Web Worker. Use **Cancel** at any time to abort an in-flight batch via `AbortController`.",
          "Review exact original bytes, stripped bytes, and bytes/percentage saved for each file in the queue.",
          "Click **Download** on individual items (`stripped-<originalName>`), or use **Download All (ZIP)** for batches of two or more stripped images. Click **Clear All** when finished.",
        ],
        useCases: [
          "Removing GPS coordinates, capture timestamps, and device serial numbers from smartphone photos before posting to marketplaces, forums, or public repositories.",
          "Scrubbing PNG `tEXt`/`iTXt`/`zTXt` generator prompts, author tags, and `tIME` modification timestamps from screenshots and exported graphics without re-compressing.",
          "Cleaning `EXIF` and `XMP ` chunks plus trailing post-`EOI`/post-`IEND` payloads from JPEG and WebP assets before publishing web media.",
          "Keeping ICC color profiles intact on Display P3 photography while stripping identifying EXIF/IPTC metadata for design handoffs.",
        ],
        examples: [
          {
            label: "Smartphone JPEG with GPS & EXIF",
            input: "photo.jpg · Preserve Color Profile: ON",
            output: "stripped-photo.jpg — APP1 (EXIF/GPS/XMP), APP3–APP13, COM, and post-EOI bytes stripped; APP0/APP14/ICC_PROFILE and scan pixels preserved verbatim",
          },
          {
            label: "Annotated PNG Screenshot",
            input: "screenshot.png · Preserve Color Profile: ON",
            output: "stripped-screenshot.png — tEXt, iTXt, zTXt, eXIf, tIME, and trailing data after IEND removed; IHDR/IDAT/IEND and sRGB/iCCP/gAMA/cHRM kept",
          },
          {
            label: "Extended WebP with XMP & ICCP",
            input: "banner.webp · Preserve Color Profile: OFF",
            output: "stripped-banner.webp — EXIF, XMP , and ICCP chunks removed, VP8X flags cleared, and RIFF header size recalculated",
          },
        ],
        faq: [
          {
            question: "Does stripping metadata reduce image quality?",
            answer:
              "No. This tool never decodes or re-encodes pixel data through a canvas. JPEG scan data, PNG `IDAT` streams, and WebP bitstream chunks are copied byte-for-byte into the output file.",
          },
          {
            question: "Why did a stripped smartphone photo appear rotated sideways?",
            answer:
              "Smartphones frequently store pixels sideways and write an **EXIF Orientation** tag telling viewers to rotate the image on display. Because stripping EXIF removes that orientation flag along with GPS and camera metadata, such photos need to be rotated physically before sharing.",
          },
          {
            question: "Should I keep Preserve Color Profile turned on?",
            answer:
              "Yes for most photos. Keeping `APP2 ICC_PROFILE` (JPEG), `iCCP`/`sRGB`/`gAMA`/`cHRM` (PNG), and `ICCP` (WebP) preserves accurate colors on Display P3 and calibrated images. Disable it only if you explicitly want color profile chunks removed too.",
          },
          {
            question: "What if a file reports 0 B saved?",
            answer:
              "That means the image contained no removable metadata segments or chunks under your current setting (for example, it was already stripped or exported without EXIF/XMP/text chunks).",
          },
          {
            question: "Does this remove visible watermarks or hidden pixel steganography?",
            answer:
              "No. Lossless container stripping only removes metadata segments, ancillary chunks, and trailing bytes outside the pixel stream. Anything encoded directly inside the image pixels remains untouched.",
          },
          {
            question: "Which image formats are supported?",
            answer:
              "JPEG, PNG, and WebP files up to 50 MB each. Other formats such as GIF, HEIC, AVIF, BMP, or truncated/corrupted files are rejected with an explicit error message.",
          },
          {
            question: "Are my images uploaded to a server?",
            answer:
              "No. All parsing and optional ZIP packaging happen locally inside Web Workers in your browser. Nothing is uploaded or persisted in browser storage.",
          },
        ],
      }}
    >
      <MetadataRemoverClientWrapper />

      <LearningHub
        title="How Lossless Image Metadata Stripping Works"
        description="Learn how JPEG markers, PNG chunks, and WebP RIFF containers separate metadata from compressed image pixels."
      >
        <LearningSection type="algorithm" title="Binary Parsing vs. Canvas Re-encoding" fullWidth>
          <p>
            Many browser &ldquo;EXIF removers&rdquo; draw your photo onto an HTML{" "}
            <code>&lt;canvas&gt;</code> and call <code>toBlob()</code>. That drops metadata only as
            a side effect of decoding every pixel and re-compressing it — which introduces
            generation loss on JPEGs and WebPs, bloats PNGs, and can strip color spaces or animated
            frames unintentionally. Binary container stripping instead reads structural length
            headers directly inside a Web Worker, discards metadata segments, and copies compressed
            image data verbatim.
          </p>
        </LearningSection>

        <LearningSection type="standards" title="JPEG, PNG & WebP Structures">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>JPEG Segments:</strong> Start with <code>0xFF</code> marker bytes before{" "}
              <code>SOS</code> (<code>0xFFDA</code>). Metadata lives in <code>APP1</code>{" "}
              (EXIF/XMP), <code>APP3–APP13</code> (IPTC), <code>APP15</code>, and{" "}
              <code>COM</code>.
            </li>
            <li>
              <strong>PNG Chunks:</strong> Use a length + 4-byte ASCII type + payload + CRC layout.
              Uppercase first letters mark critical chunks; metadata sits in lowercase ancillary
              chunks like <code>tEXt</code>, <code>iTXt</code>, <code>zTXt</code>,{" "}
              <code>eXIf</code>, and <code>tIME</code>.
            </li>
            <li>
              <strong>WebP RIFF:</strong> Stores FourCC chunks whose sizes must match the overall
              32-bit RIFF header size and stay aligned with <code>VP8X</code> flags.
            </li>
          </ul>
        </LearningSection>

        <LearningSection type="security" title="Trailing Bytes & Metadata Leaks">
          <p>
            Privacy leaks are not limited to standard EXIF GPS tags. Editors and social tools may
            leave Photoshop thumbnails inside <code>APP13</code>, prompt histories inside PNG{" "}
            <code>iTXt</code> chunks, or arbitrary appended payloads past JPEG <code>EOI</code> (
            <code>0xFFD9</code>) and PNG <code>IEND</code>. Walking the container until its end
            marker catches trailing bytes alongside structured headers.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Orientation & Color Pitfalls">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>EXIF Orientation:</strong> Removing <code>APP1</code> drops the rotation flag
              used by phones, so portrait shots stored sideways may need manual rotation first.
            </li>
            <li>
              <strong>Wide-Gamut Color:</strong> Dropping <code>ICC_PROFILE</code> or{" "}
              <code>ICCP</code> on Display P3 images can make colors look washed out in viewers that
              fall back to sRGB.
            </li>
            <li>
              <strong>Pixel Data Is Unchanged:</strong> Visible text, faces, watermarks, and
              pixel-domain steganography are unaffected by metadata removal.
            </li>
          </ul>
        </LearningSection>

        <div className="md:col-span-2 lg:col-span-3 mt-4">
          <QuizWidget
            question="What is the main side effect to watch for when losslessly stripping EXIF metadata from a JPEG taken on a smartphone?"
            options={[
              {
                id: "a",
                text: "The EXIF Orientation flag is removed too, so photos that relied on it may display sideways.",
                isCorrect: true,
                explanation:
                  "Correct. Because lossless stripping removes APP1 (EXIF) without re-encoding pixels, the Orientation tag goes with it. Photos whose raw pixels are stored sideways should be rotated physically before sharing.",
              },
              {
                id: "b",
                text: "The JPEG pixel scan data is always re-compressed at lower quality.",
                isCorrect: false,
                explanation:
                  "Binary container stripping copies the compressed SOS scan stream verbatim without decoding or re-encoding pixels.",
              },
              {
                id: "c",
                text: "Visible watermarks drawn on top of the photo are erased automatically.",
                isCorrect: false,
                explanation:
                  "Watermarks and burned-in text live in the pixel data, not in EXIF/XMP/IPTC metadata segments.",
              },
            ]}
          />
        </div>
      </LearningHub>
    </ToolShell>
  );
}
