"use client";

import { useState, useCallback } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { workerOrchestrator } from "@/src/engine/workers/WorkerOrchestrator";
import { Lock, Unlock, Key, AlertCircle, Eye, EyeOff, Info } from "lucide-react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { ToolInput } from "@/components/ui/ToolInput";
type KeyMode = "passphrase" | "rawkey";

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
  const [action, setAction] = useState<'encrypt' | 'decrypt'>('encrypt');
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
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleProcess = useCallback(async () => {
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
        const res = await workerOrchestrator.run<{ ciphertextBase64: string; ivHex: string }>(
          "aesEncrypt",
          [inputText, keyForWorker, mode, keySize, isRawKey, ivForWorker]
        );
        setResult(res.ciphertextBase64);
        setIvHex(res.ivHex);
      } else {
        const plain = await workerOrchestrator.run<string>(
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
  }, [action, inputText, keyMode, password, rawKey, rawKeyFormat, mode, keySize, customIv, showCustomIv]);

  const switchAction = useCallback((a: 'encrypt' | 'decrypt') => {
    setAction(a);
    setError(null);
    setResult("");
    setIvHex(null);
  }, []);

  const keyBits = keySize;
  const ivLen = mode === 'GCM' ? 12 : 16;

  return (
    <ToolWorkspace
      tabs={{
        options: [
          { id: 'encrypt', label: 'Encrypt', icon: <Lock className="w-4 h-4" /> },
          { id: 'decrypt', label: 'Decrypt', icon: <Unlock className="w-4 h-4" /> }
        ],
        activeId: action,
        onChange: switchAction
      }}
      input={
        <div className="space-y-6">
          <ToolInput
            label={action === 'encrypt' ? 'Plaintext Input' : 'Base64 Ciphertext Input'}
            value={inputText}
            onChange={setInputText}
            placeholder={action === 'encrypt' ? 'Type sensitive message here…' : 'Paste Base64 ciphertext string here…'}
            rows={5}
            mono
          />

          <button
            id="aes-submit-btn"
            type="button"
            onClick={handleProcess}
            disabled={isProcessing}
            className="w-full min-h-11 py-3 rounded-xl bg-primary text-white font-bold text-base flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition shadow-lg shadow-primary/20 focus-visible:ring-2 focus-visible:ring-border-focus outline-none"
          >
            {action === 'encrypt' ? <Lock className="w-5 h-5" aria-hidden="true" /> : <Unlock className="w-5 h-5" aria-hidden="true" />}
            {isProcessing ? 'Processing…' : action === 'encrypt' ? 'Encrypt Text' : 'Decrypt Text'}
          </button>

          {error && (
            <div className="p-4 rounded-xl bg-error/10 border border-error/20 text-error flex items-center gap-2" role="alert">
              <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}
        </div>
      }
      optionsPanel={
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
      }
      output={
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
      }
    />
  );
}
