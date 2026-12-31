"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { CopyButton } from "@/components/ui/CopyButton";
import { blobManager } from "@/src/lib/blob-manager";
import {
  convertEcdsaPemToOpenSsh,
  type ConvertEcdsaPemToOpenSshResult,
  type EcdsaNamedCurve,
} from "@/src/lib/security/openssh-keys";
import { workerManager } from "@/src/workers/manager";
import { FileSignature, CheckCircle2, XCircle, RefreshCw, Key, Terminal, AlertTriangle, Trash2 } from "lucide-react";

type Curve = 'P-256' | 'P-384' | 'P-521';
type Tab = 'generate' | 'sign' | 'verify' | 'openssh';

const ECDSA_KEY_TYPES: Readonly<Record<EcdsaNamedCurve, string>> = {
  'P-256': 'ecdsa-sha2-nistp256',
  'P-384': 'ecdsa-sha2-nistp384',
  'P-521': 'ecdsa-sha2-nistp521',
};

function sanitizeComment(value: string): string {
  return value.replace(/[\r\n]+/g, ' ');
}

export default function EcdsaClient() {
  const [activeTab, setActiveTab] = useState<Tab>('sign');
  const [curve, setCurve] = useState<Curve>('P-256');
  const [publicKeyPem, setPublicKeyPem] = useState("");
  const [privateKeyPem, setPrivateKeyPem] = useState("");
  const [message, setMessage] = useState("");
  const [signatureB64, setSignatureB64] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<boolean | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyComment, setKeyComment] = useState("");
  const [openSshState, setOpenSshState] = useState<{
    key: string;
    result: ConvertEcdsaPemToOpenSshResult;
  } | null>(null);
  const [openSshError, setOpenSshError] = useState<{ key: string; message: string } | null>(null);
  const [isConvertingOpenSsh, setIsConvertingOpenSsh] = useState(false);

  const trimmedPublicKey = publicKeyPem.trim();
  const trimmedPrivateKey = privateKeyPem.trim();
  const normalizedComment = sanitizeComment(keyComment).trim();
  const conversionKey = trimmedPublicKey
    ? `${trimmedPublicKey}\0${trimmedPrivateKey}\0${normalizedComment}`
    : '';
  const openSshResult =
    conversionKey && openSshState?.key === conversionKey ? openSshState.result : null;
  const currentOpenSshError =
    conversionKey && openSshError?.key === conversionKey ? openSshError.message : null;

  const abortControllerRef = useRef<AbortController | null>(null);
  const openSshAbortRef = useRef<AbortController | null>(null);
  const openSshSeqRef = useRef(0);
  const openSshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelOpenSshConversion = useCallback(() => {
    if (openSshTimerRef.current !== null) {
      clearTimeout(openSshTimerRef.current);
      openSshTimerRef.current = null;
    }
    openSshAbortRef.current?.abort();
    openSshAbortRef.current = null;
    openSshSeqRef.current += 1;
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      cancelOpenSshConversion();
    };
  }, [cancelOpenSshConversion]);

  const runOpenSshConversion = useCallback(async (pubPem: string, privPem: string, comment: string) => {
    cancelOpenSshConversion();
    const trimmedPub = pubPem.trim();
    const trimmedPriv = privPem.trim();
    if (!trimmedPub) {
      setOpenSshState(null);
      setOpenSshError(null);
      setIsConvertingOpenSsh(false);
      return;
    }
    const cleanComment = sanitizeComment(comment).trim();
    const requestKey = `${trimmedPub}\0${trimmedPriv}\0${cleanComment}`;

    if (trimmedPub.length > 1 * 1024 * 1024 || trimmedPriv.length > 1 * 1024 * 1024) {
      setOpenSshState(null);
      setOpenSshError({
        key: requestKey,
        message: "Key PEM is too large. Maximum size is 1MB.",
      });
      setIsConvertingOpenSsh(false);
      return;
    }

    const controller = new AbortController();
    openSshAbortRef.current = controller;
    const seq = openSshSeqRef.current;

    setIsConvertingOpenSsh(true);
    setOpenSshError(null);

    try {
      const result = await convertEcdsaPemToOpenSsh({
        publicKeyPem: trimmedPub,
        privateKeyPem: trimmedPriv || undefined,
        comment: cleanComment || undefined,
      });
      if (controller.signal.aborted || seq !== openSshSeqRef.current) return;
      setOpenSshState({ key: requestKey, result });
    } catch (err) {
      if (controller.signal.aborted || seq !== openSshSeqRef.current) return;
      setOpenSshState(null);
      setOpenSshError({
        key: requestKey,
        message: err instanceof Error ? err.message : 'OpenSSH conversion failed',
      });
    } finally {
      if (!controller.signal.aborted && seq === openSshSeqRef.current) {
        setIsConvertingOpenSsh(false);
      }
    }
  }, [cancelOpenSshConversion]);

  useEffect(() => {
    if (activeTab !== 'openssh' || !trimmedPublicKey) {
      cancelOpenSshConversion();
      return;
    }

    if (openSshTimerRef.current !== null) {
      clearTimeout(openSshTimerRef.current);
    }
    openSshTimerRef.current = setTimeout(() => {
      openSshTimerRef.current = null;
      void runOpenSshConversion(publicKeyPem, privateKeyPem, keyComment);
    }, 150);

    return () => {
      cancelOpenSshConversion();
    };
  }, [activeTab, trimmedPublicKey, publicKeyPem, privateKeyPem, keyComment, runOpenSshConversion, cancelOpenSshConversion]);

  const handleClearKeys = useCallback(() => {
    cancelOpenSshConversion();
    setPublicKeyPem("");
    setPrivateKeyPem("");
    setOpenSshState(null);
    setOpenSshError(null);
    setIsConvertingOpenSsh(false);
    setError(null);
    setVerifyStatus(null);
  }, [cancelOpenSshConversion]);

  const handleDownloadOpenSsh = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    blobManager.download(blob, filename);
  };

  const handleGenKeys = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setVerifyStatus(null);
    try {
      const keys = await workerManager.run('ecdsaGenerateKeyPair', [curve], { signal: controller.signal });
      if (controller.signal.aborted) return;
      setPublicKeyPem(keys.publicKeyPem);
      setPrivateKeyPem(keys.privateKeyPem);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.message === 'Task cancelled')) return;
      setError(err instanceof Error ? err.message : 'ECDSA KeyGen failed');
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
      }
    }
  }, [curve]);

  const handleSign = useCallback(async () => {
    if (!message.trim() || !privateKeyPem.trim()) {
      setError("Message and Private Key PEM required");
      return;
    }
    if (message.length > 5 * 1024 * 1024) {
      setError("Input message is too large. Maximum size is 5MB.");
      return;
    }
    if (privateKeyPem.length > 1 * 1024 * 1024) {
      setError("Key PEM is too large. Maximum size is 1MB.");
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setVerifyStatus(null);
    try {
      const sig = await workerManager.run('ecdsaSign', [message, privateKeyPem, curve], { signal: controller.signal });
      if (controller.signal.aborted) return;
      setSignatureB64(sig);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.message === 'Task cancelled')) return;
      setError(err instanceof Error ? err.message : 'ECDSA signing failed');
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
      }
    }
  }, [message, privateKeyPem, curve]);

  const handleVerify = useCallback(async () => {
    if (!message.trim() || !signatureB64.trim() || !publicKeyPem.trim()) {
      setError("Message, Signature, and Public Key required for verification");
      return;
    }
    if (message.length > 5 * 1024 * 1024) {
      setError("Input message is too large. Maximum size is 5MB.");
      return;
    }
    if (publicKeyPem.length > 1 * 1024 * 1024) {
      setError("Key PEM is too large. Maximum size is 1MB.");
      return;
    }
    if (signatureB64.length > 1 * 1024 * 1024) {
      setError("Signature is too large. Maximum size is 1MB.");
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setVerifyStatus(null);
    try {
      const valid = await workerManager.run('ecdsaVerify', [message, signatureB64, publicKeyPem, curve], { signal: controller.signal });
      if (controller.signal.aborted) return;
      setVerifyStatus(valid);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.message === 'Task cancelled')) return;
      setError(err instanceof Error ? err.message : 'ECDSA verification failed');
    } finally {
      if (!controller.signal.aborted) {
        setIsProcessing(false);
      }
    }
  }, [message, signatureB64, publicKeyPem, curve]);

  const renderInput = () => {
    if (activeTab === 'generate') {
      return (
        <div className="space-y-4">
          <p className="text-sm text-text-3">
            Select a curve in the options below and click Generate to create a new ECDSA keypair. The keys will be populated for signing and verifying.
          </p>
        </div>
      );
    }

    if (activeTab === 'sign') {
      return (
        <div className="space-y-4">
          <ToolInput
            label="Private Key (PKCS#8 PEM)"
            value={privateKeyPem}
            onChange={setPrivateKeyPem}
            placeholder={"-----BEGIN PRIVATE KEY-----\n..."}
            rows={6}
            mono
            id="ecdsa-privkey-input"
          />
          <ToolInput
            label="Message Data"
            value={message}
            onChange={setMessage}
            placeholder="Enter message to sign..."
            rows={4}
            mono
            id="ecdsa-message-sign-input"
          />
        </div>
      );
    }

    if (activeTab === 'openssh') {
      const hasPublic = Boolean(publicKeyPem.trim());
      const hasPrivate = Boolean(privateKeyPem.trim());
      return (
        <div className="space-y-4 min-w-0 max-w-full">
          <div
            role="note"
            aria-label="OpenSSH private key security warning"
            className="p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning-text text-sm flex items-start gap-3 min-w-0 max-w-full"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
            <div className="space-y-1.5 min-w-0">
              <p className="font-bold">Unencrypted private key export (cipher &quot;none&quot;)</p>
              <p className="leading-relaxed">
                Exported OpenSSH private keys use cipher <code className="font-mono font-semibold">&quot;none&quot;</code> and kdf <code className="font-mono font-semibold">&quot;none&quot;</code> because the Web Crypto API lacks native <code className="font-mono">bcrypt-pbkdf</code>. Encrypt before saving to disk:
              </p>
              <p className="font-mono text-xs sm:text-sm bg-bg/70 border border-warning/20 rounded-lg px-3 py-1.5 w-fit max-w-full break-all">
                ssh-keygen -p -f id_ecdsa
              </p>
              <p className="text-xs opacity-90">
                Keys stay in browser memory for this session only and are never saved to browser storage or sent over the network.
              </p>
            </div>
          </div>

          <div className="space-y-2 min-w-0">
            <label htmlFor="ecdsa-openssh-comment" className="text-sm font-semibold text-text-2">
              Key Comment <span className="font-normal text-text-3">(optional)</span>
            </label>
            <input
              id="ecdsa-openssh-comment"
              type="text"
              value={keyComment}
              onChange={(e) => setKeyComment(sanitizeComment(e.target.value))}
              placeholder="user@host"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 max-w-full px-4 py-3 min-h-11 bg-bg border border-border rounded-xl text-text placeholder:text-text-4 font-mono text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
            />
            <p className="text-xs text-text-3">
              Appended to the public key line and private key metadata. Line breaks are stripped automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-text-3 min-w-0">
            <span className={`px-2.5 py-1 rounded-lg border ${hasPublic ? 'bg-success/10 border-success/20 text-success' : 'bg-bg border-border text-text-3'}`}>
              {hasPublic ? 'Public Key (SPKI) loaded' : 'Public Key (SPKI) missing'}
            </span>
            <span className={`px-2.5 py-1 rounded-lg border ${hasPrivate ? 'bg-success/10 border-success/20 text-success' : 'bg-bg border-border text-text-3'}`}>
              {hasPrivate ? 'Private Key (PKCS#8) loaded' : 'Private Key (PKCS#8) optional'}
            </span>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <ToolInput
          label="Public Key (SPKI PEM)"
          value={publicKeyPem}
          onChange={setPublicKeyPem}
          placeholder={"-----BEGIN PUBLIC KEY-----\n..."}
          rows={5}
          mono
          id="ecdsa-pubkey-input"
        />
        <ToolInput
          label="Message Data"
          value={message}
          onChange={setMessage}
          placeholder="Enter message to verify..."
          rows={3}
          mono
          id="ecdsa-message-verify-input"
        />
        <ToolInput
          label="Signature (Base64)"
          value={signatureB64}
          onChange={setSignatureB64}
          placeholder="Enter ECDSA signature..."
          rows={3}
          mono
          id="ecdsa-sig-input"
        />
      </div>
    );
  };

  const renderOptions = () => {
    if (activeTab === 'openssh') {
      const hasAnyKey = Boolean(publicKeyPem.trim() || privateKeyPem.trim());
      return (
        <div className="space-y-3 min-w-0 max-w-full">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              id="ecdsa-openssh-convert-btn"
              type="button"
              onClick={() => {
                void runOpenSshConversion(publicKeyPem, privateKeyPem, keyComment);
              }}
              disabled={!publicKeyPem.trim() || isConvertingOpenSsh}
              className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <RefreshCw className={`w-4 h-4 ${isConvertingOpenSsh ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isConvertingOpenSsh ? 'Converting...' : 'Convert Current Keys'}
            </button>
            <button
              id="ecdsa-openssh-clear-btn"
              type="button"
              onClick={handleClearKeys}
              disabled={!hasAnyKey}
              className="min-h-11 px-4 py-2 rounded-xl bg-bg border border-border text-text-2 font-semibold text-sm flex items-center justify-center gap-2 hover:text-error hover:border-error/40 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Clear Keys
            </button>
          </div>
          <p className="text-xs text-text-3">
            &quot;Clear Keys&quot; clears React state references in memory; JavaScript garbage-collection timing is not guaranteed.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="ecdsa-curve-select" className="text-sm font-bold text-text-2">Elliptic Curve:</label>
            <select
              id="ecdsa-curve-select"
              value={curve}
              onChange={(e) => setCurve(e.target.value as Curve)}
              className="min-h-11 px-3 py-2 rounded-xl bg-bg border border-divider text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus:border-primary transition-all"
            >
              <option value="P-256">NIST P-256 (secp256r1 - Standard)</option>
              <option value="P-384">NIST P-384 (secp384r1 - High)</option>
              <option value="P-521">NIST P-521 (Maximum)</option>
            </select>
          </div>
          
          {activeTab === 'generate' && (
            <button
              id="ecdsa-genkeys-btn"
              type="button"
              onClick={handleGenKeys}
              disabled={isProcessing}
              className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <RefreshCw className={`w-4 h-4 ${isProcessing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Generate EC Keypair
            </button>
          )}
          {activeTab === 'sign' && (
            <button
              id="ecdsa-sign-btn"
              type="button"
              onClick={handleSign}
              disabled={isProcessing}
              className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <FileSignature className="w-5 h-5" aria-hidden="true" />
              Sign Message
            </button>
          )}
          {activeTab === 'verify' && (
            <button
              id="ecdsa-verify-btn"
              type="button"
              onClick={handleVerify}
              disabled={isProcessing}
              className="min-h-11 px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            >
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              Verify Signature
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderOutput = () => {
    if (activeTab === 'generate') {
      return (
        <div className="flex flex-col space-y-4 h-full">
          <ToolResultArea
            label="Private Key (PKCS#8 PEM)"
            value={privateKeyPem}
            error={error || undefined}
            onClear={() => setPrivateKeyPem("")}
            className="flex-1"
          />
          <ToolResultArea
            label="Public Key (SPKI PEM)"
            value={publicKeyPem}
            onClear={() => setPublicKeyPem("")}
            className="flex-1"
          />
        </div>
      );
    }

    if (activeTab === 'sign') {
      return (
        <div className="flex flex-col h-full">
          <ToolResultArea
            label="Base64 ECDSA Signature"
            value={signatureB64}
            error={error || undefined}
            onClear={() => setSignatureB64("")}
            className="flex-1"
          />
        </div>
      );
    }

    if (activeTab === 'openssh') {
      const hasPublic = Boolean(publicKeyPem.trim());
      const hasPrivate = Boolean(privateKeyPem.trim());

      if (!hasPublic) {
        return (
          <div className="flex flex-col h-full justify-center min-w-0 max-w-full">
            <div className="p-6 sm:p-8 rounded-xl border border-dashed border-border bg-bg/50 text-center space-y-2 min-w-0 max-w-full">
              <p className="text-sm font-semibold text-text-2">
                {hasPrivate ? 'Public key (SPKI PEM) required' : 'No ECDSA key loaded yet'}
              </p>
              <p className="text-sm text-text-3 max-w-md mx-auto">
                {hasPrivate
                  ? 'A private key is loaded, but OpenSSH export requires the matching SPKI public key. Paste it in the Verify tab, or generate a new pair in Generate Keys.'
                  : 'Generate a keypair in the Generate Keys tab, or paste an SPKI public key PEM in Verify (and optionally a matching PKCS#8 private key PEM in Sign).'}
              </p>
            </div>
          </div>
        );
      }

      if (currentOpenSshError) {
        return (
          <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
            {currentOpenSshError}
          </div>
        );
      }

      if (!openSshResult) {
        return (
          <div aria-live="polite" className="flex-1 flex items-center justify-center p-6 rounded-xl border border-border bg-bg/50 text-sm text-text-3 text-center">
            Converting ECDSA key to OpenSSH format...
          </div>
        );
      }

      const keyType = ECDSA_KEY_TYPES[openSshResult.curve];

      return (
        <div className="flex flex-col space-y-4 h-full min-w-0 max-w-full">
          <div className="p-4 rounded-xl bg-bg border border-border space-y-3 min-w-0 max-w-full">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-xs font-semibold uppercase tracking-wide text-text-3">Detected Curve</span>
                <span className="px-2.5 py-0.5 rounded-md bg-primary/10 text-accent-text font-mono text-xs font-semibold">
                  {openSshResult.curve}
                </span>
              </div>
              <span className="font-mono text-xs text-text-3 break-all">{keyType}</span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border min-w-0">
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wide text-text-3">
                  SHA-256 Fingerprint
                </div>
                <div className="font-mono text-sm text-text break-all">
                  {openSshResult.fingerprintSha256}
                </div>
              </div>
              <CopyButton
                text={openSshResult.fingerprintSha256}
                label="Copy Fingerprint"
                className="shrink-0 self-start sm:self-center"
              />
            </div>
          </div>

          <ToolResultArea
            label={`OpenSSH Public Key (${keyType})`}
            value={openSshResult.publicKey}
            onDownload={() =>
              handleDownloadOpenSsh(openSshResult.publicKey, 'id_ecdsa.pub', 'text/plain;charset=utf-8')
            }
            contentClassName="min-h-[120px]"
            className="flex-1"
          />

          {openSshResult.privateKey ? (
            <ToolResultArea
              label="OpenSSH Private Key (Unencrypted)"
              value={openSshResult.privateKey}
              onDownload={() => {
                if (!openSshResult.privateKey) return;
                handleDownloadOpenSsh(openSshResult.privateKey, 'id_ecdsa', 'application/x-pem-file');
              }}
              contentClassName="min-h-[160px]"
              className="flex-1"
            />
          ) : (
            <p className="text-xs text-text-3">
              Public key exported only. Paste a matching PKCS#8 private key in the Sign tab or generate a keypair in Generate Keys to also export <code className="font-mono">id_ecdsa</code>.
            </p>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full space-y-4" aria-live="polite">
        {error ? (
          <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
            {error}
          </div>
        ) : verifyStatus === null ? (
          <div className="flex-1 flex items-center justify-center border border-dashed border-border rounded-xl p-8 text-text-4 text-sm text-center">
            Click &quot;Verify Signature&quot; to check if the signature is valid.
          </div>
        ) : (
          <div className={`flex-1 p-6 rounded-xl border flex flex-col items-center justify-center gap-4 ${
            verifyStatus ? 'bg-success/10 border-success/20 text-success' : 'bg-error/10 border-error/20 text-error'
          }`}>
            {verifyStatus ? <CheckCircle2 className="w-16 h-16" aria-hidden="true" /> : <XCircle className="w-16 h-16" aria-hidden="true" />}
            <div className="text-center">
              <h4 className="font-bold text-xl mb-1">{verifyStatus ? "VALID SIGNATURE" : "INVALID SIGNATURE"}</h4>
              <p className="text-sm opacity-90 max-w-sm">
                {verifyStatus
                  ? `The signature was cryptographically verified using curve ${curve}.`
                  : "Verification failed. The message, signature, or public key does not match."}
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <ToolWorkspace
      tabs={{
        options: [
          { id: 'generate', label: 'Generate Keys', icon: <Key className="w-4 h-4" /> },
          { id: 'sign', label: 'Sign', icon: <FileSignature className="w-4 h-4" /> },
          { id: 'verify', label: 'Verify', icon: <CheckCircle2 className="w-4 h-4" /> },
          { id: 'openssh', label: 'OpenSSH Export', icon: <Terminal className="w-4 h-4" /> }
        ],
        activeId: activeTab,
        onChange: (id) => {
          setActiveTab(id as Tab);
          setError(null);
          setOpenSshError(null);
          setVerifyStatus(null);
        }
      }}
      input={renderInput()}
      optionsPanel={renderOptions()}
      output={renderOutput()}
    />
  );
}
