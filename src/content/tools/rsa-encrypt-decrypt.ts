import { ToolContent } from '../../registry/types';

export const rsaEncryptDecrypt: ToolContent = {
  detailedDescription: `
<p>The KaruviLab RSA Encrypt &amp; Decrypt tool performs browser-native asymmetric RSA-OAEP encryption and decryption using the Web Crypto API inside a dedicated worker thread. Operating 100% locally on your device with zero uploads or tracking telemetry, it encrypts short plaintext payloads with an SPKI RSA public key and decrypts Base64 ciphertext with the matching PKCS#8 private key.</p>

<p>Unlike symmetric ciphers where both sides share the same secret key, asymmetric RSA separates public encryption from private decryption:</p>
<ul>
  <li><strong>Two-Key Workflow:</strong> Encrypt data with anyone's <code>-----BEGIN PUBLIC KEY-----</code> (SPKI PEM) so only the holder of the paired <code>-----BEGIN PRIVATE KEY-----</code> (PKCS#8 PEM) can recover the original plaintext.</li>
  <li><strong>Selectable OAEP Digest Hash:</strong> Choose SHA-256 or SHA-512 Mask Generation / OAEP hashing to match your backend integration parameters.</li>
  <li><strong>Local Worker Execution:</strong> Keeps plaintext messages, ciphertext blobs, and sensitive private PEM keys strictly in isolated client memory.</li>
</ul>
`,
  howTo: [
    "Choose Encrypt with Public Key or Decrypt with Private Key from the workspace tabs.",
    "Paste an SPKI Public Key PEM (to encrypt) or a PKCS#8 Private Key PEM (to decrypt) and pick SHA-256 or SHA-512 as the OAEP Hash Algorithm.",
    "Enter your short plaintext payload (or Base64 ciphertext in Decrypt mode).",
    "Click RSA Encrypt or RSA Decrypt to compute the Base64 ciphertext or recovered plaintext cleanly.",
  ],
  faq: [
    {
      question: "Are my RSA private keys or decrypted messages sent to any server?",
      answer: "No. Web Crypto runs inside a local Web Worker directly in your browser—neither keys nor plaintext leave your device.",
    },
    {
      question: "Why is there a strict byte limit on how much text RSA-OAEP can encrypt?",
      answer: "Pure RSA encrypts a single padded block capped below the modulus size: with a 2048-bit key and SHA-256 OAEP overhead (66 bytes), maximum plaintext size is 190 bytes. Use RSA to encrypt a random AES key for large files (hybrid encryption).",
    },
    {
      question: "What PEM formats are supported?",
      answer: "This tool expects standard Web Crypto X.509 SPKI format (-----BEGIN PUBLIC KEY-----) for encryption and unencrypted PKCS#8 format (-----BEGIN PRIVATE KEY-----) for decryption.",
    },
    {
      question: "Why does decryption fail if the SHA-256 vs SHA-512 selection doesn't match?",
      answer: "RSA-OAEP padding encodes a digest of the label using the selected hash algorithm; encryption and decryption must use matching OAEP hashes.",
    },
    {
      question: "Why does encrypting the same text twice produce different ciphertext?",
      answer: "RSA-OAEP adds randomized seed padding on every operation (probabilistic encryption) so identical plaintexts never leak matching ciphertexts.",
    },
  ],
  useCases: [
    "Testing asymmetric RSA-OAEP interoperability with backend APIs and microservices.",
    "Encrypting short API secrets, webhook salts, or symmetric session keys using a recipient's public PEM.",
    "Verifying locally that an SPKI public key matches a stored PKCS#8 private key.",
    "Learning OAEP hash padding and modulus capacity constraints safely offline.",
  ],
  examples: [
    {
      label: "Short Secret Encryption (2048-bit + SHA-256)",
      input: "Mode: Encrypt | Plaintext: 'session-secret-key-9f2a' | Key: SPKI PEM",
      output: "256-byte ciphertext encoded as a 344-character Base64 string",
      description: "Randomized OAEP padding wraps the message safely under the 190-byte 2048-bit limit.",
    },
    {
      label: "Round-Trip Ciphertext Decryption",
      input: "Mode: Decrypt | Base64 Ciphertext + Matching PKCS#8 PEM + SHA-256",
      output: "Original 'session-secret-key-9f2a' plaintext restored locally",
      description: "Recovers plaintext only when private key and OAEP hash match encryption.",
    },
    {
      label: "Oversized Plaintext Rejection",
      input: "Mode: Encrypt | 300-character JSON block with 2048-bit key",
      output: "Worker error indicating payload exceeds OAEP modulus block capacity",
      description: "Demonstrates why real systems encrypt payloads with AES and wrap only the key with RSA.",
    },
  ],
  commonErrors: [
    {
      error: "Plaintext Too Large for RSA Modulus",
      fix: "Shorten input below the modulus capacity (max 190 bytes for 2048-bit + SHA-256) or switch to AES Encrypt / Decrypt for bulk messages.",
    },
    {
      error: "Pasting OpenSSH Keys (ssh-rsa) Instead of PEM SPKI / PKCS#8",
      fix: "Generate or export keys with -----BEGIN PUBLIC KEY----- and -----BEGIN PRIVATE KEY----- headers via RSA Key Generator.",
    },
  ],
  alternatives: ["AES Encrypt / Decrypt", "RSA Key Generator", "RSA Sign & Verify"],
};
