"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useWorkflowStore } from "@/src/store/workflowStore";
import { useObjectUrlManager } from "@/src/lib/hooks";
import { dataUrlToBlob } from "@/src/lib/utils";
import {
  QrEccLevel,
  chunkPayloadForQr,
  utf8ByteLength,
  QR_LARGE_TRANSFER_FRAME_WARNING,
} from "@/src/lib/qr-transfer";
import { SliderField } from "@/components/ui/SliderField";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ChevronLeft, ChevronRight, Pause, Play, ScanLine } from "lucide-react";

const ECC_OPTIONS: Array<{ value: QrEccLevel; label: string }> = [
  { value: "L", label: "L — Low (7%)" },
  { value: "M", label: "M — Medium (15%)" },
  { value: "Q", label: "Q — Quartile (25%)" },
  { value: "H", label: "H — High (30%)" },
];

type TemplateType = "text" | "upi" | "wifi" | "vcard";

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,":])/g, "\\$1");
}

function escapeVcardField(val: string): string {
  return val.replace(/\r\n|\r|\n|\\|;|,/g, (ch) => {
    if (ch === "\\") return "\\\\";
    if (ch === ";") return "\\;";
    if (ch === ",") return "\\,";
    return "\\n";
  });
}

export default function QRCodeGeneratorClient() {
  const [template, setTemplate] = useState<TemplateType>("text");

  // Generic / Text state
  const [input, setInput] = useState("");

  // UPI State
  const [upiId, setUpiId] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [amount, setAmount] = useState("");

  // Wi-Fi State
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiEncryption, setWifiEncryption] = useState("WPA");
  const [wifiHidden, setWifiHidden] = useState(false);

  // vCard State
  const [vcardFirstName, setVcardFirstName] = useState("");
  const [vcardLastName, setVcardLastName] = useState("");
  const [vcardPhone, setVcardPhone] = useState("");
  const [vcardEmail, setVcardEmail] = useState("");
  const [vcardCompany, setVcardCompany] = useState("");
  const [vcardWebsite, setVcardWebsite] = useState("");

  const [size, setSize] = useState(256);
  const [ecc, setEcc] = useState<QrEccLevel>("M");
  const [downloading, setDownloading] = useState(false);
  const [qrBlobUrl, setQrBlobUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const { createUrl, revokeUrl } = useObjectUrlManager();

  // Multi-QR frame player state (paused at Frame 1 by default)
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(500);
  const [jumpValue, setJumpValue] = useState("1");

  useEffect(() => {
    const pendingData = useWorkflowStore.getState().consumePendingQrData();
    if (pendingData) {
      if (pendingData.startsWith("upi://pay")) {
        setTemplate("upi");
        try {
          const url = new URL(pendingData);
          setUpiId(url.searchParams.get("pa") || "");
          setPayeeName(url.searchParams.get("pn") || "");
          setAmount(url.searchParams.get("am") || "");
        } catch {
          setTemplate("text");
          setInput(pendingData);
        }
      } else if (pendingData.startsWith("WIFI:")) {
        setTemplate("wifi");
        const matchS = pendingData.match(/S:([^;]*)/);
        const matchT = pendingData.match(/T:([^;]*)/);
        const matchP = pendingData.match(/P:([^;]*)/);
        const matchH = pendingData.match(/H:(true|false)/i);
        setWifiSsid(matchS?.[1] || "");
        setWifiEncryption(matchT?.[1] || "WPA");
        setWifiPassword(matchP?.[1] || "");
        setWifiHidden(matchH?.[1]?.toLowerCase() === "true");
      } else if (pendingData.startsWith("BEGIN:VCARD")) {
        setTemplate("vcard");
        const matchN = pendingData.match(/N:([^;]*);([^;]*)/);
        const matchOrg = pendingData.match(/ORG:([^\n]*)/);
        const matchTel = pendingData.match(/TEL[^:]*:([^\n]*)/);
        const matchEmail = pendingData.match(/EMAIL[^:]*:([^\n]*)/);
        const matchUrl = pendingData.match(/URL[^:]*:([^\n]*)/);

        if (matchN) {
          setVcardLastName(matchN[1] || "");
          setVcardFirstName(matchN[2] || "");
        }
        if (matchOrg?.[1]) setVcardCompany(matchOrg[1].trim());
        if (matchTel?.[1]) setVcardPhone(matchTel[1].trim());
        if (matchEmail?.[1]) setVcardEmail(matchEmail[1].trim());
        if (matchUrl?.[1]) setVcardWebsite(matchUrl[1].trim());
      } else {
        setTemplate("text");
        setInput(pendingData);
      }
    }
  }, []);

  const finalInput = useMemo(() => {
    if (template === "upi") {
      if (!upiId) return "";
      let str = `upi://pay?pa=${encodeURIComponent(upiId)}`;
      if (payeeName) str += `&pn=${encodeURIComponent(payeeName)}`;
      if (amount) str += `&am=${encodeURIComponent(amount)}`;
      return str;
    }
    if (template === "wifi") {
      if (!wifiSsid) return "";
      const pwdPart = wifiEncryption !== "nopass" ? `P:${escapeWifiField(wifiPassword)};` : "";
      const hiddenPart = wifiHidden ? "H:true;" : "";
      return `WIFI:S:${escapeWifiField(wifiSsid)};T:${wifiEncryption};${pwdPart}${hiddenPart};`;
    }
    if (template === "vcard") {
      const first = vcardFirstName.trim();
      const last = vcardLastName.trim();
      if (!first) return "";
      const fn = [first, last].filter(Boolean).join(" ");
      let str = `BEGIN:VCARD\nVERSION:3.0\nN:${escapeVcardField(last)};${escapeVcardField(first)};;;\nFN:${escapeVcardField(fn)}\n`;
      if (vcardCompany.trim()) str += `ORG:${escapeVcardField(vcardCompany.trim())}\n`;
      if (vcardPhone.trim()) str += `TEL;TYPE=CELL:${escapeVcardField(vcardPhone.trim())}\n`;
      if (vcardEmail.trim()) str += `EMAIL;TYPE=INTERNET:${escapeVcardField(vcardEmail.trim())}\n`;
      if (vcardWebsite.trim()) str += `URL:${escapeVcardField(vcardWebsite.trim())}\n`;
      str += `END:VCARD`;
      return str;
    }
    return input;
  }, [
    template, upiId, payeeName, amount, wifiSsid, wifiEncryption, wifiPassword, wifiHidden,
    vcardFirstName, vcardLastName, vcardCompany, vcardPhone, vcardEmail, vcardWebsite, input,
  ]);

  const chunkPlan = useMemo(() => chunkPayloadForQr(finalInput, ecc), [finalInput, ecc]);

  // Reset player position when payload or ECC changes
  useEffect(() => {
    setFrameIndex(0);
    setJumpValue("1");
    setIsPlaying(false);
  }, [chunkPlan.transferId, chunkPlan.total]);

  // Sync jump input with current frame
  useEffect(() => {
    setJumpValue(String(frameIndex + 1));
  }, [frameIndex]);

  // Playback interval for multi-QR sequences
  useEffect(() => {
    if (!isPlaying || !chunkPlan.isChunked || chunkPlan.total <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % chunkPlan.total);
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, chunkPlan.isChunked, chunkPlan.total, speedMs]);

  const safeFrameIndex = Math.min(frameIndex, Math.max(0, chunkPlan.frames.length - 1));
  const activeFramePayload = chunkPlan.frames[safeFrameIndex] ?? "";

  useEffect(() => {
    let active = true;

    if (activeFramePayload) {
      const generateLocalQr = async () => {
        try {
          setQrError(null);
          const QRCode = (await import("qrcode")).default || (await import("qrcode"));
          const dataUrl = await QRCode.toDataURL(activeFramePayload, {
            width: size * 2,
            margin: 4,
            errorCorrectionLevel: ecc,
            color: { dark: "#000000", light: "#ffffff" },
          });
          if (!active) return;
          const blob = dataUrlToBlob(dataUrl);
          const url = createUrl(blob);

          setQrBlobUrl((prev) => {
            if (prev) revokeUrl(prev);
            return url;
          });
        } catch {
          if (!active) return;
          setQrBlobUrl((prev) => {
            if (prev) revokeUrl(prev);
            return null;
          });
          setQrError("Unable to generate QR code for the provided input.");
        }
      };
      void generateLocalQr();
    } else {
      setQrError(null);
      setQrBlobUrl((prev) => {
        if (prev) revokeUrl(prev);
        return null;
      });
    }
    return () => {
      active = false;
    };
  }, [activeFramePayload, size, ecc, createUrl, revokeUrl]);

  const handleDownload = useCallback(() => {
    if (!qrBlobUrl) return;
    setDownloading(true);
    try {
      const a = document.createElement("a");
      a.href = qrBlobUrl;
      a.download = chunkPlan.isChunked
        ? `qrcode-${chunkPlan.transferId}-f${safeFrameIndex + 1}of${chunkPlan.total}.png`
        : `qrcode-${Date.now()}.png`;
      a.click();
    } catch {
      setQrError("Failed to download QR code PNG.");
    } finally {
      setDownloading(false);
    }
  }, [qrBlobUrl, chunkPlan.isChunked, chunkPlan.transferId, chunkPlan.total, safeFrameIndex]);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpValue, 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(1, Math.min(chunkPlan.total, parsed));
    setIsPlaying(false);
    setFrameIndex(clamped - 1);
  };

  return (
    <ToolWorkspace<TemplateType>
      tabs={{
        options: [
          { id: "text", label: "TEXT / URL" },
          { id: "upi", label: "UPI PAYMENT" },
          { id: "wifi", label: "WI-FI" },
          { id: "vcard", label: "VCARD" },
        ],
        activeId: template,
        onChange: setTemplate,
      }}
      input={
        <div className="space-y-4">
          {template === "text" && (
            <div className="space-y-2">
              <label htmlFor="qr-input" className="text-sm font-medium text-text-2">
                URL, Text, or Base64 Payload
              </label>
              <textarea
                id="qr-input"
                rows={4}
                className="w-full px-4 py-3 bg-bg-input border border-border rounded-input text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors resize-y font-mono"
                placeholder="https://example.com, text, or Base64 file data…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              {finalInput && (
                <p className="text-xs text-text-muted tabular-nums">
                  {utf8ByteLength(finalInput)} bytes ·{" "}
                  {chunkPlan.isChunked
                    ? `Auto-split into ${chunkPlan.total} QR frames (max ${chunkPlan.maxSingleBytes} B/frame at ECC ${ecc})`
                    : `Single QR code (limit ${chunkPlan.maxSingleBytes} B at ECC ${ecc})`}
                </p>
              )}
            </div>
          )}

          {template === "upi" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="qr-upi" className="text-sm font-medium text-text-2">
                  UPI ID (VPA) <span className="text-danger-text">*</span>
                </label>
                <input
                  id="qr-upi"
                  type="text"
                  className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                  placeholder="merchant@upi"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="qr-payee" className="text-sm font-medium text-text-2">
                    Payee Name <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-payee"
                    type="text"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="Business Name"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="qr-amount" className="text-sm font-medium text-text-2">
                    Amount (₹) <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-amount"
                    type="number"
                    min="0"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="Fixed amount"
                    value={amount || ""}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {template === "wifi" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="qr-wifi-ssid" className="text-sm font-medium text-text-2">
                  Network Name (SSID) <span className="text-danger-text">*</span>
                </label>
                <input
                  id="qr-wifi-ssid"
                  type="text"
                  className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                  placeholder="My WiFi Network"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="qr-wifi-password" className="text-sm font-medium text-text-2">
                    Password
                  </label>
                  <input
                    id="qr-wifi-password"
                    type="text"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="Network password"
                    value={wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="qr-wifi-encryption" className="text-sm font-medium text-text-2">
                    Encryption
                  </label>
                  <select
                    id="qr-wifi-encryption"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    value={wifiEncryption}
                    onChange={(e) => setWifiEncryption(e.target.value)}
                  >
                    <option value="WPA">WPA/WPA2/WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">None</option>
                  </select>
                </div>
              </div>
              <label htmlFor="qr-wifi-hidden" className="flex items-center gap-3 cursor-pointer group min-h-11 w-fit">
                <input
                  id="qr-wifi-hidden"
                  type="checkbox"
                  className="sr-only peer"
                  checked={wifiHidden}
                  onChange={(e) => setWifiHidden(e.target.checked)}
                />
                <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-border-focus ${wifiHidden ? "bg-primary border-primary text-white" : "border-border-strong bg-bg group-hov:border-primary"}`}>
                  {wifiHidden && (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
                <span className="text-sm font-medium text-text-2">Hidden Network</span>
              </label>
              {wifiEncryption !== "nopass" && (
                <p role="note" className="text-xs text-warning-text bg-warning/10 border border-warning/30 rounded-card p-3">
                  Security notice: Wi-Fi QR codes store the network password in plain text inside the image. Anyone who scans or copies the code can read it.
                </p>
              )}
            </div>
          )}

          {template === "vcard" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="qr-vcard-first" className="text-sm font-medium text-text-2">
                    First Name <span className="text-danger-text">*</span>
                  </label>
                  <input
                    id="qr-vcard-first"
                    type="text"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="Jane"
                    value={vcardFirstName}
                    onChange={(e) => setVcardFirstName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="qr-vcard-last" className="text-sm font-medium text-text-2">
                    Last Name <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-vcard-last"
                    type="text"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="Doe"
                    value={vcardLastName}
                    onChange={(e) => setVcardLastName(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="qr-vcard-phone" className="text-sm font-medium text-text-2">
                    Phone <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-vcard-phone"
                    type="tel"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="+1 (555) 000-0000"
                    value={vcardPhone}
                    onChange={(e) => setVcardPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="qr-vcard-email" className="text-sm font-medium text-text-2">
                    Email <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-vcard-email"
                    type="email"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="jane@example.com"
                    value={vcardEmail}
                    onChange={(e) => setVcardEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label htmlFor="qr-vcard-company" className="text-sm font-medium text-text-2">
                    Company <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-vcard-company"
                    type="text"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="Acme Corp"
                    value={vcardCompany}
                    onChange={(e) => setVcardCompany(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="qr-vcard-website" className="text-sm font-medium text-text-2">
                    Website <span className="text-text-muted font-normal text-xs ml-1">(Optional)</span>
                  </label>
                  <input
                    id="qr-vcard-website"
                    type="url"
                    className="w-full min-h-11 px-4 py-2.5 bg-bg-input border border-border rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-colors"
                    placeholder="https://acme.com"
                    value={vcardWebsite}
                    onChange={(e) => setVcardWebsite(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      }
      optionsPanel={
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <SliderField
            label="Size"
            id="qr-size"
            min={128}
            max={512}
            step={32}
            value={size}
            onChange={setSize}
            format={(v) => `${v}×${v}px`}
          />

          <div className="space-y-2">
            <span className="text-sm font-medium text-text-2 block">Error Correction</span>
            <div className="grid grid-cols-2 gap-2">
              {ECC_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={ecc === opt.value}
                  onClick={() => setEcc(opt.value)}
                  className={`min-h-11 px-3 py-2 rounded-btn text-xs font-medium text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer ${
                    ecc === opt.value
                      ? "bg-primary text-white"
                      : "bg-bg border border-border text-text-2 hov:border-primary/50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      }
      output={
        <div className="flex flex-col items-center gap-5 justify-center h-full">
          {chunkPlan.isChunked && (
            <div className="w-full max-w-sm p-3 bg-surface border border-border rounded-card flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-text tabular-nums" aria-live="polite">
                Frame {safeFrameIndex + 1} of {chunkPlan.total}
              </span>
              <span className="font-mono text-text-muted truncate">
                ID: {chunkPlan.transferId}
              </span>
              <span className="text-text-muted tabular-nums shrink-0">
                {utf8ByteLength(activeFramePayload)} B
              </span>
            </div>
          )}

          <div className="bg-white border border-border rounded-card p-6 min-w-64 min-h-64 flex items-center justify-center relative overflow-hidden">
            {!finalInput ? (
              <span className="text-sm font-medium text-slate-600 text-center px-4 relative z-content">
                Enter data above
                <br />
                to generate QR code
              </span>
            ) : qrError ? (
              <div role="alert" className="text-sm font-semibold text-danger-text text-center px-4 relative z-content">
                {qrError}
              </div>
            ) : qrBlobUrl ? (
              <img
                src={qrBlobUrl}
                alt={
                  chunkPlan.isChunked
                    ? `QR transfer frame ${safeFrameIndex + 1} of ${chunkPlan.total}`
                    : "QR Code"
                }
                width={size}
                height={size}
                className="max-w-full h-auto bg-white"
              />
            ) : null}
          </div>

          {chunkPlan.isChunked && (
            <div className="w-full max-w-sm space-y-3 p-4 bg-surface border border-border rounded-card">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex((prev) => (prev - 1 + chunkPlan.total) % chunkPlan.total);
                  }}
                  aria-label="Previous QR frame"
                  className="min-h-11 min-w-11 flex items-center justify-center bg-bg border border-border rounded-btn text-text hov:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-pressed={isPlaying}
                  className="flex-1 min-h-11 px-4 flex items-center justify-center gap-2 bg-primary hov:bg-primary-hover text-white text-sm font-medium rounded-btn transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-4 h-4" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" aria-hidden="true" />
                      <span>Play frames</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIndex((prev) => (prev + 1) % chunkPlan.total);
                  }}
                  aria-label="Next QR frame"
                  className="min-h-11 min-w-11 flex items-center justify-center bg-bg border border-border rounded-btn text-text hov:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <SliderField
                label="Speed"
                id="qr-frame-speed"
                min={200}
                max={2000}
                step={100}
                value={speedMs}
                onChange={setSpeedMs}
                format={(v) => `${v} ms / frame`}
              />

              <form onSubmit={handleJumpSubmit} className="flex items-center gap-2">
                <label htmlFor="qr-jump-frame" className="text-xs font-medium text-text-2 shrink-0">
                  Jump to frame
                </label>
                <input
                  id="qr-jump-frame"
                  type="number"
                  min={1}
                  max={chunkPlan.total}
                  value={jumpValue}
                  onChange={(e) => setJumpValue(e.target.value)}
                  className="w-20 min-h-11 px-2.5 py-1.5 bg-bg-input border border-border rounded-input text-sm text-text tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
                <button
                  type="submit"
                  className="min-h-11 px-3.5 bg-bg border border-border rounded-btn text-xs font-medium text-text hov:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
                >
                  Go
                </button>
              </form>

              {chunkPlan.total > QR_LARGE_TRANSFER_FRAME_WARNING && (
                <p role="note" className="text-xs text-warning-text bg-warning/10 border border-warning/30 rounded-lg p-2.5">
                  {chunkPlan.total} frames total — try ECC L (Low) to shrink frame count, or jump manually if the receiver misses a frame.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-sm">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || !qrBlobUrl}
              className="flex-1 min-h-11 py-2.5 px-4 bg-primary hov:bg-primary-hover text-white font-medium text-sm rounded-btn transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
            >
              {downloading
                ? "Downloading…"
                : chunkPlan.isChunked
                  ? `Download frame ${safeFrameIndex + 1}`
                  : "Download PNG"}
            </button>
            <Link
              href="/utilities/barcode-scanner/?mode=transfer"
              className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 bg-surface border border-border-strong text-text text-sm font-medium rounded-btn hov:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus shrink-0"
            >
              <ScanLine className="w-4 h-4 text-accent-text" aria-hidden="true" />
              <span>Scan to file</span>
            </Link>
          </div>

          <p className="text-xs text-text-muted text-center">
            Local-only: QR codes are generated directly in your browser without uploads.
          </p>
        </div>
      }
    />
  );
}
