import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import DevUtilitiesClientWrapper from "./DevUtilitiesClientWrapper";

const toolId = "dev-utilities";
const cat = CATEGORIES.find((c) => c.id === "developer");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function DevUtilitiesPage() {
  return (
    <ToolShell
      title="Dev Utilities Suite"
      description="Offline developer toolkit: SemVer 2.0.0 comparator & range matcher, Unix chmod calculator, client-side PII text redactor, and Unicode/Bidi Trojan-Source inspector."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription: `The **Dev Utilities Suite** combines four everyday engineering diagnostics in a single offline browser workspace: a **SemVer 2.0.0** parser, comparator, and range matcher; a bidirectional **Unix \`chmod\`** octal/symbolic calculator with \`setuid\`, \`setgid\`, and sticky bits; a client-side **PII Text Redactor** with Luhn-validated card matching; and a **Unicode / Invisible / Bidi Trojan-Source Inspector**.

Every engine runs purely in memory with zero external dependencies and zero server uploads. Paste production logs, package version constraints, file-mode strings, or suspicious source snippets to analyze or sanitize them locally before committing code or filing bug reports.`,
        howTo: [
          "Select one of the four tabs: **SemVer 2.0.0**, **Unix chmod**, **PII Redactor**, or **Unicode & Bidi**.",
          "In **SemVer 2.0.0**, enter Version A, Version B, and an optional range (`*`, `^`, `~`, `>=`, `<`, space-AND, `||`-OR) to check precedence and matches.",
          "In **Unix chmod**, edit either the octal string (`0755`, `4755`), symbolic string (`rwxr-xr-x` or 10-char `ls -l`), or permission matrix checkboxes, then copy the command.",
          "In **PII Redactor** or **Unicode & Bidi**, paste text or load a built-in sample, toggle categories or display filters, inspect the counts/table, and copy the cleaned output.",
        ],
        useCases: [
          "Checking whether a prerelease version satisfies a caret (`^`), tilde (`~`), or `||` dependency range under SemVer 2.0.0 rules.",
          "Converting between `ls -l` symbolic strings (including `s`/`S`/`t`/`T` special bits) and 4-digit octal `chmod` modes.",
          "Scrubbing emails, IPv4 addresses, API tokens (`ghp_`, `sk_live_`, `AKIA`, `xox*-`), and Luhn-valid payment cards from debug logs before pasting into tickets.",
          "Scanning pull requests, configs, or copied strings for hidden zero-width spaces and Unicode Bidi override/isolate Trojan-Source characters.",
        ],
        examples: [
          {
            label: "SemVer 2.0.0 Prerelease Precedence",
            input: "1.0.0-alpha.1 vs 1.0.0-alpha.beta vs 1.0.0",
            output: "1.0.0-alpha.1 < 1.0.0-alpha.beta < 1.0.0 (numeric < alphanumeric < release)",
          },
          {
            label: "Unix chmod Special Bits",
            input: "4755 / 1777",
            output: "rwsr-xr-x (setuid + exec) / rwxrwxrwt (sticky + exec)",
          },
          {
            label: "Unicode Bidi Inspection",
            input: "a\\u202Eb\\u200B😀",
            output: "UTF-16 length 5 · Code points 4 · UTF-8 bytes 11 · Flags U+202E (bidi-control), U+200B (zero-width)",
          },
        ],
        faq: [
          {
            question: "Does SemVer comparison treat build metadata (+build.123) as higher precedence?",
            answer:
              "No. Per SemVer 2.0.0 §11, build metadata is ignored when determining version precedence, so `1.0.0+a` and `1.0.0+b` compare equal.",
          },
          {
            question: "What is the difference between lowercase `s`/`t` and uppercase `S`/`T` in chmod?",
            answer:
              "Lowercase `s` or `t` means the special bit (`setuid`, `setgid`, or sticky) is set AND the underlying execute bit is set. Uppercase `S` or `T` means the special bit is set WITHOUT execute permission.",
          },
          {
            question: "Why didn't the PII Redactor mask a 16-digit number in my log?",
            answer:
              "Card candidates are checked with the Luhn Mod-10 checksum so arbitrary 16-digit reference IDs or timestamps aren't blindly redacted. Phone matching is regex best-effort and should always be reviewed manually.",
          },
          {
            question: "Why do JavaScript `.length` and UTF-8 bytes disagree for emojis?",
            answer:
              "JavaScript strings use UTF-16 code units, so supplementary-plane characters like `😀` take 2 code units (`.length === 2`), 1 Unicode code point, and 4 bytes in UTF-8.",
          },
          {
            question: "Does this suite send logs or code snippets to any server?",
            answer:
              "No. All four engines execute locally in your browser using pure TypeScript logic with zero external network calls.",
          },
        ],
      }}
    >
      <DevUtilitiesClientWrapper />

      <LearningHub title="Engineering Notes: SemVer, chmod, Luhn, and Trojan-Source">
        <LearningSection type="general" title="Trojan-Source Bidi Attacks (U+202A–202E, U+2066–2069)">
          <p>
            Unicode bidirectional override and isolate controls let attackers visually reorder
            tokens in editors and code-review UIs so source code looks benign while the compiler
            parses it in logical order. Inspecting code points reveals those hidden markers
            immediately.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Luhn Mod-10 Reduces False Positives">
          <p>
            Doubling every second digit from the right (subtracting 9 if &gt; 9) catches single-digit
            errors and most transpositions, allowing the PII redactor to mask real payment card
            numbers while leaving unrelated numeric IDs intact.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "In SemVer 2.0.0 §11, which version has HIGHER precedence?",
              options: ["1.0.0-alpha.1", "1.0.0-alpha.beta", "Both are equal", "Build metadata decides"],
              correctIndex: 1,
              explanation:
                "Numeric prerelease identifiers always have lower precedence than non-numeric identifiers, so 1.0.0-alpha.1 < 1.0.0-alpha.beta.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
