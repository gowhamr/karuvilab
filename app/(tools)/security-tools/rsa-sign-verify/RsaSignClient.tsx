"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { workerManager } from "@/src/workers/manager";
import { blobManager } from "@/src/lib/blob-manager";
import {
  FileSignature,
  CheckCircle2,
  XCircle,
  Upload,
  Download,
  FileCode2,
  Binary,
  Trash2,
  X,
  ShieldAlert,
} from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { CopyButton } from "@/components/ui/CopyButton";

type OperationMode = "sign" | "verify";
type InputType = "text" | "file";
type HashAlgorithm = "SHA-256" | "SHA-512";

interface SignedFileMeta {
  name: string;
  size: number;
  hash: HashAlgorithm;
}

interface VerifiedFileMeta {
  name: string;
  size: number;
  hash: HashAlgorithm;
  signatureSource: string;
}

const MAX_TEXT_BYTES = 5 * 1024 * 1024;
const MAX_KEY_BYTES = 1 * 1024 * 1024;
const MAX_SIGNATURE_BYTES = 1 * 1024 * 1024;
const MAX_BINARY_FILE_BYTES = 50 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildSignatureFilename(fileName: string): string {
  const leaf = fileName.replace(/^.*[\\/]/, "");
  let safe = "";
  for (let i = 0; i < leaf.length; i++) {
    const ch = leaf.charAt(i);
    const code = ch.charCodeAt(0);
    if (code < 32 || '<>:"/\\|?*'.includes(ch)) {
      safe += "_";
    } else {
      safe += ch;
    }
  }
  const trimmed = safe.trim();
  return `${trimmed || "document"}.sig`;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function copyArrayBufferSlice(view: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(view.byteLength);
  new Uint8Array(copy).set(view);
  return copy;
}

function bufToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

function bufToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
    let chunk = "";
    for (let j = 0; j < slice.length; j++) {
      chunk += String.fromCharCode(slice[j]!);
    }
    binary += chunk;
  }
  return btoa(binary);
}

function decodeBase64Strict(input: string, label: string): ArrayBuffer {
  let normalized = input.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!normalized) {
    throw new Error(`${label} is empty.`);
  }
  if (/[^A-Za-z0-9+/=]/.test(normalized)) {
    throw new Error(`${label} contains invalid Base64 characters.`);
  }
  const firstPad = normalized.indexOf("=");
  if (firstPad !== -1 && /[^=]/.test(normalized.slice(firstPad))) {
    throw new Error(`${label} has invalid Base64 padding.`);
  }
  const rem = normalized.length % 4;
  if (rem === 1) {
    throw new Error(`${label} has an invalid Base64 length.`);
  }
  if (rem > 0) {
    normalized += "=".repeat(4 - rem);
  }
  let binary: string;
  try {
    binary = atob(normalized);
  } catch {
    throw new Error(`${label} could not be decoded as Base64.`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function extractPemDer(pem: string, expectedKind: "private" | "public"): ArrayBuffer {
  const trimmed = pem.trim();
  if (!trimmed) {
    throw new Error(
      expectedKind === "private"
        ? "PKCS#8 private key PEM is required."
        : "SPKI public key PEM is required."
    );
  }

  if (expectedKind === "private") {
    if (trimmed.includes("-----BEGIN ENCRYPTED PRIVATE KEY-----")) {
      throw new Error(
        "Passphrase-encrypted PKCS#8 keys cannot be imported directly. Decrypt it to an unencrypted PKCS#8 PEM first."
      );
    }
    if (trimmed.includes("-----BEGIN RSA PRIVATE KEY-----")) {
      throw new Error(
        "PKCS#1 RSA private keys are not supported by Web Crypto. Convert to PKCS#8 (-----BEGIN PRIVATE KEY-----)."
      );
    }
    if (trimmed.includes("-----BEGIN PUBLIC KEY-----") && !trimmed.includes("-----BEGIN PRIVATE KEY-----")) {
      throw new Error("A public key was provided. Signing requires a PKCS#8 private key PEM.");
    }
    const match = /-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/.exec(trimmed);
    if (!match || !match[1]) {
      throw new Error(
        "Invalid private key format. Expected PKCS#8 PEM wrapped in -----BEGIN PRIVATE KEY----- / -----END PRIVATE KEY-----."
      );
    }
    return decodeBase64Strict(match[1], "Private key PEM body");
  }

  if (trimmed.includes("-----BEGIN RSA PUBLIC KEY-----")) {
    throw new Error(
      "PKCS#1 RSA public keys are not supported by Web Crypto. Convert to SPKI (-----BEGIN PUBLIC KEY-----)."
    );
  }
  if (trimmed.includes("-----BEGIN PRIVATE KEY-----") && !trimmed.includes("-----BEGIN PUBLIC KEY-----")) {
    throw new Error("A private key was provided. Verification requires an SPKI public key PEM.");
  }
  const match = /-----BEGIN PUBLIC KEY-----([\s\S]*?)-----END PUBLIC KEY-----/.exec(trimmed);
  if (!match || !match[1]) {
    throw new Error(
      "Invalid public key format. Expected SPKI PEM wrapped in -----BEGIN PUBLIC KEY----- / -----END PUBLIC KEY-----."
    );
  }
  return decodeBase64Strict(match[1], "Public key PEM body");
}

function isLikelyBase64Bytes(bytes: Uint8Array): boolean {
  let nonWhitespace = 0;
  for (let i = 0; i < bytes.byteLength; i++) {
    const code = bytes[i]!;
    if (code === 0x09 || code === 0x0a || code === 0x0d || code === 0x20) continue;
    const isB64 =
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a) ||
      (code >= 0x30 && code <= 0x39) ||
      code === 0x2b ||
      code === 0x2f ||
      code === 0x2d ||
      code === 0x5f ||
      code === 0x3d;
    if (!isB64) return false;
    nonWhitespace++;
  }
  return nonWhitespace > 0;
}

function parseSignatureFileBytes(rawBuffer: ArrayBuffer): {
  buffer: ArrayBuffer;
  format: "base64" | "binary";
} {
  if (rawBuffer.byteLength === 0) {
    throw new Error("The uploaded .sig file is empty.");
  }
  const bytes = new Uint8Array(rawBuffer);
  if (isLikelyBase64Bytes(bytes)) {
    const decodedText = new TextDecoder("ascii", { fatal: false }).decode(bytes);
    try {
      return {
        buffer: decodeBase64Strict(decodedText, "Detached .sig file"),
        format: "base64",
      };
    } catch {
      // Fall through to raw binary bytes if ASCII characters do not form valid Base64.
    }
  }
  return {
    buffer: copyArrayBufferSlice(bytes),
    format: "binary",
  };
}

function formatCryptoError(err: unknown, mode: OperationMode): string {
  if (err instanceof DOMException) {
    if (err.name === "DataError" || err.name === "SyntaxError") {
      return mode === "sign"
        ? "Could not import the PKCS#8 private key or compute signature. Confirm the key is a valid RSA private key PEM."
        : "Could not import the SPKI public key or signature. Confirm the key is a valid RSA public key PEM.";
    }
    if (err.name === "InvalidAccessError") {
      return mode === "sign"
        ? "The imported key does not permit RSASSA-PKCS1-v1_5 signing."
        : "The imported key does not permit RSASSA-PKCS1-v1_5 verification.";
    }
  }
  return err instanceof Error ? err.message : `RSA ${mode} operation failed.`;
}

function getSubtleCrypto(): SubtleCrypto {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error(
      "Web Crypto API is unavailable in this browser context. Open this page over HTTPS or localhost."
    );
  }
  return window.crypto.subtle;
}

const INPUT_TYPE_OPTIONS: Array<{
  id: InputType;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: "text", label: "Text", icon: <FileCode2 className="w-4 h-4" aria-hidden="true" /> },
  { id: "file", label: "Binary File", icon: <Binary className="w-4 h-4" aria-hidden="true" /> },
];

export default function RsaSignClient() {
  const [mode, setMode] = useState<OperationMode>("sign");
  const [inputType, setInputType] = useState<InputType>("text");
  const [text, setText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [signKeyPem, setSignKeyPem] = useState("");
  const [verifyKeyPem, setVerifyKeyPem] = useState("");
  const [generatedSignature, setGeneratedSignature] = useState("");
  const [signedFileMeta, setSignedFileMeta] = useState<SignedFileMeta | null>(null);
  const [verifySignatureInput, setVerifySignatureInput] = useState("");
  const [verifySigFile, setVerifySigFile] = useState<File | null>(null);
  const [verifiedFileMeta, setVerifiedFileMeta] = useState<VerifiedFileMeta | null>(null);
  const [fileSha256, setFileSha256] = useState("");
  const [hash, setHash] = useState<HashAlgorithm>("SHA-256");
  const [verifyStatus, setVerifyStatus] = useState<boolean | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const binaryFileInputRef = useRef<HTMLInputElement | null>(null);
  const sigFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeKeyPem = mode === "sign" ? signKeyPem : verifyKeyPem;
  const setActiveKeyPem = mode === "sign" ? setSignKeyPem : setVerifyKeyPem;

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const abortInFlight = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const resetResults = useCallback(() => {
    setError(null);
    setStatusMessage(null);
    setVerifyStatus(null);
    setGeneratedSignature("");
    setSignedFileMeta(null);
    setVerifiedFileMeta(null);
    setFileSha256("");
  }, []);

  const handleCancel = useCallback(() => {
    if (!abortControllerRef.current) return;
    abortControllerRef.current.abort();
    abortControllerRef.current = null;
    setIsProcessing(false);
    setError(null);
    setStatusMessage("Operation cancelled.");
  }, []);

  const handleModeChange = useCallback(
    (id: OperationMode) => {
      if (id === mode) return;
      abortInFlight();
      setIsProcessing(false);
      setMode(id);
      resetResults();
    },
    [mode, abortInFlight, resetResults]
  );

  const handleInputTypeChange = useCallback(
    (nextType: InputType) => {
      if (nextType === inputType) return;
      abortInFlight();
      setIsProcessing(false);
      setInputType(nextType);
      resetResults();
    },
    [inputType, abortInFlight, resetResults]
  );

  const handleHashChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const nextHash = e.target.value as HashAlgorithm;
      setHash(nextHash);
      setVerifyStatus(null);
      setGeneratedSignature("");
      setSignedFileMeta(null);
      setVerifiedFileMeta(null);
      setError(null);
      setStatusMessage(null);
    },
    []
  );

  const applyBinaryFile = useCallback(
    (file: File | null) => {
      abortInFlight();
      setIsProcessing(false);
      resetResults();
      if (!file) {
        setSelectedFile(null);
        if (binaryFileInputRef.current) binaryFileInputRef.current.value = "";
        return;
      }
      if (file.size > MAX_BINARY_FILE_BYTES) {
        setSelectedFile(null);
        if (binaryFileInputRef.current) binaryFileInputRef.current.value = "";
        setError(`Selected file exceeds the 50 MB limit (${formatBytes(file.size)}).`);
        return;
      }
      setSelectedFile(file);
    },
    [abortInFlight, resetResults]
  );

  const handleBinaryFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      applyBinaryFile(file);
    },
    [applyBinaryFile]
  );

  const handleFileDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(true);
  }, []);

  const handleFileDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
  }, []);

  const handleFileDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0] ?? null;
      if (file) {
        applyBinaryFile(file);
      }
    },
    [applyBinaryFile]
  );

  const handleClearBinaryFile = useCallback(() => {
    applyBinaryFile(null);
  }, [applyBinaryFile]);

  const handleOpenBinaryFilePicker = useCallback(() => {
    binaryFileInputRef.current?.click();
  }, []);

  const handleSigFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0] ?? null;
      setError(null);
      setStatusMessage(null);
      setVerifyStatus(null);
      setVerifiedFileMeta(null);
      if (!file) {
        setVerifySigFile(null);
        return;
      }
      if (file.size > MAX_SIGNATURE_BYTES) {
        setVerifySigFile(null);
        if (sigFileInputRef.current) sigFileInputRef.current.value = "";
        setError(`Detached .sig file exceeds the 1 MB limit (${formatBytes(file.size)}).`);
        return;
      }
      if (file.size === 0) {
        setVerifySigFile(null);
        if (sigFileInputRef.current) sigFileInputRef.current.value = "";
        setError("The selected .sig file is empty.");
        return;
      }
      setVerifySigFile(file);
      setVerifySignatureInput("");
    },
    []
  );

  const handleClearSigFile = useCallback(() => {
    setVerifySigFile(null);
    setVerifyStatus(null);
    setVerifiedFileMeta(null);
    setError(null);
    if (sigFileInputRef.current) sigFileInputRef.current.value = "";
  }, []);

  const handleOpenSigFilePicker = useCallback(() => {
    sigFileInputRef.current?.click();
  }, []);

  const handleVerifySignatureTextChange = useCallback((value: string) => {
    setVerifySignatureInput(value);
    if (value) {
      setVerifySigFile(null);
      if (sigFileInputRef.current) sigFileInputRef.current.value = "";
    }
    setVerifyStatus(null);
    setVerifiedFileMeta(null);
  }, []);

  const handleClearOutput = useCallback(() => {
    setGeneratedSignature("");
    setSignedFileMeta(null);
    setFileSha256("");
    setStatusMessage(null);
  }, []);

  const handleDownloadSig = useCallback(() => {
    if (!generatedSignature) return;
    const targetName = buildSignatureFilename(
      signedFileMeta?.name ?? selectedFile?.name ?? "document"
    );
    const sigBlob = new Blob([generatedSignature], {
      type: "text/plain;charset=utf-8",
    });
    blobManager.download(sigBlob, targetName);
    setStatusMessage(`Downloaded detached Base64 signature as ${targetName}.`);
  }, [generatedSignature, signedFileMeta, selectedFile]);

  const handleProcess = useCallback(async () => {
    if (!activeKeyPem.trim()) {
      setError(
        mode === "sign"
          ? "PKCS#8 private key PEM is required."
          : "SPKI public key PEM is required."
      );
      return;
    }
    if (activeKeyPem.length > MAX_KEY_BYTES) {
      setError("Key PEM is too large. Maximum size is 1 MB.");
      return;
    }

    if (inputType === "text") {
      if (!text.trim()) {
        setError("Message and Key PEM are required");
        return;
      }
      if (text.length > MAX_TEXT_BYTES) {
        setError("Input message is too large. Maximum size is 5MB.");
        return;
      }
      if (mode === "verify") {
        if (!verifySignatureInput.trim()) {
          setError("Signature Base64 is required for verification");
          return;
        }
        if (verifySignatureInput.length > MAX_SIGNATURE_BYTES) {
          setError("Signature is too large. Maximum size is 1MB.");
          return;
        }
      }
    } else {
      if (!selectedFile) {
        setError("Select a binary file (up to 50 MB) to continue.");
        return;
      }
      if (selectedFile.size > MAX_BINARY_FILE_BYTES) {
        setError(`Selected file exceeds the 50 MB limit (${formatBytes(selectedFile.size)}).`);
        return;
      }
      if (mode === "verify") {
        if (!verifySigFile && !verifySignatureInput.trim()) {
          setError("Paste a Base64 signature or upload a detached .sig file (up to 1 MB).");
          return;
        }
        if (verifySigFile && verifySigFile.size > MAX_SIGNATURE_BYTES) {
          setError(`Detached .sig file exceeds the 1 MB limit (${formatBytes(verifySigFile.size)}).`);
          return;
        }
        if (!verifySigFile && verifySignatureInput.length > MAX_SIGNATURE_BYTES) {
          setError("Signature is too large. Maximum size is 1 MB.");
          return;
        }
      }
    }

    abortInFlight();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setStatusMessage(null);
    setVerifyStatus(null);
    setVerifiedFileMeta(null);
    if (mode === "sign") {
      setGeneratedSignature("");
      setSignedFileMeta(null);
    }
    setFileSha256("");

    try {
      if (inputType === "text") {
        if (mode === "sign") {
          const sig = await workerManager.run("rsaSign", [text, signKeyPem, hash], {
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          setGeneratedSignature(sig);
        } else {
          const valid = await workerManager.run(
            "rsaVerify",
            [text, verifySignatureInput, verifyKeyPem, hash],
            { signal: controller.signal }
          );
          if (controller.signal.aborted) return;
          setVerifyStatus(valid);
        }
        return;
      }

      const subtle = getSubtleCrypto();
      const targetFile = selectedFile;
      if (!targetFile) {
        throw new Error("Select a binary file (up to 50 MB) to continue.");
      }

      const keyDer = extractPemDer(activeKeyPem, mode === "sign" ? "private" : "public");
      if (controller.signal.aborted) return;

      const fileBuffer = await targetFile.arrayBuffer();
      if (controller.signal.aborted) return;

      const sha256Buffer = await subtle.digest("SHA-256", fileBuffer);
      if (controller.signal.aborted) return;
      const sha256Hex = bufToHex(sha256Buffer);

      if (mode === "sign") {
        const privateKey = await subtle.importKey(
          "pkcs8",
          keyDer,
          { name: "RSASSA-PKCS1-v1_5", hash },
          false,
          ["sign"]
        );
        if (controller.signal.aborted) return;

        const signatureBuffer = await subtle.sign("RSASSA-PKCS1-v1_5", privateKey, fileBuffer);
        if (controller.signal.aborted) return;

        setGeneratedSignature(bufToBase64(signatureBuffer));
        setSignedFileMeta({
          name: targetFile.name,
          size: targetFile.size,
          hash,
        });
        setFileSha256(sha256Hex);
      } else {
        let signatureBuffer: ArrayBuffer;
        let signatureSource: string;

        if (verifySigFile) {
          const rawSigBuffer = await verifySigFile.arrayBuffer();
          if (controller.signal.aborted) return;
          const parsed = parseSignatureFileBytes(rawSigBuffer);
          signatureBuffer = parsed.buffer;
          signatureSource = `${verifySigFile.name} (${parsed.format === "base64" ? "Base64" : "raw binary"})`;
        } else {
          signatureBuffer = decodeBase64Strict(verifySignatureInput, "Base64 signature");
          signatureSource = "Pasted Base64 signature";
        }

        const publicKey = await subtle.importKey(
          "spki",
          keyDer,
          { name: "RSASSA-PKCS1-v1_5", hash },
          false,
          ["verify"]
        );
        if (controller.signal.aborted) return;

        const isValid = await subtle.verify(
          "RSASSA-PKCS1-v1_5",
          publicKey,
          signatureBuffer,
          fileBuffer
        );
        if (controller.signal.aborted) return;

        setVerifyStatus(isValid);
        setVerifiedFileMeta({
          name: targetFile.name,
          size: targetFile.size,
          hash,
          signatureSource,
        });
        setFileSha256(sha256Hex);
      }
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) {
        setStatusMessage("Operation cancelled.");
        return;
      }
      setError(formatCryptoError(err, mode));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  }, [
    activeKeyPem,
    mode,
    inputType,
    text,
    verifySignatureInput,
    selectedFile,
    verifySigFile,
    signKeyPem,
    verifyKeyPem,
    hash,
    abortInFlight,
  ]);

  const tabs = {
    options: [
      {
        id: "sign" as const,
        label: "Generate Signature",
        icon: <FileSignature className="w-4 h-4" aria-hidden="true" />,
      },
      {
        id: "verify" as const,
        label: "Verify Signature",
        icon: <CheckCircle2 className="w-4 h-4" aria-hidden="true" />,
      },
    ],
    activeId: mode,
    onChange: (id: string) => handleModeChange(id as OperationMode),
  };

  const downloadTargetName = buildSignatureFilename(
    signedFileMeta?.name ?? selectedFile?.name ?? "document"
  );

  const sha256Card =
    inputType === "file" && fileSha256 ? (
      <div className="min-w-0 max-w-full rounded-xl border border-border bg-bg p-3.5 sm:p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 max-w-full">
          <span className="text-xs font-bold uppercase tracking-wider text-text-2">
            SHA-256 File Digest
          </span>
          <CopyButton
            text={fileSha256}
            label="Copy SHA-256"
            className="min-h-11"
          />
        </div>
        <code className="block w-full min-w-0 max-w-full font-mono text-xs sm:text-sm text-text break-all leading-relaxed">
          {fileSha256}
        </code>
        <p className="text-xs text-text-secondary leading-relaxed">
          SHA-256 is for integrity reference only — the RSA signature proves authorship with the private key.
        </p>
      </div>
    ) : null;

  const inputPanel = (
    <div className="space-y-4 min-w-0 max-w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full">
        <span className="text-sm font-bold text-text-2">Input Type</span>
        <SegmentedControl
          aria-label="Input type"
          options={INPUT_TYPE_OPTIONS}
          activeId={inputType}
          onChange={handleInputTypeChange}
          disabled={isProcessing}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-w-0 max-w-full">
        <div className="md:col-span-2 min-w-0 max-w-full">
          <ToolInput
            id="rsa-sign-key-pem"
            label={mode === "sign" ? "Private Key (PKCS#8 PEM)" : "Public Key (SPKI PEM)"}
            placeholder={
              mode === "sign"
                ? "-----BEGIN PRIVATE KEY-----\n..."
                : "-----BEGIN PUBLIC KEY-----\n..."
            }
            value={activeKeyPem}
            onChange={setActiveKeyPem}
            rows={5}
            mono
          />
        </div>
        <div className="min-w-0 max-w-full">
          <label
            htmlFor="rsa-sign-hash-select"
            className="text-sm font-bold text-text-2 mb-2 block"
          >
            Digest Hash Algorithm
          </label>
          <select
            id="rsa-sign-hash-select"
            value={hash}
            onChange={handleHashChange}
            disabled={isProcessing}
            className="w-full px-4 py-3 min-h-11 bg-bg border border-divider rounded-input text-body text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:opacity-50 transition-all"
          >
            <option value="SHA-256">SHA-256</option>
            <option value="SHA-512">SHA-512</option>
          </select>
        </div>
      </div>

      {inputType === "text" ? (
        <ToolInput
          id="rsa-sign-message-input"
          label="Message / Data to Sign or Verify"
          placeholder="Type message content..."
          value={text}
          onChange={setText}
          rows={4}
          mono
        />
      ) : (
        <div className="space-y-2 min-w-0 max-w-full">
          <div className="flex flex-wrap justify-between items-baseline gap-x-3 gap-y-1 px-1 min-w-0 max-w-full">
            <label
              htmlFor="rsa-binary-file-input"
              className="text-sm font-bold text-text-2"
            >
              Binary File to {mode === "sign" ? "Sign" : "Verify"}
            </label>
            <span className="text-xs text-text-4 font-semibold tracking-wider">
              Any file type · Max 50 MB
            </span>
          </div>

          <input
            ref={binaryFileInputRef}
            id="rsa-binary-file-input"
            type="file"
            onChange={handleBinaryFileInputChange}
            disabled={isProcessing}
            className="sr-only"
          />

          <div
            onDragOver={handleFileDragOver}
            onDragLeave={handleFileDragLeave}
            onDrop={handleFileDrop}
            className={`min-w-0 max-w-full rounded-xl border-2 border-dashed p-3.5 sm:p-5 transition-colors ${
              isDraggingFile
                ? "border-primary bg-primary/10"
                : "border-divider bg-bg"
            }`}
          >
            {selectedFile ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 max-w-full">
                <div className="flex items-start gap-3 min-w-0 max-w-full">
                  <Binary
                    className="w-5 h-5 text-accent-text shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 max-w-full">
                    <p className="text-sm font-bold text-text-primary break-all">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-text-secondary break-all">
                      {formatBytes(selectedFile.size)} ·{" "}
                      {selectedFile.type || "application/octet-stream"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenBinaryFilePicker}
                    disabled={isProcessing}
                    className="min-h-11 px-3 py-2 rounded-lg border border-border bg-surface text-sm font-semibold text-text-primary hover:bg-surface-elevated disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={handleClearBinaryFile}
                    disabled={isProcessing}
                    aria-label={`Remove ${selectedFile.name}`}
                    className="min-h-11 min-w-11 px-3 py-2 rounded-lg border border-error/20 bg-error/10 text-error text-sm font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center gap-2.5 min-w-0 max-w-full">
                <Upload className="w-6 h-6 text-text-muted" aria-hidden="true" />
                <div className="space-y-1 min-w-0 max-w-full">
                  <p className="text-sm font-semibold text-text-primary">
                    Drop a binary file here or choose from your device
                  </p>
                  <p className="text-xs text-text-secondary">
                    Signs or verifies the exact raw file bytes locally with Web Crypto (up to 50 MB).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenBinaryFilePicker}
                  disabled={isProcessing}
                  className="min-h-11 px-4 py-2 rounded-lg border border-border bg-surface text-sm font-bold text-text-primary hover:bg-surface-elevated disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  Choose Binary File
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {mode === "verify" && (
        <div className="space-y-3 min-w-0 max-w-full">
          <ToolInput
            id="rsa-verify-sig-input"
            label="Base64 Signature to Verify"
            placeholder="Paste signature Base64 string..."
            value={verifySignatureInput}
            onChange={handleVerifySignatureTextChange}
            rows={3}
            mono
          />

          {inputType === "file" && (
            <div className="space-y-2 min-w-0 max-w-full">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 min-w-0 max-w-full">
                <label
                  htmlFor="rsa-verify-sig-file-input"
                  className="text-xs font-bold uppercase tracking-wider text-text-2"
                >
                  Or Upload Detached .sig File
                </label>
                <span className="text-xs text-text-4 font-semibold">
                  Base64 or raw binary · Max 1 MB
                </span>
              </div>

              <input
                ref={sigFileInputRef}
                id="rsa-verify-sig-file-input"
                type="file"
                accept=".sig,.signature,.b64,.txt,application/octet-stream,text/plain"
                onChange={handleSigFileInputChange}
                disabled={isProcessing}
                className="sr-only"
              />

              {verifySigFile ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-success/20 bg-success/10 p-3.5 min-w-0 max-w-full">
                  <div className="min-w-0 max-w-full">
                    <p className="text-sm font-bold text-text-primary break-all">
                      {verifySigFile.name}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {formatBytes(verifySigFile.size)} · Active detached signature source
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSigFile}
                    disabled={isProcessing}
                    aria-label={`Remove ${verifySigFile.name}`}
                    className="min-h-11 px-3 py-2 rounded-lg border border-error/20 bg-error/10 text-error text-sm font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenSigFilePicker}
                  disabled={isProcessing}
                  className="w-full min-h-11 px-4 py-2.5 rounded-xl border border-dashed border-divider bg-bg text-sm font-semibold text-text-primary flex items-center justify-center gap-2 hover:bg-surface-elevated disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Upload Detached .sig File (max 1 MB)</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="w-full min-w-0 max-w-full px-4 py-3 bg-error/10 border border-error/20 rounded-xl text-error text-sm font-medium break-words"
        >
          {error}
        </div>
      )}

      {statusMessage && !error && (
        <div
          role="status"
          aria-live="polite"
          className="w-full min-w-0 max-w-full px-4 py-3 bg-warning/10 border border-warning/20 rounded-xl text-warning text-sm font-medium break-words"
        >
          {statusMessage}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 min-w-0 max-w-full">
        <button
          type="button"
          id="rsa-sign-submit-btn"
          onClick={handleProcess}
          disabled={isProcessing}
          className="flex-1 min-w-0 py-3 px-4 min-h-11 rounded-xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
        >
          <FileSignature className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>
            {isProcessing
              ? "Processing..."
              : mode === "sign"
                ? "Generate Signature"
                : "Verify Signature"}
          </span>
        </button>

        {isProcessing && (
          <button
            type="button"
            id="rsa-sign-cancel-btn"
            onClick={handleCancel}
            className="sm:w-auto w-full min-h-11 px-4 py-3 rounded-xl border border-error/20 bg-error/10 text-error font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer shrink-0"
          >
            <X className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Cancel</span>
          </button>
        )}
      </div>
    </div>
  );

  const outputPanel =
    mode === "sign" ? (
      <div className="flex flex-col h-full space-y-4 min-w-0 max-w-full">
        <ToolResultArea
          label="Base64 RSA Signature"
          value={generatedSignature}
          onClear={generatedSignature || fileSha256 ? handleClearOutput : undefined}
        />

        {inputType === "file" && generatedSignature && (
          <div className="space-y-3 min-w-0 max-w-full">
            <button
              type="button"
              id="rsa-download-sig-btn"
              onClick={handleDownloadSig}
              className="w-full min-h-11 px-4 py-3 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Download .sig ({downloadTargetName})</span>
            </button>

            {signedFileMeta && (
              <p className="text-xs text-text-secondary break-all">
                Signed <strong className="text-text-primary">{signedFileMeta.name}</strong> (
                {formatBytes(signedFileMeta.size)}) with RSASSA-PKCS1-v1_5 ({signedFileMeta.hash}).
                Downloaded file stores the detached Base64 signature text.
              </p>
            )}
          </div>
        )}

        {sha256Card}
      </div>
    ) : (
      <div className="flex flex-col h-full space-y-4 min-w-0 max-w-full">
        <div className="text-sm font-bold text-text-2">Verification Result</div>
        {verifyStatus !== null ? (
          <div
            role="status"
            aria-live="polite"
            className={`p-4 sm:p-6 rounded-xl border flex items-start gap-4 flex-1 min-w-0 max-w-full ${
              verifyStatus
                ? "bg-success/10 border-success/20 text-success"
                : "bg-error/10 border-error/20 text-error"
            }`}
          >
            {verifyStatus ? (
              <CheckCircle2 className="w-8 h-8 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="w-8 h-8 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0 max-w-full space-y-1.5">
              <h4 className="font-bold text-lg">
                {verifyStatus ? "Valid Signature" : "Invalid Signature"}
              </h4>
              <p className="text-sm opacity-90 break-words">
                {verifyStatus
                  ? inputType === "file"
                    ? "The signature matches the exact raw binary file bytes and public key."
                    : "The signature matches the provided message and public key digest."
                  : inputType === "file"
                    ? "Verification failed. The file bytes, signature, digest algorithm, or public key do not match."
                    : "The signature could not be verified with this public key or the message was tampered with."}
              </p>
              {verifiedFileMeta && (
                <p className="text-xs opacity-85 break-all pt-1">
                  File: {verifiedFileMeta.name} ({formatBytes(verifiedFileMeta.size)}) · Algorithm:{" "}
                  RSASSA-PKCS1-v1_5 ({verifiedFileMeta.hash}) · Signature source:{" "}
                  {verifiedFileMeta.signatureSource}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-30 border border-border rounded-xl flex items-center justify-center p-4 sm:p-6 text-text-muted italic text-sm text-center">
            Run verification to see result here...
          </div>
        )}

        {sha256Card}
      </div>
    );

  const infoPanel = (
    <div className="min-w-0 max-w-full rounded-2xl border border-warning/20 bg-warning/10 p-3.5 sm:p-5 flex items-start gap-3">
      <ShieldAlert className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 max-w-full space-y-1.5 text-sm">
        <h3 className="font-bold text-warning">Signing is not encryption</h3>
        <p className="text-text-2 leading-relaxed">
          An RSA digital signature proves <strong>authorship and integrity</strong>: you sign with
          your <em>private key</em>, and anyone can verify with your <em>public key</em>. Signing
          does <strong>not</strong> hide or encrypt the message or file contents — to protect
          confidentiality, encrypt the data separately (for example with AES-GCM).
        </p>
        <p className="text-xs text-text-secondary leading-relaxed">
          Binary file hashing and RSASSA-PKCS1-v1_5 operations execute locally in your browser via
          Web Crypto over the raw file bytes. Neither your files nor your keys are uploaded.
        </p>
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      tabs={tabs}
      input={inputPanel}
      output={outputPanel}
      infoPanel={infoPanel}
    />
  );
}
