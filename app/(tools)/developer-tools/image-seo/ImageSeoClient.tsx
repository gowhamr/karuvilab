"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ToolResultArea } from "@/components/ui/ToolResultArea";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { 
  Download, FileImage, 
  Upload, CheckCircle2, Search, 
  Zap, ShieldCheck, Layers, ArrowRight,
  Sparkles, Trash2
} from "lucide-react";
import { blobManager } from "@/src/lib/blob-manager";
import { cn } from "@/src/lib/utils";
import { BatchQueue } from "@/components/ui/BatchQueue";
import { useBatchStore } from "@/src/store/useBatchStore";

const toolId = "image-seo";

function Thumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = blobManager.create(file);
    setUrl(u);
    return () => { blobManager.revoke(u); };
  }, [file]);
  return url ? <img src={url} alt="" className="w-full h-full object-cover" /> : null;
}

function toSlug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function toNaturalAlt(s: string): string {
  if (!s) return "";
  const trimmed = s.trim();
  const first = trimmed.charAt(0).toUpperCase();
  const rest = trimmed.slice(1).toLowerCase();
  return (first + rest).replace(/\s+/g, " ");
}

const EXTENSIONS = [
  ".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"
];

export default function ImageSeoClient() {
  const [tab, setTab] = useState<"optimize" | "batch" | "analyzer">("optimize");
  
  // single optimize tab
  const [preview, setPreview] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState<File | null>(null);
  const [context, setContext] = useState("");
  const [generatedAlt, setGeneratedAlt] = useState("");
  const [customFilename, setCustomFilename] = useState("");
  const [selectedExt, setSelectedExt] = useState(".jpg");

  // Analyzer tab
  const [analyzeText, setAnalyzeText] = useState("");

  const addItems = useBatchStore(state => state.addItems);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) blobManager.revoke(preview);
    };
  }, [preview]);

  const handleBatchProcess = async () => {
    setIsProcessing(true);
    const items = useBatchStore.getState().items[toolId] || [];
    for (const item of items) {
      if (item.status === 'pending' || item.status === 'failed') {
        useBatchStore.getState().updateItem(toolId, item.id, { status: 'processing', progress: 50 });
        const dotIdx = item.file.name.lastIndexOf(".");
        const base = dotIdx !== -1 ? item.file.name.slice(0, dotIdx) : item.file.name;
        const ext = dotIdx !== -1 ? item.file.name.slice(dotIdx) : "";
        const seoName = toSlug(base.replace(/[-_]/g, " ")) + ext;
        
        const resultUrl = blobManager.create(item.file);
        useBatchStore.getState().updateItem(toolId, item.id, {
          status: 'completed',
          progress: 100,
          result: {
            blob: item.file,
            originalSize: item.file.size,
            compressedSize: item.file.size,
            name: seoName,
            url: resultUrl,
          }
        });
      }
    }
    setIsProcessing(false);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActiveFile(file);
    if (preview) blobManager.revoke(preview);
    const url = blobManager.create(file);
    setPreview(url);
    
    const dotIdx = file.name.lastIndexOf(".");
    const name = dotIdx !== -1 ? file.name.slice(0, dotIdx).replace(/[-_]/g, " ") : file.name.replace(/[-_]/g, " ");
    const extension = dotIdx !== -1 ? file.name.slice(dotIdx) : ".jpg";
    
    setContext(name);
    setCustomFilename(toSlug(name));
    setSelectedExt(extension);
  };

  const handleBatchFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      addItems(toolId, files);
    }
  };

  const generateSEO = () => {
    if (!context.trim()) return;
    setGeneratedAlt(toNaturalAlt(context.trim()));
    setCustomFilename(toSlug(context.trim()));
  };

  const escapeHtmlAttr = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const finalFilename = (customFilename || "image") + selectedExt;

  const downloadFile = (file: File, name: string) => {
    const url = blobManager.create(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => blobManager.revoke(url), 1000);
  };

  const tabsConfig = {
    options: [
      { id: "optimize", label: "Single Optimizer" },
      { id: "batch", label: "Batch Renamer" },
      { id: "analyzer", label: "SEO Analyzer" }
    ],
    activeId: tab,
    onChange: (id: string) => setTab(id as any)
  };

  const renderOptimizeInput = () => (
    <>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
          <FileImage className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-black text-lg tracking-tight">Image Details</h2>
          <p className="text-xs text-text-muted font-bold uppercase tracking-widest">Upload and Configure</p>
        </div>
      </div>

      <div className="group relative p-8 bg-bg border-2 border-dashed border-border rounded-2xl text-center hover:border-primary transition-colors overflow-hidden shadow-inner mb-6">
        {preview ? (
          <div className="relative z-content">
            <img src={preview} alt="Uploaded preview" className="mx-auto max-h-64 rounded-xl shadow-lg object-contain" />
            <button
              type="button"
              aria-label="Remove uploaded image"
              onClick={() => {
                blobManager.revoke(preview);
                setPreview(null);
                setActiveFile(null);
              }}
              className="absolute top-2 right-2 min-h-11 min-w-11 inline-flex items-center justify-center p-2 bg-error text-white rounded-full shadow-lg opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus transition-opacity active:scale-90"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <label className="block py-12 space-y-4 cursor-pointer">
            <div className="w-20 h-20 bg-surface rounded-3xl mx-auto flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
              <Upload className="w-8 h-8 text-text-muted group-hover:text-primary transition-colors" aria-hidden="true" />
            </div>
            <div>
              <p className="font-black text-text">Drop your image here</p>
              <p className="text-xs text-text-muted mt-1 uppercase tracking-widest font-bold">JPG, PNG, WebP, SVG (Max 50MB)</p>
            </div>
            <input type="file" accept="image/*" className="sr-only" onChange={handleFile} />
          </label>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor="image-seo-context" className="text-xs font-black text-text-muted uppercase tracking-widest-lg px-1">Describe Image Content</label>
        <textarea
          id="image-seo-context"
          className="w-full px-4 py-4 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none transition-colors resize-none text-sm font-medium"
          rows={3}
          value={context}
          onChange={e => setContext(e.target.value)}
          placeholder="e.g. blue running shoes on a wooden floor"
        />
      </div>
    </>
  );

  const renderOptimizeOptions = () => (
    <div className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="image-seo-filename" className="text-xs font-black text-text-muted uppercase tracking-widest-lg px-1">Custom Filename</label>
        <div className="flex gap-2">
          <input
            id="image-seo-filename"
            type="text"
            className="flex-1 min-h-11 px-4 py-3 bg-bg border border-border rounded-xl focus:ring-2 focus:ring-border-focus outline-none text-sm font-mono font-bold text-primary"
            value={customFilename}
            onChange={e => setCustomFilename(e.target.value)}
          />
          <select 
            aria-label="File extension"
            className="min-h-11 px-3 py-3 bg-bg border border-border rounded-xl outline-none text-xs font-bold focus:ring-2 focus:ring-border-focus"
            value={selectedExt}
            onChange={e => setSelectedExt(e.target.value)}
          >
            {EXTENSIONS.map(e => <option key={e}>{e}</option>)}
          </select>
        </div>
      </div>
      <button 
        type="button"
        onClick={generateSEO}
        className="w-full min-h-11 py-4 bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest-lg rounded-xl hover:opacity-95 active:scale-98 transition-transform flex items-center justify-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        <Zap className="w-4 h-4 fill-current" aria-hidden="true" />
        Generate SEO Plan
      </button>
    </div>
  );

  const renderOptimizeOutput = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center text-success">
          <Sparkles className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-black text-lg tracking-tight">SEO Optimized Result</h2>
          <p className="text-xs text-text-muted font-bold uppercase tracking-widest">Ready for Indexing</p>
        </div>
      </div>

      {generatedAlt || activeFile ? (
        <div className="space-y-8 flex-1 flex flex-col" aria-live="polite">
          <ToolResultArea
            label="Primary Alt Text"
            value={generatedAlt || "Waiting for generation..."}
          />
          
          <ToolResultArea
            label="HTML Implementation"
            language="html"
            value={`<img src="${escapeHtmlAttr(finalFilename)}" alt="${escapeHtmlAttr(generatedAlt)}" />`}
          />

          <div className="pt-4 border-t border-border mt-auto">
            {activeFile && (
              <button 
                type="button"
                onClick={() => downloadFile(activeFile, finalFilename)}
                className="w-full min-h-11 py-5 bg-success text-white font-black text-sm uppercase tracking-widest-lg rounded-2xl hover:opacity-95 active:scale-98 transition-transform flex items-center justify-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Download className="w-5 h-5" aria-hidden="true" />
                Download with SEO Name
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 text-text-muted min-h-[300px]">
          <div className="w-16 h-16 bg-bg rounded-2xl flex items-center justify-center">
            <Search className="w-8 h-8" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold uppercase tracking-widest">Waiting for configuration</p>
        </div>
      )}
    </div>
  );

  const renderBatchInput = () => (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
            <Layers className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-black text-2xl tracking-tight">Batch SEO Renamer</h2>
            <p className="text-xs text-text-muted font-bold uppercase tracking-widest">Process folders at once</p>
          </div>
        </div>
        
        <label className="relative group overflow-hidden rounded-2xl cursor-pointer focus-within:ring-2 focus-within:ring-border-focus">
           <span className="min-h-11 px-8 py-4 bg-primary text-primary-foreground font-black text-xs uppercase tracking-widest-lg flex items-center gap-3 hover:opacity-95 transition-opacity">
              <Upload className="w-4 h-4" aria-hidden="true" />
              Select Multiple Files
           </span>
           <input type="file" multiple accept="image/*" onChange={handleBatchFiles} className="sr-only" />
        </label>
      </div>

      <BatchQueue 
        toolId={toolId}
        isProcessing={isProcessing}
        onProcess={handleBatchProcess}
        onDownload={(item) => {
          const dotIdx = item.file.name.lastIndexOf(".");
          const base = dotIdx !== -1 ? item.file.name.slice(0, dotIdx) : item.file.name;
          const ext = dotIdx !== -1 ? item.file.name.slice(dotIdx) : "";
          const fileName = item.result?.name || (toSlug(base.replace(/[-_]/g, " ")) + ext);
          downloadFile(item.file, fileName);
        }}
        onDownloadAll={() => {
          const items = useBatchStore.getState().items[toolId] || [];
          for (const item of items) {
            if (item.status === 'completed') {
              const dotIdx = item.file.name.lastIndexOf(".");
              const base = dotIdx !== -1 ? item.file.name.slice(0, dotIdx) : item.file.name;
              const ext = dotIdx !== -1 ? item.file.name.slice(dotIdx) : "";
              const fileName = item.result?.name || (toSlug(base.replace(/[-_]/g, " ")) + ext);
              downloadFile(item.file, fileName);
            }
          }
        }}
        renderThumbnail={(item) => <Thumbnail file={item.file} />}
      />
    </div>
  );



  const renderAnalyzerContent = () => {
    const trimmed = analyzeText.trim();
    const charLen = trimmed.length;
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const healthLabel = charLen === 0 ? "Empty" : charLen >= 10 && charLen <= 125 ? "Optimal" : charLen < 10 ? "Too Short" : "Too Long";
    const healthColor = charLen === 0 ? "text-text-muted" : charLen >= 10 && charLen <= 125 ? "text-success" : "text-warning";
    const lengthBand = charLen === 0 ? "—" : charLen <= 125 ? "Concise (<=125)" : "Truncated (>125)";

    return (
      <div className="max-w-2xl mx-auto space-y-8 text-center py-12">
        <div className="w-20 h-20 bg-primary/10 text-primary rounded-3xl mx-auto flex items-center justify-center shadow-inner">
           <Search className="w-10 h-10" aria-hidden="true" />
        </div>
        <div className="space-y-3">
           <h2 className="text-3xl font-black tracking-tighter">Content SEO Analyzer</h2>
           <p className="text-text-muted text-sm font-medium leading-relaxed">
              Analyze your image alt text and descriptions for search engine and screen-reader best practices.
           </p>
        </div>
        
        <div className="space-y-8">
          <textarea 
            aria-label="Image description or alt text to analyze"
            className="w-full p-6 bg-bg border border-border rounded-3xl focus:border-primary outline-none transition-colors font-medium text-lg min-h-40 shadow-inner"
            placeholder="Paste your image description or alt text here..."
            value={analyzeText}
            onChange={e => setAnalyzeText(e.target.value)}
          />
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4" aria-live="polite">
             {[
               { label: "Word Count", value: words },
               { label: "Characters", value: analyzeText.length },
               { label: "SEO Health", value: healthLabel, color: healthColor },
               { label: "Length Fit", value: lengthBand }
             ].map((stat, i) => (
               <div key={i} className="p-4 bg-bg border border-border rounded-2xl text-center">
                  <p className="text-xs font-black text-text-muted uppercase tracking-widest mb-1">{stat.label}</p>
                  <p className={cn("text-lg font-black tracking-tight tabular-nums", stat.color || "text-text")}>{stat.value}</p>
               </div>
             ))}
          </div>
        </div>
      </div>
    );
  };

  const renderInfoPanel = () => (
    <div className="space-y-8">
      {tab === "batch" && (
        <div className="grid md:grid-cols-3 gap-6">
           {[
             { icon: ShieldCheck, title: "100% Private", desc: "Files never leave your browser memory." },
             { icon: Zap, title: "Instant", desc: "No upload/download wait times." },
             { icon: CheckCircle2, title: "SEO Ready", desc: "Automatically converts spaces to hyphens." }
           ].map((feature, i) => (
             <div key={i} className="p-6 bg-surface border border-border rounded-2xl flex items-start gap-4">
                <feature.icon className="w-5 h-5 text-blue shrink-0 mt-1" />
                <div>
                   <h4 className="font-bold text-sm text-text tracking-tight">{feature.title}</h4>
                   <p className="text-xs text-text-4 mt-1 leading-relaxed">{feature.desc}</p>
                </div>
             </div>
           ))}
        </div>
      )}
      
      <div className="flex flex-col md:flex-row items-center justify-between gap-8 pt-12 border-t border-border mt-8">
        <div className="space-y-2 text-center md:text-left">
           <h3 className="text-xl font-black tracking-tight">Need to resize as well?</h3>
           <p className="text-sm text-text-4 max-w-md leading-relaxed font-medium">
             SEO isn't just about names. Large images slow down your site. Use our local Bulk Image Resizer to optimize load times.
           </p>
        </div>
        <Link href="/image-tools/image-resizer/" className="group min-h-11 px-8 py-4 bg-surface border border-border rounded-2xl font-black text-xs uppercase tracking-widest hover:border-primary/30 transition-colors shadow-sm flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus">
           Image Resizer <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );

  return (
    <ToolWorkspace
      tabs={tabsConfig}
      layout={tab === "optimize" ? "split" : "stacked"}
      input={
        tab === "optimize" ? renderOptimizeInput() :
        tab === "batch" ? renderBatchInput() :
        renderAnalyzerContent()
      }
      optionsPanel={tab === "optimize" ? renderOptimizeOptions() : null}
      output={
        tab === "optimize" ? renderOptimizeOutput() : null
      }
      infoPanel={renderInfoPanel()}
    />
  );
}
