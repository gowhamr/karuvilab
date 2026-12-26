"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { blobManager } from "@/src/lib/blob-manager";
import {
  KVENC_DEFAULT_ITERATIONS,
  KVENC_DEFAULT_MAX_FILE_BYTES,
  type KvencEncryptResult,
  type KvencDecryptResult,
} from "@/src/lib/crypto-envelope";
import { Lock, Unlock, Key, AlertCircle, Eye, EyeOff, Info, FileLock2, FileKey2, Upload, Download, XCircle } from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { ToolInput } from "@/components/ui/ToolInput";
type KeyMode = "passphrase" | "rawkey";
type AesAction = "encrypt" | "decrypt" | "encrypt-file" | "decrypt-file";

function normalizeRawKeyToHex(input: string, format: "hex" | "base64"): string {
  const clean = input.trim();
  if (format === "hex") {
    return clean;
  }
  const binary = atob(clean);
  return Array.from(binary)
    .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
    .join("");
}

export default function AesClient() {
  const [action, setAction] = useState<AesAction>('encrypt');
  const [inputText, setInputText] = useState("");
  const [keyMode, setKeyMode] = useState<KeyMode>("passphrase");
  const [password, setPassword] = useState("");
  const [rawKey, setRawKey] = useState("");
  const [rawKeyFormat, setRawKeyFormat] = useState<"hex" | "base64">("hex");
  const [customIv, setCustomIv] = useState("");
  const [showCustomIv, setShowCustomIv] = useState(false);
  const [mode, setMode] = useState<'GCM' | 'CBC'>('GCM');
  const [keySize, setKeySize] = useState<128 | 192 | 256>(256);
  const [result, setResult] = useState("");
  const [ivHex, setIvHex] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileResult, setFileResult] = useState<{
    blob: Blob;
    fileName: string;
    mimeType: string;
    originalSize: number;
    outputSize: number;
    chunks: number;
    iterations: number;
  } | null>(null);
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const isFileMode = action === 'encrypt-file' || action === 'decrypt-file';

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsProcessing(false);
    setProgress(null);
    setError("Operation cancelled.");
  }, []);

  const handleFileChange = useCallback((file: File | null) => {
    setFileResult(null);
    setError(null);
    setProgress(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > KVENC_DEFAULT_MAX_FILE_BYTES) {
      setSelectedFile(null);
      setError(`File exceeds maximum supported size (${Math.round(KVENC_DEFAULT_MAX_FILE_BYTES / (1024 * 1024))} MB).`);
      return;
    }
    setSelectedFile(file);
  }, []);

  const handleFileProcess = useCallback(async () => {
    if (!selectedFile) {
      setError("Please select a file first.");
      return;
    }
    if (!password) {
      setError("Passphrase is required for .kvenc file encryption/decryption.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setFileResult(null);
    setProgress({ percent: 2, message: "Preparing worker…" });

    try {
      if (action === 'encrypt-file') {
        const encRes = await workerOrchestrator.dispatch<KvencEncryptResult>(
          'encryptFileEnvelope',
          [selectedFile, password, { fileName: selectedFile.name, mimeType: selectedFile.type, iterations: KVENC_DEFAULT_ITERATIONS }],
          undefined,
          (p) => {
            if (!controller.signal.aborted) setProgress({ percent: Math.min(100, Math.max(0, p.percent)), message: p.message ?? "Encrypting…" });
          },
          controller.signal,
          false,
          0,
          260,
          180000
        );
        if (controller.signal.aborted) return;
        setFileResult({
          blob: encRes.blob,
          fileName: encRes.outputFileName,
          mimeType: 'application/octet-stream',
          originalSize: selectedFile.size,
          outputSize: encRes.encryptedSize,
          chunks: encRes.header.chunkCount,
          iterations: encRes.header.iter,
        });
      } else {
        const decRes = await workerOrchestrator.dispatch<KvencDecryptResult>(
          'decryptFileEnvelope',
          [selectedFile, password, { maxFileBytes: KVENC_DEFAULT_MAX_FILE_BYTES }],
          undefined,
          (p) => {
            if (!controller.signal.aborted) setProgress({ percent: Math.min(100, Math.max(0, p.percent)), message: p.message ?? "Decrypting…" });
          },
          controller.signal,
          false,
          0,
          260,
          180000
        );
        if (controller.signal.aborted) return;
        setFileResult({
          blob: decRes.blob,
          fileName: decRes.fileName,
          mimeType: decRes.mimeType,
          originalSize: selectedFile.size,
          outputSize: decRes.size,
          chunks: decRes.header.chunkCount,
          iterations: decRes.header.iter,
        });
      }
      setProgress({ percent: 100, message: "Complete" });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
        setError("Operation cancelled.");
      } else {
        setError(err instanceof Error ? err.message : "File operation failed.");
      }
      setProgress(null);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  }, [action, password, selectedFile]);

  const handleProcess = useCallback(async () => {
    if (isFileMode) {
      await handleFileProcess();
      return;
    }

    const isEncrypt = action === 'encrypt';

    if (!inputText.trim()) {
      setError("Please enter text to process");
      return;
    }
    if (inputText.length > 5 * 1024 * 1024) {
      setError("Input text is too large. Maximum size is 5MB.");
      return;
    }

    const credential = keyMode === "passphrase" ? password : rawKey;
    if (!credential.trim()) {
      setError(keyMode === "passphrase" ? "Passphrase is required" : "Raw key (hex or base64) is required");
      return;
    }

    // For raw key mode, normalise to hex before passing to worker
    const isRawKey = keyMode === "rawkey";
    let keyForWorker = credential;
    if (isRawKey) {
      try {
        keyForWorker = normalizeRawKeyToHex(credential, rawKeyFormat);
      } catch {
        setError(`Invalid ${rawKeyFormat === "base64" ? "Base64" : "hex"} raw key`);
        return;
      }
    }

    const ivForWorker = showCustomIv && customIv.trim() ? customIv.trim() : undefined;

    setIsProcessing(true);
    setError(null);
    setResult("");
    setIvHex(null);

    try {
      if (isEncrypt) {
        const res = await workerOrchestrator.dispatch<{ ciphertextBase64: string; ivHex: string }>(
          "aesEncrypt",
          [inputText, keyForWorker, mode, keySize, isRawKey, ivForWorker]
        );
        setResult(res.ciphertextBase64);
        setIvHex(res.ivHex);
      } else {
        const plain = await workerOrchestrator.dispatch<string>(
          "aesDecrypt",
          [inputText, keyForWorker, mode, keySize, isRawKey, ivForWorker]
        );
        setResult(plain);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `AES ${action} failed. Check your key or ciphertext.`);
    } finally {
      setIsProcessing(false);
    }
  }, [action, customIv, handleFileProcess, inputText, isFileMode, keyMode, keySize, mode, password, rawKey, rawKeyFormat, showCustomIv]);

  const switchAction = useCallback((a: AesAction) => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setAction(a);
    setError(null);
    setResult("");
    setIvHex(null);
    setFileResult(null);
    setProgress(null);
    setIsProcessing(false);
  }, []);

  const keyBits = keySize;
  const ivLen = mode === 'GCM' ? 12 : 16;

  return (
    <ToolWorkspace
      tabs={{
        options: [
          { id: 'encrypt', label: 'Encrypt Text', icon: <Lock className="w-4 h-4" /> },
          { id: 'decrypt', label: 'Decrypt Text', icon: <Unlock className="w-4 h-4" /> },
          { id: 'encrypt-file', label: 'Encrypt File', icon: <FileLock2 className="w-4 h-4" /> },
          { id: 'decrypt-file', label: 'Decrypt File', icon: <FileKey2 className="w-4 h-4" /> },
        ],
        activeId: action,
        onChange: switchAction
      }}
      input={
        <div className="space-y-6 min-w-0 max-w-full">
          {isFileMode ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0] ?? null;
                  handleFileChange(f);
                }}
                className="p-4 sm:p-6 rounded-2xl border-2 border-dashed border-border bg-bg text-center space-y-3"
              >
                <Upload className="w-7 h-7 mx-auto text-primary" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-text">
                    {action === 'encrypt-file' ? 'Select any binary file to encrypt (.kvenc)' : 'Select a .kvenc encrypted file'}
                  </p>
                  <p className="text-xs text-text-muted">
                    Processed locally in a Web Worker in 1 MiB authenticated chunks (max 250 MB).
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-11 px-4 py-2 rounded-xl border border-border bg-surface text-xs font-bold text-text hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    Choose File
                  </button>
                  {selectedFile && (
                    <button
                      type="button"
                      onClick={() => handleFileChange(null)}
                      className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-semibold text-text-muted hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={action === 'decrypt-file' ? '.kvenc,application/octet-stream' : undefined}
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                {selectedFile && (
                  <p className="text-xs font-mono text-text-2 break-all pt-1">
                    {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>

              <ToolInput
                id="aes-file-passphrase"
                type="password"
                label="Passphrase"
                placeholder="Enter passphrase (PBKDF2-SHA256 / 600,000 iterations)"
                value={password}
                onChange={setPassword}
              />

              <p className="text-xs text-text-muted flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Format: <strong>.kvenc v1</strong> (AES-256-GCM, per-chunk nonce + AAD authentication). Original filename and MIME type are encrypted inside the payload. Losing your passphrase makes the file unrecoverable.
                </span>
              </p>
            </div>
          ) : (
            <ToolInput
              label={action === 'encrypt' ? 'Plaintext Input' : 'Base64 Ciphertext Input'}
              value={inputText}
              onChange={setInputText}
              placeholder={action === 'encrypt' ? 'Type sensitive message here…' : 'Paste Base64 ciphertext string here…'}
              rows={5}
              mono
            />
          )}

          <div className="flex flex-wrap gap-2">
            <button
              id="aes-submit-btn"
              type="button"
              onClick={handleProcess}
              disabled={isProcessing}
              className="flex-1 min-w-0 min-h-11 py-3 px-4 rounded-xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition shadow-lg shadow-primary/20 focus-visible:ring-2 focus-visible:ring-border-focus outline-none cursor-pointer"
            >
              {action === 'encrypt' || action === 'encrypt-file' ? <Lock className="w-5 h-5" aria-hidden="true" /> : <Unlock className="w-5 h-5" aria-hidden="true" />}
              {isProcessing
                ? 'Processing…'
                : action === 'encrypt'
                ? 'Encrypt Text'
                : action === 'decrypt'
                ? 'Decrypt Text'
                : action === 'encrypt-file'
                ? 'Encrypt File'
                : 'Decrypt File'}
            </button>
            {isProcessing && isFileMode && (
              <button
                type="button"
                onClick={handleCancel}
                className="min-h-11 px-4 rounded-xl border border-error/40 bg-error/10 text-error font-bold text-sm flex items-center gap-1.5 hover:bg-error/20 focus-visible:ring-2 focus-visible:ring-border-focus outline-none cursor-pointer"
              >
                <XCircle className="w-4 h-4" aria-hidden="true" /> Cancel
              </button>
            )}
          </div>

          {progress && isFileMode && (
            <div aria-live="polite" className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-text-muted tabular-nums">
                <span>{progress.message}</span>
                <span>{progress.percent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-bg overflow-hidden border border-border">
                <div
                  className="h-full bg-primary transition-transform"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-error/10 border border-error/20 text-error flex items-center gap-2" role="alert">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-medium break-words">{error}</p>
            </div>
          )}
        </div>
      }
      optionsPanel={
        isFileMode ? (
          <div className="space-y-4 text-xs text-text-muted min-w-0 max-w-full">
            <h3 className="text-sm font-bold text-text">Envelope Security Profile (.kvenc v1)</h3>
            <ul className="space-y-2 list-disc pl-4">
              <li>Cipher: <strong>AES-256-GCM</strong> (authenticated, 128-bit tag per chunk)</li>
              <li>KDF: <strong>PBKDF2-SHA256</strong> (600,000 iterations, random 16-byte salt)</li>
              <li>Chunk Framing: <strong>1 MiB</strong> chunks, XOR-indexed 12-byte nonces, header + index + EOF bound as AAD</li>
              <li>Privacy: filename and MIME type are encrypted inside chunk 0 — only file size range is visible externally</li>
              <li>Interoperability: KaruviLab&apos;s own versioned container (not standard ZIP/OpenSSL format)</li>
            </ul>
          </div>
        ) : (
        <div className="space-y-6">
          {/* Config Row — Mode + Key Size */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor="aes-mode-select" className="text-sm font-bold text-text-2 block mb-2">AES Mode</label>
              <select
                id="aes-mode-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as 'GCM' | 'CBC')}
                className="w-full min-h-11 px-4 py-3 bg-bg border border-border rounded-xl text-sm font-medium outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-border-focus transition-all"
              >
                <option value="GCM">AES-GCM (Recommended)</option>
                <option value="CBC">AES-CBC (Cipher Block Chaining)</option>
              </select>
            </div>

            <div>
              <label htmlFor="aes-keysize-select" className="text-sm font-bold text-text-2 block mb-2">Key Size</label>
              <select
                id="aes-keysize-select"
                value={keySize}
                onChange={(e) => setKeySize(Number(e.target.value) as 128 | 192 | 256)}
                className="w-full min-h-11 px-4 py-3 bg-bg border border-border rounded-xl text-sm font-medium outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-border-focus transition-all"
              >
                <option value={256}>256-bit (Strongest)</option>
                <option value={192}>192-bit</option>
                <option value={128}>128-bit</option>
              </select>
            </div>
          </div>

          {/* Key Mode toggle */}
          <div className="space-y-4 pt-4 border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-text-2 flex items-center gap-2">
                <Key className="w-4 h-4 text-primary" aria-hidden="true" /> Key Input Mode
              </span>
              <div className="flex gap-1 p-1 bg-bg rounded-lg border border-border">
                <button
                  id="aes-keymode-passphrase"
                  type="button"
                  aria-pressed={keyMode === "passphrase"}
                  onClick={() => setKeyMode("passphrase")}
                  className={`min-h-11 px-3 py-1.5 rounded-md text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-border-focus outline-none ${
                    keyMode === "passphrase" ? "bg-primary text-white" : "text-text-muted hover:text-text"
                  }`}
                >
                  Passphrase
                </button>
                <button
                  id="aes-keymode-rawkey"
                  type="button"
                  aria-pressed={keyMode === "rawkey"}
                  onClick={() => setKeyMode("rawkey")}
                  className={`min-h-11 px-3 py-1.5 rounded-md text-xs font-semibold transition focus-visible:ring-2 focus-visible:ring-border-focus outline-none ${
                    keyMode === "rawkey" ? "bg-primary text-white" : "text-text-muted hover:text-text"
                  }`}
                >
                  Raw Key
                </button>
              </div>
            </div>

            {keyMode === "passphrase" ? (
              <ToolInput
                id="aes-passphrase-input"
                type="password"
                label="Passphrase"
                placeholder="Enter passphrase (key derived via PBKDF2 / 600k iterations)"
                value={password}
                onChange={setPassword}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <ToolInput
                      id="aes-rawkey-input"
                      label={`Raw AES Key (${keyBits / 8} bytes = ${keyBits / 4} hex chars or ${Math.ceil(keyBits / 8 / 3) * 4} base64 chars)`}
                      placeholder={rawKeyFormat === "hex"
                        ? `${keyBits / 4} hex chars e.g. 00112233...`
                        : `Base64-encoded ${keyBits / 8}-byte key`}
                      value={rawKey}
                      onChange={setRawKey}
                      mono
                    />
                  </div>
                  <select
                    id="aes-rawkey-format"
                    aria-label="Raw key format"
                    value={rawKeyFormat}
                    onChange={(e) => setRawKeyFormat(e.target.value as "hex" | "base64")}
                    className="min-h-11 px-4 py-3 bg-bg border border-border rounded-xl text-sm font-medium outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-border-focus transition-all h-[52px]"
                  >
                    <option value="hex">Hex</option>
                    <option value="base64">Base64</option>
                  </select>
                </div>
                <p className="text-xs text-text-muted flex items-center gap-1">
                  <Info className="w-3 h-3 shrink-0" aria-hidden="true" />
                  Raw key is used directly — no key derivation. Keep it secret and store it securely.
                </p>
              </div>
            )}
          </div>

          {/* IV Section */}
          <div className="border-t border-border pt-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-text-2 tabular-nums">
                Initialisation Vector (IV) — {ivLen} bytes
              </span>
              <button
                id="aes-custom-iv-toggle"
                type="button"
                onClick={() => setShowCustomIv(v => !v)}
                className="min-h-11 px-2 text-xs font-semibold text-primary hover:underline flex items-center gap-1 rounded-md focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
              >
                {showCustomIv ? <EyeOff className="w-3 h-3" aria-hidden="true" /> : <Eye className="w-3 h-3" aria-hidden="true" />}
                {showCustomIv ? "Use auto-generated IV" : "Provide custom IV"}
              </button>
            </div>

            {showCustomIv ? (
              <div className="space-y-2">
                <ToolInput
                  id="aes-custom-iv-input"
                  label="Custom IV (Hex)"
                  value={customIv}
                  onChange={setCustomIv}
                  placeholder={`${ivLen * 2} hex chars (${ivLen} bytes) — required for decryption when IV was custom`}
                  mono
                />
                <p className="text-xs text-text-muted flex items-center gap-1">
                  <Info className="w-3 h-3 shrink-0" aria-hidden="true" />
                  For encryption: leave blank to auto-generate. For decryption: paste the IV shown after encrypting.
                </p>
              </div>
            ) : (
              <p className="text-xs text-text-muted">
                IV will be auto-generated per encryption and shown in the result panel. Copy it for later decryption.
              </p>
            )}
          </div>
        </div>
        )
      }
      output={
        isFileMode ? (
          <div className="flex flex-col h-full min-h-[280px] min-w-0 max-w-full" aria-live="polite">
            {fileResult ? (
              <div className="p-4 sm:p-6 rounded-2xl border border-success/30 bg-success/10 space-y-4">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-success">
                    {action === 'encrypt-file' ? 'File encrypted & authenticated' : 'File decrypted & integrity verified'}
                  </p>
                  <p className="text-xs font-mono text-text break-all">{fileResult.fileName}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs tabular-nums min-w-0">
                  <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                    <span className="text-text-muted block">Input Size</span>
                    <span className="font-bold text-text">{(fileResult.originalSize / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                    <span className="text-text-muted block">Output Size</span>
                    <span className="font-bold text-text">{(fileResult.outputSize / 1024).toFixed(1)} KB</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                    <span className="text-text-muted block">Authenticated Chunks</span>
                    <span className="font-bold text-text">{fileResult.chunks}</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface border border-border min-w-0">
                    <span className="text-text-muted block">PBKDF2 Iterations</span>
                    <span className="font-bold text-text">{fileResult.iterations.toLocaleString()}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => blobManager.download(fileResult.blob, fileResult.fileName)}
                    className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold flex items-center gap-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" /> Download {fileResult.fileName.length > 24 ? 'File' : fileResult.fileName}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFileResult(null);
                      setProgress(null);
                    }}
                    className="min-h-11 px-4 py-2 rounded-xl border border-border text-sm font-semibold text-text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                  >
                    Clear Result
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-6 rounded-2xl border border-dashed border-border bg-surface text-xs text-text-muted">
                {action === 'encrypt-file'
                  ? 'Choose a file and passphrase, then click Encrypt File to generate an authenticated .kvenc archive locally.'
                  : 'Choose a .kvenc file and enter the original passphrase to verify every chunk and restore the original file.'}
              </div>
            )}
          </div>
        ) : (
        <div className="flex flex-col h-full min-h-[400px]">
          {ivHex && (
            <div aria-live="polite" className="p-3 rounded-xl bg-warning/10 border border-warning/20 space-y-1 mb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-warning">
                  IV (Initialisation Vector) — save this for decryption
                </span>
                <CopyButton text={ivHex} aria-label="Copy Initialisation Vector" />
              </div>
              <p className="font-mono text-xs text-text break-all">{ivHex}</p>
              <p className="text-xs text-text-2">
                When using raw key mode, you must provide this IV to decrypt. For passphrase mode, the IV is embedded in the ciphertext automatically.
              </p>
            </div>
          )}
          
          <ToolResultArea
            label={action === 'encrypt' ? 'Base64 Encrypted Result' : 'Decrypted Plaintext'}
            value={result}
            onClear={() => {
              setResult("");
              setIvHex(null);
            }}
          />
        </div>
        )
      }
    />
  );
}
