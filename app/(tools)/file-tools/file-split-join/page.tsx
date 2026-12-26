import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import FileSplitJoinClientWrapper from "./FileSplitJoinClientWrapper";

const toolId = "file-split-join";
const cat = CATEGORIES.find((c) => c.id === "utilities")!;

export const metadata: Metadata = generateToolMetadata(toolId);

export default function FileSplitJoinPage() {
  return (
    <ToolShell
      title="File Split & Join"
      description="Split large files into SHA-256 verified binary chunks with a JSON manifest, or rejoin and verify split parts completely in your browser."
      category={cat}
      toolId={toolId}
    >
      <FileSplitJoinClientWrapper />

      <LearningHub title="How Binary File Splitting, Manifests, and SHA-256 Verification Work">
        <LearningSection type="architecture" title="Streaming Blob Slicing Inside Your Browser">
          <p>
            When you split a file locally, KaruviLab never uploads bytes to a server and never copies the
            entire input into a single contiguous memory buffer. Instead, the shared{" "}
            <code>file-split-join</code> engine iterates with <code>Blob.slice(offset, end)</code>, reading
            one fixed-size chunk at a time into an incremental <code>hash-wasm</code> SHA-256 hasher.
          </p>
          <p className="mt-2">
            Each slice receives its own independent SHA-256 digest while feeding the running full-file
            hasher. When you bundle all parts plus the manifest into a single downloadable archive, the ZIP
            is built inside a dedicated Web Worker using compression level <strong>0 (STORE)</strong> with
            transferred <code>ArrayBuffer</code>s (<code>PERF-02</code>) so the interface stays responsive.
          </p>
          <p className="mt-2">
            Browser tabs still operate within finite RAM budgets, so the tool enforces a{" "}
            <strong>250 MB</strong> input file limit, a minimum chunk size of{" "}
            <strong>1,024 bytes</strong>, and a cap of <strong>2,000 chunks</strong> per split operation.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Anatomy of a .kvsplit.json v1 Manifest">
          <p>
            Splitting a binary file into raw slices loses critical metadata unless you pair those slices
            with a manifest. Every split generates a <code>.kvsplit.json</code> (schema version{" "}
            <code>1</code>) document recording the sanitized original <code>fileName</code>,{" "}
            <code>mimeType</code>, exact <code>totalSize</code> in bytes, <code>totalSha256</code>,{" "}
            <code>chunkSize</code>, <code>chunkCount</code>, and an ordered <code>chunks</code> array.
          </p>
          <p className="mt-2">
            Part filenames are zero-padded sequentially (<code>.part001</code>, <code>.part002</code>,
            and wider when needed) so directory listings remain sorted naturally. During reassembly,{" "}
            <code>parseSplitManifest()</code> validates schema version, integer sizes, 64-character hex
            SHA-256 digests, contiguous chunk indices, and verifies that the sum of individual chunk sizes
            equals <code>totalSize</code> before reading any binary part.
          </p>
          <p className="mt-2">
            Because binary slicing operates strictly on raw bytes rather than file format headers, it
            works identically for backups, disk images, logs, videos, PDFs, or encrypted envelopes without
            altering a single bit of the original payload.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Integrity Checks vs. Confidentiality">
          <p>
            During a join, the engine rejects duplicate filenames, missing parts, unexpected extra files,
            and size mismatches before hashing. It then computes the SHA-256 digest of every individual
            chunk and confirms the final combined stream matches <code>totalSha256</code>. A single flipped
            bit caused by an interrupted transfer, faulty USB drive, or truncated attachment stops the join
            with a clear error naming the affected part.
          </p>
          <p className="mt-2">
            Keep an important distinction in mind: SHA-256 guarantees <strong>integrity</strong> against
            accidental corruption, not <strong>confidentiality</strong>. Raw split chunks remain readable
            (and unencrypted) if someone reconstructs or inspects them. To protect sensitive records,
            encrypt the file first with authenticated encryption such as AES-256-GCM before splitting.
          </p>
          <p className="mt-2">
            Likewise, because the manifest sits beside the parts, comparing <code>totalSha256</code>{" "}
            against a checksum shared over a separate trusted channel is necessary if you need protection
            against deliberate tampering of both the chunks and the manifest file.
          </p>
        </LearningSection>

        <LearningSection type="general" title="How to Use & Practical Scenarios" fullWidth>
          <ol className="list-decimal list-inside space-y-2 text-sm">
            <li>
              <strong>Select a file on the Split tab:</strong> Drop or pick any file up to 250 MB.
            </li>
            <li>
              <strong>Choose a chunk size preset:</strong> Pick 64 KB, 256 KB, 1 MB, 5 MB, or 10 MB based
              on attachment limits or transfer reliability. Smaller chunks produce more files and must stay
              at or below the 2,000-chunk ceiling.
            </li>
            <li>
              <strong>Split and download artifacts:</strong> Click <em>Split File</em> to compute per-part
              and total SHA-256 hashes. Save the <code>.kvsplit.json</code> manifest along with individual
              parts, or bundle everything into one uncompressed ZIP in a Web Worker.
            </li>
            <li>
              <strong>Rejoin and verify on the Join tab:</strong> Load the <code>.kvsplit.json</code>{" "}
              manifest, then add all <code>.partNNN</code> files. Review the live matched, missing, extra,
              and duplicate diagnostics, then click <em>Join &amp; Verify</em> to download the exact
              reconstructed file.
            </li>
          </ol>
          <p className="mt-3 text-sm">
            Common workflows include fitting a 120 MB archive under a 25 MB email attachment cap (using 10 MB
            chunks), verifying individual pieces after copying backups across unreliable flash media, and
            isolating which specific segment corrupted during a manual download instead of re-transferring
            the entire file.
          </p>
          <p className="mt-2 text-sm text-text-muted">
            Privacy notice: all slicing, manifest parsing, SHA-256 hashing, and reassembly execute locally
            in your browser session. No file bytes, names, or checksums are transmitted to a server.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            questions={[
              {
                question: "Why does the .kvsplit.json manifest store both per-chunk SHA-256 hashes and totalSha256?",
                options: [
                  "Per-chunk hashes encrypt each part independently with AES-256.",
                  "Per-chunk hashes pinpoint which exact part is corrupted during transfer, while totalSha256 verifies the final reassembled stream.",
                  "Browsers require two checksums before triggering Blob downloads.",
                  "totalSha256 compresses repeated bytes across chunks."
                ],
                correctIndex: 1,
                explanation: "Validating each slice isolates the exact damaged part, and checking totalSha256 guarantees the concatenated output matches the original file byte-for-byte."
              },
              {
                question: "What does splitting a file into .partNNN slices NOT provide by itself?",
                options: [
                  "Byte-exact reconstruction when combined in manifest order.",
                  "Detection of truncated or missing parts.",
                  "Confidentiality against someone reading the raw chunks.",
                  "Compatibility with arbitrary binary file types."
                ],
                correctIndex: 2,
                explanation: "Binary splitting and SHA-256 hashing ensure integrity, not secrecy. Sensitive files must be encrypted separately before splitting."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
