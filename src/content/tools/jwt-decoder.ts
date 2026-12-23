import { ToolContent } from '../../registry/types';

export const jwtDecoder: ToolContent = {
  detailedDescription:
    "Decode and inspect the header and payload sections of any JSON Web Token (JWT) locally in your browser, and optionally verify HMAC (HS256/HS384/HS512), RSA (RS/PS), or ECDSA (ES256/ES384/ES512) signatures using the Web Crypto API. This tool parses the Base64URL-encoded parts, evaluates expiration status, and displays JSON claims in a readable format.",
  howTo: [
    "Paste the full JWT string (three dot-separated parts) into the input field, or upload a .jwt file.",
    "The header and payload JSON are automatically decoded and displayed.",
    "Review the claims such as iss, exp, sub, and custom fields along with expiration and algorithm checks.",
    "Optionally enter an HMAC secret or SPKI PEM public key in Signature Verification and click Verify to validate the signature locally via Web Crypto.",
  ],
  faq: [
    {
      question: "Can this tool verify the JWT signature?",
      answer:
        "Yes, if you supply the matching HMAC secret (for HS256/HS384/HS512) or SPKI PEM public key (for RS256/RS384/RS512, PS256/PS384/PS512, or ES256/ES384/ES512). Verification runs locally in your browser using the Web Crypto API; decoding headers and payloads does not require a key.",
    },
    {
      question: "Is it safe to paste a production JWT here?",
      answer:
        "Decoding happens entirely in your browser — nothing is sent to a server. That said, treat JWTs like passwords; avoid pasting tokens with sensitive permissions into any third-party site.",
    },
    {
      question: "Why does the payload show an `exp` timestamp?",
      answer:
        "`exp` is a Unix timestamp (seconds since 1970-01-01 UTC). The tool converts it to a human-readable date for convenience.",
    },
    {
      question: "I see 'Invalid JWT format' — why?",
      answer:
        "A valid JWT must consist of exactly three Base64URL parts separated by dots. Ensure you copied the complete token without extra spaces or line breaks.",
    },
    {
      question: "Why is 'alg: none' flagged as unsafe?",
      answer:
        "Tokens declaring alg: none have no cryptographic signature, meaning anyone can modify the payload claims without detection. Production servers should reject unsigned JWTs.",
    },
  ],
  useCases: [
    "Inspecting token claims during API development and debugging",
    "Checking whether a JWT has expired",
    "Reading user roles and permissions embedded in a token",
    "Teaching JWT structure in a workshop or tutorial",
  ],
  examples: [
    {
      label: "Decode a sample JWT header",
      input: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.<payload>.<sig>",
      output: '{ "alg": "HS256", "typ": "JWT" }',
    },
    {
      label: "Verify an HS256 token locally",
      input: "JWT token + HMAC secret in Signature Verification",
      output: "Signature verified valid",
    },
    {
      label: "Detect an expired token",
      input: 'Payload containing { "exp": 1700000000 }',
      output: "Expiration Status: Expired with relative time and UTC timestamp",
    },
  ],
  commonErrors: [
    {
      error: "'Invalid JWT' with a token that looks correct",
      fix: "Remove any surrounding quotes or whitespace. Some tools wrap JWTs in quotes when copying.",
    },
    {
      error: "Payload shows garbled characters",
      fix: "The JWT may use a non-standard encoding. Ensure the token is a proper Base64URL string without standard Base64 `+` or `/` characters.",
    },
    {
      error: "`exp` claim shows a date in the past",
      fix: "The token has expired. Your application or server needs to issue a fresh token.",
    },
  ],
  alternatives: ["jwt.io", "token.dev", "CyberChef"],
};
