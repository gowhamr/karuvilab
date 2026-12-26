import type { Metadata } from 'next';
import Link from 'next/link';
import { CATEGORIES } from '@/src/tool-registry';
import { ToolShell } from '@/components/ui/ToolShell';
import { generateToolMetadata } from '@/src/lib/seo';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';
import FileVaultClientWrapper from './FileVaultClientWrapper';

const toolId = 'file-vault';
const cat = CATEGORIES.find((c) => c.id === 'security');

export const metadata: Metadata = generateToolMetadata(toolId);

export default function Page() {
  return (
    <ToolShell
      title="Local Secure File Vault"
      description="Store AES-256-GCM encrypted files locally in an isolated IndexedDB vault (.kvenc v1) with PBKDF2 key derivation and backup export. Zero uploads."
      category={cat}
      toolId={toolId}
      content={{
        detailedDescription:
          'Local Secure File Vault lets you encrypt files in your browser using the .kvenc v1 format (AES-256-GCM with PBKDF2-SHA256 at 600,000 iterations) and store only the encrypted blobs inside an isolated IndexedDB database named karuvilab-vault (version 1). No uploads ever occur, and neither plaintext files nor passphrases are saved. Ordinary 7-day cache cleanup ignores karuvilab-vault, though Factory Reset or clearing browser site data removes all stored entries. Because the browser never saves your passphrase, losing it makes an entry permanently unrecoverable.',
        howTo: [
          'Choose a file (up to 250 MB) from your device using the file picker or drag-and-drop area.',
          'Optionally enter a short friendly label — avoid placing secrets, account numbers, or sensitive filenames here because the label is unencrypted metadata.',
          'Enter and confirm a strong passphrase, then click Encrypt & Save to Vault to derive an AES-256 key and store the .kvenc v1 blob in karuvilab-vault.',
          'To retrieve a file later, click Unlock & Download on its entry card and re-enter the exact passphrase to decrypt and download it.',
          'Use Export .kvenc Backup regularly to save encrypted copies outside your browser. Exported backups can be decrypted on any device via AES Encrypt / Decrypt.',
        ],
        useCases: [
          'Keeping encrypted copies of personal IDs, recovery codes, or tax PDFs accessible offline inside a single browser profile.',
          'Holding short-term encrypted scratch files without creating unencrypted copies in a cloud drive.',
          'Exporting portable .kvenc v1 backups that hide original filenames and MIME types in the outer header.',
          'Verifying file integrity automatically on every unlock through AES-256-GCM authentication tags.',
        ],
        examples: [
          {
            label: 'Recovery Codes Text File',
            input: 'backup-codes.txt (2 KB) + unique passphrase + optional label "Email Backup"',
            output: 'Opaque 24-hex ID entry storing a .kvenc v1 AES-256-GCM Blob in karuvilab-vault',
            description: 'Original filename and MIME type remain encrypted inside chunk 0; only the label and encrypted byte size appear in the vault list.',
          },
          {
            label: 'Portable Encrypted Backup',
            input: 'Stored vault entry -> Export .kvenc Backup',
            output: 'vault-<id>.kvenc encrypted archive ready for external USB or cloud backup',
            description: 'Decrypt the exported file later in the AES Encrypt / Decrypt tool (Decrypt File tab) with the original passphrase.',
          },
          {
            label: 'Tamper or Wrong Passphrase Check',
            input: 'Unlock & Download with an incorrect passphrase or modified byte',
            output: 'Authentication fails closed with no partial plaintext output downloaded',
            description: 'Per-chunk 128-bit GCM tags and AAD binding reject corrupted headers, reordered chunks, or wrong keys before emitting any file bytes.',
          },
        ],
        faq: [
          {
            question: 'Does KaruviLab upload my files or passphrases anywhere?',
            answer:
              'No. Encryption, key derivation, IndexedDB storage, backup export, and decryption run strictly inside your browser using the Web Crypto API. No file bytes or passphrases are transmitted to KaruviLab servers.',
          },
          {
            question: 'Is my vault deleted by the 7-day cache cleanup?',
            answer:
              'No. The vault lives in a dedicated IndexedDB database (karuvilab-vault, version 1), separate from karuvilab-db where cached files expire after 7 days. However, running Factory Reset, clearing site data in browser settings, or closing an incognito window will wipe the vault.',
          },
          {
            question: 'What metadata is visible without my passphrase?',
            answer:
              'Each IndexedDB record stores an opaque 24-hex-character ID, the encrypted blob size, a creation timestamp, and any optional friendly label you type. The original filename, MIME type, and file bytes are encrypted inside the .kvenc v1 payload.',
          },
          {
            question: 'What happens if I forget a passphrase?',
            answer:
              'That entry cannot be recovered. KaruviLab does not store passphrases, recovery keys, or backdoors. Store your passphrases in a dedicated password manager and export .kvenc backups to avoid browser-storage data loss.',
          },
          {
            question: 'How do I decrypt an exported .kvenc backup on another device?',
            answer:
              'Open the AES Encrypt / Decrypt tool at /security-tools/aes-encrypt-decrypt/, switch to the Decrypt File tab, select your exported vault-<id>.kvenc file, and enter the original passphrase.',
          },
        ],
        relatedTools: [
          'aes-encrypt-decrypt',
          'encrypted-zip',
          'hash-generator',
          'password-generator',
        ],
      }}
    >
      <FileVaultClientWrapper />

      <LearningHub
        title="How the Local Secure File Vault Works"
        description="A practical breakdown of browser-local IndexedDB isolation, the .kvenc v1 binary envelope, and realistic threat-model boundaries."
      >
        <LearningSection type="architecture" title="Isolated IndexedDB Storage">
          <p>
            Most browser utilities share a single cache database whose contents are pruned on a rolling schedule.
            This vault deliberately isolates encrypted blobs inside a dedicated IndexedDB database named{' '}
            <code>karuvilab-vault</code> (schema version <code>1</code>, object store <code>vault-entries</code>).
            Because it is separate from <code>karuvilab-db</code>, the platform&apos;s 7-day cache cleanup routine
            never deletes your vault records.
          </p>
          <p>
            Isolation does not mean permanence. Browsers still treat origin storage as user-clearable data:
            running KaruviLab&apos;s Factory Reset, clearing cookies and site data for this domain, exhausting
            device disk quota under browser storage pressure, or closing a private/incognito session can remove
            every entry at once. Treat the vault as convenient local encrypted storage paired with exported{' '}
            <code>.kvenc</code> backups, never as your sole copy of irreplaceable documents.
          </p>
        </LearningSection>

        <LearningSection type="security" title="What Is Encrypted — and What Is Not">
          <p>
            Before a single byte reaches IndexedDB, your browser encrypts both the file content and its inner
            metadata JSON (<code>name</code>, <code>mime</code>, and exact plaintext <code>size</code>) inside the{' '}
            <code>.kvenc v1</code> payload stream. Anyone inspecting the raw IndexedDB object store sees only:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>A randomly generated 24-character hexadecimal opaque ID.</li>
            <li>The approximate encrypted size (including header, framing, and 16-byte GCM tags per chunk).</li>
            <li>The Unix creation timestamp recorded when you saved the entry.</li>
            <li>Your optional friendly label, truncated to 80 characters.</li>
          </ul>
          <p>
            <strong>Label warning:</strong> The optional label is stored in plaintext so the entry list stays
            readable without asking for a passphrase on page load. Never write passwords, account IDs, legal
            names, or sensitive document titles into the label field.
          </p>
        </LearningSection>

        <LearningSection type="api" title="Key Derivation & Per-Chunk AEAD">
          <p>
            Each stored file uses its own independent encryption parameters rather than sharing one master vault
            key. When you click Encrypt &amp; Save, the Web Crypto API generates a fresh 16-byte random salt and
            12-byte base nonce via <code>crypto.getRandomValues()</code>, then runs <strong>PBKDF2-SHA256</strong>{' '}
            for <strong>600,000 iterations</strong> to derive a non-extractable 256-bit AES-GCM key.
          </p>
          <p>
            Payloads are split into 1 MiB framed chunks. For chunk index <code>i</code>, the nonce XORs{' '}
            <code>i</code> into the final 4 bytes of the base nonce so no nonce repeats within an envelope.
            Each chunk authenticates Additional Authenticated Data (AAD) containing the magic prefix, header bytes,
            chunk index, and an end-of-file flag. Reordering chunks, truncating the stream, appending trailing
            bytes, or flipping any header field causes decryption to fail closed before downloading plaintext.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Memory, Passphrase Loss & Portability">
          <p>
            JavaScript cannot guarantee instant physical zeroing of RAM after a string or <code>ArrayBuffer</code>{' '}
            is dereferenced. Clearing form inputs removes references from React state so the browser&apos;s garbage
            collector can reclaim them later, while keeping passphrases out of IndexedDB, <code>localStorage</code>,
            and URL parameters.
          </p>
          <p>
            If you forget a passphrase, no server or support path can recover the file. Always keep strong,
            unique passphrases in a password manager and export periodic <code>.kvenc</code> backups. Exported
            files are self-contained and can be decrypted anytime in{' '}
            <Link
              href="/security-tools/aes-encrypt-decrypt/"
              className="text-accent-text underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus rounded-sm"
            >
              AES Encrypt / Decrypt
            </Link>{' '}
            under the <strong>Decrypt File</strong> tab.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
            <QuizWidget
              question="Which piece of information is stored unencrypted in the karuvilab-vault IndexedDB index so the entry list can render without a passphrase?"
              options={[
                {
                  id: 'a',
                  text: 'The original filename and MIME type',
                  isCorrect: false,
                  explanation: 'Original filename, MIME type, and exact plaintext size are encrypted inside chunk 0 of the .kvenc v1 payload.',
                },
                {
                  id: 'b',
                  text: 'A derived PBKDF2 passphrase hash',
                  isCorrect: false,
                  explanation: 'Neither the passphrase nor any passphrase verifier hash is ever persisted in IndexedDB.',
                },
                {
                  id: 'c',
                  text: 'The optional friendly label, opaque ID, encrypted size, and timestamp',
                  isCorrect: true,
                  explanation: 'Correct. Those outer fields stay unencrypted so the vault can list entries safely, which is why you should never put secrets in the label.',
                },
                {
                  id: 'd',
                  text: 'The decrypted first 1 MiB preview chunk',
                  isCorrect: false,
                  explanation: 'Plaintext file bytes are never written to IndexedDB; only framed AES-256-GCM ciphertext blobs are stored.',
                },
              ]}
            />

            <QuizWidget
              question="Why does the .kvenc v1 format bind the header bytes, chunk index, and EOF flag into AES-GCM Additional Authenticated Data (AAD)?"
              options={[
                {
                  id: 'a',
                  text: 'To compress large files before storing them in IndexedDB',
                  isCorrect: false,
                  explanation: 'AAD is authenticated but not encrypted or compressed; .kvenc v1 does not compress payloads.',
                },
                {
                  id: 'b',
                  text: 'To detect header tampering, reordered chunks, or truncated streams during decryption',
                  isCorrect: true,
                  explanation: 'Correct. Any change to the outer header, chunk position, or final-chunk marker invalidates the 128-bit GCM tag so decryption fails closed.',
                },
                {
                  id: 'c',
                  text: 'To allow decrypting files without knowing the passphrase',
                  isCorrect: false,
                  explanation: 'AAD does not bypass key derivation; you still need the exact passphrase to derive the AES-256 key.',
                },
                {
                  id: 'd',
                  text: 'To prevent the browser from clearing IndexedDB during Factory Reset',
                  isCorrect: false,
                  explanation: 'AAD is a cryptographic integrity check inside each chunk and cannot override browser storage deletion or Factory Reset.',
                },
              ]}
            />
          </div>
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
