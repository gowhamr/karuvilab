import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import ZipExtractorClientWrapper from "./ZipExtractorClientWrapper";

const toolId = "zip-extractor";
const cat = CATEGORIES.find((c) => c.id === "utilities")!;

export const metadata: Metadata = generateToolMetadata(toolId);

export default function ZipExtractorPage() {
  return (
    <ToolShell
      title="ZIP Extractor"
      description="Inspect and extract ZIP archives locally in your browser with selective extraction, zip-slip traversal blocking, and zip-bomb protection."
      category={cat}
      toolId={toolId}
    >
      <ZipExtractorClientWrapper />

      <LearningHub title="ZIP Internals, Zip-Slip, and Decompression Bomb Defense">
        <LearningSection type="architecture" title="Central Directory Inspection First">
          <p>
            Every valid standard ZIP archive ends with an <strong>End of Central Directory (EOCD)</strong> record
            pointing to a table of entry metadata called the <strong>Central Directory</strong>. Instead of
            immediately inflating unknown compressed streams into browser memory, this tool reads the Central
            Directory directly with <code>DataView</code> inside a Web Worker.
          </p>
          <p className="mt-2">
            That lets you verify entry names, encryption flags, compression methods, duplicate paths, and POSIX
            symlink bits before decompressing a single byte. Only the entries you choose—and that pass safety
            validation—are handed to the streaming <code>fflate.Unzip</code> decoder.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Blocking Zip-Slip & Decompression Bombs">
          <p>
            <strong>Zip-Slip (Path Traversal):</strong> Untrusted archives can contain filenames such as
            <code>../../.bashrc</code>, absolute paths (<code>/etc/passwd</code>), Windows drive prefixes
            (<code>C:\...</code>), or null bytes. Even though browsers download individual files rather than
            writing arbitrary paths to disk, our shared sanitizer flags and blocks every unsafe path, duplicate
            normalized name, and Unix symlink so archives stay safe to inspect and re-package.
          </p>
          <p className="mt-2">
            <strong>Zip Bombs:</strong> A malicious archive can declare harmless header sizes while inflating a
            few kilobytes of repeated zeroes into gigabytes. Our extractor never trusts declared header sizes
            alone: it measures actual streamed output bytes in real time and aborts immediately if any entry
            exceeds 100 MB, total output exceeds 250 MB, entry count exceeds 1,000, or the expansion ratio
            exceeds 100:1 past the 1 MB threshold.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Supported Formats & Limitations">
          <p>
            Standard unencrypted ZIP entries using <strong>STORE (0)</strong> or <strong>DEFLATE (8)</strong>
            are supported. Password-encrypted ZIP entries (ZipCrypto / WinZip AES), ZIP64 archives, multi-disk
            archives, and exotic compression methods (such as LZMA or BZIP2) are detected honestly and skipped
            or rejected with an explicit message rather than failing silently.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            questions={[
              {
                question: "Why should a ZIP extractor check the expansion ratio on actual streamed bytes rather than trusting the header's uncompressed size?",
                options: [
                  "ZIP headers omit filenames.",
                  "Attackers can forge small header sizes in a zip bomb to exhaust memory before limits trigger.",
                  "DEFLATE cannot store file sizes above 1 KB.",
                  "Browser DataView reads integers in reverse order."
                ],
                correctIndex: 1,
                explanation: "Header metadata in untrusted archives can lie. Counting actual inflated bytes while streaming stops decompression bombs regardless of forged headers."
              },
              {
                question: "What kind of archive entry is known as a 'Zip-Slip' attack?",
                options: [
                  "A file compressed with STORE (0) instead of DEFLATE (8).",
                  "A filename containing traversal segments like '../' or absolute paths intended to escape the target directory.",
                  "An archive with zero files.",
                  "A ZIP file larger than 10 MB."
                ],
                correctIndex: 1,
                explanation: "Path traversal segments can cause naive extractors on desktop or server systems to overwrite files outside the destination folder."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
