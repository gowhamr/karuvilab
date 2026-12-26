import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import EncryptedZipClientWrapper from "./EncryptedZipClientWrapper";

const toolId = "encrypted-zip";
const cat = CATEGORIES.find((c) => c.id === "security");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function EncryptedZipPage() {
  return (
    <ToolShell
      title="Encrypted ZIP Prototype"
      description="Bundle files into a .zip.kvenc v1 AES-256-GCM encrypted container locally. Prototype format — not WinZip AES-256 or ZipCrypto. Zero server uploads."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription:
          "Encrypted ZIP Prototype packages multiple files or folders into a standard ZIP inside a browser Web Worker, then wraps the entire archive inside KaruviLab's .kvenc v1 AES-256-GCM authenticated envelope with PBKDF2-SHA256 (600,000 iterations). Because the ZIP itself is encrypted inside the container payload, both file contents and the Central Directory filename list remain confidential. This is explicitly a prototype .zip.kvenc v1 container—not standard WinZip AES-256 or PKWARE ZipCrypto—so desktop tools such as 7-Zip or macOS Archive Utility cannot open it directly.",
        howTo: [
          "Open the Create Encrypted Bundle tab and drop up to 500 files or add a folder (100 MB total input limit).",
          "Review the sanitized relative paths, choose an output base name and DEFLATE compression level (0 STORE, 1, 6, or 9).",
          "Enter and confirm a strong passphrase—no copy is stored anywhere, so losing it makes the bundle unrecoverable.",
          "Click Create Encrypted Bundle to build the ZIP and wrap it in a .zip.kvenc v1 envelope locally in Web Workers, then download the result.",
          "To inspect or extract a bundle later, switch to Open Encrypted Bundle, upload the .zip.kvenc file, enter the passphrase, and either download the decrypted .zip or safely extract individual files.",
        ],
        useCases: [
          "Bundling sensitive documents into a single encrypted file where filenames must stay hidden from cloud storage or email relays.",
          "Sharing multi-file archives between KaruviLab users without uploading plaintext to third-party web compressors.",
          "Testing chunked AES-256-GCM authenticated encryption combined with safe Central Directory zip-slip and zip-bomb inspection.",
          "Creating portable encrypted archives compatible with the Decrypt File tab in KaruviLab AES Encrypt / Decrypt.",
        ],
        examples: [
          {
            label: "Tax Documents Folder",
            input: "receipts/ (14 PDFs, 8.4 MB) + Store (0) + passphrase",
            output: "tax-2026.zip.kvenc (authenticated 1 MiB AES-256-GCM chunks)",
            description:
              "STORE skips wasted DEFLATE work on pre-compressed PDFs while hiding all 14 PDF filenames inside the encrypted envelope.",
          },
          {
            label: "Project Source Snapshot",
            input: "src/ (120 text files, 2.1 MB) + Balanced (6) + passphrase",
            output: "snapshot.zip.kvenc (~0.5 MB encrypted container)",
            description:
              "DEFLATE compresses repetitive source text before encrypting the ZIP stream and binding every chunk with AAD.",
          },
          {
            label: "Tampered Container Rejection",
            input: "Modified byte or wrong passphrase on Open Encrypted Bundle",
            output: "Decryption aborted before Central Directory inspection or download",
            description:
              "Per-chunk 128-bit GCM authentication tags fail closed on wrong keys, altered headers, reordered chunks, or trailing bytes.",
          },
        ],
        faq: [
          {
            question: "Can 7-Zip, WinRAR, or macOS Archive Utility open a .zip.kvenc file directly?",
            answer:
              "No. A .zip.kvenc file is KaruviLab's prototype .kvenc v1 envelope wrapping a standard ZIP archive. External archive utilities expect PKWARE ZipCrypto or WinZip AES-256 headers and cannot parse .kvenc v1. Use this tool's Open Encrypted Bundle tab or Decrypt File in AES Encrypt / Decrypt to recover the inner .zip first.",
          },
          {
            question: "Why does KaruviLab not offer standard WinZip AES-256 password-protected ZIPs here?",
            answer:
              "The project's existing ZIP engine (fflate) does not implement archive encryption. Adding true WinZip AES-256 compatibility requires a dedicated library such as @zip.js/zip.js and formal bundle-budget approval. Rather than shipping fake compatibility or broken ZipCrypto, this prototype honestly wraps a standard ZIP inside our audited Web Crypto AES-256-GCM envelope.",
          },
          {
            question: "Are filenames hidden inside a .zip.kvenc bundle?",
            answer:
              "Yes. Standard encrypted ZIPs leave the Central Directory filenames, timestamps, and file sizes visible in plaintext. Because .zip.kvenc encrypts the entire ZIP archive and places metadata (name, MIME type, size) inside chunk 0 of the encrypted stream, only the approximate total byte size and cryptographic parameters appear in the outer header.",
          },
          {
            question: "What happens if I forget my passphrase?",
            answer:
              "The bundle is permanently unrecoverable. KaruviLab does not store passphrases, recovery keys, or backups on any server or in browser storage.",
          },
          {
            question: "What safety limits protect my browser when creating or opening bundles?",
            answer:
              "Create enforces a maximum of 500 entries and 100 MB total input size to stay within mobile and desktop RAM budgets. Open validates the .kvenc header bounds before key derivation, then inspects the decrypted ZIP Central Directory for zip-slip traversal paths, absolute paths, POSIX symlinks, duplicates, and 100:1 expansion-ratio zip bombs before extracting.",
          },
        ],
      }}
    >
      <EncryptedZipClientWrapper />

      <LearningHub title="Why ZipCrypto Is Weak and How .zip.kvenc v1 Works">
        <LearningSection type="security" title="Why Traditional ZipCrypto Is Unsafe">
          <p>
            Legacy PKWARE ZipCrypto—still offered by some older tools as &ldquo;standard ZIP
            encryption&rdquo;—is cryptographically broken for sensitive data. It relies on a
            96-bit internal stream state initialized directly from the password, making it
            vulnerable to Biham–Kocher known-plaintext attacks (implemented by utilities such as{" "}
            <code>bkcrack</code>). If an attacker can guess as few as 12 consecutive bytes of
            plaintext—such as a standard PDF header, PNG signature, or boilerplate JSON—they can
            recover the internal keys and decrypt every file in the archive without knowing your
            password.
          </p>
          <p className="mt-2">
            ZipCrypto also provides no modern message authentication code (MAC) and relies only on
            a 1-byte check value plus an unauthenticated CRC-32, so attackers can flip bits or
            probe guesses quickly. Even worse, both ZipCrypto and standard WinZip AES-256 leave
            the ZIP Central Directory unencrypted: anyone inspecting the archive sees every
            filename, folder hierarchy, compressed size, and timestamp without a password.
          </p>
        </LearningSection>

        <LearningSection type="architecture" title="Honest Compatibility: No Fake WinZip AES-256">
          <p>
            KaruviLab builds standard ZIP archives in a Web Worker using <code>fflate</code>, a
            compact compression library that does not implement WinZip AES-256 or PKWARE archive
            encryption. Implementing true WinZip AE-2 compatibility would require adding a new
            dependency such as <code>@zip.js/zip.js</code> (with bundle-size approval in{" "}
            <code>BUNDLE_DECISIONS.md</code>) or authoring and auditing a custom ZIP crypto
            container writer.
          </p>
          <p className="mt-2">
            Rather than faking a password flag or claiming compatibility with 7-Zip and macOS
            Archive Utility, this tool labels its output explicitly as{" "}
            <strong>.zip.kvenc v1</strong>. It separates concerns cleanly: <code>fflate</code>{" "}
            handles STORE/DEFLATE packaging inside a worker, while Web Crypto API handles
            authenticated encryption via KaruviLab&apos;s shared <code>crypto-envelope</code>{" "}
            module. If you need standard interoperable AES-256 ZIP archives, use a vetted desktop
            utility such as 7-Zip until a standards-compliant browser engine is approved.
          </p>
        </LearningSection>

        <LearningSection type="standards" title="Inside the .zip.kvenc v1 Container">
          <p>
            Every <code>.zip.kvenc</code> file starts with a 5-byte ASCII magic header (
            <code>KVENC</code>), a 1-byte version (<code>0x01</code>), a 4-byte big-endian header
            length, and a JSON header containing only cryptographic parameters: algorithm (
            <code>AES-256-GCM</code>), KDF (<code>PBKDF2-SHA256</code>), iteration count (
            <code>600,000</code>), random 16-byte salt, random 12-byte base nonce, chunk size (1
            MiB), chunk count, and total plaintext byte length. No filename or MIME type leaks in
            the outer header.
          </p>
          <p className="mt-2">
            The inner plaintext stream starts with a length-prefixed JSON record holding the
            original archive name, <code>application/zip</code> MIME type, and exact byte size,
            followed immediately by the raw ZIP bytes. Each 1 MiB chunk is encrypted with a unique
            nonce derived by XORing the big-endian chunk index into the last 4 bytes of the base
            nonce, with Additional Authenticated Data (AAD) binding the magic bytes, version, full
            JSON header, chunk index, and an end-of-stream flag. Reordering chunks, editing KDF
            parameters, truncating the tail, or appending extra bytes causes authentication to fail
            closed.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Memory Boundaries, Zip Safety, and Tradeoffs">
          <p>
            Browser tabs run under tight RAM constraints, especially on mobile devices. Creating a
            bundle enforces a cap of 500 entries and 100 MB total input size so staging buffers,
            the compressed ZIP, and the chunked encryption output remain manageable in memory.
            Compression level <strong>0 (STORE)</strong> skips CPU-heavy DEFLATE passes for
            already-compressed files like PDFs, JPEGs, MP4s, and DOCX documents.
          </p>
          <p className="mt-2">
            When opening a bundle, decryption verifies every GCM tag before the archive reaches
            the ZIP inspector. The inspector parses the Central Directory without decompressing
            payloads, blocking zip-slip traversal paths (<code>..</code>), absolute paths, Windows
            drive letters, POSIX symlinks, duplicates, and expansion ratios above 100:1 (after a 1
            MB threshold). For unencrypted archives, use{" "}
            <Link href="/file-tools/zip-creator/" className="text-primary underline">
              ZIP Creator
            </Link>{" "}
            or{" "}
            <Link href="/file-tools/zip-extractor/" className="text-primary underline">
              ZIP Extractor
            </Link>
            ; for single-file encryption, try{" "}
            <Link href="/security-tools/aes-encrypt-decrypt/" className="text-primary underline">
              AES Encrypt / Decrypt
            </Link>{" "}
            or{" "}
            <Link href="/security-tools/file-vault/" className="text-primary underline">
              Local Secure File Vault
            </Link>
            .
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            question="Why does wrapping a ZIP inside a .kvenc v1 AES-256-GCM envelope protect metadata better than standard ZipCrypto or WinZip AES-256?"
            options={[
              {
                id: "a",
                text: "It compresses filenames using a secret Base64 alphabet that 7-Zip skips.",
                isCorrect: false,
                explanation:
                  "Encoding or obfuscation does not provide confidentiality; .kvenc uses real AES-256-GCM encryption over the entire ZIP bytes.",
              },
              {
                id: "b",
                text: "The entire ZIP—including its Central Directory filename list—is encrypted and authenticated inside the .kvenc payload stream.",
                isCorrect: true,
                explanation:
                  "Standard encrypted ZIPs expose filenames, sizes, and timestamps in the unencrypted Central Directory. Encrypting the whole ZIP inside .kvenc v1 keeps that metadata confidential and binds every chunk with GCM tags and AAD.",
              },
              {
                id: "c",
                text: "It uploads filenames to a browser-only server registry instead of storing them in the file.",
                isCorrect: false,
                explanation:
                  "KaruviLab processes everything strictly offline in your browser with zero server uploads.",
              },
              {
                id: "d",
                text: "It uses a 96-bit stream state derived without a salt so files open faster.",
                isCorrect: false,
                explanation:
                  "That describes legacy PKWARE ZipCrypto, which is vulnerable to known-plaintext attacks. .kvenc v1 derives a 256-bit AES key via PBKDF2-SHA256 (600,000 iterations) with a random 16-byte salt.",
              },
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
