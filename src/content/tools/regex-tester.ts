import { ToolContent } from '../../registry/types';

export const regexTester: ToolContent = {
  detailedDescription: `
<p>The <strong>Regex Tester</strong> evaluates ECMAScript regular expressions in real time inside your browser with live match highlighting, capture-group extraction, find-and-replace preview, and a searchable library of over 100 common developer and regional validation patterns.</p>

<h3>State Machines &amp; Backtracking Safety (ReDoS)</h3>
<p>JavaScript's native <code>RegExp</code> engine runs on a backtracking NFA evaluator. Patterns containing nested quantifiers—such as <code>^([a-zA-Z0-9]+\\s?)+$</code>—can experience <strong>catastrophic backtracking</strong> on non-matching strings like 40 repeating <code>a</code> characters followed by <code>X</code>, expanding work exponentially toward O(2<sup>N</sup>) checks (e.g., 2<sup>40</sup> candidate splits) before failing. KaruviLab guards main-thread execution with safe zero-width match progression and match caps so your test workspace stays responsive.</p>

<h3>Greedy vs. Lazy Quantifiers</h3>
<p>Because <code>.*</code> is greedy by default, matching <code>&lt;div&gt;(.*)&lt;/div&gt;</code> on adjacent tags spans from the opening bracket of the first tag to the closing bracket of the last. Appending <code>?</code> makes it lazy (<code>.*?</code>) so each block stops at the first valid boundary.</p>
`,
  howTo: [
    "Type a JavaScript regular expression between the delimiter slashes in the Pattern field (or pick a preset from the pattern library).",
    "Toggle flags (g for global, i for case-insensitive, m for multiline, s for dotAll, u for Unicode).",
    "Paste sample content in Test String (up to 5MB) and switch between Match and Replace tabs as needed.",
    "Inspect inline highlights, match offsets, and indexed capture groups instantly in the Results panel.",
  ],
  examples: [
    {
      label: "Extract Date Capture Groups",
      input: "Pattern: (\\d{4})-(\\d{2})-(\\d{2}), Flags: g, Test: Release 2026-12-21",
      output: "1 match with Groups: $1=2026, $2=12, $3=21",
      description: "Captures ISO date components cleanly via parenthesized groups.",
    },
    {
      label: "Swap First/Last Name with Replace Mode",
      input: "Pattern: (\\w+)\\s(\\w+), Replace: $2, $1, Test: Ada Lovelace",
      output: "Lovelace, Ada",
      description: "Uses capture backreferences ($1, $2) directly inside the browser.",
    },
    {
      label: "Safe Zero-Width Global Matching",
      input: "Pattern: a* | Flags: g | Test: aba",
      output: "Every match step advances cleanly without hanging on empty matches",
      description: "Zero-width matches advance safely index-by-index without halting prematurely.",
    },
  ],
  faq: [
    {
      question: "Which regex flavor does this tester use?",
      answer: "It uses your browser's native ECMAScript JavaScript RegExp engine, including lookbehinds, named capture groups, dotAll (s), and Unicode property escapes (u).",
    },
    {
      question: "Is my test string uploaded to a server?",
      answer: "No. Pattern compilation, matching, and text replacement happen 100% locally in browser memory.",
    },
    {
      question: "Why does the global flag (g) matter?",
      answer: "Without g, evaluation stops after finding the first match. With g enabled, all matches across the test text are collected and highlighted.",
    },
    {
      question: "How are ReDoS or massive regex loops mitigated?",
      answer: "Input strings are capped at 5MB and match collection halts cleanly if a backtracking pattern exceeds execution guard limits.",
    },
    {
      question: "Can I load ready-made validation patterns?",
      answer: "Yes. Browse or search the 100+ pattern catalog below the workspace and click Insert Into Tester to load any regex with sample text.",
    },
  ],
  useCases: [
    "Verifying validation expressions for emails, URLs, semantic versions, and IDs before deployment.",
    "Testing capture groups and $1/$2 backreference replacements on real text fixtures.",
    "Inspecting greedy vs. lazy quantifier behavior live without spinning up a REPL.",
  ],
  commonErrors: [
    {
      error: "Invalid regex syntax error",
      fix: "Escape unescaped special characters like literal dots (\\.), slashes (\\/), or unclosed square brackets ([).",
    },
    {
      error: "Greedy wildcard captures too much text",
      fix: "Switch .* or .+ to lazy mode using .*? or .+? so matches stop at the earliest delimiter.",
    },
  ],
  alternatives: ["JSON Formatter", "Diff Checker", "Slug Generator", "URL Encoder"],
};
