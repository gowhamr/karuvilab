import { ToolContent } from '../../registry/types';

export const rsaSignVerify: ToolContent = {
  detailedDescription: `
<p>The KaruviLab RSA Sign &amp; Verify tool generates and verifies cryptographic RSA digital signatures right inside your browser via Web Crypto worker execution. Operating 100% locally with zero uploads or tracking telemetry, it signs arbitrary UTF-8 messages with your PKCS#8 Private Key PEM (creating a portable Base64 signature) and verifies signature authenticity and integrity against any SPKI Public Key PEM.</p>

<p>Keeping signing and verification state isolated prevents accidental cross-mode key mix-ups while debugging webhooks and API tokens:</p>
<ul>
  <li><strong>RSASSA-PKCS1-v1_5 Signing:</strong> Signs payloads up to 5 MB using SHA-256 or SHA-512 digests cleanly inside the crypto worker.</li>
  <li><strong>Independent Sign &amp; Verify Key Fields:</strong> Private key input on the Generate Signature tab stays separate from Public key + Signature verification fields on Verify Signature.</li>
  <li><strong>Instant Tamper Detection:</strong> Any single-character change to message bytes, trailing whitespace, hash algorithm, or signature produces an immediate INVALID SIGNATURE alert.</li>
</ul>
`,
  howTo: [
    "Choose Generate Signature (signing with a Private Key PKCS#8 PEM) or Verify Signature (verifying with a Public Key SPKI PEM).",
    "Paste the PEM key and select the SHA-256 or SHA-512 Digest Hash Algorithm.",
    "Enter the Message / Data string (and paste the Base64 Signature if in Verify mode).",
    "Click Generate Signature or Verify Signature to view the Base64 signature or VALID / INVALID status.",
  ],
  faq: [
    {
      question: "Why must the digest hash (SHA-256 vs SHA-512) match between signing and verifying?",
      answer: "RSA signatures encode the digest algorithm identifier inside the signature padding—verifying a SHA-256 signature with SHA-512 selected will fail verification.",
    },
    {
      question: "Does RSA signing encrypt the message contents?",
      answer: "No. Digital signatures prove authorship (authenticity) and detect edits (integrity), while the message itself stays readable plaintext.",
    },
    {
      question: "Why does adding one trailing space invalidate a valid signature?",
      answer: "Cryptographic hashes are sensitive to every single byte—changing a newline or trailing space alters the digest completely, causing verification to return INVALID.",
    },
    {
      question: "Are my private signing keys transmitted outside my computer?",
      answer: "No. Signing and verification execute completely locally inside your browser worker via native Web Crypto.",
    },
    {
      question: "Can I verify signatures generated in OpenSSL or Node.js?",
      answer: "Yes, provided the signature uses RSASSA-PKCS1-v1_5 with SHA-256 or SHA-512 encoded in standard Base64, paired with an SPKI public key PEM.",
    },
  ],
  useCases: [
    "Signing JSON webhook payloads or license strings locally during backend QA.",
    "Verifying authenticity of signed plain-text releases and developer announcements.",
    "Debugging RS256 / RS512 key mismatches between public and private PEM files.",
    "Demonstrating non-repudiation and integrity checks offline.",
  ],
  examples: [
    {
      label: "Signing a Release Checksum Message",
      input: "Mode: Generate Signature | Hash: SHA-256 | Private PKCS#8 PEM + 'release-v2.1.0 sha256:abc123'",
      output: "Deterministic Base64 RSA signature copyable for distribution",
      description: "Proves anyone holding the matching public key can confirm authorship.",
    },
    {
      label: "Valid Public Key Verification",
      input: "Mode: Verify Signature | Exact message + Base64 signature + Matching SPKI Public PEM",
      output: "VALID SIGNATURE — signature matches message and public key digest",
      description: "Confirms zero tampering since signing.",
    },
    {
      label: "Tampered Payload Rejection",
      input: "Change one character in message and re-run Verify Signature",
      output: "INVALID SIGNATURE alert displayed immediately",
      description: "Shows exact cryptographic integrity enforcement.",
    },
  ],
  commonErrors: [
    {
      error: "Copying Message With Altered Line Endings (CRLF vs LF)",
      fix: "Ensure the verified string matches exact line breaks used at signing time; a single \\r difference invalidates the hash.",
    },
    {
      error: "Pasting a Private Key Into Verify Mode Instead of SPKI Public Key",
      fix: "Web Crypto verifyKey expects a public SPKI PEM (-----BEGIN PUBLIC KEY-----), not a private key.",
    },
  ],
  alternatives: ["RSA Key Generator", "RSA Encrypt & Decrypt", "HMAC Generator"],
};
