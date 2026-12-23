import { ToolContent } from '../../registry/types';

export const uuidGenerator: ToolContent = {
  detailedDescription: `
<p>The <strong>UUID Generator &amp; Validator</strong> generates cryptographically strong <strong>v4</strong>, time-ordered <strong>v7</strong>, Gregorian time-based <strong>v1</strong>, and deterministic SHA-1 namespace <strong>v5</strong> UUIDs—alongside format validation and multi-format rendering—completely inside your browser using <code>crypto.getRandomValues</code> and <code>crypto.subtle.digest</code>.</p>

<p>Switch cleanly between single generation, bulk generation (up to 5,000 IDs at once), and UUID structure/version validation while toggling output styles including standard lowercase hyphenated, <code>UPPERCASE</code>, compact hex (no dashes), curly braces <code>{...}</code>, and URN (<code>urn:uuid:...</code>).</p>
`,
  howTo: [
    "Choose Generate, Bulk Generate, or Validate across the workspace tabs.",
    "Select UUID Version 1, 4, 5 (with Namespace URL/DNS/OID/X500 + Name input), or 7.",
    "Pick your preferred formatting wrapper: standard, uppercase, no dashes, braces, or urn:uuid.",
    "Copy the generated UUID immediately or switch to Validate to check any 8-4-4-4-12 string and detect its version.",
  ],
  examples: [
    {
      label: "Sortable UUID v7 for Database Primary Keys",
      input: "Version: 7, Format: Standard",
      output: "019c...-7...-8...-... millisecond-ordered UUID with random tail",
      description: "Combines Unix ms timestamp sorting for B-tree indexes with cryptographic entropy.",
    },
    {
      label: "Deterministic UUID v5 from DNS + Domain",
      input: "Version: 5, Namespace: DNS, Name: example.com",
      output: "cfbff0d1-9375-5685-968c-48ce8b15ae17 (RFC binary namespace + name SHA-1)",
      description: "Produces repeatable namespace-bound IDs matching RFC 4122/9562 vectors.",
    },
    {
      label: "Generate Bulk URN Identifiers",
      input: "Tab: Bulk Generate, Count: 100, Version: 4, Format: urn",
      output: "100 unique urn:uuid:... lines ready to paste into seed scripts",
      description: "Seeds test fixtures quickly offline without hitting external APIs.",
    },
  ],
  faq: [
    {
      question: "When should I choose UUID v7 instead of UUID v4?",
      answer: "Use v7 for indexed relational database primary keys (such as Postgres B-trees) because its leading 48-bit millisecond timestamp keeps inserts append-friendly, whereas pure-random v4 inserts scatter across pages.",
    },
    {
      question: "Are generated v1 and v4/v7 IDs backed by Web Crypto?",
      answer: "Yes. Random payloads, clock sequences, and SHA-1 hashing (v5) use window.crypto.getRandomValues and crypto.subtle rather than insecure Math.random().",
    },
    {
      question: "Does UUID v5 follow binary RFC namespace encoding?",
      answer: "Yes. The 16-byte binary namespace UUID is concatenated with the UTF-8 name bytes before hashing with SHA-1 and applying v5/RFC variant bits.",
    },
    {
      question: "Is there a bulk generation limit?",
      answer: "Bulk generation caps safely between 1 and 5,000 UUIDs per click with periodic event-loop yields so browser tabs stay responsive.",
    },
    {
      question: "Are generated or validated UUIDs sent to any server?",
      answer: "Never. All random byte generation, hashing, and regex validation run 100% inside your browser.",
    },
  ],
  useCases: [
    "Seeding local SQL databases and fixture datasets offline.",
    "Choosing optimal UUID v4 vs time-ordered v7 identifiers during schema design.",
    "Validating API idempotency keys and detecting UUID version bits.",
  ],
  commonErrors: [
    {
      error: "Invalid UUID Format on Validation",
      fix: "Check that input uses 32 hex digits formatted as 8-4-4-4-12 with RFC version digit (1–5 or 7) and variant bits (8, 9, a, or b).",
    },
  ],
  alternatives: ["NanoID Generator", "Hash Generator", "HMAC Generator"],
};
