import { ToolContent } from '../../registry/types';

export const nanoidGenerator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab NanoID Generator creates compact, cryptographically random, URL-safe unique identifiers directly in your browser using the Web Crypto API (<code>crypto.getRandomValues</code>). Running 100% client-side with zero telemetry or server roundtrips, it eliminates modulo bias through bitmask rejection sampling across Default URL-safe, Alphanumeric, Lowercase Hex, and Numeric character sets.</p>

<p>Compared with 36-character UUIDv4 strings, NanoID packs equivalent entropy into just 21 characters using a 64-symbol URL-safe alphabet:</p>
<ul>
  <li><strong>Unbiased Random Mapping:</strong> Discards masked out-of-range random bytes via rejection sampling so non-power-of-two alphabets (such as 62 alphanumeric characters or 10 digits) keep a uniform probability distribution.</li>
  <li><strong>Flexible Length &amp; Batch Size:</strong> Generate 1 to 50 IDs at a time in lengths from 5 to 128 characters.</li>
  <li><strong>URL-Safe Character Set:</strong> Avoids <code>+</code>, <code>/</code>, and <code>=</code> padding so IDs drop cleanly into REST endpoints and filenames without percent-encoding.</li>
</ul>
`,
  howTo: [
    "Set your desired ID Length between 5 and 128 characters (default 21 matches UUIDv4 collision resistance).",
    "Choose Quantity (1 to 50) to generate single keys or batches.",
    "Pick an Alphabet Preset: Default URL-Safe, Alphanumeric, Lowercase Hex, or Numeric Only.",
    "Click Generate NanoIDs anytime for a fresh batch and copy individual IDs or all results at once.",
  ],
  faq: [
    {
      question: "Why use NanoID instead of UUIDv4?",
      answer: "A standard 21-character NanoID uses 64 symbols (6 bits per character = 126 bits of entropy) vs UUIDv4's 122 random bits across 36 hex characters, giving comparable collision safety in a 40% shorter URL-friendly string.",
    },
    {
      question: "How does this generator avoid modulo bias on numeric or alphanumeric alphabets?",
      answer: "Using randomByte % length favors lower characters whenever 256 isn't divisible by alphabet length. Bitmask rejection sampling discards masked bytes >= length cleanly.",
    },
    {
      question: "Are generated NanoIDs safe for tokens, invite slugs, or database primary keys?",
      answer: "Yes—when generated with sufficiently long length (e.g. 21+ characters on the 64-character URL-safe alphabet) via crypto.getRandomValues(), they provide high unpredictability.",
    },
    {
      question: "Does NanoID preserve chronological sort order?",
      answer: "No. Like UUIDv4, standard NanoID values are purely random. If you need time-sortable primary keys, consider UUIDv7 or ULID.",
    },
    {
      question: "Are generated IDs logged or sent to KaruviLab servers?",
      answer: "No. Entropy comes exclusively from your local browser CSPRNG and never leaves your tab.",
    },
  ],
  useCases: [
    "Generating short, hard-to-guess share slugs and invite codes for web apps.",
    "Assigning collision-resistant client IDs and request correlation keys in TypeScript services.",
    "Seeding QA fixtures with batch hexadecimal or numeric identifiers.",
    "Creating compact URL-safe filenames without percent-encoding headaches.",
  ],
  examples: [
    {
      label: "Default URL-Safe NanoID (21 chars)",
      input: "Length: 21 | Preset: Default URL-Safe (A-Za-z0-9_-) | Quantity: 1",
      output: "V1StGXR8_Z5jdHi6B-myT (21 URL-safe characters)",
      description: "Compact equivalent collision resistance to a 36-character UUIDv4.",
    },
    {
      label: "Batch Hexadecimal Tokens",
      input: "Length: 16 | Preset: Lowercase Hex (0-9a-f) | Quantity: 5",
      output: "Five 16-character lowercase hex identifiers (e.g. 4f8b21c09e3d7a12)",
      description: "Useful for trace IDs and compact checksum-style tags.",
    },
    {
      label: "Unbiased 6-Digit Numeric OTPs",
      input: "Length: 6 | Preset: Numeric Only (0-9) | Quantity: 5",
      output: "Five uniformly sampled 6-digit numeric strings",
      description: "Rejection sampling avoids over-representing digits 0–5 when sampling base-10.",
    },
  ],
  commonErrors: [
    {
      error: "Using Short 6–8 Character Numeric IDs Without Checking Collision Risk",
      fix: "Shorter lengths and smaller alphabets collide exponentially faster—use 21+ characters with the default 64-char alphabet for global uniqueness.",
    },
    {
      error: "Using Math.random() Instead of Web Crypto in Custom Scripts",
      fix: "Never substitute Math.random() for ID or token generation; always use crypto.getRandomValues().",
    },
  ],
  alternatives: ["UUID Generator", "Password Generator", "Luhn Validator"],
};
