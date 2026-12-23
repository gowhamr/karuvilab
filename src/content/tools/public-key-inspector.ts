import { ToolContent } from '../../registry/types';

export const publicKeyInspector: ToolContent = {
  detailedDescription: `
The Public Key Inspector parses X.509 SubjectPublicKeyInfo (SPKI) PEM and Base64 DER public keys directly inside your browser using ASN.1 decoding and Web Crypto SHA-256 hashing.

Quickly identify the key algorithm OID (such as rsaEncryption, ecPublicKey, or Ed25519), check DER byte and bit lengths, and compute a standardized SHA-256 fingerprint for certificate pinning, API verification, or audit logging without sending key material anywhere.
`,
  howTo: [
    "Paste an X.509 SPKI public key block (-----BEGIN PUBLIC KEY-----) or raw Base64 DER string into the editor.",
    "Click Inspect Public Key to decode the ASN.1 SubjectPublicKeyInfo structure locally.",
    "Review the algorithm OID, DER payload byte/bit size, and SHA-256 fingerprint.",
    "Use the Copy button to export the colon-delimited SHA-256 fingerprint."
  ],
  faq: [
    {
      question: "Is my public key uploaded or logged?",
      answer: "No. ASN.1 parsing and Web Crypto SHA-256 hashing execute locally inside your browser."
    },
    {
      question: "Which public key formats are supported?",
      answer: "X.509 SubjectPublicKeyInfo (SPKI) keys encoded as -----BEGIN PUBLIC KEY----- PEM or raw Base64/Hex DER bytes."
    },
    {
      question: "Does this support OpenSSH public keys (ssh-rsa / ssh-ed25519)?",
      answer: "No. Convert OpenSSH keys to SPKI PEM first (for example via ssh-keygen -e -m PKCS8) before inspecting."
    },
    {
      question: "How is the SHA-256 fingerprint computed?",
      answer: "The inspector computes the Web Crypto SHA-256 digest over the exact decoded SPKI DER byte sequence."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. All ASN.1 decoding and fingerprint checks function offline once loaded."
    }
  ],
  useCases: [
    "Computing SPKI SHA-256 hashes for HTTP public key pinning and TLS audit checks",
    "Verifying whether a PEM public key uses RSA, ECDSA, or EdDSA OIDs",
    "Inspecting DER byte lengths of exported public keys locally"
  ],
  examples: [
    {
      label: "RSA SPKI Public Key",
      input: "-----BEGIN PUBLIC KEY----- ... -----END PUBLIC KEY-----",
      output: "Algorithm: rsaEncryption | DER Payload Length + SHA-256 Fingerprint"
    },
    {
      label: "ECDSA P-256 Public Key",
      input: "-----BEGIN PUBLIC KEY----- (ecPublicKey) ...",
      output: "Algorithm: ecPublicKey | DER Payload Length + SHA-256 Fingerprint"
    },
    {
      label: "Ed25519 SPKI Key",
      input: "MCowBQYDK2VwAyEA...",
      output: "Valid SPKI | 44 Bytes (352 bits) + SHA-256 Fingerprint"
    }
  ]
};
