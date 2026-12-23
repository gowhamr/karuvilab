import { ToolContent } from '../../registry/types';

export const rsaKeyGenerator: ToolContent = {
  detailedDescription: `
<p>The KaruviLab RSA Key Generator creates mathematically paired public (SPKI PEM) and private (PKCS#8 PEM) key pairs right inside your browser using the Web Crypto API inside a worker thread. Running 100% locally with zero network roundtrips or remote logging, it lets you pick modulus bit sizes from 1024 to 4096 bits and SHA-256 or SHA-512 parameters, inspect both generated keys, and download <code>.pem</code> files directly.</p>

<p>Generating cryptographic key pairs locally avoids server-side key escrow and network interception risks:</p>
<ul>
  <li><strong>Selectable Key Strength:</strong> Generate 1024-bit (legacy test), 2048-bit (industry baseline), 3072-bit, or 4096-bit RSA moduli cleanly.</li>
  <li><strong>Standard Web Crypto PEM Encoding:</strong> Outputs interoperable <code>-----BEGIN PUBLIC KEY-----</code> (SPKI) and <code>-----BEGIN PRIVATE KEY-----</code> (PKCS#8) blocks ready for OpenSSL, Node.js crypto, and KaruviLab RSA tools.</li>
  <li><strong>Zero Escrow Privacy:</strong> Keys exist strictly in local browser memory—never stored in IndexedDB or transmitted to any server.</li>
</ul>
`,
  howTo: [
    "Choose your target modulus Key Size (2048-bit recommended default, up to 4096-bit).",
    "Select SHA-256 or SHA-512 under Digest Hash.",
    "Click Generate RSA Keypair and wait briefly for Web Crypto prime generation inside the worker.",
    "Copy or download the Public Key (SPKI PEM) and Private Key (PKCS#8 PEM) directly to secure local storage.",
  ],
  faq: [
    {
      question: "Are my generated RSA private keys stored or transmitted anywhere?",
      answer: "No. Prime generation and ASN.1 DER/PEM serialization run entirely inside a browser worker—KaruviLab cannot see or recover generated keys.",
    },
    {
      question: "Which key size should I choose: 2048-bit or 4096-bit?",
      answer: "2048-bit is fast and meets standard security baselines for API signing and TLS/encryption workflows; 3072-bit or 4096-bit adds higher long-term security margin at the cost of slower generation and signing.",
    },
    {
      question: "Can I use these PEM keys directly with RSA Encrypt & Decrypt and RSA Sign & Verify?",
      answer: "Yes. Output keys use standard unencrypted SPKI and PKCS#8 PEM formatting compatible with browser Web Crypto tools as well as OpenSSL and Node.js.",
    },
    {
      question: "Why does generating a 4096-bit key take longer than 2048-bit?",
      answer: "RSA key generation searches for two large probable prime numbers (each half the bit length) via probabilistic primality testing, which scales nonlinearly with modulus size.",
    },
    {
      question: "Is there any risk sharing the Public Key vs the Private Key?",
      answer: "Share Public Key (SPKI) openly so others can verify signatures or encrypt messages to you, and guard Private Key (PKCS#8) strictly offline.",
    },
  ],
  useCases: [
    "Provisioning local asymmetric development keys for JWT RS256/RS512 test suites.",
    "Creating SPKI/PKCS#8 pairs for testing RSA encryption and signature verification workflows.",
    "Generating isolated test certificates/key fixtures inside air-gapped environments.",
    "Comparing generation latency between 1024, 2048, 3072, and 4096-bit moduli.",
  ],
  examples: [
    {
      label: "Standard 2048-Bit Key Pair",
      input: "Key Size: 2048-bit (Standard) | Digest: SHA-256",
      output: "SPKI public key PEM + PKCS#8 private key PEM ready for copy or .pem download",
      description: "Balanced key size suitable for RS256 JWT signing and local encryption tests.",
    },
    {
      label: "High-Assurance 4096-Bit Key Pair",
      input: "Key Size: 4096-bit (Maximum Security) | Digest: SHA-512",
      output: "rsa-4096-public.pem and rsa-4096-private.pem downloadable locally",
      description: "Longer prime pair suited for strict long-term asymmetric security requirements.",
    },
    {
      label: "Fast 1024-Bit Unit Test Fixture",
      input: "Key Size: 1024-bit (Legacy / Fast)",
      output: "Rapidly generated legacy key pair (use for local fixture testing only)",
      description: "Helpful for reproduction tests against older software specifications.",
    },
  ],
  commonErrors: [
    {
      error: "Using 1024-Bit Keys in Production Systems",
      fix: "1024-bit RSA is deprecated due to factoring advances—always deploy at least 2048-bit (or ECDSA P-256/Ed25519) in real production environments.",
    },
    {
      error: "Closing the Tab Before Downloading Your Private Key",
      fix: "Keys live only in ephemeral browser state for your safety; download both .pem files before leaving the page.",
    },
  ],
  alternatives: ["RSA Encrypt & Decrypt", "RSA Sign & Verify", "PEM Inspector"],
};
