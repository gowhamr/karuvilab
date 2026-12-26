import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import CsvStudioClientWrapper from "./CsvStudioClientWrapper";

const toolId = "csv-studio";
const cat = CATEGORIES.find((c) => c.id === "developer");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function CsvStudioPage() {
  return (
    <ToolShell
      title="CSV Studio & Data Profiler"
      description="Parse, validate RFC 4180 structure, profile missing values, sort, filter, clean duplicates, convert delimiters, and generate JSON or SQL INSERT statements locally."
      category={cat}
      toolId={toolId}
    >
      <CsvStudioClientWrapper />

      <LearningHub title="RFC 4180 CSV Parsing, Data Profiling, and Safe SQL Generation">
        <LearningSection type="architecture" title="Local Deterministic State-Machine Parser">
          <p>
            Splitting CSV lines with <code>string.split(&quot;,&quot;)</code> breaks as soon as a
            quoted field contains a comma, escaped double quote (<code>&quot;&quot;</code>), or
            embedded newline. KaruviLab&apos;s <code>src/lib/data-engine.ts</code> uses an
            explicit character state machine supporting custom delimiters (comma, tab, semicolon,
            pipe), CRLF/LF normalization, and ragged-row diagnostics.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Column Profiling & Missing Values">
          <p>
            Each column is scanned once to count blank cells, unique values, and inferred types (
            <code>number</code>, <code>boolean</code>, <code>date</code>, <code>string</code>, or{" "}
            <code>empty</code>). Numeric columns also report exact <code>min</code> and{" "}
            <code>max</code> bounds so anomalies jump out before import or charting.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Escaping Delimiters & SQL INSERT Statements">
          <p>
            Exported SQL uses ANSI double-quoted identifiers (escaping embedded <code>&quot;</code>{" "}
            as <code>&quot;&quot;</code>) and single-quoted string literals (escaping{" "}
            <code>&apos;</code> as <code>&apos;&apos;</code>). Always review generated statements
            for target dialect differences (such as MySQL backticks vs PostgreSQL quotes) and avoid
            blindly executing SQL generated from untrusted spreadsheets.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "Why does naive line.split(',') fail on real-world CSV files?",
              options: [
                "Commas are disallowed in UTF-8",
                "Quoted fields may legally contain commas, escaped quotes, and embedded newlines",
                "CSV headers must always be numeric",
                "Browsers strip commas on File.text()",
              ],
              correctIndex: 1,
              explanation:
                "RFC 4180 permits quoted fields containing delimiters, doubled quotes (\"\"), and newlines, requiring a stateful parser.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
