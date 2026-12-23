"use client";

import { useState, useCallback, useRef, useEffect } from 'react';
import { workerOrchestrator } from '@/src/engine/workers/WorkerOrchestrator';
import { DropZone } from '@/components/ui/DropZone';
import { CopyButton } from '@/components/ui/CopyButton';
import { SliderField } from '@/components/ui/SliderField';
import { useObjectUrlManager } from '@/src/lib/hooks';
import { Loader, Palette } from 'lucide-react';
import { m } from 'framer-motion';
import { ToolWorkspace } from '@/components/ui/ToolWorkspace';

export default function ColorPaletteExtractorClient() {
  const [currentFile, setCurrentFile] = useState<File | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const [numColors, setNumColors] = useState(6);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const imageUrlRef = useRef<string | null>(null);
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ percent: number; message?: string }>({ percent: 0, message: '' });
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const extractColors = useCallback(async (file: File, colorCount: number) => {
    abortControllerRef.current?.abort();
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setIsLoading(true);
    setError(null);

    try {
      const buffer = await file.arrayBuffer();
      if (abortController.signal.aborted) return;

      const colors = await workerOrchestrator.run<string[]>(
        'extractColorPalette',
        [buffer, colorCount],
        [buffer],
        (p) => setProgress(p),
        abortController.signal
      );
      if (!abortController.signal.aborted) {
        setPalette(colors);
      }
    } catch (e: unknown) {
      if (e instanceof Error && e.name === 'AbortError') return;
      setError(e instanceof Error ? e.message : 'Failed to extract colors.');
    } finally {
      if (!abortController.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  const handleFile = useCallback((file: File | undefined) => {
    if (!file) return;

    if (imageUrlRef.current) revokeUrl(imageUrlRef.current);
    const url = createUrl(file);
    imageUrlRef.current = url;
    setImageUrl(url);
    setPalette([]);
    setCurrentFile(file);
  }, [createUrl, revokeUrl]);

  useEffect(() => {
    if (!currentFile) return;
    const timer = setTimeout(() => {
      extractColors(currentFile, numColors);
    }, 150);
    return () => {
      clearTimeout(timer);
      abortControllerRef.current?.abort();
    };
  }, [currentFile, numColors, extractColors]);

  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <DropZone onFilesSelected={(files) => handleFile(files[0])} accept="image/*" />
      }
      optionsPanel={
        <div className="w-full">
          <SliderField
            id="num-colors"
            label="Max Colors"
            value={numColors}
            onChange={setNumColors}
            min={2}
            max={15}
            step={1}
          />
        </div>
      }
      output={
        (isLoading || error || imageUrl) ? (
          <div className="space-y-8" aria-live="polite">
            {isLoading && (
              <div className="text-center">
                <Loader className="animate-spin inline-block mb-2" aria-hidden="true" />
                <p className="text-sm font-bold text-text-3 tabular-nums">{progress.message} ({progress.percent}%)</p>
              </div>
            )}
            
            {error && <p role="alert" className="text-center text-error font-semibold">{error}</p>}

            {imageUrl && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <img src={imageUrl} alt="Uploaded image preview" className="rounded-2xl shadow-lg w-full h-auto object-contain" />
                </m.div>
                
                <div className="space-y-4">
                   <div className="flex items-center gap-2">
                      <Palette className="w-5 h-5 text-blue" aria-hidden="true" />
                      <h2 className="text-lg font-bold">Extracted Palette</h2>
                   </div>
                  {palette.length > 0 && (
                    <m.div className="flex flex-wrap gap-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      {palette.map((color, idx) => (
                        <div key={`${color}-${idx}`} className="flex items-center gap-3 p-3 bg-surface rounded-lg border border-border">
                          <div
                            className="w-10 h-10 rounded-md border border-border"
                            style={{ backgroundColor: color }}
                            aria-hidden="true"
                          />
                          <div className="font-mono text-sm">{color}</div>
                          <CopyButton text={color} />
                        </div>
                      ))}
                    </m.div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null
      }
    />
  );
}
