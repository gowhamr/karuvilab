"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { CopyButton } from "@/components/ui/CopyButton";
import { blobManager } from "@/src/lib/blob-manager";
import {
  WebRtcTransferSession,
  type P2PConnectionRoute,
  type P2PIceServerConfig,
  type P2PProgress,
  type P2PReceiveResult,
  type P2PTransferState,
} from "@/src/lib/p2p";
import { cn } from "@/src/lib/utils";

type PeerRole = "sender" | "receiver";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function PdfShareP2PPanel() {
  const idPrefix = useId();
  const [role, setRole] = useState<PeerRole>("sender");
  const [stunInput, setStunInput] = useState("");
  const [state, setState] = useState<P2PTransferState>("idle");
  const [route, setRoute] = useState<P2PConnectionRoute>("unknown");
  const [error, setError] = useState<string | null>(null);
  const [offerToken, setOfferToken] = useState("");
  const [incomingOfferToken, setIncomingOfferToken] = useState("");
  const [answerToken, setAnswerToken] = useState("");
  const [incomingAnswerToken, setIncomingAnswerToken] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<P2PProgress | null>(null);
  const [receivedFile, setReceivedFile] = useState<P2PReceiveResult | null>(null);
  const [busy, setBusy] = useState(false);

  const sessionRef = useRef<WebRtcTransferSession | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const destroySession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      destroySession();
    };
  }, [destroySession]);

  const parseIceServers = useCallback((): P2PIceServerConfig[] => {
    const trimmed = stunInput.trim();
    if (!trimmed) return [];
    const urls = trimmed
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^(stun|stuns|turn|turns):/i.test(s));
    return urls.length > 0 ? [{ urls }] : [];
  }, [stunInput]);

  const createSession = useCallback(
    (sessionId?: string) => {
      destroySession();
      setError(null);
      setReceivedFile(null);
      setProgress(null);
      setRoute("unknown");
      const session = new WebRtcTransferSession(
        {
          iceServers: parseIceServers(),
          onStateChange: (next) => setState(next),
          onRouteChange: (next) => setRoute(next),
          onProgress: (next) => setProgress(next),
          onReceivedFile: (res) => setReceivedFile(res),
          onError: (err) => setError(err.message),
        },
        sessionId
      );
      sessionRef.current = session;
      return session;
    },
    [destroySession, parseIceServers]
  );

  const handleReset = useCallback(() => {
    destroySession();
    setState("idle");
    setRoute("unknown");
    setError(null);
    setOfferToken("");
    setIncomingOfferToken("");
    setAnswerToken("");
    setIncomingAnswerToken("");
    setProgress(null);
    setReceivedFile(null);
    setBusy(false);
  }, [destroySession]);

  const handleCreateOffer = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const session = createSession();
      const token = await session.createOfferToken();
      setOfferToken(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create WebRTC offer.");
      setState("failed");
    } finally {
      setBusy(false);
    }
  }, [createSession]);

  const handleAcceptAnswer = useCallback(async () => {
    if (!sessionRef.current || !incomingAnswerToken.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await sessionRef.current.acceptAnswerToken(incomingAnswerToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid answer token.");
    } finally {
      setBusy(false);
    }
  }, [incomingAnswerToken]);

  const handleAcceptOffer = useCallback(async () => {
    const trimmed = incomingOfferToken.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const parts = trimmed.split("|");
      const sessionId = parts.length === 4 ? parts[1] : undefined;
      const session = createSession(sessionId);
      const token = await session.acceptOfferAndCreateAnswerToken(trimmed);
      setAnswerToken(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid offer token.");
      setState("failed");
    } finally {
      setBusy(false);
    }
  }, [createSession, incomingOfferToken]);

  const handleSendFile = useCallback(async () => {
    if (!sessionRef.current || !selectedFile) return;
    setError(null);
    try {
      await sessionRef.current.sendFile(selectedFile, {
        fileName: selectedFile.name,
        mimeType: selectedFile.type || "application/octet-stream",
      });
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setError(err instanceof Error ? err.message : "Transfer failed.");
      }
    }
  }, [selectedFile]);

  const handlePauseResume = useCallback(() => {
    if (!sessionRef.current) return;
    if (state === "paused") sessionRef.current.resume();
    else sessionRef.current.pause();
  }, [state]);

  const handleCancel = useCallback(() => {
    sessionRef.current?.cancel("Cancelled by user");
  }, []);

  const handleDownloadReceived = useCallback(() => {
    if (!receivedFile) return;
    blobManager.download(receivedFile.blob, receivedFile.fileName);
  }, [receivedFile]);

  return (
    <div className="w-full min-w-0 max-w-full space-y-6">
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="shrink-0 mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue/10 text-blue">
            <Radio className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-text">
              Direct Browser-to-Browser WebRTC (Manual <code>KVP2P1</code> Signaling)
            </h3>
            <p className="text-xs sm:text-sm text-text-2 leading-relaxed">
              No signaling server is used and no TURN credentials are embedded. Exchange the
              expiring offer/answer tokens over your own trusted channel (chat or QR). Default mode
              uses local/host ICE candidates only; add your own STUN/TURN URL below only if needed
              across NATs. Encrypt sensitive files as <code>.kvenc</code> first if confidentiality
              against metadata observation matters.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
          <span className="rounded-lg border border-border bg-bg px-2.5 py-1 text-text-2">
            State: <strong className="text-text">{state}</strong>
          </span>
          <span
            className={cn(
              "rounded-lg border px-2.5 py-1",
              route === "direct"
                ? "border-success/40 bg-success/10 text-success"
                : route === "relayed"
                ? "border-warning/40 bg-warning/10 text-warning"
                : "border-border bg-bg text-text-3"
            )}
          >
            Route:{" "}
            <strong>
              {route === "direct"
                ? "Direct P2P"
                : route === "relayed"
                ? "TURN Relayed (not direct)"
                : "Not connected yet"}
            </strong>
          </span>
        </div>
      </div>

      {/* Role Toggle + Optional ICE Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted block">
            Peer Role
          </span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="WebRTC peer role">
            {(["sender", "receiver"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={role === r}
                onClick={() => {
                  handleReset();
                  setRole(r);
                }}
                className={cn(
                  "min-h-11 rounded-xl border text-xs font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer",
                  role === r
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-bg text-text-2 hover:text-text"
                )}
              >
                {r === "sender" ? "Send File" : "Receive File"}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 space-y-2">
          <label
            htmlFor={`${idPrefix}-ice`}
            className="text-xs font-bold uppercase tracking-wider text-text-muted block"
          >
            Optional STUN / TURN URLs (comma-separated)
          </label>
          <input
            id={`${idPrefix}-ice`}
            type="text"
            value={stunInput}
            onChange={(e) => setStunInput(e.target.value)}
            placeholder="Leave blank for LAN/host only (e.g. stun:stun.example.org:3478)"
            className="w-full min-h-11 rounded-xl border border-border bg-bg px-3 text-xs font-mono text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-error/40 bg-error/10 p-4 text-xs sm:text-sm text-error"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">{error}</span>
        </div>
      )}

      {role === "sender" ? (
        <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleCreateOffer}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-xs sm:text-sm font-bold text-primary-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              1. Generate Offer Token
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-bg px-4 text-xs sm:text-sm font-bold text-text-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
          </div>

          {offerToken && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`${idPrefix}-offer-out`}
                  className="text-xs font-bold uppercase tracking-wider text-text-muted"
                >
                  Send this Offer Token to the receiver
                </label>
                <CopyButton text={offerToken} />
              </div>
              <textarea
                id={`${idPrefix}-offer-out`}
                readOnly
                value={offerToken}
                rows={3}
                className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono text-text break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-answer-in`}
              className="text-xs font-bold uppercase tracking-wider text-text-muted block"
            >
              2. Paste Receiver Answer Token
            </label>
            <textarea
              id={`${idPrefix}-answer-in`}
              value={incomingAnswerToken}
              onChange={(e) => setIncomingAnswerToken(e.target.value)}
              rows={3}
              placeholder="KVP2P1|..."
              className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono text-text break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            <button
              type="button"
              disabled={busy || !incomingAnswerToken.trim() || !offerToken}
              onClick={handleAcceptAnswer}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 text-xs sm:text-sm font-bold text-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Connect Peer
            </button>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-bg px-4 text-xs sm:text-sm font-bold text-text hover:border-border-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {selectedFile ? `${selectedFile.name} (${formatBytes(selectedFile.size)})` : "3. Select File (.pdf or .kvenc)"}
              </button>
              <button
                type="button"
                disabled={!selectedFile || state !== "connected"}
                onClick={handleSendFile}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-xs sm:text-sm font-bold text-primary-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                Send via P2P
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-5">
          <div className="space-y-2">
            <label
              htmlFor={`${idPrefix}-offer-in`}
              className="text-xs font-bold uppercase tracking-wider text-text-muted block"
            >
              1. Paste Sender Offer Token
            </label>
            <textarea
              id={`${idPrefix}-offer-in`}
              value={incomingOfferToken}
              onChange={(e) => setIncomingOfferToken(e.target.value)}
              rows={3}
              placeholder="KVP2P1|..."
              className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono text-text break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy || !incomingOfferToken.trim()}
                onClick={handleAcceptOffer}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-xs sm:text-sm font-bold text-primary-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Radio className="h-4 w-4" aria-hidden="true" />
                2. Generate Answer Token
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-bg px-4 text-xs sm:text-sm font-bold text-text-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset
              </button>
            </div>
          </div>

          {answerToken && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`${idPrefix}-answer-out`}
                  className="text-xs font-bold uppercase tracking-wider text-text-muted"
                >
                  Send this Answer Token back to the sender
                </label>
                <CopyButton text={answerToken} />
              </div>
              <textarea
                id={`${idPrefix}-answer-out`}
                readOnly
                value={answerToken}
                rows={3}
                className="w-full rounded-xl border border-border bg-bg p-3 text-xs font-mono text-text break-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              />
            </div>
          )}

          {receivedFile && (
            <div className="rounded-2xl border border-success/40 bg-success/10 p-4 space-y-3" aria-live="polite">
              <div className="flex items-center gap-2 text-success font-bold text-sm">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Received &amp; SHA-256 Verified</span>
              </div>
              <p className="text-xs font-mono text-text break-all">
                {receivedFile.fileName} · {formatBytes(receivedFile.size)} · SHA-256: {receivedFile.sha256}
              </p>
              <button
                type="button"
                onClick={handleDownloadReceived}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-xs sm:text-sm font-bold text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download {receivedFile.fileName}
              </button>
            </div>
          )}
        </div>
      )}

      {(state === "transferring" || state === "paused" || progress) && (
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3" aria-live="polite">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-text">
            <span>
              Transfer progress: {progress?.percent ?? 0}% ({formatBytes(progress?.bytesTransferred ?? 0)} / {formatBytes(progress?.totalBytes ?? 0)})
            </span>
            <span className="text-text-muted tabular-nums">
              {progress?.chunksTransferred ?? 0}/{progress?.totalChunks ?? 0} chunks
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="P2P transfer progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress?.percent ?? 0}
            className="h-2 w-full rounded-full bg-border overflow-hidden"
          >
            <div
              className="h-full bg-primary origin-left transition-transform duration-150"
              style={{ transform: `scaleX(${(progress?.percent ?? 0) / 100})` }}
            />
          </div>
          {(state === "transferring" || state === "paused") && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePauseResume}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-bg px-3 text-xs font-bold text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                {state === "paused" ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
                {state === "paused" ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-error/40 bg-error/10 px-3 text-xs font-bold text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
