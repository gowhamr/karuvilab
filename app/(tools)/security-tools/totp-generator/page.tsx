import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import TotpGeneratorClientWrapper from "./TotpGeneratorClientWrapper";

const toolId = "totp-generator";
const cat = CATEGORIES.find((c) => c.id === "security");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function TotpGeneratorPage() {
  return (
    <ToolShell
      title="2FA TOTP / HOTP Generator"
      description="Generate ephemeral RFC 6238 TOTP and RFC 4226 HOTP 2FA codes locally using Web Crypto. Supports otpauth:// URIs and SHA-1/256/512 with zero storage."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription: `This ephemeral **2FA TOTP / HOTP Generator** computes one-time passwords directly inside your browser using the native **Web Crypto API** (\`crypto.subtle\` HMAC). It implements **RFC 4226 (HOTP)** counter-based tokens and **RFC 6238 (TOTP)** time-based tokens with support for \`SHA-1\`, \`SHA-256\`, and \`SHA-512\`, 6 to 8 digits, configurable periods between 5 and 300 seconds, and \`otpauth://\` URI parsing.

Engineers, QA testers, and security learners use this utility to verify authenticator integrations, test clock-skew or period edge cases, inspect \`otpauth://\` provisioning strings, and confirm HMAC outputs against the official RFC 4226 and RFC 6238 test vectors without installing extra CLI packages or trusting third-party web endpoints.

### Ephemeral Memory & Privacy Boundary
Every secret you enter lives solely in React component state for the lifetime of this tab. Nothing is written to \`localStorage\`, \`sessionStorage\`, IndexedDB, cookies, or any remote server, and no network requests are made to compute codes. Clicking **Clear State** drops the component state references immediately (note that JavaScript garbage-collection timing is controlled by the browser engine and cannot be guaranteed). For permanent personal or production MFA credentials, always use a dedicated authenticator app or hardware security key instead of any browser tab.`,
        howTo: [
          "Select **TOTP (RFC 6238)** for time-based rotating codes or **HOTP (RFC 4226)** for counter-based codes.",
          "Paste a Base32 secret key, import an `otpauth://` URI, click **Load RFC Test Vector**, or generate a random 160-bit ephemeral test secret.",
          "Adjust the hash algorithm (`SHA-1`, `SHA-256`, or `SHA-512`), digit length (`6`, `7`, or `8`), and period or counter value to match your verifier.",
          "Copy the current OTP code with one click, advance the HOTP counter if testing sequential tokens, and click **Clear State** when finished.",
        ],
        useCases: [
          "Verifying server-side TOTP/HOTP library outputs against RFC 6238 and RFC 4226 official test vectors.",
          "Inspecting `otpauth://` provisioning URIs before embedding them in QR codes for MFA onboarding.",
          "Testing 7-digit, 8-digit, SHA-256, and SHA-512 authenticator flows in staging environments.",
          "Teaching how Base32 decoding, 8-byte big-endian counters, and dynamic truncation produce 6-digit codes.",
        ],
        examples: [
          {
            label: "RFC 6238 SHA-1 Vector (T=59s)",
            input: "Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ · SHA-1 · 8 digits · 30s period",
            output: "94287082 (step counter 1, 1 second remaining)",
          },
          {
            label: "RFC 4226 HOTP Counter 0",
            input: "ASCII 12345678901234567890 (same Base32) · SHA-1 · 6 digits · counter 0",
            output: "755224",
          },
          {
            label: "otpauth:// Import",
            input: "otpauth://totp/App:user?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&algorithm=SHA256&digits=6&period=30",
            output: "Auto-selects TOTP, SHA-256, 6 digits, 30s period, issuer, and account label",
          },
        ],
        faq: [
          {
            question: "Are my TOTP secrets saved or uploaded anywhere?",
            answer:
              "No. Secrets stay strictly in React component state in memory for the current page session. No code is sent to a server and nothing is written to `localStorage`, IndexedDB, or cookies.",
          },
          {
            question: "What does Clear State actually do?",
            answer:
              "Clear State resets the secret, URI input, metadata, and generated code in component state immediately. Because JavaScript manages heap memory automatically, the exact instant the browser garbage collector reclaims prior strings is not guaranteed.",
          },
          {
            question: "Why might my TOTP code not match my phone's authenticator?",
            answer:
              "TOTP depends on your device's UTC clock. Even a 30-second clock drift moves the step counter by one window. Verify algorithm (`SHA-1`/`SHA-256`/`SHA-512`), digits, period, and system clock sync.",
          },
          {
            question: "What is the difference between TOTP and HOTP?",
            answer:
              "HOTP (RFC 4226) uses an incrementing event counter shared by client and server. TOTP (RFC 6238) replaces that counter with `floor(unixTimeSeconds / period)` so codes rotate automatically every 30 seconds by default.",
          },
          {
            question: "Should I store my real bank or email 2FA seeds in this tool?",
            answer:
              "No. This page is built for testing, debugging, and learning with ephemeral keys. Real recovery seeds belong in a trusted authenticator app, password manager with encrypted vaults, or hardware security key.",
          },
        ],
      }}
    >
      <TotpGeneratorClientWrapper />

      <LearningHub title="How RFC 4226 (HOTP) and RFC 6238 (TOTP) Work">
        <LearningSection type="algorithm" title="HMAC + Dynamic Truncation">
          <p>
            Both HOTP and TOTP decode a Base32 shared secret and compute an HMAC over an 8-byte
            big-endian integer counter. Next, <strong>dynamic truncation</strong> reads the low 4
            bits of the final HMAC byte as an offset (<code>0–15</code>), extracts 4 consecutive
            bytes, clears the top sign bit (<code>&amp; 0x7f</code>), and takes the result modulo{" "}
            <code>10^digits</code> with leading zeros preserved.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Why TOTP Uses UTC Floor Division">
          <p>
            In RFC 6238, the counter is <code>floor(unixTimestampSeconds / period)</code>. Because
            both the client and server measure UTC epoch time rather than local time zones, codes
            align globally as long as system clocks stay synchronized via NTP.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "What input does RFC 6238 TOTP feed into HMAC alongside the shared secret?",
              options: [
                "The user's local timezone string",
                "An 8-byte big-endian floor(unixTime / period) counter",
                "A random UUID generated each minute",
                "The Base32 padding characters",
              ],
              correctIndex: 1,
              explanation:
                "TOTP replaces HOTP's event counter with floor(unixTimestampSeconds / period) encoded as an 8-byte big-endian unsigned integer.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
