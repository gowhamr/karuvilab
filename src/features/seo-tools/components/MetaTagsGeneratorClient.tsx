"use client";

import React, { useState } from "react";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { ToolInput } from "@/components/ui/ToolInput";
import { ToolResultArea } from "@/components/ui/ToolResultArea";

const OG_TYPES = ["website", "article", "book", "profile", "music.song", "video.movie"];
const TWITTER_CARDS = ["summary", "summary_large_image"];
const ROBOTS_OPTIONS = ["index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"];

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export default function MetaTagsGeneratorClient() {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [keywords, setKeywords] = useState("");
  const [author, setAuthor] = useState("");
  const [canonical, setCanonical] = useState("");
  const [robots, setRobots] = useState("index, follow");
  const [ogTitle, setOgTitle] = useState("");
  const [ogDesc, setOgDesc] = useState("");
  const [ogImage, setOgImage] = useState("");
  const [ogType, setOgType] = useState("website");
  const [twitterCard, setTwitterCard] = useState("summary_large_image");

  const resolvedOgTitle = ogTitle || title;
  const resolvedOgDesc = ogDesc || desc;

  const generated = [
    `<!-- Primary Meta Tags -->`,
    title ? `<title>${escapeHtmlText(title)}</title>` : null,
    title ? `<meta name="title" content="${escapeHtmlAttr(title)}" />` : null,
    desc ? `<meta name="description" content="${escapeHtmlAttr(desc)}" />` : null,
    keywords ? `<meta name="keywords" content="${escapeHtmlAttr(keywords)}" />` : null,
    author ? `<meta name="author" content="${escapeHtmlAttr(author)}" />` : null,
    robots ? `<meta name="robots" content="${escapeHtmlAttr(robots)}" />` : null,
    canonical ? `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />` : null,
    ``,
    `<!-- Open Graph / Facebook -->`,
    ogType ? `<meta property="og:type" content="${escapeHtmlAttr(ogType)}" />` : null,
    canonical ? `<meta property="og:url" content="${escapeHtmlAttr(canonical)}" />` : null,
    resolvedOgTitle ? `<meta property="og:title" content="${escapeHtmlAttr(resolvedOgTitle)}" />` : null,
    resolvedOgDesc ? `<meta property="og:description" content="${escapeHtmlAttr(resolvedOgDesc)}" />` : null,
    ogImage ? `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />` : null,
    ``,
    `<!-- Twitter -->`,
    twitterCard ? `<meta name="twitter:card" content="${escapeHtmlAttr(twitterCard)}" />` : null,
    canonical ? `<meta name="twitter:url" content="${escapeHtmlAttr(canonical)}" />` : null,
    resolvedOgTitle ? `<meta name="twitter:title" content="${escapeHtmlAttr(resolvedOgTitle)}" />` : null,
    resolvedOgDesc ? `<meta name="twitter:description" content="${escapeHtmlAttr(resolvedOgDesc)}" />` : null,
    ogImage ? `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />` : null,
  ].filter(l => l !== null).join("\n");

  const titleLen = title.length;
  const descLen = desc.length;

  const inputPanel = (
    <div className="space-y-6">
      <h2 className="font-black text-text text-sm uppercase tracking-widest border-b border-border pb-3">Basic SEO</h2>
      
      <div className="space-y-1">
        <ToolInput
          label="Page Title"
          value={title}
          onChange={setTitle}
          placeholder="My Awesome Page"
          description={`${titleLen}/60`}
        />
        {titleLen > 60 && <p role="alert" className="text-xs font-bold text-error uppercase tracking-tight">Title exceeds 60 characters — may be truncated in search results.</p>}
      </div>

      <div className="space-y-1">
        <ToolInput
          label="Meta Description"
          value={desc}
          onChange={setDesc}
          placeholder="A brief description of this page for search engines..."
          rows={3}
          mono
          description={`${descLen}/160`}
        />
        {descLen > 160 && <p role="alert" className="text-xs font-bold text-error uppercase tracking-tight">Description exceeds 160 characters — may be truncated.</p>}
      </div>

      <ToolInput
        label="Keywords"
        value={keywords}
        onChange={setKeywords}
        placeholder="seo, meta tags, html"
        description="Comma-separated"
      />

      <div className="grid grid-cols-2 gap-4">
        <ToolInput
          label="Author"
          value={author}
          onChange={setAuthor}
          placeholder="R Gowtham"
        />
        <div className="space-y-2">
          <label htmlFor="robots-select" className="text-sm font-bold text-text-2">Robots</label>
          <select id="robots-select" className="w-full px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none transition-all text-base min-h-12" value={robots} onChange={e => setRobots(e.target.value)}>
            {ROBOTS_OPTIONS.map(o => <option key={o}>{o}</option>)}
          </select>
        </div>
      </div>

      <ToolInput
        label="Canonical URL"
        value={canonical}
        onChange={setCanonical}
        placeholder="https://example.com/page"
        type="text"
      />
    </div>
  );

  const optionsPanel = (
    <div className="space-y-6">
      <h2 className="font-black text-text text-sm uppercase tracking-widest border-b border-border pb-3">Open Graph & Twitter</h2>

      <ToolInput
        label="OG Title"
        value={ogTitle}
        onChange={setOgTitle}
        placeholder={title || "OG Title"}
        description="Leave blank to use Page Title"
      />

      <ToolInput
        label="OG Description"
        value={ogDesc}
        onChange={setOgDesc}
        placeholder={desc || "OG Description"}
        rows={2}
        mono
        description="Leave blank to use Meta Description"
      />

      <ToolInput
        label="OG Image URL"
        value={ogImage}
        onChange={setOgImage}
        placeholder="https://example.com/og-image.webp"
      />

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="og-type-select" className="text-sm font-bold text-text-2">OG Type</label>
          <select id="og-type-select" className="w-full px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none transition-all text-base min-h-12" value={ogType} onChange={e => setOgType(e.target.value)}>
            {OG_TYPES.map(o => <option key={o}>{o}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="twitter-card-select" className="text-sm font-bold text-text-2">Twitter Card</label>
          <select id="twitter-card-select" className="w-full px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none transition-all text-base min-h-12" value={twitterCard} onChange={e => setTwitterCard(e.target.value)}>
            {TWITTER_CARDS.map(o => <option key={o}>{o}</option>)}
          </select>
        </div>
      </div>
    </div>
  );

  const outputPanel = (
    <div className="flex flex-col space-y-6 h-full">
      {(title || desc) && (
        <div className="space-y-3 shrink-0">
          <h2 className="font-black text-text text-sm uppercase tracking-widest">Search Snippet Preview</h2>
          <div className="bg-bg rounded-xl p-4 border border-border max-w-full">
            <p className="text-primary text-base font-medium truncate">{title || "Page Title"}</p>
            <p className="text-success text-xs mt-0.5 truncate">{canonical || "https://example.com/page"}</p>
            <p className="text-text-3 text-sm mt-1 line-clamp-2">{desc || "Page description will appear here."}</p>
          </div>
        </div>
      )}
      
      <div className="flex-1">
        <ToolResultArea
          label="Generated HTML"
          value={generated}
          language="HTML"
        />
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      input={inputPanel}
      optionsPanel={optionsPanel}
      output={outputPanel}
    />
  );
}
