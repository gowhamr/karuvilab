"use client";

import { useState, useMemo } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";

const TWITTER_CARDS = ["summary", "summary_large_image"];

function isSafePreviewImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^https?:\/\//i.test(trimmed) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed);
}

export default function OgPreviewClient() {
  const [url, setUrl] = useState("https://example.com/page");
  const [title, setTitle] = useState("Your Amazing Page Title Here");
  const [desc, setDesc] = useState("A short description that appears under the title in social media previews and search results.");
  const [image, setImage] = useState("");
  const [siteName, setSiteName] = useState("Example Site");
  const [twitterCard, setTwitterCard] = useState("summary_large_image");
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const displayTitle = title || "Page Title";
  const displayDesc = desc || "Page description goes here.";
  const displayUrl = url || "https://example.com";
  const displaySite = siteName || "Site Name";

  const hostname = useMemo(() => {
    try {
      return new URL(displayUrl).hostname;
    } catch {
      return displayUrl;
    }
  }, [displayUrl]);

  const trimmedImage = image.trim();
  const canRenderImage = isSafePreviewImageUrl(trimmedImage) && failedImageUrl !== trimmedImage;

  return (
    <ToolWorkspace
      input={
        <div className="space-y-6">
          <ToolInput
            id="og-url-input"
            label="URL"
            value={url}
            onChange={setUrl}
            placeholder="https://example.com/page"
          />

          <ToolInput
            id="og-title-input"
            label="Title"
            value={title}
            onChange={setTitle}
            placeholder="Page Title"
          />

          <ToolInput
            id="og-desc-input"
            label="Description"
            value={desc}
            onChange={setDesc}
            placeholder="Page description..."
            rows={3}
            mono
          />

          <div className="space-y-1.5">
            <ToolInput
              id="og-image-input"
              label="Image URL"
              value={image}
              onChange={(next) => {
                setImage(next);
                if (failedImageUrl && next.trim() !== failedImageUrl) {
                  setFailedImageUrl(null);
                }
              }}
              placeholder="https://example.com/og-image.jpg"
            />
            {trimmedImage && !isSafePreviewImageUrl(trimmedImage) && (
              <p role="alert" className="text-xs font-medium text-warning">
                Enter an http://, https://, or base64 image URL to preview.
              </p>
            )}
            {failedImageUrl === trimmedImage && trimmedImage !== "" && (
              <p role="alert" className="text-xs font-medium text-error">
                Failed to load image preview (check URL accessibility or CORS headers).
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ToolInput
              id="og-site-input"
              label="Site Name"
              value={siteName}
              onChange={setSiteName}
              placeholder="My Website"
            />
            <div className="space-y-2">
              <label htmlFor="twitter-card-select" className="text-sm font-bold text-text-2">Twitter Card</label>
              <select
                id="twitter-card-select"
                className="w-full px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none transition-all text-base min-h-12"
                value={twitterCard}
                onChange={e => setTwitterCard(e.target.value)}
              >
                {TWITTER_CARDS.map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
          </div>
        </div>
      }
      output={
        <div className="flex flex-col h-full space-y-8">
          {/* Google Search */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-2">Google Search</h2>
            <div className="bg-surface rounded-2xl p-5 border border-border max-w-xl shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-4 h-4 bg-primary rounded-full flex-shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs text-text-3 font-bold truncate">{displaySite}</p>
                  <p className="text-xs text-success truncate">{displayUrl}</p>
                </div>
              </div>
              <p className="text-primary text-lg font-medium truncate">{displayTitle}</p>
              <p className="text-sm text-text-3 mt-1 line-clamp-2 leading-relaxed">{displayDesc}</p>
            </div>
          </div>

          {/* Facebook / OG */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-2">Facebook / Open Graph</h2>
            <div className="bg-surface rounded-2xl border border-border overflow-hidden max-w-lg shadow-sm">
              {canRenderImage ? (
                <img
                  src={trimmedImage}
                  alt="Facebook Open Graph preview"
                  className="w-full h-64 object-cover"
                  onError={() => setFailedImageUrl(trimmedImage)}
                />
              ) : (
                <div className="w-full h-64 bg-bg flex items-center justify-center text-text-muted text-sm font-bold uppercase tracking-widest px-4 text-center">
                  No image — add an OG Image URL
                </div>
              )}
              <div className="p-4 border-t border-border bg-bg/30">
                <p className="text-xs uppercase text-text-muted tracking-widest font-black">{hostname}</p>
                <p className="font-bold text-text mt-1 line-clamp-1">{displayTitle}</p>
                <p className="text-sm text-text-3 mt-1 line-clamp-2 leading-relaxed">{displayDesc}</p>
              </div>
            </div>
          </div>

          {/* Twitter */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-text-2">Twitter / X Card</h2>
            <div className="bg-surface rounded-2xl border border-border overflow-hidden max-w-lg shadow-sm">
              {twitterCard === "summary_large_image" ? (
                <>
                  {canRenderImage ? (
                    <img
                      src={trimmedImage}
                      alt="Twitter card preview large"
                      className="w-full h-52 object-cover"
                      onError={() => setFailedImageUrl(trimmedImage)}
                    />
                  ) : (
                    <div className="w-full h-52 bg-bg flex items-center justify-center text-text-muted text-sm font-bold uppercase tracking-widest">No image</div>
                  )}
                  <div className="p-4 bg-bg/30">
                    <p className="font-bold text-text line-clamp-1">{displayTitle}</p>
                    <p className="text-sm text-text-3 mt-1 line-clamp-2 leading-relaxed">{displayDesc}</p>
                    <p className="text-xs text-text-muted mt-2 font-black uppercase tracking-widest">{hostname}</p>
                  </div>
                </>
              ) : (
                <div className="flex gap-4 p-4 bg-bg/30">
                  {canRenderImage ? (
                    <img
                      src={trimmedImage}
                      alt="Twitter card preview small"
                      className="w-24 h-24 object-cover rounded-xl flex-shrink-0 border border-border"
                      onError={() => setFailedImageUrl(trimmedImage)}
                    />
                  ) : (
                    <div className="w-24 h-24 bg-bg rounded-xl flex-shrink-0 flex items-center justify-center text-text-muted text-xs font-black uppercase border border-border">No img</div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-text line-clamp-1">{displayTitle}</p>
                    <p className="text-sm text-text-3 mt-1 line-clamp-2 leading-relaxed">{displayDesc}</p>
                    <p className="text-xs text-text-muted mt-2 font-black uppercase tracking-widest">{hostname}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      }
    />
  );
}
