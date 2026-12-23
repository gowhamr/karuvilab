"use client";
import { useState } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";

function fmtSize(b: number) {
  if (b < 1024) return b + " B";
  if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
  return (b / 1048576).toFixed(2) + " MB";
}

function detectImageMimeAndExt(b64OrUri: string): { mime: string; ext: string } {
  const mimeMatch = b64OrUri.match(/^data:(image\/[a-zA-Z0-9+.-]+);/i);
  if (mimeMatch?.[1]) {
    const mime = mimeMatch[1].toLowerCase();
    const rawExt = mime.split('/')[1]?.replace('+xml', '') || 'png';
    return { mime, ext: rawExt === 'jpeg' ? 'jpg' : rawExt };
  }
  const head = b64OrUri.slice(0, 12);
  if (head.startsWith('iVBORw')) return { mime: 'image/png', ext: 'png' };
  if (head.startsWith('/9j/')) return { mime: 'image/jpeg', ext: 'jpg' };
  if (head.startsWith('R0lGOD')) return { mime: 'image/gif', ext: 'gif' };
  if (head.startsWith('UklGR')) return { mime: 'image/webp', ext: 'webp' };
  if (head.startsWith('PHN2Zw') || head.startsWith('PD94bW')) return { mime: 'image/svg+xml', ext: 'svg' };
  return { mime: 'image/png', ext: 'png' };
}

export default function ImageBase64Client() {
  const [tab, setTab] = useState<"encode" | "decode">("encode");
  // encode
  const [dataUri, setDataUri] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [encodeError, setEncodeError] = useState("");
  // decode
  const [decodeInput, setDecodeInput] = useState("");
  const [decodePreview, setDecodePreview] = useState<string | null>(null);
  const [decodeExt, setDecodeExt] = useState("png");
  const [decodeError, setDecodeError] = useState("");

  const handleFile = (file: File) => {
    setEncodeError("");
    const reader = new FileReader();
    reader.onload = ev => {
      const result = ev.target?.result;
      if (typeof result !== "string") {
        setEncodeError("Failed to read file contents.");
        return;
      }
      setDataUri(result);
      setMimeType(file.type || "image/png");
      setPreviewUrl(result);
    };
    reader.onerror = () => {
      setEncodeError("Failed to read the selected image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleDecode = () => {
    setDecodeError("");
    setDecodePreview(null);
    const input = decodeInput.trim();
    if (!input) return;
    if (input.startsWith("data:") && !/^data:image\/[a-zA-Z0-9+.-]+;/i.test(input)) {
      setDecodeError("Only image Data URIs (data:image/...) are supported.");
      return;
    }
    const { mime, ext } = detectImageMimeAndExt(input);
    const uri = input.startsWith("data:") ? input : `data:${mime};base64,${input}`;
    const img = new Image();
    img.onload = () => {
      setDecodeExt(ext);
      setDecodePreview(uri);
    };
    img.onerror = () => setDecodeError("Invalid image data URI or base64 string.");
    img.src = uri;
  };

  const base64Only = dataUri.split(",")[1] || "";
  const htmlTag = `<img src="${dataUri}" alt="embedded image" />`;
  const cssUsage = `background-image: url('${dataUri}');`;

  const tabs = {
    options: [
      { id: "encode", label: "Encode (Image → Base64)" },
      { id: "decode", label: "Decode (Base64 → Image)" }
    ],
    activeId: tab,
    onChange: (t: string) => setTab(t as "encode" | "decode")
  };

  const encodeInput = (
    <div className="space-y-3">
      <label
        className="bg-surface border-2 border-dashed border-border rounded-2xl p-10 text-center cursor-pointer hover:border-blue transition-colors flex flex-col items-center justify-center min-h-[200px] relative group focus-within:ring-2 focus-within:ring-border-focus"
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
      >
        <input type="file" accept="image/*" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        {previewUrl ? (
          <img src={previewUrl} alt="Preview" className="mx-auto max-h-48 rounded-xl object-contain" />
        ) : (
          <p className="font-semibold text-text-2">Drop image here</p>
        )}
        <span className="block mt-3 text-sm font-medium text-blue group-hover:underline">
          Select file
        </span>
      </label>
      {encodeError && (
        <p role="alert" className="text-xs font-semibold text-error">
          {encodeError}
        </p>
      )}
    </div>
  );

  const encodeOutput = dataUri ? (
    <div className="space-y-4" aria-live="polite">
      <div className="flex items-center justify-between text-sm text-text-3 px-2 tabular-nums">
        <span>MIME: <strong>{mimeType}</strong></span>
        <span>Data URI size: <strong>{fmtSize(dataUri.length)}</strong></span>
      </div>

      <div className="flex flex-col gap-4">
        <ToolResultArea label="Data URI (full)" value={dataUri} contentClassName="max-h-32" />
        <ToolResultArea label="Base64 only (no prefix)" value={base64Only} contentClassName="max-h-32" />
        <ToolResultArea label="HTML <img> tag" value={htmlTag} contentClassName="max-h-32" language="html" />
        <ToolResultArea label="CSS background-image" value={cssUsage} contentClassName="max-h-32" language="css" />
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-center h-full text-text-4 italic min-h-[200px]">
      Encoded result will appear here...
    </div>
  );

  const decodeInputArea = (
    <div className="space-y-4 flex flex-col h-full">
      <ToolInput
        label="Paste Data URI or Base64 string"
        value={decodeInput}
        onChange={setDecodeInput}
        placeholder="data:image/jpeg;base64,/9j/4AAQSkZJRgAB..."
        rows={6}
        mono
        error={decodeError}
      />
      <button 
        type="button"
        onClick={handleDecode} 
        className="w-full min-h-11 py-3 bg-blue text-white font-bold rounded-xl active:scale-98 transition-transform cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        Decode
      </button>
    </div>
  );

  const decodeOutput = decodePreview ? (
    <div className="space-y-4 text-center" aria-live="polite">
      <h2 className="font-bold text-sm text-text-2 uppercase tracking-wider text-left">Decoded Image</h2>
      <div className="bg-bg border border-border p-4 rounded-xl flex items-center justify-center min-h-[200px]">
        <img src={decodePreview} alt="Decoded" className="mx-auto max-h-64 rounded-xl object-contain" />
      </div>
      <a
        href={decodePreview}
        download={`decoded-image.${decodeExt}`}
        className="inline-flex items-center justify-center w-full min-h-11 px-5 py-3 bg-surface border border-border font-bold rounded-xl text-sm hover:bg-elevated transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        Download Image (.{decodeExt})
      </a>
    </div>
  ) : (
    <div className="flex items-center justify-center h-full text-text-4 italic min-h-[200px]">
      Decoded image will appear here...
    </div>
  );

  return (
    <ToolWorkspace
      tabs={tabs}
      input={tab === "encode" ? encodeInput : decodeInputArea}
      output={tab === "encode" ? encodeOutput : decodeOutput}
    />
  );
}
