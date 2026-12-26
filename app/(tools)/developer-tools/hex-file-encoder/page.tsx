import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import HexFileEncoderClientWrapper from "./HexFileEncoderClientWrapper";

const toolId = "hex-file-encoder";
const cat = CATEGORIES.find((c) => c.id === "developer");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function HexFileEncoderPage() {
  return (
    <ToolShell
      title="Hex File Encoder"
      description="Encode binary files to formatted hexadecimal text or decode hex dumps back to binary locally in your browser with magic-byte detection."
      category={cat}
      toolId={toolId}
    >
      <HexFileEncoderClientWrapper />

      <LearningHub
        title="Hexadecimal File Encoding & Binary Reconstruction"
        description="Understand how 8-bit bytes map to base-16 nibbles, why hex output doubles file size, and how to validate decoded binaries safely."
      >
        <LearningSection type="architecture" title="How Hex Encoding Maps Bytes to Text">
          <p>
            Each byte in a binary file holds 8 bits (256 possible values, from 0 to 255). Hexadecimal
            represents those 8 bits in base 16 using two 4-bit digits called <strong>nibbles</strong>.
            The upper nibble encodes bits 7–4 and the lower nibble encodes bits 3–0, drawn from{" "}
            <code>0–9</code> and <code>a–f</code> (or <code>A–F</code> in uppercase).
          </p>
          <p>
            Because every raw byte becomes exactly two ASCII characters, plain continuous hex always
            produces a <strong>2× expansion</strong> before delimiters. Adding spaces or colons between
            bytes pushes the size close to <strong>3×</strong>, plus one newline byte per wrapped row.
          </p>
        </LearningSection>

        <LearningSection type="performance" title="Hex vs. Base64 & Memory Budgets">
          <p>
            Base64 packs 6 bits per character for a ~1.33× size overhead, making it better for email
            attachments and data URLs. Hexadecimal trades compactness for direct byte alignment: every
            two characters correspond cleanly to one byte, which is why engineers prefer hex for firmware
            tables, cryptographic digests, packet captures, and debugging file headers.
          </p>
          <p>
            Because hex doubles or triples memory usage in browser tabs, this tool caps file encoding at{" "}
            <strong>5 MB</strong> (10–15 MB of output text) and hex decoding at <strong>10 MB</strong>.
            The on-screen preview is bounded to the first <strong>64 KB</strong> so the DOM stays
            responsive, while Download exports the full output via <code>blobManager</code>.
          </p>
        </LearningSection>

        <LearningSection type="api" title="How to Use This Tool">
          <ol className="list-decimal pl-5 space-y-2">
            <li>
              <strong>Encode a file:</strong> Stay on the <em>Encode File</em> tab, drop any binary file
              up to 5 MB, and choose uppercase, separator (None, Space, or Colon), and line wrapping
              (Continuous, 16, or 32 bytes per line).
            </li>
            <li>
              <strong>Export full output:</strong> Inspect the first 64 KB in the preview box, verify
              original vs. encoded byte counts, then copy the full text or download the{" "}
              <code>.hex.txt</code> file.
            </li>
            <li>
              <strong>Decode hex text:</strong> Switch to <em>Decode Hex</em>, paste a hex string or
              upload a <code>.hex</code> / <code>.txt</code> file up to 10 MB, and wait for validation.
            </li>
            <li>
              <strong>Verify and save:</strong> Review the byte count, leading-byte preview, and
              detected magic signature, edit the output filename if needed, and download the binary.
            </li>
          </ol>
        </LearningSection>

        <LearningSection type="standards" title="Practical Real-World Examples">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>PNG Header Check:</strong> Encoding a PNG reveals{" "}
              <code>89 50 4E 47 0D 0A 1A 0A</code> as the first 8 bytes. Decoding that sequence triggers
              the PNG magic signature detector (<code>image/png</code>, <code>.png</code>).
            </li>
            <li>
              <strong>Colon-Delimited Byte Lists:</strong> Selecting <em>Colon</em> and{" "}
              <em>16 bytes/line</em> formats certificate fingerprints, MAC-style blocks, or EEPROM
              snapshots cleanly (for example, <code>4D:5A:90:00</code> for a Windows PE header).
            </li>
            <li>
              <strong>Recovering Stripped Payloads:</strong> Pasting{" "}
              <code>0x25, 0x50, 0x44, 0x46</code> decodes cleanly because the parser removes{" "}
              <code>0x</code> prefixes and common delimiters, flagging the output as a PDF header (
              <code>%PDF</code>).
            </li>
          </ul>
        </LearningSection>

        <LearningSection type="failures" title="Decoding Rules & Common Errors">
          <p>
            The decoder ignores <code>0x</code> prefixes (case-insensitive) plus spaces, tabs, newlines,
            colons, commas, hyphens, and underscores. Both lowercase and uppercase hex digits are valid.
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Odd digit count:</strong> An input like <code>41F</code> has 3 nibbles, which
              cannot form whole 8-bit bytes. Add the missing leading zero (<code>041F</code>) or remove
              the trailing typo.
            </li>
            <li>
              <strong>Invalid characters:</strong> Letters outside <code>a–f</code> / <code>A–F</code>{" "}
              (for example, <code>g</code>, <code>z</code>, or stray log timestamps) abort decoding and
              trigger an inline error alert.
            </li>
          </ul>
        </LearningSection>

        <LearningSection type="security" title="Security, Privacy & Limitations">
          <p>
            <strong>Hexadecimal is encoding, not encryption.</strong> Anyone with the output can recover
            the exact original bytes instantly without a key. Never rely on hex formatting to hide
            secrets, tokens, or sensitive documents.
          </p>
          <p>
            All encoding, decoding, and magic-byte matching run strictly in your browser with zero file
            uploads. Encoded files and decoded buffers stay only in active tab memory and are cleared
            when you press Clear or close the tab (garbage-collection timing is managed by the browser).
          </p>
        </LearningSection>

        <LearningSection type="general" title="Frequently Asked Questions" fullWidth>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-5 min-w-0">
            <div className="min-w-0">
              <dt className="font-bold text-text-primary">Why is my encoded file twice or three times larger?</dt>
              <dd className="mt-1 text-sm">
                Every 8-bit byte turns into two 4-bit hex characters (2×). Adding a space or colon
                between every byte inserts a third character per byte (nearly 3×), plus newline bytes.
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-bold text-text-primary">Does the DOM preview truncate my download?</dt>
              <dd className="mt-1 text-sm">
                No. Only the on-screen preview is capped at the first 64 KB to prevent browser freezes.
                The Download button writes every encoded byte chunk into the exported <code>.hex.txt</code>{" "}
                file.
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-bold text-text-primary">Are uppercase and lowercase hex equivalent?</dt>
              <dd className="mt-1 text-sm">
                Yes. Both <code>ff</code> and <code>FF</code> represent decimal 255 (binary{" "}
                <code>11111111</code>). Case only affects readability and style conventions.
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-bold text-text-primary">What if no magic signature is detected on decode?</dt>
              <dd className="mt-1 text-sm">
                Plain text, raw sensor data, and custom binary formats do not always start with a
                registered header. The decoder still exports the exact bytes as{" "}
                <code>application/octet-stream</code> using the filename you choose.
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="font-bold text-text-primary">How can I inspect files larger than 5 MB?</dt>
              <dd className="mt-1 text-sm">
                Use KaruviLab&apos;s windowed Binary Viewer, which reads bounded <code>Blob.slice()</code>{" "}
                pages from disk instead of loading and expanding the entire file into text at once.
              </dd>
            </div>
          </dl>
        </LearningSection>

        <div className="md:col-span-2 lg:col-span-3 mt-2 min-w-0">
          <QuizWidget
            question="A 1,000-byte binary file is encoded as lowercase hexadecimal with no separator and continuous output (no line breaks). How many bytes is the resulting ASCII text file?"
            options={[
              {
                id: "a",
                text: "1,334 bytes",
                isCorrect: false,
                explanation:
                  "1,334 bytes is roughly Base64 encoding (6 bits per character, ~1.33× overhead), not hexadecimal.",
              },
              {
                id: "b",
                text: "2,000 bytes",
                isCorrect: true,
                explanation:
                  "Correct! Each 8-bit byte maps to two 4-bit hexadecimal characters (1 ASCII byte each), so continuous hex with no separators is always exactly 2× the input size.",
              },
              {
                id: "c",
                text: "2,999 bytes",
                isCorrect: false,
                explanation:
                  "2,999 bytes occurs when you place a 1-byte separator (space or colon) between every byte pair (2×1000 + 999).",
              },
              {
                id: "d",
                text: "8,000 bytes",
                isCorrect: false,
                explanation:
                  "8,000 bytes would be binary bit-string encoding (one ASCII '0' or '1' character per bit).",
              },
            ]}
          />
        </div>
      </LearningHub>
    </ToolShell>
  );
}
