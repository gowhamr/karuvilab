import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import JwtSignerClientWrapper from "./JwtSignerClientWrapper";

const toolId = "jwt-signer";
const cat = CATEGORIES.find((c) => c.id === "security");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function JwtSignerPage() {
  return (
    <ToolShell
      title="JWT Signer"
      description="Sign RFC 7515 / RFC 7518 JSON Web Tokens locally with Web Crypto across HS256/384/512, RS256/384/512, PS256/384/512, and ES256/384/512. Ephemeral memory only with zero storage."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription: `This client-side **JWT Signer** produces signed JSON Web Signatures (JWS Compact Serialization) directly inside your browser using the native **Web Crypto API** (\`crypto.subtle\`). It implements the full 12-algorithm allowlist defined in **RFC 7515** and **RFC 7518**: symmetric **HMAC** (\`HS256\`, \`HS384\`, \`HS512\`), **RSA PKCS#1 v1.5** (\`RS256\`, \`RS384\`, \`RS512\`), **RSA-PSS** (\`PS256\`, \`PS384\`, \`PS512\`), and **ECDSA** (\`ES256\`, \`ES384\`, \`ES512\`).

Engineers, API developers, and QA teams use this utility to mint short-lived test tokens for staging services, verify \`kid\` header handling, test RSA-PSS salt lengths and ECDSA raw \`(r || s)\` signatures, and generate ephemeral asymmetric test key pairs whose matching SPKI public key can be copied or downloaded as a \`.pem\` file and checked immediately in KaruviLab's JWT Decoder.

### Algorithm Support & Signature Encoding
Every token is constructed from the exact ASCII signing input \`BASE64URL(header) + "." + BASE64URL(payload)\`. Symmetric modes use raw UTF-8 secret bytes imported into HMAC. RSA-PSS modes enforce salt lengths equal to the digest output (\`32\`, \`48\`, and \`64\` bytes for SHA-256, SHA-384, and SHA-512 respectively). ECDSA modes sign over curves **P-256**, **P-384**, and **P-521**; Web Crypto natively outputs fixed-width IEEE P1363 raw \`(r || s)\` bytes, which matches RFC 7518 JWS without ASN.1 DER transcoding. Any attempt to pass \`alg: "none"\` or override \`alg\`/\`typ\` through header extras is rejected.

### Ephemeral Memory & Privacy Boundary
Zero network requests are made and zero bytes are written to \`localStorage\`, \`sessionStorage\`, IndexedDB, or cookies. Secrets, PKCS#8 private keys, editable claims, and signed tokens reside strictly inside React component state for the lifetime of this tab. Clicking **Clear State** drops those component state references immediately (note that JavaScript garbage-collection timing is controlled by the browser engine and cannot be guaranteed). Never paste production signing keys on shared, managed, or untrusted devices.`,
        howTo: [
          "Choose one of the 12 supported RFC 7518 algorithms (`HS*`, `RS*`, `PS*`, or `ES*`) from the **Signing Algorithm** selector.",
          "Optionally enter a Key ID (`kid`) to include in the JOSE header alongside `alg` and `typ: \"JWT\"`.",
          "For HMAC (`HS256`/`HS384`/`HS512`), enter a shared secret or click **Random Secret** to generate 32 random bytes in memory. For asymmetric algorithms, paste an unencrypted PKCS#8 PEM private key (`BEGIN PRIVATE KEY`) or click **Generate Test Keypair**.",
          "Edit the JSON claims object, using **Set iat/exp (+1h)** to refresh standard issued-at and expiration timestamps or **Reset Sample** to restore defaults.",
          "Copy the live color-coded JWT (`header.payload.signature`), download or copy the matching SPKI public key if using a generated asymmetric pair to verify inside **JWT Decoder**, and click **Clear State** when done.",
        ],
        useCases: [
          "Minting temporary `RS256`, `PS256`, or `ES256` tokens with matching SPKI public keys to test API gateway JWT verification middleware.",
          "Verifying how backend services handle optional `kid` header lookups, missing claims, or custom authorization scopes.",
          "Comparing compact token sizes and signature formats across symmetric HMAC, RSA-PSS, and elliptic-curve ECDSA algorithms.",
          "Demonstrating JWS construction, Base64URL encoding, and the danger of unsigned `alg: \"none\"` tokens during security workshops.",
        ],
        examples: [
          {
            label: "HS256 Symmetric Test Token",
            input: "alg: HS256 · kid: hmac-test-1 · payload: { \"sub\": \"user_12345\", \"exp\": 1766810400 }",
            output: "Compact 3-part JWS signed with HMAC-SHA-256 over the ASCII header.payload input",
          },
          {
            label: "RS256 Asymmetric Ephemeral Pair",
            input: "alg: RS256 · Generate Test Keypair (2048-bit RSA PKCS#8 + SPKI)",
            output: "Signed JWT plus downloadable jwt-test-rs256-public.pem ready for JWT Decoder verification",
          },
          {
            label: "PS256 Probabilistic RSA-PSS",
            input: "alg: PS256 · PKCS#8 RSA key · saltLength: 32 bytes (SHA-256 digest length)",
            output: "Non-deterministic signature: signing identical payloads twice produces distinct valid signatures",
          },
          {
            label: "ES256 Elliptic Curve JWS",
            input: "alg: ES256 · PKCS#8 P-256 key · payload with iat/exp (+1h)",
            output: "Compact 64-byte IEEE P1363 raw (r || s) ECDSA signature encoded as Base64URL",
          },
        ],
        faq: [
          {
            question: "Are my secrets or private keys uploaded or saved in browser storage?",
            answer:
              "No. All signing and keypair generation happen locally through `crypto.subtle` with zero network requests. Nothing is persisted to `localStorage`, `sessionStorage`, IndexedDB, or cookies.",
          },
          {
            question: "What does Clear State guarantee?",
            answer:
              "Clear State immediately clears secret, private key, public key, `kid`, payload, and token references in React component state and cancels any in-flight signing write. Because JavaScript manages heap memory automatically, the exact instant the browser garbage collector reclaims prior strings is not guaranteed.",
          },
          {
            question: "Why is alg: \"none\" blocked?",
            answer:
              "Unsigned JWTs (`alg: \"none\"`) offer zero cryptographic integrity and are a well-known authentication bypass vector. This signer enforces an explicit 12-algorithm allowlist and rejects `alg: \"none\"` as well as any `alg` or `typ` overrides in header extras.",
          },
          {
            question: "Why does the tool reject PKCS#1 or SEC1 PEM private keys?",
            answer:
              "The browser Web Crypto API only imports asymmetric private keys in PKCS#8 format (`-----BEGIN PRIVATE KEY-----`). Legacy PKCS#1 (`BEGIN RSA PRIVATE KEY`), SEC1 (`BEGIN EC PRIVATE KEY`), and encrypted PKCS#8 keys must be converted to unencrypted PKCS#8 first — or use **Generate Test Keypair** for instant testing.",
          },
          {
            question: "Does signing encrypt the JWT payload?",
            answer:
              "No. JWS tokens are signed, not encrypted. Anyone who possesses the token can Base64URL-decode the header and payload JSON. Never put passwords, API secrets, or sensitive personal data inside standard JWT claims.",
          },
          {
            question: "How can I verify a token I signed here?",
            answer:
              "Copy the signed JWT and click **Verify in Decoder** to open KaruviLab's JWT Decoder. Paste the same HMAC secret (for `HS*`) or the copied/downloaded SPKI public key PEM (for `RS*`, `PS*`, or `ES*`) to verify the signature locally using Web Crypto.",
          },
        ],
      }}
    >
      <JwtSignerClientWrapper />

      <LearningHub
        title="How JWS Signing Works (RFC 7515 & RFC 7518)"
        description="Understand how the Web Crypto API constructs, signs, and serializes JSON Web Tokens across HMAC, RSA, RSA-PSS, and ECDSA."
      >
        <LearningSection type="algorithm" title="Compact Serialization Pipeline" fullWidth>
          <p>
            A signed JWT is a three-segment <strong>JWS Compact Serialization</strong>:{" "}
            <code>BASE64URL(header) + &quot;.&quot; + BASE64URL(payload) + &quot;.&quot; + BASE64URL(signature)</code>.
            Standard Base64 characters <code>+</code> and <code>/</code> are replaced with{" "}
            <code>-</code> and <code>_</code>, and trailing <code>=</code> padding is stripped so
            tokens remain safe in HTTP headers and query parameters. The cryptographic signature is
            always computed over the exact ASCII bytes of the first two encoded segments joined by a
            literal period — never over re-formatted JSON.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Algorithm Allowlists & alg: none">
          <p>
            Signature verification vulnerabilities frequently occur when servers trust the incoming
            token&apos;s <code>alg</code> header directly — allowing either unsigned{" "}
            <code>alg: &quot;none&quot;</code> tokens or symmetric/asymmetric confusion (verifying
            an HMAC token with an RSA public key string). This signer refuses{" "}
            <code>alg: &quot;none&quot;</code>, locks headers to an explicit 12-algorithm allowlist,
            and prevents overriding <code>alg</code> or <code>typ</code>.
          </p>
        </LearningSection>

        <LearningSection type="standards" title="PKCS#8, SPKI & IEEE P1363">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>PKCS#8 / SPKI:</strong> Web Crypto imports private keys as unencrypted PKCS#8 (
              <code>BEGIN PRIVATE KEY</code>) and exports public keys as SPKI (
              <code>BEGIN PUBLIC KEY</code>).
            </li>
            <li>
              <strong>RSA-PSS (PS*):</strong> RFC 7518 requires a salt length matching the hash
              digest size (32, 48, or 64 bytes).
            </li>
            <li>
              <strong>ECDSA (ES*):</strong> Web Crypto outputs raw fixed-width <code>(r || s)</code>{" "}
              coordinates (IEEE P1363), matching JWS directly rather than OpenSSL&apos;s ASN.1 DER
              encoding.
            </li>
          </ul>
        </LearningSection>

        <LearningSection type="failures" title="Common Signing Pitfalls">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Weak HMAC Secrets:</strong> Short passwords allow offline brute-forcing of{" "}
              <code>HS256</code> signatures. Generate at least 32 random bytes for SHA-256 HMAC.
            </li>
            <li>
              <strong>Pasting Private Keys Everywhere:</strong> Asymmetric algorithms let services
              verify with a public SPKI key while keeping the private key isolated to the issuer.
            </li>
            <li>
              <strong>Missing Expiration:</strong> Always set realistic <code>iat</code> and{" "}
              <code>exp</code> claims to limit token replay windows.
            </li>
          </ul>
        </LearningSection>

        <div className="md:col-span-2 lg:col-span-3 mt-4">
          <QuizWidget
            question="Why does ECDSA (ES256/ES384/ES512) signing via Web Crypto work directly with RFC 7518 JWTs without converting the signature format?"
            options={[
              {
                id: "a",
                text: "Web Crypto outputs IEEE P1363 raw (r || s) bytes, which is the exact format RFC 7518 specifies for JWS.",
                isCorrect: true,
                explanation:
                  "Correct. OpenSSL CLI often emits ASN.1 DER signatures that must be transcoded, whereas Web Crypto SubtleCrypto emits fixed-width raw (r || s) bytes matching RFC 7518 directly.",
              },
              {
                id: "b",
                text: "RFC 7518 ignores ECDSA signature bytes when alg is ES256.",
                isCorrect: false,
                explanation:
                  "Every JWS signature is cryptographically verified over the exact header.payload signing input.",
              },
              {
                id: "c",
                text: "ECDSA encrypts the payload JSON instead of producing a signature.",
                isCorrect: false,
                explanation:
                  "JWS provides integrity and authenticity only — never payload confidentiality.",
              },
            ]}
          />
        </div>
      </LearningHub>
    </ToolShell>
  );
}
