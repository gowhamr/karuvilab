import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import BinaryViewerClientWrapper from "./BinaryViewerClientWrapper";

const toolId = "binary-viewer";
const cat = CATEGORIES.find((c) => c.id === "developer");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function BinaryViewerPage() {
  return (
    <ToolShell
      title="Binary Viewer"
      description="Inspect any file byte-by-byte with windowed hex and ASCII views, magic signature detection, offset jumps, and multi-GB-safe reads locally."
      category={cat}
      toolId={toolId}
    >
      <BinaryViewerClientWrapper />

      <LearningHub title="Binary File Structure, Magic Bytes, and Windowed Reads">
        <LearningSection type="architecture" title="Windowed Blob.slice() Architecture">
          <p>
            Reading an entire multi-gigabyte disk image, video, or archive with{" "}
            <code>file.arrayBuffer()</code> copies gigabytes into RAM and can crash mobile browser
            tabs. Instead, this viewer slices only the active byte window (256 B to 16 KiB) with{" "}
            <code>Blob.slice(offset, end)</code> plus the first 12 header bytes for signature lookup.
          </p>
          <p className="mt-2">
            Because the browser creates a lightweight view into the underlying file handle, memory
            usage stays bounded to a single page regardless of total file size. Pagination steps
            forward and backward in constant time, and jumping to offset <code>0x10000000</code>{" "}
            fetches only that slice.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Magic Bytes & Container Signatures">
          <p>
            File extensions like <code>.png</code> or <code>.pdf</code> are user-editable labels,
            not proofs of format. Operating systems and parsers rely on leading{" "}
            <strong>magic bytes</strong>: fixed byte prefixes such as <code>89 50 4E 47</code> for
            PNG, <code>25 50 44 46</code> for PDF, or <code>4B 56 45 4E 43 01</code> for a
            KaruviLab encrypted envelope (<code>.kvenc</code> v1).
          </p>
          <p className="mt-2">
            Container formats require an extra step. Files starting with <code>52 49 46 46</code>{" "}
            (<code>RIFF</code>) share the same first four bytes, so the detector checks the FourCC
            tag at bytes 8 through 11 to distinguish <code>WEBP</code>, <code>WAVE</code>, and{" "}
            <code>AVI </code>.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Reading Offsets, Hex & ASCII">
          <p>
            Each row displays three synchronized columns: the starting{" "}
            <strong>hexadecimal offset</strong>, raw <strong>hex byte pairs</strong> (two nibbles
            per 8-bit <code>uint8</code>, ranging from <code>00</code> to <code>FF</code>), and
            the printable <strong>ASCII</strong> column.
          </p>
          <p className="mt-2">
            Only byte values <code>0x20</code> (space) through <code>0x7E</code> (<code>~</code>)
            map directly to printable ASCII glyphs. Control codes (<code>0x00</code>–
            <code>0x1F</code>, <code>0x7F</code>) and high bytes (<code>0x80</code>–
            <code>0xFF</code>) render as <code>.</code> so the grid remains aligned. Click any hex
            byte to read its decimal, hex, and binary representation.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Practical Inspection Examples">
          <p>
            <strong>1. Spot disguised executables:</strong> A file renamed to{" "}
            <code>invoice.pdf</code> starting with <code>4D 5A</code> (<code>MZ</code>) or{" "}
            <code>7F 45 4C 46</code> (<code>.ELF</code>) is a Windows PE or Linux ELF binary rather
            than a PDF document.
          </p>
          <p className="mt-2">
            <strong>2. Inspect container headers:</strong> Jump to offset <code>0x08</code> on a{" "}
            <code>RIFF</code> file to read its FourCC marker, or jump to <code>0x00</code> on a{" "}
            <code>.kvenc</code> archive to confirm the version byte.
          </p>
          <p className="mt-2">
            <strong>3. Debug encoding artifacts:</strong> Check the first bytes of CSV or JSON
            exports for invisible UTF-8 BOM prefixes (<code>EF BB BF</code>) or unexpected null
            bytes (<code>00</code>) that break text parsers.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Limitations & Honest Scope">
          <p>
            This tool is a read-only inspector, not a hex editor or full format validator. Magic
            byte matching inspects only the first 12 bytes of a file—it cannot verify checksums,
            trailer records, decompression safety, or trailing payload corruption.
          </p>
          <p className="mt-2">
            Some formats (such as plain text, CSV, or MP4 variants with non-standard{" "}
            <code>ftyp</code> box lengths) do not match a single fixed prefix here and will report
            as unrecognized. For SHA-256 verification or extension spoofing checks, pair this view
            with File Validator or Hash Generator.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Privacy & Local Processing">
          <p>
            Every file slice and header read happens inside your browser using the local File and
            Blob APIs. No file contents, filenames, offsets, or byte signatures are uploaded to a
            server or stored in cookies or IndexedDB.
          </p>
          <p className="mt-2">
            Once the page is cached by your browser, inspecting files continues to work completely
            offline. Selecting a new file or clicking Clear File releases the previous file
            reference from React state (garbage collection timing is managed by the browser).
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
            <QuizWidget
              question="Why does this Binary Viewer read files with Blob.slice() instead of file.arrayBuffer()?"
              options={[
                {
                  id: "a",
                  text: "Blob.slice() automatically decrypts encrypted files.",
                  isCorrect: false,
                  explanation:
                    "Blob.slice() only reads a raw byte range; it performs no decryption or decoding.",
                },
                {
                  id: "b",
                  text: "It loads only the active byte window and 12-byte header, keeping RAM bounded even on multi-GB files.",
                  isCorrect: true,
                  explanation:
                    "Reading bounded slices prevents copying gigabytes into memory and avoids crashing browser tabs.",
                },
                {
                  id: "c",
                  text: "arrayBuffer() cannot read files larger than 256 bytes.",
                  isCorrect: false,
                  explanation:
                    "arrayBuffer() can read larger files, but doing so consumes RAM proportional to the full file size.",
                },
                {
                  id: "d",
                  text: "Blob.slice() converts binary bytes directly into UTF-8 text.",
                  isCorrect: false,
                  explanation:
                    "Blob.slice() returns raw bytes as a Blob; formatting into hex and printable ASCII happens afterward.",
                },
              ]}
            />
            <QuizWidget
              question="Why are bytes 8 through 11 inspected when a file begins with 52 49 46 46 (RIFF)?"
              options={[
                {
                  id: "a",
                  text: "Bytes 8–11 contain the file's SHA-256 digest.",
                  isCorrect: false,
                  explanation:
                    "RIFF headers do not store a SHA-256 digest at bytes 8–11.",
                },
                {
                  id: "b",
                  text: "Multiple formats (WebP, WAV, AVI) share the RIFF prefix, so the FourCC tag at bytes 8–11 distinguishes them.",
                  isCorrect: true,
                  explanation:
                    "RIFF is a generic container header; the 4-byte FourCC code (WEBP, WAVE, or 'AVI ') identifies the actual media type.",
                },
                {
                  id: "c",
                  text: "Bytes 0–7 are always zeroes in media files.",
                  isCorrect: false,
                  explanation:
                    "Bytes 0–3 contain ASCII 'RIFF' (52 49 46 46) and bytes 4–7 store the little-endian chunk size.",
                },
                {
                  id: "d",
                  text: "Browsers strip the first 8 bytes of every uploaded file.",
                  isCorrect: false,
                  explanation:
                    "Browsers preserve the exact original bytes from offset 0 when reading via Blob.slice().",
                },
              ]}
            />
          </div>
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
