"use client";
import React, { useRef, useState, useEffect, useCallback } from "react";
import { X, Eraser, Check } from "lucide-react";
import { useEditorStore } from "../store";
import { setSignature } from "../utils/signature-db";
import { useFocusTrap } from "@/src/lib/a11y/useFocusTrap";

export default function SignatureModal() {
  const isSignatureModalOpen = useEditorStore(s => s.isSignatureModalOpen);
  const setSignatureModalOpen = useEditorStore(s => s.setSignatureModalOpen);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  useFocusTrap(modalRef, isSignatureModalOpen);
  
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);

  useEffect(() => {
    if (isSignatureModalOpen && canvasRef.current) {
      const canvas = canvasRef.current;
      // High DPI display support
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#000000";
        ctxRef.current = ctx;
      }
      setHasDrawn(false);
    }
  }, [isSignatureModalOpen]);

  useEffect(() => {
    if (!isSignatureModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSignatureModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSignatureModalOpen, setSignatureModalOpen]);

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    let clientX = 0, clientY = 0;
    if ('touches' in e) {
      const touch = e.touches[0];
      if (!touch) return { x: 0, y: 0 };
      clientX = touch.clientX;
      clientY = touch.clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setIsDrawing(true);
    const { x, y } = getPos(e);
    if (ctxRef.current) {
      ctxRef.current.beginPath();
      ctxRef.current.moveTo(x, y);
    }
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing || !ctxRef.current) return;
    const { x, y } = getPos(e);
    ctxRef.current.lineTo(x, y);
    ctxRef.current.stroke();
    setHasDrawn(true);
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (ctxRef.current) {
      ctxRef.current.closePath();
    }
  };

  const handleClear = useCallback(() => {
    if (canvasRef.current && ctxRef.current) {
      ctxRef.current.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      setHasDrawn(false);
    }
  }, []);

  const handleSave = useCallback(async () => {
    if (canvasRef.current && hasDrawn) {
      // Find bounding box to crop the signature
      const ctx = ctxRef.current;
      if (!ctx) return;
      
      const canvas = canvasRef.current;
      // Get the image data
      // For simplicity, we just save the whole canvas for now, or we can try to crop it.
      // Saving whole canvas is easier.
      const dataUrl = canvas.toDataURL('image/png');
      await setSignature(dataUrl);
      setSignatureModalOpen(false);
      useEditorStore.getState().setActiveTool('signature');
    }
  }, [hasDrawn, setSignatureModalOpen]);

  if (!isSignatureModalOpen) return null;

  return (
    <div
      ref={modalRef}
      tabIndex={-1}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/50 p-4 outline-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sig-modal-title"
    >
      <div className="bg-surface rounded-2xl border border-border shadow-xl w-full max-w-md overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border bg-surface-elevated">
          <h3 id="sig-modal-title" className="font-bold text-text">Create Signature</h3>
          <button
            type="button"
            onClick={() => setSignatureModalOpen(false)}
            className="min-h-11 min-w-11 inline-flex items-center justify-center p-1 text-text-muted hover:text-text hover:bg-surface rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
            aria-label="Close"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        
        <div className="p-4 bg-bg flex flex-col items-center">
          <div className="w-full relative bg-white border border-border rounded-xl overflow-hidden shadow-sm touch-none">
            <canvas
              ref={canvasRef}
              className="w-full h-48 cursor-crosshair block"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            />
            {!hasDrawn && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-text-muted opacity-50">
                <p className="font-medium">Draw your signature here</p>
              </div>
            )}
          </div>
        </div>
        
        <div className="p-4 border-t border-border bg-surface-elevated flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleClear}
            disabled={!hasDrawn}
            className="min-h-11 flex items-center gap-2 px-4 py-2 bg-surface text-text font-medium rounded-xl border border-border hover:bg-bg disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Eraser className="w-4 h-4" aria-hidden="true" />
            <span>Clear</span>
          </button>
          
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasDrawn}
            className="min-h-11 flex items-center gap-2 px-6 py-2 bg-primary text-primary-foreground font-bold rounded-xl shadow-sm hover:scale-105 active:scale-95 disabled:opacity-50 disabled:scale-100 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>Save &amp; Use</span>
          </button>
        </div>
      </div>
    </div>
  );
}
