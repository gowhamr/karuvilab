import type { Metadata } from 'next';
import { ToolShell } from '@/components/ui/ToolShell';
import PdfShareClientWrapper from './PdfShareClientWrapper';
import { generateToolMetadata } from '@/src/lib/seo';
import { CATEGORIES } from '@/src/tool-registry';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';

const toolId = 'pdf-share';
const cat = CATEGORIES.find((c) => c.id === 'pdf');

export async function generateMetadata(): Promise<Metadata> {
  return generateToolMetadata(toolId);
}

export default function Page() {
  return (
    <ToolShell
      toolId={toolId}
      title="PDF Share & Transfer"
      description="Prepare PDFs locally with optional metadata stripping, AES-256-GCM (.kvenc v1) encryption, QR checksum cards, KVA1 air-gap frames, and receiver verification."
      category={cat}
    >
      <PdfShareClientWrapper />

      <LearningHub
        title="How Safe Local PDF Handoff Works"
        description="Understanding checksums, authenticated encryption, PDF metadata boundaries, signaling infrastructure limits, and KVA1 air-gap framing."
      >
        <LearningSection type="security" title="Integrity Verification vs. Encryption">
          <p>
            A <strong>SHA-256 checksum</strong> and <strong>encryption</strong> solve two distinct
            security problems. Hashing computes a fixed 64-character hexadecimal fingerprint of a
            file&apos;s exact bytes. If a single bit changes in transit—because of a truncated
            download, a proxy rewrite, or deliberate tampering—the receiver&apos;s computed SHA-256
            will not match the sender&apos;s card or manifest. Hashing does not hide the document;
            anyone holding the PDF can still read it.
          </p>
          <p>
            <strong>AES-256-GCM encryption</strong> via KaruviLab&apos;s <code>.kvenc v1</code>{' '}
            envelope provides both confidentiality and authenticated tamper detection. It derives a
            key from your passphrase using PBKDF2-SHA256 (600,000 iterations by default), encrypts
            the filename, MIME type, and file bytes in framed chunks, and attaches a 16-byte GCM
            authentication tag to every chunk. Always share the passphrase over a different channel
            than the encrypted file itself (for example, send the <code>.pdf.kvenc</code> file by
            email and speak the passphrase by phone or Signal).
          </p>
        </LearningSection>

        <LearningSection type="api" title="Metadata Stripping Boundaries">
          <p>
            Many PDFs carry hidden tracking details inside two structures: the legacy{' '}
            <strong>Info dictionary</strong> (keys such as <code>/Author</code>,{' '}
            <code>/Title</code>, <code>/Subject</code>, <code>/Keywords</code>,{' '}
            <code>/Creator</code>, <code>/Producer</code>, <code>/CreationDate</code>, and{' '}
            <code>/ModDate</code>) and the catalog&apos;s <strong>XMP metadata stream</strong>{' '}
            (<code>/Metadata</code>), an XML payload describing editing history and software
            versions.
          </p>
          <p>
            Enabling metadata stripping in the Prepare tab creates a new scrubbed copy in a Web
            Worker while leaving your original file untouched. It deletes those eight standard Info
            keys and removes the XMP stream pointer. However, it does not remove EXIF data inside
            embedded photos, comments, annotations, form fields, embedded file attachments, or
            custom vendor Info keys. In addition, re-saving through <code>pdf-lib</code> writes a
            fresh PDF structure that may still include library defaults unless verified separately.
          </p>
        </LearningSection>

        <LearningSection type="architecture" title="Why Static Browser Apps Avoid Fake P2P Relays">
          <p>
            WebRTC can stream bytes directly between two browsers, yet browsers cannot magically
            discover each other&apos;s network addresses on the open internet. Establishing a remote
            peer-to-peer connection requires explicit <strong>signaling infrastructure</strong> to
            exchange SDP offers, answers, and ICE candidates, plus STUN servers for address
            discovery and often TURN relay servers when symmetric NATs or corporate firewalls block
            direct traffic.
          </p>
          <p>
            Because KaruviLab runs as a zero-upload, offline-capable static application without a
            hosted file-storage backend or signaling broker, this tool deliberately does not
            simulate a fake peer-to-peer link or silently upload documents to a relay. Instead, it
            prepares self-verifying artifacts you can transfer over any channel you already trust
            (USB drive, AirDrop, local share, email, or messaging app) and verify on arrival.
          </p>
        </LearningSection>

        <LearningSection type="standards" title="KVA1 Air-Gap Framing & Size Limits">
          <p>
            For tiny payloads up to <strong>256 KiB</strong> (for instance, a signed one-page receipt
            or encrypted key sheet), you can emit <strong>KVA1 air-gap text frames</strong>. Each
            line follows an 8-field pipe-delimited layout carrying a session ID, sequence number,
            frame kind (<code>M</code> for manifest, <code>D</code> for data), encoding (
            <code>B64</code> or <code>HEX</code>), byte length, IEEE 802.3 <strong>CRC-32</strong>{' '}
            checksum, and encoded payload.
          </p>
          <p>
            CRC-32 catches accidental copy-paste truncations or typos inside individual lines, while
            the manifest frame&apos;s SHA-256 verifies the reconstructed file end to end. Encoding
            adds overhead—roughly 33% for Base64 and 100% for hexadecimal—plus frame headers, so
            large PDFs quickly become hundreds of lines that are fragile to copy by hand. Above 256
            KiB, compress the document first or transfer the file directly alongside its QR checksum
            card.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Step-by-Step Handoff Workflow">
          <ol className="list-decimal list-inside space-y-2">
            <li>
              Select your PDF in the <strong>Prepare</strong> tab. The tool inspects the leading
              magic bytes (<code>%PDF-</code>) and streams a SHA-256 digest in a background Web
              Worker.
            </li>
            <li>
              Optionally strip standard Info/XMP metadata or wrap the document in an AES-256-GCM{' '}
              <code>.pdf.kvenc</code> envelope with a strong passphrase.
            </li>
            <li>
              Download the prepared file plus the verification manifest JSON (or save/photograph the
              QR checksum card, which encodes only <code>name</code>, <code>size</code>,{' '}
              <code>sha256</code>, and <code>encrypted</code>—never the raw PDF).
            </li>
            <li>
              On the receiving device, open the <strong>Verify</strong> tab, select the received
              file, paste the expected SHA-256 or upload the manifest JSON, and enter the passphrase
              if it is encrypted. Download only after confirming a <strong>MATCH</strong>.
            </li>
          </ol>
        </LearningSection>

        <LearningSection type="failures" title="Common Mistakes to Avoid">
          <ul className="list-disc list-inside space-y-2">
            <li>
              Sending the <code>.pdf.kvenc</code> file and its passphrase inside the same email or
              chat thread defeats the confidentiality benefit of encryption.
            </li>
            <li>
              Comparing a plaintext PDF&apos;s hash against an encrypted <code>.pdf.kvenc</code>{' '}
              file without decrypting produces a mismatch—encrypting wraps the bytes in a new
              authenticated envelope with its own SHA-256.
            </li>
            <li>
              Relying on file extensions alone misses spoofed or broken downloads. Checking magic
              bytes catches mismatched headers, and checking SHA-256 verifies every byte of the
              body.
            </li>
          </ul>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            question="Why does the QR Checksum Verification Card encode only JSON metadata (name, size, SHA-256, and encrypted flag) instead of the raw PDF bytes?"
            options={[
              {
                id: 'a',
                text: 'QR codes can store only plain URLs and reject binary documents entirely.',
                isCorrect: false,
                explanation:
                  'QR codes support binary/byte mode, but a single symbol holds at most ~3 KB—far smaller than typical PDFs.',
              },
              {
                id: 'b',
                text: 'A single QR code has a tiny capacity (~3 KB max), so storing a compact SHA-256 digest lets receivers verify arbitrarily large PDFs transferred over any channel.',
                isCorrect: true,
                explanation:
                  'Even a 100 MB PDF compresses to a 64-character SHA-256 fingerprint, keeping the QR symbol crisp, fast to scan, and safe to print or share out-of-band.',
              },
              {
                id: 'c',
                text: 'Putting the PDF inside the QR code would automatically upload it to KaruviLab servers.',
                isCorrect: false,
                explanation:
                  'KaruviLab processes files locally in your browser with zero uploads regardless of QR payload size.',
              },
              {
                id: 'd',
                text: 'SHA-256 digests decrypt the PDF automatically when scanned by a camera app.',
                isCorrect: false,
                explanation:
                  'SHA-256 is a one-way cryptographic hash for integrity verification; it cannot decrypt or reconstruct file contents.',
              },
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
