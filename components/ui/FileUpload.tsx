import React, { useRef, useState } from "react";
import { Upload, X, Image as ImageIcon } from "lucide-react";

interface FileUploadProps {
  onFileSelect: (file: File | null) => void;
  className?: string;
}

export function FileUpload({ onFileSelect, className }: FileUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      onFileSelect(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setFileName(file.name);
      onFileSelect(file);
    }
  };

  return (
    <div
      className={className}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      {fileName ? (
        <div className="flex items-center justify-center gap-3 px-4 w-full">
          <ImageIcon className="w-5 h-5 text-accent-text shrink-0" aria-hidden="true" />
          <span className="text-[13px] font-medium text-text truncate">{fileName}</span>
          <button
            type="button"
            onClick={() => {
              setFileName(null);
              if (fileInputRef.current) {
                fileInputRef.current.value = "";
              }
              onFileSelect(null);
            }}
            aria-label="Remove selected file"
            className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-text-muted hover:text-text hover:bg-surface-elevated transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full h-full flex flex-col items-center justify-center gap-1 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
        >
          <Upload className="w-4 h-4 text-text-muted group-hover:text-accent-text transition-colors" aria-hidden="true" />
          <span className="text-[13px] font-medium text-text-muted">
            Click to upload or drag and drop
          </span>
        </button>
      )}
    </div>
  );
}
