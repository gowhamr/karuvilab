"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { workerManager } from "@/src/workers/manager";
import { RefreshCw, AlertTriangle, Trash2, KeyRound, Terminal } from "lucide-react";
import { blobManager } from "@/src/lib/blob-manager";
import {
  convertRsaPemToOpenSsh,
  type ConvertRsaPemToOpenSshResult,
} from "@/src/lib/security/openssh-keys";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { CopyButton } from "@/components/ui/CopyButton";

type ModulusLength = 1024 | 2048 | 3072 | 4096;
type OutputTab = 'pem' | 'openssh';

const OUTPUT_TABS: ReadonlyArray<{ id: OutputTab; label: string }> = [
  { id: 'pem', label: 'PEM (SPKI / PKCS#8)' },
  { id: 'openssh', label: 'OpenSSH Export' },
];

function sanitizeComment(value: string): string {
  return value.replace(/[\r\n]+/g, ' ');
}

export default function RsaKeyGenClient() {
  const [modulusLength, setModulusLength] = useState<ModulusLength>(2048);
  const [hash, setHash] = useState<'SHA-256' | 'SHA-512'>('SHA-256');
  const [publicKeyPem, setPublicKeyPem] = useState("");
  const [privateKeyPem, setPrivateKeyPem] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<OutputTab>('pem');
  const [keyComment, setKeyComment] = useState("");
  const [openSshState, setOpenSshState] = useState<{
    key: string;
    result: ConvertRsaPemToOpenSshResult;
  } | null>(null);
  const [openSshError, setOpenSshError] = useState<{ key: string; message: string } | null>(null);
  const [isConverting, setIsConverting] = useState(false);

  const normalizedComment = sanitizeComment(keyComment).trim();
  const hasKeys = Boolean(publicKeyPem.trim() && privateKeyPem.trim());
  const conversionKey = hasKeys ? `${publicKeyPem}\0${privateKeyPem}\0${normalizedComment}` : '';
  const openSshResult =
    conversionKey && openSshState?.key === conversionKey ? openSshState.result : null;
  const currentOpenSshError =
    conversionKey && openSshError?.key === conversionKey ? openSshError.message : null;

  const tabListRef = useRef<HTMLDivElement>(null);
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
      cancelOpenSshConversion();
    };
  }, [cancelOpenSshConversion]);

  const runOpenSshConversion = useCallback(async (pubPem: string, privPem: string, comment: string) => {
    cancelOpenSshConversion();
    if (!pubPem.trim() || !privPem.trim()) {
      setOpenSshState(null);
      setOpenSshError(null);
      setIsConverting(false);
      return;
    }

    const controller = new AbortController();
    openSshAbortRef.current = controller;
    const seq = openSshSeqRef.current;
    const cleanComment = sanitizeComment(comment).trim();
    const requestKey = `${pubPem}\0${privPem}\0${cleanComment}`;

    setIsConverting(true);
    setOpenSshError(null);

    try {
      const result = await convertRsaPemToOpenSsh({
        publicKeyPem: pubPem,
        privateKeyPem: privPem,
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
        setIsConverting(false);
      }
    }
  }, [cancelOpenSshConversion]);

  useEffect(() => {
    if (activeTab !== 'openssh' || !hasKeys) {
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
  }, [activeTab, hasKeys, publicKeyPem, privateKeyPem, keyComment, runOpenSshConversion, cancelOpenSshConversion]);

  const handleGenerate = useCallback(async () => {
    cancelOpenSshConversion();
    setIsGenerating(true);
    setError(null);
    setPublicKeyPem("");
    setPrivateKeyPem("");
    setOpenSshState(null);
    setOpenSshError(null);
    setIsConverting(false);

    try {
      const keys = await workerManager.run('generateRsaKeyPair', [modulusLength, hash]);
      setPublicKeyPem(keys.publicKeyPem);
      setPrivateKeyPem(keys.privateKeyPem);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RSA keypair generation failed');
    } finally {
      setIsGenerating(false);
    }
  }, [modulusLength, hash, cancelOpenSshConversion]);

  const handleClearKeys = useCallback(() => {
    cancelOpenSshConversion();
    setPublicKeyPem("");
    setPrivateKeyPem("");
    setOpenSshState(null);
    setOpenSshError(null);
    setIsConverting(false);
    setError(null);
  }, [cancelOpenSshConversion]);

  const handleDownload = (
    content: string,
    filename: string,
    mimeType: string = 'application/x-pem-file'
  ) => {
    const blob = new Blob([content], { type: mimeType });
    blobManager.download(blob, filename);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % OUTPUT_TABS.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + OUTPUT_TABS.length) % OUTPUT_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = OUTPUT_TABS.length - 1;
    }
    const nextTab = OUTPUT_TABS[nextIndex];
    if (nextIndex !== -1 && nextTab) {
      e.preventDefault();
      setActiveTab(nextTab.id);
      const buttons = tabListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons?.[nextIndex]?.focus();
    }
  };

  const optionsPanel = (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <label htmlFor="rsa-modulus-select" className="text-sm font-semibold text-text-2">Key Size</label>
          <select
            id="rsa-modulus-select"
            value={modulusLength}
            onChange={(e) => setModulusLength(Number(e.target.value) as ModulusLength)}
            className="w-full px-4 py-3 min-h-11 bg-bg border border-border rounded-xl text-text focus:outline-none focus:ring-2 focus:ring-border-focus transition-colors tabular-nums"
          >
            <option value={1024}>1024-bit (Legacy / Fast)</option>
            <option value={2048}>2048-bit (Standard)</option>
            <option value={3072}>3072-bit (Strong)</option>
            <option value={4096}>4096-bit (Maximum Security)</option>
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="rsa-hash-select" className="text-sm font-semibold text-text-2">Digest Hash</label>
          <select
            id="rsa-hash-select"
            value={hash}
            onChange={(e) => setHash(e.target.value as 'SHA-256' | 'SHA-512')}
            className="w-full px-4 py-3 min-h-11 bg-bg border border-border rounded-xl text-text focus:outline-none focus:ring-2 focus:ring-border-focus transition-colors"
          >
            <option value="SHA-256">SHA-256</option>
            <option value="SHA-512">SHA-512</option>
          </select>
        </div>
      </div>

      <button
        type="button"
        id="rsa-generate-btn"
        onClick={handleGenerate}
        disabled={isGenerating}
        className="w-full px-5 py-3 min-h-11 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        <RefreshCw className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} aria-hidden="true" />
        {isGenerating ? 'Generating Keypair...' : 'Generate RSA Keypair'}
      </button>
    </div>
  );

  const outputArea = (
    <div className="space-y-5 h-full flex flex-col min-w-0 max-w-full">
      {error && (
        <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
          {error}
        </div>
      )}

      <div
        ref={tabListRef}
        role="tablist"
        aria-label="RSA key export format"
        className="inline-flex flex-wrap sm:flex-nowrap gap-1 p-1 bg-bg border border-border rounded-card w-fit max-w-full min-w-0"
      >
        {OUTPUT_TABS.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`rsa-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`rsa-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`min-h-11 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-btn text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus ${
                isActive
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-text-2 hover:text-text hover:bg-surface-elevated'
              }`}
            >
              {tab.id === 'pem' ? (
                <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'pem' ? (
        <div
          id="rsa-panel-pem"
          role="tabpanel"
          aria-labelledby="rsa-tab-pem"
          tabIndex={0}
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-[300px] min-w-0 max-w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <ToolResultArea
            label="Public Key (SPKI PEM)"
            value={publicKeyPem}
            onDownload={publicKeyPem ? () => handleDownload(publicKeyPem, `rsa-${modulusLength}-public.pem`) : undefined}
            contentClassName="h-full min-h-[250px]"
          />
          <ToolResultArea
            label="Private Key (PKCS#8 PEM)"
            value={privateKeyPem}
            onDownload={privateKeyPem ? () => handleDownload(privateKeyPem, `rsa-${modulusLength}-private.pem`) : undefined}
            contentClassName="h-full min-h-[250px]"
          />
        </div>
      ) : (
        <div
          id="rsa-panel-openssh"
          role="tabpanel"
          aria-labelledby="rsa-tab-openssh"
          tabIndex={0}
          className="space-y-5 flex-1 min-w-0 max-w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <div
            role="note"
            aria-label="OpenSSH private key security warning"
            className="p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning-text text-sm flex items-start gap-3 min-w-0 max-w-full"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
            <div className="space-y-1.5 min-w-0">
              <p className="font-bold">Unencrypted private key export (cipher &quot;none&quot;)</p>
              <p className="leading-relaxed">
                The exported OpenSSH private key uses cipher <code className="font-mono font-semibold">&quot;none&quot;</code> and kdf <code className="font-mono font-semibold">&quot;none&quot;</code> because the Web Crypto API lacks native <code className="font-mono">bcrypt-pbkdf</code>. Encrypt it with a passphrase before storing it on disk:
              </p>
              <p className="font-mono text-xs sm:text-sm bg-bg/70 border border-warning/20 rounded-lg px-3 py-1.5 w-fit max-w-full break-all">
                ssh-keygen -p -f id_rsa
              </p>
              <p className="text-xs opacity-90">
                Keys stay in browser memory for this session only and are never saved to browser storage or sent over the network.
              </p>
            </div>
          </div>

          <div className="space-y-4 min-w-0 max-w-full">
            <div className="space-y-2 min-w-0">
              <label htmlFor="rsa-openssh-comment" className="text-sm font-semibold text-text-2">
                Key Comment <span className="font-normal text-text-3">(optional)</span>
              </label>
              <input
                id="rsa-openssh-comment"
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

            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <button
                type="button"
                id="rsa-openssh-convert-btn"
                onClick={() => {
                  void runOpenSshConversion(publicKeyPem, privateKeyPem, keyComment);
                }}
                disabled={!hasKeys || isConverting}
                className="min-h-11 px-4 py-2.5 rounded-xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition shadow-sm cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <RefreshCw className={`w-4 h-4 ${isConverting ? 'animate-spin' : ''}`} aria-hidden="true" />
                {isConverting ? 'Converting...' : 'Convert Current Keys'}
              </button>

              <button
                type="button"
                id="rsa-clear-keys-btn"
                onClick={handleClearKeys}
                disabled={!hasKeys && !publicKeyPem && !privateKeyPem}
                className="min-h-11 px-4 py-2.5 rounded-xl bg-bg border border-border text-text-2 font-semibold text-sm flex items-center justify-center gap-2 hover:text-error hover:border-error/40 disabled:opacity-50 transition cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                Clear Keys
              </button>
            </div>

            <p className="text-xs text-text-3">
              &quot;Clear Keys&quot; clears React state references in memory; JavaScript garbage-collection timing is not guaranteed.
            </p>
          </div>

          {!hasKeys ? (
            <div className="p-6 sm:p-8 rounded-xl border border-dashed border-border bg-bg/50 text-center space-y-2 min-w-0 max-w-full">
              <p className="text-sm font-semibold text-text-2">No RSA keypair loaded yet</p>
              <p className="text-sm text-text-3 max-w-md mx-auto">
                Click &quot;Generate RSA Keypair&quot; above to create keys, then return here to export them in OpenSSH format.
              </p>
            </div>
          ) : (
            <div className="space-y-5 min-w-0 max-w-full">
              {currentOpenSshError && (
                <div role="alert" className="p-4 rounded-xl bg-error/10 border border-error/20 text-error text-sm font-medium">
                  {currentOpenSshError}
                </div>
              )}

              {!openSshResult && !currentOpenSshError && (
                <div aria-live="polite" className="p-6 rounded-xl border border-border bg-bg/50 text-sm text-text-3 text-center">
                  Converting RSA keypair to OpenSSH format...
                </div>
              )}

              {openSshResult && (
                <div className="space-y-5 min-w-0 max-w-full">
                  <div className="p-4 rounded-xl bg-bg border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 max-w-full">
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

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0 max-w-full">
                    <ToolResultArea
                      label="OpenSSH Public Key (ssh-rsa)"
                      value={openSshResult.publicKey}
                      onDownload={() =>
                        handleDownload(openSshResult.publicKey, 'id_rsa.pub', 'text/plain;charset=utf-8')
                      }
                      contentClassName="h-full min-h-[220px]"
                    />
                    {openSshResult.privateKey && (
                      <ToolResultArea
                        label="OpenSSH Private Key (Unencrypted)"
                        value={openSshResult.privateKey}
                        onDownload={() => {
                          if (!openSshResult.privateKey) return;
                          handleDownload(openSshResult.privateKey, 'id_rsa', 'application/x-pem-file');
                        }}
                        contentClassName="h-full min-h-[220px]"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      layout="stacked"
      optionsPanel={optionsPanel}
      output={outputArea}
    />
  );
}
