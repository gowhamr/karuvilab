import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import ZipCreatorClientWrapper from "./ZipCreatorClientWrapper";

const toolId = "zip-creator";
const cat = CATEGORIES.find((c) => c.id === "utilities")!;

export const metadata: Metadata = generateToolMetadata(toolId);

export default function ZipCreatorPage() {
  return (
    <ToolShell
      title="ZIP Creator"
      description="Create ZIP archives from multiple files or folders locally in your browser with relative paths, compression levels, and size metrics."
      category={cat}
      toolId={toolId}
    >
      <ZipCreatorClientWrapper />

      <LearningHub title="How ZIP Archiving and DEFLATE Compression Work">
        <LearningSection type="architecture" title="Local Worker-Based Packaging">
          <p>
            Unlike cloud converters that upload every file to a remote server before returning an archive,
            KaruviLab packages your ZIP directly inside a dedicated browser Web Worker using <code>fflate</code>.
            Raw file buffers are transferred rather than copied when possible (<code>PERF-02</code>), keeping
            the user interface responsive during compression.
          </p>
          <p className="mt-2">
            When you add a directory, relative folder paths are sanitized with the shared archive-security module
            to strip redundant separators and block traversal segments (<code>..</code>), absolute paths, and
            control characters before archiving. Duplicate paths are automatically renamed so no file silently
            overwrites another inside the archive.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="STORE vs. DEFLATE Compression Levels">
          <p>
            Standard ZIP archives store each entry independently with either method <strong>0 (STORE)</strong>
            or method <strong>8 (DEFLATE)</strong>. DEFLATE combines LZ77 sliding-window dictionary matching
            with Huffman entropy coding. Level 1 prioritizes speed with small lookup chains, level 6 balances
            throughput and ratio, and level 9 searches deeper for repeated byte sequences.
          </p>
          <p className="mt-2">
            Not every file shrinks inside a ZIP. Formats that already apply entropy or lossy compression—such
            as JPEG, WebP, MP4, DOCX, and modern PDFs—offer almost no redundancy left for DEFLATE. Adding ZIP
            headers and the Central Directory can even make the output slightly larger than the original inputs.
            Choosing level <strong>0 (STORE)</strong> skips wasted CPU work when bundling pre-compressed media.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Encryption & Memory Boundaries">
          <p>
            This tool produces <strong>unencrypted</strong> standard ZIP files. Traditional ZipCrypto and
            WinZip AES-256 encryption are intentionally not claimed here because <code>fflate</code> does not
            implement archive encryption. Do not store sensitive credentials or regulated records in a plain
            ZIP without encrypting the file separately using authenticated encryption such as AES-256-GCM.
          </p>
          <p className="mt-2">
            Browser tabs operate under strict RAM budgets, so the archive builder enforces explicit limits of
            1,000 entries and 250 MB total input size. Larger collections should be split into smaller batches
            or packaged with a native desktop utility.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            questions={[
              {
                question: "Why can a ZIP containing only JPEG photos sometimes be slightly larger than the original photos?",
                options: [
                  "ZIP automatically converts JPEGs into uncompressed bitmaps.",
                  "JPEGs are already compressed, so DEFLATE removes little or no data while ZIP headers add overhead.",
                  "The Central Directory stores every photo twice.",
                  "Compression level 6 encrypts the image data."
                ],
                correctIndex: 1,
                explanation: "Pre-compressed formats have little redundancy left for DEFLATE, so the ZIP container metadata causes a minor net size increase."
              },
              {
                question: "Which compression level is fastest when bundling videos or existing ZIP files?",
                options: [
                  "Level 9 (Maximum)",
                  "Level 6 (Balanced)",
                  "Level 0 (STORE)",
                  "Level 1 (Fast)"
                ],
                correctIndex: 2,
                explanation: "STORE writes bytes directly into the ZIP container without spending CPU cycles trying to re-compress incompressible data."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
