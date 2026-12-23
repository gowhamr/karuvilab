import { ToolContent } from '../../registry/types';

export const privateKeyChecker: ToolContent = {
  detailedDescription: `
The Private Key Checker inspects PKCS#8 and PKCS#1 private key structures entirely inside your browser without transmitting sensitive key material over the network.

Paste a PEM-armored private key or raw DER Base64 payload to validate its ASN.1 SEQUENCE structure, identify the cryptographic algorithm OID, verify DER byte and bit lengths, and compute its SHA-256 key digest fingerprint cleanly in local browser memory.
`,
  howTo: [
    "Paste a PKCS#8 (-----BEGIN PRIVATE KEY-----) or PKCS#1 (-----BEGIN RSA/EC PRIVATE KEY-----) PEM block into the input editor.",
    "Click Validate Private Key to decode the Base64 DER payload into an ASN.1 tree locally.",
    "Inspect the detected format, key algorithm, DER byte/bit size, and SHA-256 digest fingerprint.",
    "Copy the fingerprint directly for audit logs or certificate matching."
  ],
  faq: [
    {
      question: "Is my private key ever uploaded to a server?",
      answer: "No. Decoding, ASN.1 inspection, and SHA-256 digest computation run exclusively in your local browser memory via Web Crypto."
    },
    {
      question: "Which private key formats can I validate?",
      answer: "PKCS#8 unencrypted private keys (BEGIN PRIVATE KEY) and legacy PKCS#1 / SSLeay keys (BEGIN RSA PRIVATE KEY or BEGIN EC PRIVATE KEY) in PEM or Base64 DER format."
    },
    {
      question: "Does this check unlock encrypted private keys with a passphrase?",
      answer: "No. Encrypted PKCS#8 containers (BEGIN ENCRYPTED PRIVATE KEY) cannot reveal their inner algorithm OID without decryption."
    },
    {
      question: "How is the SHA-256 fingerprint calculated?",
      answer: "It hashes the decoded DER byte sequence using Web Crypto SHA-256 and formats the bytes as colon-separated uppercase hex."
    },
    {
      question: "Does this tool work offline?",
      answer: "Yes. After page load, all ASN.1 parsing and hashing run offline in your browser."
    }
  ],
  useCases: [
    "Verifying whether a key is PKCS#8 or legacy PKCS#1 before importing it into cloud/TLS tooling",
    "Checking private key bit length and OID metadata offline before deployment",
    "Comparing SHA-256 digests safely without pasting private keys into remote websites"
  ],
  examples: [
    {
      label: "PKCS#8 RSA Private Key",
      input: "-----BEGIN PRIVATE KEY----- ... -----END PRIVATE KEY-----",
      output: "Format: PKCS#8 | Algorithm: rsaEncryption | DER Length + SHA-256 Fingerprint"
    },
    {
      label: "Legacy PKCS#1 RSA Key",
      input: "-----BEGIN RSA PRIVATE KEY----- ... -----END RSA PRIVATE KEY-----",
      output: "Format: PKCS#1 / SSLeay | Algorithm: RSA/ECDSA Private Key"
    },
    {
      label: "ECDSA Private Key",
      input: "-----BEGIN PRIVATE KEY----- (ecPublicKey OID) ...",
      output: "Format: PKCS#8 | Algorithm: ecPublicKey"
    }
  ]
};
