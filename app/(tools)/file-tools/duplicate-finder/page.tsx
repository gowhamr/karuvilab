import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import DuplicateFinderClientWrapper from "./DuplicateFinderClientWrapper";

const toolId = "duplicate-finder";
const cat = CATEGORIES.find((c) => c.id === "utilities");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function DuplicateFinderPage() {
  return (
    <ToolShell
      title="Duplicate File Finder"
      description="Find exact binary duplicate files across folders locally using a two-stage size filter and bounded-memory streaming SHA-256 hashing."
      category={cat}
      toolId={toolId}
    >
      <DuplicateFinderClientWrapper />

      <LearningHub title="Two-Stage Deduplication and Streaming SHA-256 Hashing">
        <LearningSection type="algorithm" title="Why Group by Byte Size First?">
          <p>
            Two files with different byte lengths can never be byte-for-byte identical. Grouping
            files by exact size first skips reading every unique-sized file from disk, avoiding
            massive I/O waste on large photo or backup folders. Only buckets with two or more
            same-size candidates proceed to SHA-256 hashing.
          </p>
        </LearningSection>

        <LearningSection type="architecture" title="Bounded-Memory 5 MiB Chunked Hashing">
          <p>
            Instead of calling <code>file.arrayBuffer()</code> on multi-gigabyte archives,{" "}
            <code>src/lib/duplicate-finder.ts</code> reads candidate files sequentially in 5 MiB{" "}
            <code>Blob.slice()</code> windows and feeds each chunk into{" "}
            <code>hash-wasm</code>&apos;s streaming SHA-256 state. Peak memory stays bounded to a
            single chunk regardless of file size, and cancellation is checked between chunks via{" "}
            <code>AbortSignal</code>.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Read-Only Safety">
          <p>
            Matching by filename alone risks false positives when distinct files share names like{" "}
            <code>IMG_0001.JPG</code>. Comparing full 256-bit SHA-256 digests avoids that trap.
            Because standard web browsers cannot delete arbitrary files on your drive, this tool
            reports exact paths and wasted bytes read-only so you can review before deleting in your
            OS file manager.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "Why does Duplicate File Finder skip hashing files with unique byte sizes?",
              options: [
                "Unique-sized files are always smaller than 5 MiB",
                "Two files of different byte lengths can never have identical binary contents",
                "SHA-256 fails on odd file sizes",
                "Folder picking ignores unique files",
              ],
              correctIndex: 1,
              explanation:
                "Exact duplicates always have the exact same byte length, so skipping unique sizes eliminates unnecessary disk reads and hashing.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
