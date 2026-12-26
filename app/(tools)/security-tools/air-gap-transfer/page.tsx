import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import AirGapTransferClientWrapper from "./AirGapTransferClientWrapper";

const toolId = "air-gap-transfer";
const cat = CATEGORIES.find((c) => c.id === "security");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function AirGapTransferPage() {
  return (
    <ToolShell
      title="Air-Gap File Transfer (QR)"
      description="Transfer small files offline between devices using auto-advancing QR code sequences with KVA1 framing, per-frame CRC-32 error detection, and SHA-256 verification."
      category={cat}
      toolId={toolId}
    >
      <AirGapTransferClientWrapper />

      <LearningHub title="Optical Air-Gap Framing, QR Capacity, and Integrity Verification">
        <LearningSection type="architecture" title="Reusable KVA1 Frame Protocol">
          <p>
            Every QR frame carries a single line in KaruviLab&apos;s open <code>KVA1</code> text
            format: <code>KVA1|sessionId|seq/total|M|D|B64|len|crc32|payload</code>. Sequence{" "}
            <code>0</code> is the manifest frame containing file name, MIME type, byte length, total
            data frames, and the full SHA-256 digest; sequences <code>1..N</code> carry ordered
            Base64 data chunks.
          </p>
          <p className="mt-2">
            Because every frame is self-describing with its own sequence index, session ID, and
            IEEE 802.3 CRC-32 checksum, the receiver accepts frames in any order, skips duplicates,
            and rejects corrupted reads instantly. When multiple files are chosen, the sender
            bundles them locally using <code>fflate</code> inside a Web Worker; on receipt,{" "}
            <code>archive-security.ts</code> blocks zip-slip paths and zip-bomb ratios before
            exposing extracted files.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="QR Version 40 ECC-M Capacity Trade-offs">
          <p>
            At Error Correction Level <strong>M</strong> (15% recovery), a maximum-size Version 40
            QR code holds up to 2,331 byte-mode bytes. Including the <code>KVA1</code> header,{" "}
            <strong>1,500 raw bytes (~2,000 Base64 characters)</strong> is the upper practical limit
            per frame. Smaller frames (<strong>400–900 bytes</strong>) generate less dense modules
            that lock on dramatically faster under handheld camera glare and slight motion blur.
          </p>
        </LearningSection>

        <LearningSection type="security" title="Integrity vs Confidentiality">
          <p>
            CRC-32 detects accidental optical read errors, and SHA-256 verifies the final
            reassembled file matches the manifest emitted by the sender. However,{" "}
            <strong>KVA1 frames are not encrypted</strong>: anyone who records the QR display can
            reconstruct the file. For confidential transfers, encrypt the file first using
            KaruviLab&apos;s AES-256-GCM (<code>.kvenc v1</code>) tool, then transmit the encrypted
            container.
          </p>
          <p className="mt-2">
            Nothing leaves either device: QR rendering uses local <code>qrcode</code> canvases,
            camera decoding uses local <code>jsQR</code> inside the browser, and zero backend
            requests or cloud storage are used.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "Why does KVA1 include both per-frame CRC-32 and a final SHA-256 check?",
              options: [
                "To encrypt the file automatically with AES-256",
                "CRC-32 rejects corrupted QR scans immediately, while SHA-256 verifies the complete reassembled file matches the manifest",
                "To double the frame rate of getUserMedia()",
                "To bypass browser Permissions-Policy restrictions",
              ],
              correctIndex: 1,
              explanation:
                "CRC-32 catches single-frame optical errors right away so bad frames are never cached; SHA-256 confirms end-to-end integrity once all frames arrive.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
