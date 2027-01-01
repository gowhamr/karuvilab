"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileKey2,
  FileText,
  Info,
  Loader2,
  Lock,
  QrCode,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { CopyButton } from "@/components/ui/CopyButton";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { workerManager } from "@/src/workers/manager";
import { blobManager } from "@/src/lib/blob-manager";
import {
  KVENC_DEFAULT_ITERATIONS,
  KVENC_DEFAULT_MAX_FILE_BYTES,
  type KvencDecryptResult,
  type KvencEncryptResult,
} from "@/src/lib/crypto-envelope";
import {
  detectMagicSignature,
  MAGIC_HEADER_READ_BYTES,
} from "@/src/lib/file-magic";
import {
  encodeAirGapFrames,
  type AirGapEncodeResult,
  type AirGapEncoding,
} from "@/src/lib/text-airgap";
import { cn, dataUrlToBlob } from "@/src/lib/utils";
import { logger } from "@/src/lib/logger";
import { PdfShareP2PPanel } from "./PdfShareP2PPanel";

type ActiveTab = "prepare" | "verify" | "p2p";

interface MagicCheckResult {
  mime: string;
  ext: string[];
  label: string;
  isPdf: boolean;
  isKvenc: boolean;
}

interface VerificationManifest {
  v: 1;
  name: string;
  size: number;
  sha256: string;
  encrypted: boolean;
  metadataStripped?: boolean;
  originalSha256?: string;
  plaintextName?: string;
  plaintextSize?: number;
  plaintextSha256?: string;
}

interface PreparedPackage {
  blob: Blob;
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
  encrypted: boolean;
  metadataStripped: boolean;
  originalSha256: string;
  plaintextName: string;
  plaintextSize: number;
  plaintextSha256: string;
  iterations?: number;
  chunks?: number;
  qrPayloadJson: string;
  qrDataUrl: string;
  qrNameTruncated: boolean;
  manifest: VerificationManifest;
  manifestJson: string;
}

interface ParsedManifest {
  name?: string;
  size?: number;
  sha256: string;
  encrypted?: boolean;
  plaintextSha256?: string;
  originalSha256?: string;
  metadataStripped?: boolean;
}

interface VerifyOutcome {
  fileName: string;
  fileSize: number;
  isKvenc: boolean;
  envelopeSha256: string;
  decryptedBlob: Blob | null;
  decryptedName: string | null;
  decryptedMimeType: string | null;
  decryptedSize: number | null;
  decryptedSha256: string | null;
  expectedSha256: string;
  status: "match-file" | "match-plaintext" | "mismatch" | "no-expected";
  decryptError: string | null;
}

interface ProgressState {
  percent: number;
  message: string;
}

const TOOL_ID = "pdf-share";
const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MiB
const MAX_VERIFY_BYTES = 105 * 1024 * 1024; // Allow slight .kvenc envelope overhead above 100 MiB
const MAX_MANIFEST_BYTES = 64 * 1024; // 64 KiB
const AIRGAP_PDF_MAX_BYTES = 256 * 1024; // 256 KiB
const QR_NAME_MAX_CHARS = 120;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function sanitizeBaseName(name: string): string {
  const base = name.replace(/\\/g, "/").split("/").pop() ?? "document";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return cleaned || "document.pdf";
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

function isAbortLike(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!(err instanceof Error)) return false;
  return (
    err.name === "AbortError" ||
    err.message === "Task cancelled" ||
    /cancel(l)?ed|aborted/i.test(err.message)
  );
}

async function inspectMagicHeader(file: File): Promise<MagicCheckResult> {
  const slice = file.slice(0, MAGIC_HEADER_READ_BYTES);
  const bytes = new Uint8Array(await slice.arrayBuffer());
  const detected = detectMagicSignature(bytes);
  if (!detected) {
    return {
      mime: "unknown",
      ext: [],
      label: "Unrecognized header signature",
      isPdf: false,
      isKvenc: false,
    };
  }
  return {
    mime: detected.mime,
    ext: detected.ext,
    label: detected.label,
    isPdf: detected.mime === "application/pdf",
    isKvenc: detected.mime === "application/vnd.karuvilab.kvenc",
  };
}

function normalizeSha256Input(value: string): string {
  return value.trim().replace(/^sha-?256:\s*/i, "").replace(/\s+/g, "").toLowerCase();
}

function parseManifestJson(raw: string): ParsedManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Manifest file is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Manifest JSON must be an object.");
  }
  const rec = parsed as Record<string, unknown>;
  if (typeof rec.sha256 !== "string" || !SHA256_HEX_RE.test(rec.sha256.trim())) {
    throw new Error("Manifest JSON is missing a valid 64-character hex sha256 field.");
  }
  const out: ParsedManifest = {
    sha256: rec.sha256.trim().toLowerCase(),
  };
  if (typeof rec.name === "string" && rec.name.trim()) {
    out.name = sanitizeBaseName(rec.name);
  }
  if (typeof rec.size === "number" && Number.isInteger(rec.size) && rec.size >= 0) {
    out.size = rec.size;
  }
  if (typeof rec.encrypted === "boolean") {
    out.encrypted = rec.encrypted;
  }
  if (typeof rec.metadataStripped === "boolean") {
    out.metadataStripped = rec.metadataStripped;
  }
  if (typeof rec.plaintextSha256 === "string" && SHA256_HEX_RE.test(rec.plaintextSha256.trim())) {
    out.plaintextSha256 = rec.plaintextSha256.trim().toLowerCase();
  }
  if (typeof rec.originalSha256 === "string" && SHA256_HEX_RE.test(rec.originalSha256.trim())) {
    out.originalSha256 = rec.originalSha256.trim().toLowerCase();
  }
  return out;
}

export default function PdfShareClient() {
  const idPrefix = useId();
  const [activeTab, setActiveTab] = useState<ActiveTab>("prepare");

  // Prepare tab state
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceMagic, setSourceMagic] = useState<MagicCheckResult | null>(null);
  const [sourceSha256, setSourceSha256] = useState<string | null>(null);
  const [stripMetadata, setStripMetadata] = useState(false);
  const [encryptOutput, setEncryptOutput] = useState(false);
  const [prepPassphrase, setPrepPassphrase] = useState("");
  const [prepPassphraseConfirm, setPrepPassphraseConfirm] = useState("");
  const [showPrepPass, setShowPrepPass] = useState(false);
  const [prepProgress, setPrepProgress] = useState<ProgressState | null>(null);
  const [isPrepBusy, setIsPrepBusy] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [prepStatusMessage, setPrepStatusMessage] = useState<string>("");
  const [prepared, setPrepared] = useState<PreparedPackage | null>(null);
  const [airGapEncoding, setAirGapEncoding] = useState<AirGapEncoding>("B64");
  const [airGapResult, setAirGapResult] = useState<AirGapEncodeResult | null>(null);
  const [isAirGapBusy, setIsAirGapBusy] = useState(false);
  const [airGapError, setAirGapError] = useState<string | null>(null);
  const [isPrepDragging, setIsPrepDragging] = useState(false);

  // Verify tab state
  const [verifyFile, setVerifyFile] = useState<File | null>(null);
  const [verifyMagic, setVerifyMagic] = useState<MagicCheckResult | null>(null);
  const [expectedHashInput, setExpectedHashInput] = useState("");
  const [manifestMeta, setManifestMeta] = useState<ParsedManifest | null>(null);
  const [verifyPassphrase, setVerifyPassphrase] = useState("");
  const [showVerifyPass, setShowVerifyPass] = useState(false);
  const [verifyProgress, setVerifyProgress] = useState<ProgressState | null>(null);
  const [isVerifyBusy, setIsVerifyBusy] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifyOutcome, setVerifyOutcome] = useState<VerifyOutcome | null>(null);
  const [verifyStatusMessage, setVerifyStatusMessage] = useState<string>("");
  const [isVerifyDragging, setIsVerifyDragging] = useState(false);

  const prepAbortRef = useRef<AbortController | null>(null);
  const airGapAbortRef = useRef<AbortController | null>(null);
  const verifyAbortRef = useRef<AbortController | null>(null);
  const prepFileInputRef = useRef<HTMLInputElement>(null);
  const verifyFileInputRef = useRef<HTMLInputElement>(null);
  const manifestFileInputRef = useRef<HTMLInputElement>(null);
  const prepareTabRef = useRef<HTMLButtonElement>(null);
  const verifyTabRef = useRef<HTMLButtonElement>(null);
  const p2pTabRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return () => {
      prepAbortRef.current?.abort();
      airGapAbortRef.current?.abort();
      verifyAbortRef.current?.abort();
    };
  }, []);

  const isVerifyKvenc = useMemo(() => {
    if (!verifyFile) return false;
    return (
      Boolean(verifyMagic?.isKvenc) ||
      verifyFile.name.toLowerCase().endsWith(".kvenc")
    );
  }, [verifyFile, verifyMagic]);

  const cancelPrepareWork = useCallback(() => {
    prepAbortRef.current?.abort();
    prepAbortRef.current = null;
    airGapAbortRef.current?.abort();
    airGapAbortRef.current = null;
    setIsPrepBusy(false);
    setIsAirGapBusy(false);
    setPrepProgress(null);
    setPrepError("Operation cancelled.");
    setPrepStatusMessage("Prepare operation cancelled.");
  }, []);

  const cancelVerifyWork = useCallback(() => {
    verifyAbortRef.current?.abort();
    verifyAbortRef.current = null;
    setIsVerifyBusy(false);
    setVerifyProgress(null);
    setVerifyError("Verification cancelled.");
    setVerifyStatusMessage("Verification cancelled.");
  }, []);

  const handleSelectSourceFile = useCallback(async (file: File | null) => {
    prepAbortRef.current?.abort();
    airGapAbortRef.current?.abort();
    setPrepared(null);
    setAirGapResult(null);
    setAirGapError(null);
    setPrepError(null);
    setSourceSha256(null);
    setSourceMagic(null);

    if (!file) {
      setSourceFile(null);
      setPrepProgress(null);
      setIsPrepBusy(false);
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      setSourceFile(null);
      setPrepProgress(null);
      setIsPrepBusy(false);
      setPrepError(`File exceeds the 100 MiB limit (${formatBytes(file.size)} selected). Compress or split the PDF first.`);
      return;
    }

    const controller = new AbortController();
    prepAbortRef.current = controller;
    setSourceFile(file);
    setIsPrepBusy(true);
    setPrepProgress({ percent: 5, message: "Inspecting file header…" });
    setPrepStatusMessage("Inspecting file header and computing SHA-256 fingerprint.");

    try {
      const magic = await inspectMagicHeader(file);
      if (controller.signal.aborted) return;
      setSourceMagic(magic);
      if (!magic.isPdf) {
        setStripMetadata(false);
      }

      const hash = await workerOrchestrator.dispatch<string>(
        "generateFileHash",
        [file, "SHA-256", "hex"],
        undefined,
        (p) => {
          if (!controller.signal.aborted) {
            setPrepProgress({
              percent: Math.min(100, Math.max(0, p.percent)),
              message: p.message ?? "Computing SHA-256…",
            });
          }
        },
        controller.signal,
        true,
        2,
        110,
        120000
      );
      if (controller.signal.aborted) return;
      setSourceSha256(hash.toLowerCase());
      setPrepProgress(null);
      setPrepStatusMessage(
        magic.isPdf
          ? "Original PDF SHA-256 computed. Ready to prepare share package."
          : "Header does not match %PDF-. SHA-256 computed; review warning before proceeding."
      );
    } catch (err) {
      if (isAbortLike(err, controller.signal)) {
        if (!controller.signal.aborted) setPrepError("Operation cancelled.");
        setPrepStatusMessage("Hashing cancelled.");
      } else {
        const msg = getErrorMessage(err, "Failed to inspect or hash the selected file.");
        setPrepError(msg);
        setPrepStatusMessage(msg);
        logger.error("Failed to hash source file", {
          toolId: TOOL_ID,
          action: "selectSourceFile",
          error: err,
        });
      }
      setPrepProgress(null);
    } finally {
      if (prepAbortRef.current === controller) {
        prepAbortRef.current = null;
      }
      setIsPrepBusy(false);
    }
  }, []);

  const handlePreparePackage = useCallback(async () => {
    if (!sourceFile) {
      setPrepError("Select a PDF file first.");
      return;
    }
    if (encryptOutput) {
      if (!prepPassphrase) {
        setPrepError("Enter a passphrase to encrypt the output as .pdf.kvenc.");
        return;
      }
      if (prepPassphrase !== prepPassphraseConfirm) {
        setPrepError("Passphrase and confirmation do not match.");
        return;
      }
    }

    prepAbortRef.current?.abort();
    airGapAbortRef.current?.abort();
    const controller = new AbortController();
    prepAbortRef.current = controller;

    setIsPrepBusy(true);
    setPrepError(null);
    setPrepared(null);
    setAirGapResult(null);
    setAirGapError(null);
    setPrepProgress({ percent: 2, message: "Starting preparation…" });
    setPrepStatusMessage("Preparing share package locally in Web Workers.");

    try {
      let originalSha256 = sourceSha256;
      if (!originalSha256) {
        originalSha256 = (
          await workerOrchestrator.dispatch<string>(
            "generateFileHash",
            [sourceFile, "SHA-256", "hex"],
            undefined,
            (p) => {
              if (!controller.signal.aborted) {
                setPrepProgress({
                  percent: Math.round(Math.min(100, Math.max(0, p.percent)) * 0.25),
                  message: p.message ?? "Hashing original PDF…",
                });
              }
            },
            controller.signal,
            true,
            2,
            110,
            120000
          )
        ).toLowerCase();
        if (controller.signal.aborted) return;
        setSourceSha256(originalSha256);
      }

      let workingBlob: Blob = sourceFile;
      let workingName = sanitizeBaseName(sourceFile.name);
      let workingMime = sourceMagic?.isPdf ? "application/pdf" : sourceFile.type || "application/octet-stream";
      let workingSha256 = originalSha256;
      let didStripMetadata = false;

      if (stripMetadata) {
        if (!sourceMagic?.isPdf) {
          throw new Error("Metadata stripping requires a valid %PDF- file.");
        }
        setPrepProgress({ percent: 20, message: "Stripping standard Info & XMP metadata…" });
        const rawBuf = await sourceFile.arrayBuffer();
        if (controller.signal.aborted) return;
        const strippedBytes = await workerManager.setPdfMetadata(
          rawBuf,
          { clearAll: true },
          (p) => {
            if (!controller.signal.aborted) {
              setPrepProgress({
                percent: 20 + Math.round(Math.min(100, Math.max(0, p.percent)) * 0.25),
                message: p.message ?? "Scrubbing metadata…",
              });
            }
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        const copy = new Uint8Array(strippedBytes.byteLength);
        copy.set(strippedBytes);
        workingBlob = new Blob([copy], { type: "application/pdf" });
        const baseWithoutExt = workingName.replace(/\.pdf$/i, "");
        workingName = `${baseWithoutExt}.scrubbed.pdf`;
        workingMime = "application/pdf";
        didStripMetadata = true;

        workingSha256 = (
          await workerOrchestrator.dispatch<string>(
            "generateFileHash",
            [workingBlob, "SHA-256", "hex"],
            undefined,
            (p) => {
              if (!controller.signal.aborted) {
                setPrepProgress({
                  percent: 45 + Math.round(Math.min(100, Math.max(0, p.percent)) * 0.15),
                  message: p.message ?? "Hashing scrubbed PDF…",
                });
              }
            },
            controller.signal,
            true,
            2,
            110,
            120000
          )
        ).toLowerCase();
        if (controller.signal.aborted) return;
      }

      const plaintextName = workingName;
      const plaintextSize = workingBlob.size;
      const plaintextSha256 = workingSha256;

      let finalBlob: Blob = workingBlob;
      let finalName = workingName;
      let finalMime = workingMime;
      let finalSha256 = workingSha256;
      let iterations: number | undefined;
      let chunks: number | undefined;

      if (encryptOutput) {
        setPrepProgress({ percent: 55, message: "Encrypting as .pdf.kvenc (AES-256-GCM)…" });
        const encRes = await workerOrchestrator.dispatch<KvencEncryptResult>(
          "encryptFileEnvelope",
          [
            workingBlob,
            prepPassphrase,
            {
              fileName: workingName,
              mimeType: workingMime,
              iterations: KVENC_DEFAULT_ITERATIONS,
            },
          ],
          undefined,
          (p) => {
            if (!controller.signal.aborted) {
              setPrepProgress({
                percent: 55 + Math.round(Math.min(100, Math.max(0, p.percent)) * 0.3),
                message: p.message ?? "Encrypting…",
              });
            }
          },
          controller.signal,
          false,
          0,
          110,
          180000
        );
        if (controller.signal.aborted) return;
        finalBlob = encRes.blob;
        finalName = workingName.toLowerCase().endsWith(".pdf.kvenc")
          ? workingName
          : workingName.toLowerCase().endsWith(".pdf")
          ? `${workingName}.kvenc`
          : encRes.outputFileName;
        finalMime = "application/vnd.karuvilab.kvenc";
        iterations = encRes.header.iter;
        chunks = encRes.header.chunkCount;

        finalSha256 = (
          await workerOrchestrator.dispatch<string>(
            "generateFileHash",
            [finalBlob, "SHA-256", "hex"],
            undefined,
            (p) => {
              if (!controller.signal.aborted) {
                setPrepProgress({
                  percent: 85 + Math.round(Math.min(100, Math.max(0, p.percent)) * 0.1),
                  message: p.message ?? "Hashing encrypted envelope…",
                });
              }
            },
            controller.signal,
            true,
            2,
            115,
            120000
          )
        ).toLowerCase();
        if (controller.signal.aborted) return;
      }

      setPrepProgress({ percent: 96, message: "Generating QR checksum card…" });
      const qrNameTruncated = finalName.length > QR_NAME_MAX_CHARS;
      const qrName = qrNameTruncated ? finalName.slice(0, QR_NAME_MAX_CHARS) : finalName;
      const qrPayloadJson = JSON.stringify({
        name: qrName,
        size: finalBlob.size,
        sha256: finalSha256,
        encrypted: encryptOutput,
      });

      const qrDataUrl = await QRCode.toDataURL(qrPayloadJson, {
        type: "image/png",
        errorCorrectionLevel: "M",
        margin: 2,
        width: 280,
        color: {
          dark: "#0F172A",
          light: "#FFFFFF",
        },
      });
      if (controller.signal.aborted) return;

      const manifest: VerificationManifest = {
        v: 1,
        name: finalName,
        size: finalBlob.size,
        sha256: finalSha256,
        encrypted: encryptOutput,
        ...(didStripMetadata ? { metadataStripped: true, originalSha256 } : {}),
        ...(encryptOutput
          ? {
              plaintextName,
              plaintextSize,
              plaintextSha256,
            }
          : {}),
      };

      setPrepared({
        blob: finalBlob,
        name: finalName,
        mimeType: finalMime,
        size: finalBlob.size,
        sha256: finalSha256,
        encrypted: encryptOutput,
        metadataStripped: didStripMetadata,
        originalSha256,
        plaintextName,
        plaintextSize,
        plaintextSha256,
        ...(iterations !== undefined ? { iterations } : {}),
        ...(chunks !== undefined ? { chunks } : {}),
        qrPayloadJson,
        qrDataUrl,
        qrNameTruncated,
        manifest,
        manifestJson: JSON.stringify(manifest, null, 2),
      });
      setPrepProgress(null);
      setPrepStatusMessage(
        encryptOutput
          ? "Encrypted .kvenc package and QR checksum card ready."
          : "Verification manifest and QR checksum card ready."
      );
    } catch (err) {
      if (isAbortLike(err, controller.signal)) {
        setPrepError("Operation cancelled.");
        setPrepStatusMessage("Prepare operation cancelled.");
      } else {
        const msg = getErrorMessage(err, "Failed to prepare sharing package.");
        setPrepError(msg);
        setPrepStatusMessage(msg);
        logger.error("Failed to prepare PDF share package", {
          toolId: TOOL_ID,
          action: "preparePackage",
          error: err,
        });
      }
      setPrepProgress(null);
    } finally {
      if (prepAbortRef.current === controller) {
        prepAbortRef.current = null;
      }
      setIsPrepBusy(false);
    }
  }, [
    encryptOutput,
    prepPassphrase,
    prepPassphraseConfirm,
    sourceFile,
    sourceMagic,
    sourceSha256,
    stripMetadata,
  ]);

  const handleGenerateAirGap = useCallback(async () => {
    if (!prepared) return;
    if (prepared.size > AIRGAP_PDF_MAX_BYTES) {
      setAirGapError(
        `Prepared payload (${formatBytes(prepared.size)}) exceeds the 256 KiB KVA1 air-gap cap.`
      );
      return;
    }

    airGapAbortRef.current?.abort();
    const controller = new AbortController();
    airGapAbortRef.current = controller;

    setIsAirGapBusy(true);
    setAirGapError(null);
    setAirGapResult(null);
    setPrepStatusMessage("Encoding KVA1 air-gap text frames.");

    try {
      const ab = await prepared.blob.arrayBuffer();
      if (controller.signal.aborted) return;
      const result = await encodeAirGapFrames(new Uint8Array(ab), {
        fileName: prepared.name,
        mimeType: prepared.mimeType,
        encoding: airGapEncoding,
        maxInputBytes: AIRGAP_PDF_MAX_BYTES,
      });
      if (controller.signal.aborted) return;
      setAirGapResult(result);
      setPrepStatusMessage(
        `Generated ${result.frames.length} KVA1 frames (1 manifest + ${result.manifest.totalFrames} data).`
      );
    } catch (err) {
      if (isAbortLike(err, controller.signal)) {
        setAirGapError("Air-gap encoding cancelled.");
      } else {
        const msg = getErrorMessage(err, "Failed to encode KVA1 air-gap frames.");
        setAirGapError(msg);
        logger.error("Failed to encode KVA1 air-gap frames", {
          toolId: TOOL_ID,
          action: "generateAirGap",
          error: err,
        });
      }
    } finally {
      if (airGapAbortRef.current === controller) {
        airGapAbortRef.current = null;
      }
      setIsAirGapBusy(false);
    }
  }, [airGapEncoding, prepared]);

  const handleToggleStripMetadata = useCallback((checked: boolean) => {
    setStripMetadata(checked);
    setPrepared(null);
    setAirGapResult(null);
    setAirGapError(null);
  }, []);

  const handleToggleEncrypt = useCallback((checked: boolean) => {
    setEncryptOutput(checked);
    setPrepared(null);
    setAirGapResult(null);
    setAirGapError(null);
    if (!checked) {
      setPrepPassphrase("");
      setPrepPassphraseConfirm("");
    }
  }, []);

  const handleDownloadPreparedFile = useCallback(() => {
    if (!prepared) return;
    blobManager.download(prepared.blob, prepared.name);
  }, [prepared]);

  const handleDownloadManifest = useCallback(() => {
    if (!prepared) return;
    const blob = new Blob([prepared.manifestJson], { type: "application/json" });
    blobManager.download(blob, `${prepared.name}.manifest.json`);
  }, [prepared]);

  const handleDownloadQrPng = useCallback(() => {
    if (!prepared) return;
    const blob = dataUrlToBlob(prepared.qrDataUrl);
    blobManager.download(blob, `${prepared.name}.qr-checksum.png`);
  }, [prepared]);

  const handleDownloadAirGapTxt = useCallback(() => {
    if (!airGapResult || !prepared) return;
    const blob = new Blob([airGapResult.textBlock], { type: "text/plain;charset=utf-8" });
    blobManager.download(blob, `${prepared.name}.kva1.txt`);
  }, [airGapResult, prepared]);

  const handleSelectVerifyFile = useCallback(async (file: File | null) => {
    verifyAbortRef.current?.abort();
    setVerifyOutcome(null);
    setVerifyError(null);
    setVerifyMagic(null);
    setVerifyProgress(null);
    setIsVerifyBusy(false);

    if (!file) {
      setVerifyFile(null);
      return;
    }
    if (file.size > MAX_VERIFY_BYTES) {
      setVerifyFile(null);
      setVerifyError(`File exceeds the 105 MiB verification limit (${formatBytes(file.size)} selected).`);
      return;
    }

    setVerifyFile(file);
    try {
      const magic = await inspectMagicHeader(file);
      setVerifyMagic(magic);
      setVerifyStatusMessage(
        magic.isKvenc
          ? "Detected KaruviLab .kvenc v1 encrypted envelope."
          : magic.isPdf
          ? "Detected valid %PDF- header signature."
          : `Detected signature: ${magic.label}.`
      );
    } catch (err) {
      setVerifyError(getErrorMessage(err, "Could not read file header."));
    }
  }, []);

  const handleManifestFileUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    setVerifyError(null);
    if (file.size > MAX_MANIFEST_BYTES) {
      setVerifyError("Manifest JSON file exceeds 64 KiB limit.");
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseManifestJson(text);
      setManifestMeta(parsed);
      setExpectedHashInput(parsed.sha256);
      setVerifyOutcome(null);
      setVerifyStatusMessage("Loaded verification manifest JSON.");
    } catch (err) {
      setVerifyError(getErrorMessage(err, "Failed to read verification manifest JSON."));
    }
  }, []);

  const handleVerify = useCallback(async () => {
    if (!verifyFile) {
      setVerifyError("Select a received PDF or .kvenc file first.");
      return;
    }
    const normalizedExpected = normalizeSha256Input(expectedHashInput);
    if (normalizedExpected && !SHA256_HEX_RE.test(normalizedExpected)) {
      setVerifyError("Expected SHA-256 must be exactly 64 hexadecimal characters (or leave blank to only compute/decrypt).");
      return;
    }
    if (isVerifyKvenc && !verifyPassphrase && !normalizedExpected) {
      setVerifyError("Enter the decryption passphrase or an expected SHA-256 checksum.");
      return;
    }

    verifyAbortRef.current?.abort();
    const controller = new AbortController();
    verifyAbortRef.current = controller;

    setIsVerifyBusy(true);
    setVerifyError(null);
    setVerifyOutcome(null);
    setVerifyProgress({ percent: 5, message: "Computing received file SHA-256…" });
    setVerifyStatusMessage("Verifying received file integrity in Web Worker.");

    try {
      const envelopeSha256 = (
        await workerOrchestrator.dispatch<string>(
          "generateFileHash",
          [verifyFile, "SHA-256", "hex"],
          undefined,
          (p) => {
            if (!controller.signal.aborted) {
              setVerifyProgress({
                percent: isVerifyKvenc && verifyPassphrase
                  ? Math.round(Math.min(100, Math.max(0, p.percent)) * 0.35)
                  : Math.min(100, Math.max(0, p.percent)),
                message: p.message ?? "Computing SHA-256…",
              });
            }
          },
          controller.signal,
          true,
          2,
          120,
          120000
        )
      ).toLowerCase();
      if (controller.signal.aborted) return;

      let decryptedBlob: Blob | null = null;
      let decryptedName: string | null = null;
      let decryptedMimeType: string | null = null;
      let decryptedSize: number | null = null;
      let decryptedSha256: string | null = null;
      let decryptError: string | null = null;

      if (isVerifyKvenc && verifyPassphrase) {
        try {
          setVerifyProgress({ percent: 40, message: "Decrypting .kvenc v1 envelope…" });
          const decRes = await workerOrchestrator.dispatch<KvencDecryptResult>(
            "decryptFileEnvelope",
            [verifyFile, verifyPassphrase, { maxFileBytes: KVENC_DEFAULT_MAX_FILE_BYTES }],
            undefined,
            (p) => {
              if (!controller.signal.aborted) {
                setVerifyProgress({
                  percent: 40 + Math.round(Math.min(100, Math.max(0, p.percent)) * 0.45),
                  message: p.message ?? "Decrypting…",
                });
              }
            },
            controller.signal,
            false,
            0,
            120,
            180000
          );
          if (controller.signal.aborted) return;

          decryptedBlob = decRes.blob;
          decryptedName = decRes.fileName;
          decryptedMimeType = decRes.mimeType;
          decryptedSize = decRes.size;

          setVerifyProgress({ percent: 86, message: "Computing decrypted PDF SHA-256…" });
          decryptedSha256 = (
            await workerOrchestrator.dispatch<string>(
              "generateFileHash",
              [decRes.blob, "SHA-256", "hex"],
              undefined,
              (p) => {
                if (!controller.signal.aborted) {
                  setVerifyProgress({
                    percent: 86 + Math.round(Math.min(100, Math.max(0, p.percent)) * 0.14),
                    message: p.message ?? "Hashing decrypted PDF…",
                  });
                }
              },
              controller.signal,
              true,
              2,
              120,
              120000
            )
          ).toLowerCase();
          if (controller.signal.aborted) return;
        } catch (decErr) {
          if (isAbortLike(decErr, controller.signal)) {
            throw decErr;
          }
          decryptError = getErrorMessage(
            decErr,
            "Decryption failed. Confirm the passphrase and file integrity."
          );
        }
      }

      let status: VerifyOutcome["status"] = "no-expected";
      if (normalizedExpected) {
        if (envelopeSha256 === normalizedExpected) {
          status = "match-file";
        } else if (decryptedSha256 && decryptedSha256 === normalizedExpected) {
          status = "match-plaintext";
        } else {
          status = "mismatch";
        }
      }

      setVerifyOutcome({
        fileName: verifyFile.name,
        fileSize: verifyFile.size,
        isKvenc: isVerifyKvenc,
        envelopeSha256,
        decryptedBlob,
        decryptedName,
        decryptedMimeType,
        decryptedSize,
        decryptedSha256,
        expectedSha256: normalizedExpected,
        status,
        decryptError,
      });
      setVerifyProgress(null);
      setVerifyStatusMessage(
        status === "match-file" || status === "match-plaintext"
          ? "SHA-256 MATCH verified."
          : status === "mismatch"
          ? "SHA-256 MISMATCH detected."
          : decryptError
          ? `Checksum computed; decryption failed: ${decryptError}`
          : "SHA-256 checksum computed."
      );
    } catch (err) {
      if (isAbortLike(err, controller.signal)) {
        setVerifyError("Verification cancelled.");
        setVerifyStatusMessage("Verification cancelled.");
      } else {
        const msg = getErrorMessage(err, "Failed to verify received file.");
        setVerifyError(msg);
        setVerifyStatusMessage(msg);
        logger.error("Failed to verify received file", {
          toolId: TOOL_ID,
          action: "verifyFile",
          error: err,
        });
      }
      setVerifyProgress(null);
    } finally {
      if (verifyAbortRef.current === controller) {
        verifyAbortRef.current = null;
      }
      setIsVerifyBusy(false);
    }
  }, [expectedHashInput, isVerifyKvenc, verifyFile, verifyPassphrase]);

  const handleDownloadVerified = useCallback(() => {
    if (!verifyOutcome) return;
    if (verifyOutcome.decryptedBlob && verifyOutcome.decryptedName) {
      blobManager.download(verifyOutcome.decryptedBlob, verifyOutcome.decryptedName);
      return;
    }
    if (verifyFile) {
      blobManager.download(verifyFile, sanitizeBaseName(verifyFile.name));
    }
  }, [verifyFile, verifyOutcome]);

  const handleTabKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const order: ActiveTab[] = ["prepare", "verify", "p2p"];
      const currentIdx = order.indexOf(activeTab);
      let next: ActiveTab;
      if (e.key === "Home") next = "prepare";
      else if (e.key === "End") next = "p2p";
      else if (e.key === "ArrowRight") next = order[(currentIdx + 1) % order.length]!;
      else next = order[(currentIdx - 1 + order.length) % order.length]!;
      setActiveTab(next);
      if (next === "prepare") prepareTabRef.current?.focus();
      else if (next === "verify") verifyTabRef.current?.focus();
      else p2pTabRef.current?.focus();
    }
  }, [activeTab]);

  const onPrepDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsPrepDragging(false);
      const file = e.dataTransfer.files?.[0] ?? null;
      void handleSelectSourceFile(file);
    },
    [handleSelectSourceFile]
  );

  const onVerifyDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsVerifyDragging(false);
      const file = e.dataTransfer.files?.[0] ?? null;
      void handleSelectVerifyFile(file);
    },
    [handleSelectVerifyFile]
  );

  const canGenerateAirGap = Boolean(prepared && prepared.size <= AIRGAP_PDF_MAX_BYTES);

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      <div className="flex flex-wrap items-center gap-3 min-w-0 max-w-full">
        <PrivacyBadge message="Processed entirely in your browser — zero uploads" />
      </div>

      {/* Honest Scope Banner */}
      <section
        aria-label="Tool scope and privacy notice"
        className="w-full min-w-0 max-w-full rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="shrink-0 mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue/10 text-blue">
            <Info className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="text-sm sm:text-base font-bold text-text">
              Zero-upload local sharing prep — no server storage or fake P2P relay.
            </h2>
            <p className="text-xs sm:text-sm text-text-2 leading-relaxed">
              This workflow prepares files locally before you send them over your own channel
              (email, USB, AirDrop, chat, or LAN share): optionally strip standard Info/XMP
              metadata, optionally encrypt as an authenticated <code>.pdf.kvenc</code> envelope
              (AES-256-GCM, <code>.kvenc v1</code>), generate a crisp QR checksum verification
              card, or encode tiny PDFs (&le; 256 KiB) into <code>KVA1</code> air-gap text frames.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 min-w-0">
          <span className="text-xs font-semibold text-text-3 mr-1">Related prep tools:</span>
          <Link
            href="/pdf-tools/compress-pdf/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg px-3 text-xs font-semibold text-text hover:border-border-focus hover:text-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <span>Compress PDF</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/pdf-tools/merge-pdf/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg px-3 text-xs font-semibold text-text hover:border-border-focus hover:text-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <span>Merge PDF</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/pdf-tools/lock-unlock/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg px-3 text-xs font-semibold text-text hover:border-border-focus hover:text-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <span>Lock / Unlock PDF</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/pdf-tools/remove-metadata/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg px-3 text-xs font-semibold text-text hover:border-border-focus hover:text-blue transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <span>Inspect &amp; Strip Metadata</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Tablist */}
      <div
        role="tablist"
        aria-label="PDF share workflow mode"
        onKeyDown={handleTabKeyDown}
        className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface p-1.5 min-w-0 max-w-full"
      >
        <button
          ref={prepareTabRef}
          id={`${idPrefix}-tab-prepare`}
          type="button"
          role="tab"
          aria-selected={activeTab === "prepare"}
          aria-controls={`${idPrefix}-panel-prepare`}
          tabIndex={activeTab === "prepare" ? 0 : -1}
          onClick={() => setActiveTab("prepare")}
          className={cn(
            "flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-2 sm:px-3 py-2 text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
            activeTab === "prepare"
              ? "bg-blue text-light-text shadow-sm"
              : "text-text-2 hover:bg-hover hover:text-text"
          )}
        >
          <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Prepare</span>
        </button>
        <button
          ref={verifyTabRef}
          id={`${idPrefix}-tab-verify`}
          type="button"
          role="tab"
          aria-selected={activeTab === "verify"}
          aria-controls={`${idPrefix}-panel-verify`}
          tabIndex={activeTab === "verify" ? 0 : -1}
          onClick={() => setActiveTab("verify")}
          className={cn(
            "flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-2 sm:px-3 py-2 text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
            activeTab === "verify"
              ? "bg-blue text-light-text shadow-sm"
              : "text-text-2 hover:bg-hover hover:text-text"
          )}
        >
          <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Verify</span>
        </button>
        <button
          ref={p2pTabRef}
          id={`${idPrefix}-tab-p2p`}
          type="button"
          role="tab"
          aria-selected={activeTab === "p2p"}
          aria-controls={`${idPrefix}-panel-p2p`}
          tabIndex={activeTab === "p2p" ? 0 : -1}
          onClick={() => setActiveTab("p2p")}
          className={cn(
            "flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl px-2 sm:px-3 py-2 text-xs sm:text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
            activeTab === "p2p"
              ? "bg-blue text-light-text shadow-sm"
              : "text-text-2 hover:bg-hover hover:text-text"
          )}
        >
          <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Direct P2P</span>
        </button>
      </div>

      {/* PREPARE PANEL */}
      <div
        id={`${idPrefix}-panel-prepare`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-prepare`}
        hidden={activeTab !== "prepare"}
        className="w-full min-w-0 max-w-full space-y-6"
      >
        <div className="sr-only" aria-live="polite">
          {prepStatusMessage}
        </div>

        {/* File Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsPrepDragging(true);
          }}
          onDragLeave={(e) => {
            const related = e.relatedTarget as Node | null;
            if (related && e.currentTarget.contains(related)) return;
            setIsPrepDragging(false);
          }}
          onDrop={onPrepDrop}
          className={cn(
            "w-full min-w-0 max-w-full rounded-2xl border-2 border-dashed p-4 sm:p-6 transition-colors",
            isPrepDragging
              ? "border-border-focus bg-blue/10"
              : "border-border bg-surface"
          )}
        >
          <input
            ref={prepFileInputRef}
            id={`${idPrefix}-prep-file`}
            type="file"
            accept=".pdf,application/pdf"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void handleSelectSourceFile(file);
            }}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
            <div className="flex items-start gap-3 min-w-0">
              <div className="shrink-0 flex h-11 w-11 items-center justify-center rounded-xl bg-blue/10 text-blue">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold text-text break-words">
                  {sourceFile ? sourceFile.name : "Select a PDF to prepare for handoff"}
                </p>
                <p className="text-xs text-text-3">
                  {sourceFile
                    ? `${formatBytes(sourceFile.size)} · Original file remains untouched unless you export a derived copy.`
                    : "Drag and drop a PDF here or choose a file (max 100 MiB). Magic bytes (%PDF-) are checked locally."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => prepFileInputRef.current?.click()}
                disabled={isPrepBusy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue px-4 text-sm font-bold text-light-text hover:bg-blue-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{sourceFile ? "Change File" : "Choose PDF"}</span>
              </button>
              {sourceFile && !isPrepBusy && (
                <button
                  type="button"
                  onClick={() => void handleSelectSourceFile(null)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 text-sm font-semibold text-text hover:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Non-PDF Warning */}
        {sourceMagic && !sourceMagic.isPdf && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-text min-w-0 max-w-full"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-warning mt-0.5" aria-hidden="true" />
            <div className="min-w-0 space-y-1 text-xs sm:text-sm">
              <p className="font-bold">File header does not match %PDF- magic bytes</p>
              <p className="text-text-2 break-words">
                Detected signature: <strong>{sourceMagic.label}</strong> ({sourceMagic.mime}).
                PDF metadata stripping is disabled for non-PDF files. Verify this is the file you
                intend to hash or encrypt.
              </p>
            </div>
          </div>
        )}

        {/* Original File Digest Summary */}
        {sourceFile && sourceSha256 && (
          <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-3 min-w-0 max-w-full">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {sourceMagic?.isPdf ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                )}
                <h3 className="text-sm font-bold text-text">Original File SHA-256</h3>
              </div>
              <CopyButton text={sourceSha256} label="Copy SHA-256" />
            </div>
            <p className="rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text break-all select-all">
              {sourceSha256}
            </p>
            {sourceMagic?.isPdf && (
              <p className="text-xs text-text-3">
                Verified <code>%PDF-</code> header signature · {formatBytes(sourceFile.size)}
              </p>
            )}
          </div>
        )}

        {/* Options */}
        {sourceFile && (
          <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6 space-y-5 min-w-0 max-w-full">
            <h3 className="text-base font-bold text-text">Preparation Options</h3>

            {/* Optional Metadata Stripping */}
            <label
              htmlFor={`${idPrefix}-strip-meta`}
              className={cn(
                "flex min-h-11 items-start gap-3 rounded-xl border border-border bg-bg p-3.5 sm:p-4 cursor-pointer",
                !sourceMagic?.isPdf && "opacity-60 cursor-not-allowed"
              )}
            >
              <input
                id={`${idPrefix}-strip-meta`}
                type="checkbox"
                checked={stripMetadata}
                disabled={!sourceMagic?.isPdf || isPrepBusy}
                onChange={(e) => handleToggleStripMetadata(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 rounded-sm accent-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
              <span className="min-w-0 space-y-1">
                <span className="block text-sm font-bold text-text">
                  Strip standard PDF metadata (creates a scrubbed copy)
                </span>
                <span className="block text-xs text-text-3 leading-relaxed">
                  Deletes standard Info dictionary keys (Title, Author, Subject, Keywords,
                  Producer, Creator, CreationDate, ModDate) and the XMP <code>/Metadata</code>{" "}
                  stream. Original file stays untouched. Embedded image EXIF, annotations,
                  attachments, and custom keys are not removed, and <code>pdf-lib</code> re-saves
                  the document.
                </span>
              </span>
            </label>

            {/* Optional Encryption */}
            <div className="rounded-xl border border-border bg-bg p-3.5 sm:p-4 space-y-4 min-w-0">
              <label
                htmlFor={`${idPrefix}-encrypt-toggle`}
                className="flex min-h-11 items-start gap-3 cursor-pointer"
              >
                <input
                  id={`${idPrefix}-encrypt-toggle`}
                  type="checkbox"
                  checked={encryptOutput}
                  disabled={isPrepBusy}
                  onChange={(e) => handleToggleEncrypt(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded-sm accent-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <span className="min-w-0 space-y-1">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-text">
                    <Lock className="h-4 w-4 text-blue shrink-0" aria-hidden="true" />
                    <span>Encrypt as .pdf.kvenc (AES-256-GCM)</span>
                  </span>
                  <span className="block text-xs text-text-3 leading-relaxed">
                    Wraps the file inside a KaruviLab <code>.kvenc v1</code> envelope (PBKDF2-SHA256
                    with {KVENC_DEFAULT_ITERATIONS.toLocaleString()} iterations, per-chunk GCM tags,
                    confidential filename &amp; MIME). Share the passphrase over a separate channel.
                  </span>
                </span>
              </label>

              {encryptOutput && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border min-w-0">
                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor={`${idPrefix}-prep-pass`}
                      className="block text-xs font-bold text-text-2"
                    >
                      Passphrase
                    </label>
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        id={`${idPrefix}-prep-pass`}
                        type={showPrepPass ? "text" : "password"}
                        value={prepPassphrase}
                        disabled={isPrepBusy}
                        autoComplete="new-password"
                        onChange={(e) => {
                          setPrepPassphrase(e.target.value);
                          setPrepared(null);
                          setAirGapResult(null);
                        }}
                        placeholder="Strong shared passphrase"
                        className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-sm text-text placeholder:text-text-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPrepPass((v) => !v)}
                        aria-label={showPrepPass ? "Hide passphrase" : "Show passphrase"}
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-text-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                      >
                        {showPrepPass ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor={`${idPrefix}-prep-pass-confirm`}
                      className="block text-xs font-bold text-text-2"
                    >
                      Confirm Passphrase
                    </label>
                    <input
                      id={`${idPrefix}-prep-pass-confirm`}
                      type={showPrepPass ? "text" : "password"}
                      value={prepPassphraseConfirm}
                      disabled={isPrepBusy}
                      autoComplete="new-password"
                      onChange={(e) => {
                        setPrepPassphraseConfirm(e.target.value);
                        setPrepared(null);
                        setAirGapResult(null);
                      }}
                      placeholder="Re-enter passphrase"
                      className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-sm text-text placeholder:text-text-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => void handlePreparePackage()}
                disabled={isPrepBusy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-sm font-bold text-light-text hover:bg-blue-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                {isPrepBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {encryptOutput
                    ? "Encrypt & Generate QR Card"
                    : stripMetadata
                    ? "Scrub Metadata & Generate QR Card"
                    : "Generate QR Checksum Card"}
                </span>
              </button>

              {isPrepBusy && (
                <button
                  type="button"
                  onClick={cancelPrepareWork}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-error/40 bg-error/10 px-4 text-sm font-bold text-error hover:bg-error/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Prepare Progress */}
        {prepProgress && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-border bg-surface p-4 space-y-2 min-w-0 max-w-full"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-text-2">
              <span className="truncate">{prepProgress.message}</span>
              <span className="font-mono shrink-0">{prepProgress.percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={prepProgress.message}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.max(0, Math.round(prepProgress.percent)))}
              className="h-2 w-full overflow-hidden rounded-full bg-bg"
            >
              <div
                className="h-full rounded-full bg-blue transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${Math.min(100, Math.max(0, prepProgress.percent)) / 100})` }}
              />
            </div>
          </div>
        )}

        {/* Prepare Error */}
        {prepError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-error/40 bg-error/10 p-4 text-text min-w-0 max-w-full"
          >
            <ShieldAlert className="h-5 w-5 shrink-0 text-error mt-0.5" aria-hidden="true" />
            <p className="text-sm font-medium min-w-0 break-words">{prepError}</p>
          </div>
        )}

        {/* Prepared Package Result */}
        {prepared && (
          <div className="space-y-6 min-w-0 max-w-full">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0 max-w-full">
              {/* QR Card */}
              <div className="lg:col-span-5 min-w-0 max-w-full rounded-2xl border border-border bg-surface p-4 sm:p-6 flex flex-col items-center text-center gap-4">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-text">QR Checksum Verification Card</h3>
                  <p className="text-xs text-text-3">
                    Encodes metadata &amp; SHA-256 JSON only — never the raw PDF bytes.
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-white p-3 shadow-sm">
                  <img
                    src={prepared.qrDataUrl}
                    alt={`QR checksum verification code for ${prepared.name}`}
                    width={240}
                    height={240}
                    className="h-52 w-52 sm:h-60 sm:w-60 object-contain"
                  />
                </div>

                {prepared.qrNameTruncated && (
                  <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-text">
                    Filename was shortened to {QR_NAME_MAX_CHARS} chars inside the QR JSON; the full
                    name is preserved in the downloaded manifest JSON.
                  </p>
                )}

                <div className="w-full min-w-0 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadQrPng}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg px-4 text-sm font-semibold text-text hover:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Download QR (.png)</span>
                  </button>
                </div>
              </div>

              {/* File & Manifest Details */}
              <div className="lg:col-span-7 min-w-0 max-w-full rounded-2xl border border-border bg-surface p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                    <h3 className="text-base font-bold text-text">Prepared Output Ready</h3>
                  </div>
                  <span
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-bold",
                      prepared.encrypted
                        ? "border-success/40 bg-success/10 text-success"
                        : "border-warning/40 bg-warning/10 text-text"
                    )}
                  >
                    {prepared.encrypted ? "Encrypted (.kvenc v1)" : "Unencrypted"}
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs min-w-0">
                  <div className="rounded-xl border border-border bg-bg p-3 min-w-0">
                    <dt className="font-semibold text-text-3">Output File</dt>
                    <dd className="mt-1 font-bold text-text break-all">{prepared.name}</dd>
                  </div>
                  <div className="rounded-xl border border-border bg-bg p-3 min-w-0">
                    <dt className="font-semibold text-text-3">Size</dt>
                    <dd className="mt-1 font-mono font-bold text-text">
                      {formatBytes(prepared.size)} ({prepared.size.toLocaleString()} bytes)
                    </dd>
                  </div>
                  {prepared.encrypted && prepared.iterations && (
                    <div className="rounded-xl border border-border bg-bg p-3 min-w-0 sm:col-span-2">
                      <dt className="font-semibold text-text-3">Envelope Parameters</dt>
                      <dd className="mt-1 font-mono text-text">
                        AES-256-GCM · PBKDF2-SHA256 ({prepared.iterations.toLocaleString()}{" "}
                        iters) · {prepared.chunks ?? 1} chunk{(prepared.chunks ?? 1) === 1 ? "" : "s"}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text-2">
                      {prepared.encrypted ? "Encrypted File SHA-256" : "Prepared File SHA-256"}
                    </span>
                    <CopyButton text={prepared.sha256} label="Copy SHA-256" />
                  </div>
                  <p className="rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text break-all select-all">
                    {prepared.sha256}
                  </p>
                </div>

                {(prepared.encrypted || prepared.metadataStripped) && (
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text-2">
                        {prepared.metadataStripped
                          ? "Scrubbed Plaintext PDF SHA-256"
                          : "Original Plaintext PDF SHA-256"}
                      </span>
                      <CopyButton text={prepared.plaintextSha256} label="Copy Plaintext Hash" />
                    </div>
                    <p className="rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text break-all select-all">
                      {prepared.plaintextSha256}
                    </p>
                  </div>
                )}

                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text-2">Verification Manifest JSON</span>
                    <CopyButton text={prepared.manifestJson} label="Copy Manifest" />
                  </div>
                  <pre className="max-h-44 overflow-auto rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text whitespace-pre-wrap break-all">
                    {prepared.manifestJson}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1 min-w-0">
                  <button
                    type="button"
                    onClick={handleDownloadPreparedFile}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue px-4 text-sm font-bold text-light-text hover:bg-blue-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {prepared.encrypted
                        ? "Download .pdf.kvenc"
                        : prepared.metadataStripped
                        ? "Download Scrubbed PDF"
                        : "Download PDF"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadManifest}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg px-4 text-sm font-semibold text-text hover:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Download Manifest (.json)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Optional KVA1 Air-Gap Frames */}
            <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6 space-y-4 min-w-0 max-w-full">
              <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Radio className="h-5 w-5 shrink-0 text-blue mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-bold text-text">
                      KVA1 Air-Gap Text Frames (Optional, &le; 256 KiB)
                    </h3>
                    <p className="text-xs text-text-3 leading-relaxed">
                      Splits small payloads into CRC-32-protected pipe-delimited lines with a
                      SHA-256 manifest frame for text-only or air-gapped transfer.
                    </p>
                  </div>
                </div>
              </div>

              {canGenerateAirGap ? (
                <div className="space-y-4 min-w-0">
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <label
                        htmlFor={`${idPrefix}-airgap-enc`}
                        className="text-xs font-bold text-text-2 shrink-0"
                      >
                        Encoding
                      </label>
                      <select
                        id={`${idPrefix}-airgap-enc`}
                        value={airGapEncoding}
                        onChange={(e) => {
                          setAirGapEncoding(e.target.value as AirGapEncoding);
                          setAirGapResult(null);
                        }}
                        className="min-h-11 rounded-xl border border-border bg-bg px-3 text-sm font-semibold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      >
                        <option value="B64">Base64 (compact)</option>
                        <option value="HEX">Hexadecimal (verbose)</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleGenerateAirGap()}
                      disabled={isAirGapBusy}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg px-4 text-sm font-bold text-text hover:border-border-focus hover:text-blue disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      {isAirGapBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>Generate KVA1 Air-Gap Text Frames</span>
                    </button>
                  </div>

                  {airGapError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-error/40 bg-error/10 p-3 text-xs sm:text-sm text-text"
                    >
                      {airGapError}
                    </div>
                  )}

                  {airGapResult && (
                    <div className="space-y-3 min-w-0">
                      {airGapResult.warnings.map((warning) => (
                        <div
                          key={warning}
                          className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-text"
                        >
                          {warning}
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                        <p className="text-xs font-mono text-text-2 break-words">
                          Session <strong>{airGapResult.sessionId}</strong> ·{" "}
                          {airGapResult.frames.length} frames (1 manifest +{" "}
                          {airGapResult.manifest.totalFrames} data) ·{" "}
                          {airGapResult.manifest.encoding}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <CopyButton text={airGapResult.textBlock} label="Copy All Frames" />
                          <button
                            type="button"
                            onClick={handleDownloadAirGapTxt}
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-bg px-3 text-sm font-bold text-text hover:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                          >
                            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Download .txt</span>
                          </button>
                        </div>
                      </div>

                      <label htmlFor={`${idPrefix}-airgap-out`} className="sr-only">
                        Generated KVA1 air-gap text frames
                      </label>
                      <textarea
                        id={`${idPrefix}-airgap-out`}
                        readOnly
                        rows={8}
                        value={airGapResult.textBlock}
                        className="w-full min-w-0 max-w-full rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs sm:text-sm text-text flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <span className="min-w-0">
                    Prepared file is <strong>{formatBytes(prepared.size)}</strong>, above the 256
                    KiB KVA1 air-gap frame limit. Transfer the file directly with its QR checksum
                    card or compress it first.
                  </span>
                  <Link
                    href="/pdf-tools/compress-pdf/"
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-border bg-bg px-3 text-xs font-bold text-text hover:border-border-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    <span>Compress PDF</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* VERIFY PANEL */}
      <div
        id={`${idPrefix}-panel-verify`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-verify`}
        hidden={activeTab !== "verify"}
        className="w-full min-w-0 max-w-full space-y-6"
      >
        <div className="sr-only" aria-live="polite">
          {verifyStatusMessage}
        </div>

        {/* Received File Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsVerifyDragging(true);
          }}
          onDragLeave={(e) => {
            const related = e.relatedTarget as Node | null;
            if (related && e.currentTarget.contains(related)) return;
            setIsVerifyDragging(false);
          }}
          onDrop={onVerifyDrop}
          className={cn(
            "w-full min-w-0 max-w-full rounded-2xl border-2 border-dashed p-4 sm:p-6 transition-colors",
            isVerifyDragging
              ? "border-border-focus bg-blue/10"
              : "border-border bg-surface"
          )}
        >
          <input
            ref={verifyFileInputRef}
            id={`${idPrefix}-verify-file`}
            type="file"
            accept=".pdf,.kvenc,application/pdf,application/octet-stream"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void handleSelectVerifyFile(file);
            }}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
            <div className="flex items-start gap-3 min-w-0">
              <div className="shrink-0 flex h-11 w-11 items-center justify-center rounded-xl bg-blue/10 text-blue">
                {isVerifyKvenc ? (
                  <FileKey2 className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold text-text break-words">
                  {verifyFile ? verifyFile.name : "Select received PDF or .kvenc file"}
                </p>
                <p className="text-xs text-text-3">
                  {verifyFile
                    ? `${formatBytes(verifyFile.size)} · ${
                        verifyMagic ? verifyMagic.label : "Header pending"
                      }`
                    : "Drop a received .pdf or .pdf.kvenc file (max 105 MiB) to verify its SHA-256 checksum and decrypt if needed."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => verifyFileInputRef.current?.click()}
                disabled={isVerifyBusy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue px-4 text-sm font-bold text-light-text hover:bg-blue-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{verifyFile ? "Change File" : "Choose File"}</span>
              </button>
              {verifyFile && !isVerifyBusy && (
                <button
                  type="button"
                  onClick={() => void handleSelectVerifyFile(null)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 text-sm font-semibold text-text hover:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Expected Checksum & Manifest */}
        <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6 space-y-5 min-w-0 max-w-full">
          <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
            <h3 className="text-base font-bold text-text">Expected SHA-256 or Manifest</h3>
            <div>
              <input
                ref={manifestFileInputRef}
                id={`${idPrefix}-manifest-file`}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  void handleManifestFileUpload(file);
                }}
              />
              <button
                type="button"
                onClick={() => manifestFileInputRef.current?.click()}
                disabled={isVerifyBusy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3.5 text-xs sm:text-sm font-semibold text-text hover:border-border-focus transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Upload Manifest (.json)</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <label
              htmlFor={`${idPrefix}-expected-sha`}
              className="block text-xs font-bold text-text-2"
            >
              Expected SHA-256 Hex (from sender&apos;s QR card or manifest)
            </label>
            <input
              id={`${idPrefix}-expected-sha`}
              type="text"
              value={expectedHashInput}
              disabled={isVerifyBusy}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setExpectedHashInput(e.target.value);
                setManifestMeta(null);
                setVerifyOutcome(null);
              }}
              placeholder="64 hexadecimal characters (e.g. e3b0c442…)"
              className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-bg px-3 font-mono text-xs sm:text-sm text-text placeholder:text-text-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
          </div>

          {manifestMeta && (
            <div className="rounded-xl border border-border bg-bg p-3.5 text-xs text-text-2 space-y-1 min-w-0">
              <p className="font-bold text-text">Loaded Manifest Summary</p>
              {manifestMeta.name && <p className="break-all">File: {manifestMeta.name}</p>}
              {manifestMeta.size !== undefined && (
                <p>Expected size: {formatBytes(manifestMeta.size)}</p>
              )}
              {manifestMeta.encrypted !== undefined && (
                <p>Encrypted (.kvenc): {manifestMeta.encrypted ? "Yes" : "No"}</p>
              )}
              {manifestMeta.plaintextSha256 && (
                <p className="font-mono break-all">
                  Plaintext SHA-256: {manifestMeta.plaintextSha256}
                </p>
              )}
            </div>
          )}

          {isVerifyKvenc && (
            <div className="space-y-1.5 rounded-xl border border-border bg-bg p-3.5 sm:p-4 min-w-0">
              <label
                htmlFor={`${idPrefix}-verify-pass`}
                className="flex items-center gap-1.5 text-xs font-bold text-text-2"
              >
                <Lock className="h-3.5 w-3.5 text-blue shrink-0" aria-hidden="true" />
                <span>Decryption Passphrase (.kvenc v1 detected)</span>
              </label>
              <div className="flex items-center gap-2 min-w-0">
                <input
                  id={`${idPrefix}-verify-pass`}
                  type={showVerifyPass ? "text" : "password"}
                  value={verifyPassphrase}
                  disabled={isVerifyBusy}
                  autoComplete="current-password"
                  onChange={(e) => {
                    setVerifyPassphrase(e.target.value);
                    setVerifyOutcome(null);
                  }}
                  placeholder="Enter sender's passphrase to decrypt & inspect PDF"
                  className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-sm text-text placeholder:text-text-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <button
                  type="button"
                  onClick={() => setShowVerifyPass((v) => !v)}
                  aria-label={showVerifyPass ? "Hide passphrase" : "Show passphrase"}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-text-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  {showVerifyPass ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="text-xs text-text-3">
                Leave blank to only verify the encrypted envelope&apos;s SHA-256 without
                decrypting.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void handleVerify()}
              disabled={isVerifyBusy || !verifyFile}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-sm font-bold text-light-text hover:bg-blue-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              {isVerifyBusy ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isVerifyKvenc && verifyPassphrase
                  ? "Verify Checksum & Decrypt"
                  : "Verify Checksum"}
              </span>
            </button>

            {isVerifyBusy && (
              <button
                type="button"
                onClick={cancelVerifyWork}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-error/40 bg-error/10 px-4 text-sm font-bold text-error hover:bg-error/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>

        {/* Verify Progress */}
        {verifyProgress && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-border bg-surface p-4 space-y-2 min-w-0 max-w-full"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-text-2">
              <span className="truncate">{verifyProgress.message}</span>
              <span className="font-mono shrink-0">{verifyProgress.percent}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={verifyProgress.message}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.max(0, Math.round(verifyProgress.percent)))}
              className="h-2 w-full overflow-hidden rounded-full bg-bg"
            >
              <div
                className="h-full rounded-full bg-blue transition-transform duration-200 origin-left"
                style={{
                  transform: `scaleX(${Math.min(100, Math.max(0, verifyProgress.percent)) / 100})`,
                }}
              />
            </div>
          </div>
        )}

        {/* Verify Error */}
        {verifyError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-error/40 bg-error/10 p-4 text-text min-w-0 max-w-full"
          >
            <ShieldAlert className="h-5 w-5 shrink-0 text-error mt-0.5" aria-hidden="true" />
            <p className="text-sm font-medium min-w-0 break-words">{verifyError}</p>
          </div>
        )}

        {/* Verify Outcome */}
        {verifyOutcome && (
          <div className="space-y-4 min-w-0 max-w-full">
            {(verifyOutcome.status === "match-file" ||
              verifyOutcome.status === "match-plaintext") && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-3 rounded-2xl border border-success/40 bg-success/10 p-4 sm:p-5 text-text min-w-0"
              >
                <CheckCircle2
                  className="h-6 w-6 shrink-0 text-success mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-base sm:text-lg font-black tracking-wide text-success">
                    MATCH
                  </p>
                  <p className="text-xs sm:text-sm text-text">
                    {verifyOutcome.status === "match-file"
                      ? "Computed received file SHA-256 exactly matches the expected checksum."
                      : "Decrypted plaintext PDF SHA-256 exactly matches the expected checksum."}
                  </p>
                </div>
              </div>
            )}

            {verifyOutcome.status === "mismatch" && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-error/40 bg-error/10 p-4 sm:p-5 text-text min-w-0"
              >
                <ShieldAlert
                  className="h-6 w-6 shrink-0 text-error mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 space-y-1">
                  <p className="text-base sm:text-lg font-black tracking-wide text-error">
                    MISMATCH
                  </p>
                  <p className="text-xs sm:text-sm text-text">
                    Computed SHA-256 does not match the expected value. Do not trust this file
                    until you confirm the transfer source and checksum (note: an encrypted{" "}
                    <code>.kvenc</code> envelope has a different SHA-256 than the decrypted PDF).
                  </p>
                </div>
              </div>
            )}

            {verifyOutcome.decryptError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-error/40 bg-error/10 p-4 text-text min-w-0"
              >
                <XCircle className="h-5 w-5 shrink-0 text-error mt-0.5" aria-hidden="true" />
                <div className="min-w-0 space-y-1 text-xs sm:text-sm">
                  <p className="font-bold text-error">Decryption Failed</p>
                  <p className="break-words">{verifyOutcome.decryptError}</p>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-surface p-4 sm:p-6 space-y-4 min-w-0">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-text-2">
                    {verifyOutcome.isKvenc
                      ? "Computed .kvenc Envelope SHA-256"
                      : "Computed File SHA-256"}
                  </span>
                  <CopyButton text={verifyOutcome.envelopeSha256} label="Copy Computed Hash" />
                </div>
                <p className="rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text break-all select-all">
                  {verifyOutcome.envelopeSha256}
                </p>
              </div>

              {verifyOutcome.decryptedSha256 && verifyOutcome.decryptedName && (
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-text-2">
                      Decrypted File SHA-256 ({verifyOutcome.decryptedName},{" "}
                      {formatBytes(verifyOutcome.decryptedSize ?? 0)})
                    </span>
                    <CopyButton
                      text={verifyOutcome.decryptedSha256}
                      label="Copy Decrypted Hash"
                    />
                  </div>
                  <p className="rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text break-all select-all">
                    {verifyOutcome.decryptedSha256}
                  </p>
                </div>
              )}

              {verifyOutcome.expectedSha256 && (
                <div className="space-y-1 min-w-0">
                  <span className="text-xs font-bold text-text-3">Expected SHA-256</span>
                  <p className="rounded-xl border border-border bg-bg p-3 font-mono text-xs text-text-2 break-all select-all">
                    {verifyOutcome.expectedSha256}
                  </p>
                </div>
              )}

              {manifestMeta?.size !== undefined && manifestMeta.size !== verifyOutcome.fileSize && (
                <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-text">
                  Size notice: received file is {formatBytes(verifyOutcome.fileSize)}, manifest
                  listed {formatBytes(manifestMeta.size)}.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1 min-w-0">
                <button
                  type="button"
                  onClick={handleDownloadVerified}
                  className={cn(
                    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                    verifyOutcome.status === "mismatch"
                      ? "border border-error/40 bg-error/10 text-error hover:bg-error/15"
                      : "bg-blue text-light-text hover:bg-blue-dark"
                  )}
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {verifyOutcome.decryptedBlob && verifyOutcome.decryptedName
                      ? verifyOutcome.status === "mismatch"
                        ? `Download Decrypted Anyway (${verifyOutcome.decryptedName})`
                        : verifyOutcome.status === "no-expected"
                        ? `Download Decrypted File (${verifyOutcome.decryptedName})`
                        : `Download Verified PDF (${verifyOutcome.decryptedName})`
                      : verifyOutcome.status === "mismatch"
                      ? "Download File Anyway"
                      : verifyOutcome.status === "match-file"
                      ? "Download Verified File"
                      : "Download File"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DIRECT P2P PANEL */}
      <div
        id={`${idPrefix}-panel-p2p`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-p2p`}
        hidden={activeTab !== "p2p"}
        className="w-full min-w-0 max-w-full"
      >
        <PdfShareP2PPanel />
      </div>
    </div>
  );
}
