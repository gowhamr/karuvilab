import { ToolContent } from '../../registry/types';

export const urlEncoder: ToolContent = {
  detailedDescription: `
<p>The <strong>URL Encoder &amp; Decoder</strong> percent-encodes and decodes URLs, REST query parameters, and UTF-8 strings directly inside your browser while automatically parsing valid URLs into protocol, host, path, hash, and individual search parameters.</p>

<p>Everything processes completely client-side so staging API tokens, redirect URIs, and OAuth callback strings never touch external logging services.</p>
`,
  howTo: [
    "Choose Encode URI Component (for query values), Encode Full URI (preserves delimiters like :// and &), or Decode.",
    "Paste your URL or parameter string into the input box.",
    "Inspect the encoded/decoded output immediately along with the parsed URL component table when valid.",
    "Copy the result cleanly into your API client, codebase, or browser address bar.",
  ],
  examples: [
    {
      label: "Encode OAuth Redirect URL Parameter",
      input: "https://app.example.com/callback?next=/docs&tab=api",
      output: "https%3A%2F%2Fapp.example.com%2Fcallback%3Fnext%3D%2Fdocs%26tab%3Dapi",
      description: "Prevents nested '&' and '?' characters from breaking outer query strings.",
    },
    {
      label: "Decode UTF-8 Percent Sequences",
      input: "caf%C3%A9%20%E2%82%AC10",
      output: "café €10",
      description: "Restores multi-byte UTF-8 glyphs cleanly into readable text.",
    },
    {
      label: "Inspect Structured Query Parameters",
      input: "https://karuvilab.com/search?q=pdf+merge&sort=latest#top",
      output: "Protocol, Hostname, Pathname, Query Table, and Hash breakdown",
      description: "Splits noisy marketing/tracking URLs into clean key-value rows.",
    },
  ],
  faq: [
    {
      question: "When should I encode a full URL vs a query parameter component?",
      answer: "Use Encode Full URI (encodeURI) to keep structural characters like ://, ?, &, and = intact, and use Encode Component (encodeURIComponent) when embedding a value or URL inside a query parameter.",
    },
    {
      question: "Why do spaces sometimes appear as %20 vs '+'?",
      answer: "RFC 3986 path/URL percent-encoding uses %20, while legacy application/x-www-form-urlencoded form payloads encode spaces as '+' (so a literal plus sign must be encoded as %2B).",
    },
    {
      question: "Does this support emojis and non-ASCII scripts?",
      answer: "Yes. Characters outside ASCII are converted to UTF-8 byte sequences first and percent-encoded cleanly.",
    },
    {
      question: "What causes a URIError: URI malformed error on decode?",
      answer: "Dangling '%' characters not followed by two valid hexadecimal digits (or broken surrogate sequences) fail strict decodeURIComponent checks until fixed.",
    },
    {
      question: "Are pasted tokens or callback URLs uploaded anywhere?",
      answer: "No. Encoding, decoding, and URL parsing execute 100% locally in browser memory.",
    },
  ],
  useCases: [
    "Escaping webhook callback URLs and OAuth redirect_uri query parameters.",
    "Unpacking heavily encoded marketing or API request URLs during debugging.",
    "Inspecting individual query keys cleanly without server-side URL tools.",
  ],
  commonErrors: [
    {
      error: "Double-encoding producing %2520",
      fix: "Decode the string once before encoding again rather than passing already-encoded text through encodeURIComponent.",
    },
  ],
  alternatives: ["Base64 Encoder", "Slug Generator", "JWT Decoder"],
};
