"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Camera,
  VideoOff,
  RefreshCw,
  Upload,
  BookOpen,
  FileText,
  Sparkles,
  Check,
  X,
  ArrowUp,
  ArrowDown,
  RotateCw,
  Trash2,
  Download,
  GripVertical,
  ArrowRight,
  SlidersHorizontal,
} from "lucide-react";

import { useObjectUrlManager } from "@/src/lib/hooks";
import { PrivacyBadge } from "@/components/system/PrivacyBadge";
import { StatusBadge, StatusType } from "@/components/system/StatusBadge";
import { ProgressBar } from "@/components/ui/Progress";
import { DropZone } from "@/components/ui/DropZone";
import { useToast } from "@/components/ui/Toast";
import { WorkflowSuggestions } from "@/components/ui/WorkflowSuggestions";
import { useWorkflowStore } from "@/src/store/useWorkflowStore";
import { formatError } from "@/src/lib/formatError";
import { cn } from "@/src/lib/utils";
import {
  type PdfPageSize,
  type PdfPageOrientation,
  type PdfPageMargin,
  generateItemId,
  validateImageFileForPdf,
  normalizeRotationDegrees,
  rasterizeImageForPdf,
} from "@/src/lib/pdf-image-utils";
import {
  type ScanMode,
  type BookReadingOrder,
  type ScanFilter,
  type QuadCorners,
  DEFAULT_SCAN_CORNERS,
  detectDocumentQuadFromRgba,
  processScanRgbaPipeline,
} from "@/src/lib/document-scanner-utils";
import { CornerQuadEditor } from "./components/CornerQuadEditor";

interface DraftCapture {
  id: string;
  file: File;
  url: string;
  corners: QuadCorners;
  filter: ScanFilter;
  deskewAngleDeg: number;
  autoDeskew: boolean;
  bookSplitRatio: number;
  readingOrder: BookReadingOrder;
}

interface ScannedPage {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  filterUsed: ScanFilter;
}

interface PdfExportResult {
  url: string;
  blob: Blob;
  filename: string;
  pageCount: number;
  sizeBytes: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function mapCameraError(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera permission was denied. Allow camera access in your browser settings, or upload photos below.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera device was detected. Connect a camera or upload photos below.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera is currently in use by another application. Close the other app and retry, or upload photos.";
  }
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Live camera access requires HTTPS (or localhost). Upload photos or use your device camera picker below.";
  }
  return "Could not start live camera preview. You can retry or upload photos directly.";
}

async function processCaptureOnMainThread(
  file: File,
  options: Parameters<typeof processScanRgbaPipeline>[3]
): Promise<{
  pages: Array<{ buffer: ArrayBuffer; mime: string; width: number; height: number }>;
  appliedDeskewDeg: number;
}> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxDim = options?.maxDimension ?? 2200;
    const scale = Math.min(1, maxDim / Math.max(1, bitmap.width, bitmap.height));
    const srcW = Math.max(16, Math.round(bitmap.width * scale));
    const srcH = Math.max(16, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = srcW;
    canvas.height = srcH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.drawImage(bitmap, 0, 0, srcW, srcH);
    const imgData = ctx.getImageData(0, 0, srcW, srcH);

    const { pages: rgbaPages, appliedDeskewDeg } = processScanRgbaPipeline(
      imgData.data,
      srcW,
      srcH,
      options
    );

    const encoded: Array<{ buffer: ArrayBuffer; mime: string; width: number; height: number }> = [];
    for (const p of rgbaPages) {
      const outCanvas = document.createElement("canvas");
      outCanvas.width = p.width;
      outCanvas.height = p.height;
      const outCtx = outCanvas.getContext("2d");
      if (!outCtx) throw new Error("Canvas 2D context unavailable.");
      outCtx.putImageData(
        new ImageData(new Uint8ClampedArray(p.data), p.width, p.height),
        0,
        0
      );
      const blob = await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Canvas export failed."))),
          "image/jpeg",
          0.9
        );
      });
      encoded.push({
        buffer: await blob.arrayBuffer(),
        mime: "image/jpeg",
        width: p.width,
        height: p.height,
      });
    }
    return { pages: encoded, appliedDeskewDeg };
  } finally {
    bitmap.close();
  }
}

async function detectCornersOnMainThread(file: File): Promise<QuadCorners> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") {
    return DEFAULT_SCAN_CORNERS;
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 320 / Math.max(1, bitmap.width, bitmap.height));
    const w = Math.max(16, Math.round(bitmap.width * scale));
    const h = Math.max(16, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return DEFAULT_SCAN_CORNERS;
    ctx.drawImage(bitmap, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return detectDocumentQuadFromRgba(imgData.data, w, h);
  } finally {
    bitmap.close();
  }
}

interface SortableScannedPageCardProps {
  page: ScannedPage;
  index: number;
  total: number;
  disabled: boolean;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
}

function SortableScannedPageCard({
  page,
  index,
  total,
  disabled,
  onMoveUp,
  onMoveDown,
  onRotate,
  onRemove,
}: SortableScannedPageCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: page.id, disabled });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative bg-bg border border-border rounded-2xl overflow-hidden flex flex-col transition-shadow",
        isDragging ? "z-above shadow-xl ring-2 ring-blue" : "z-base"
      )}
    >
      <div className="relative h-36 w-full bg-surface-elevated overflow-hidden flex items-center justify-center p-1">
        <img
          src={page.url}
          alt={`Scanned page ${index + 1}: ${page.name}`}
          className="max-h-full max-w-full object-contain transition-transform duration-200"
          style={
            page.rotation !== 0
              ? { transform: `rotate(${page.rotation}deg)` }
              : undefined
          }
        />
        <span
          className="absolute top-2 left-2 bg-blue text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow-sm"
          aria-hidden="true"
        >
          {index + 1}
        </span>
        <button
          type="button"
          {...attributes}
          {...listeners}
          disabled={disabled}
          aria-label={`Drag to reorder ${page.name}`}
          className="absolute top-1 right-1 min-w-11 min-h-11 flex items-center justify-center rounded-xl bg-surface/85 backdrop-blur-sm border border-border/60 text-text-3 hover:text-blue cursor-grab active:cursor-grabbing disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-2.5 pt-2">
        <p className="text-xs font-medium text-text-2 truncate" title={page.name}>
          {page.name}
        </p>
        <p className="text-xs text-text-4 tabular-nums">
          {page.width}×{page.height} · {page.filterUsed.toUpperCase()}
          {page.rotation !== 0 ? ` · ${page.rotation}°` : ""}
        </p>
      </div>

      <div className="p-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center">
          <button
            type="button"
            aria-label={`Move ${page.name} earlier`}
            onClick={() => onMoveUp(index)}
            disabled={disabled || index === 0}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <ArrowUp className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move ${page.name} later`}
            onClick={() => onMoveDown(index)}
            disabled={disabled || index === total - 1}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center">
          <button
            type="button"
            aria-label={`Rotate ${page.name} 90 degrees clockwise`}
            onClick={() => onRotate(page.id)}
            disabled={disabled}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-text-3 hover:text-blue hover:bg-blue/5 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          >
            <RotateCw className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${page.name}`}
            onClick={() => onRemove(page.id)}
            disabled={disabled}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-error/80 hover:text-error hover:bg-error/10 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DocumentScannerClient() {
  const router = useRouter();
  const { createUrl, revokeUrl } = useObjectUrlManager();
  const { toast } = useToast();

  // Capture source mode & camera state
  const [captureSource, setCaptureSource] = useState<"camera" | "upload">("camera");
  const [scanMode, setScanMode] = useState<ScanMode>("document");
  const [defaultFilter, setDefaultFilter] = useState<ScanFilter>("magic");

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string>("");
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  // Active draft capture awaiting perspective/filter confirmation
  const [draft, setDraft] = useState<DraftCapture | null>(null);
  const [detectingEdges, setDetectingEdges] = useState(false);
  const [processingDraft, setProcessingDraft] = useState(false);

  // Scanned pages queue
  const [pages, setPages] = useState<ScannedPage[]>([]);

  // PDF Export options & status
  const [pageSize, setPageSize] = useState<PdfPageSize>("a4");
  const [orientation, setOrientation] = useState<PdfPageOrientation>("auto");
  const [margin, setMargin] = useState<PdfPageMargin>("small");

  const [status, setStatus] = useState<StatusType>("idle");
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressMessage, setProgressMessage] = useState<string>("");
  const [exportError, setExportError] = useState<string>("");
  const [pdfResult, setPdfResult] = useState<PdfExportResult | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pdfResultUrlRef = useRef<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStream(null);
  }, []);

  const startCamera = useCallback(
    async (overrideDeviceId?: string) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setCameraError(
          "Camera API is not available in this browser context. Upload photos or use the device camera picker instead."
        );
        return;
      }

      stopCamera();
      setCameraStarting(true);
      setCameraError("");

      try {
        const deviceId = overrideDeviceId ?? selectedDeviceId;
        const constraints: MediaStreamConstraints = {
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            : { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        };

        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = mediaStream;
        setStream(mediaStream);

        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }

        if (typeof navigator.mediaDevices.enumerateDevices === "function") {
          navigator.mediaDevices
            .enumerateDevices()
            .then((list) => {
              const cams = list.filter((d) => d.kind === "videoinput");
              setVideoDevices(cams);
            })
            .catch(() => {});
        }
      } catch (err: unknown) {
        stopCamera();
        setCameraError(mapCameraError(err));
      } finally {
        setCameraStarting(false);
      }
    },
    [selectedDeviceId, stopCamera]
  );

  // Stop camera & abort worker operations on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      abortControllerRef.current?.abort();
    };
  }, [stopCamera]);

  // Attach active stream to <video> whenever video element mounts
  useEffect(() => {
    if (videoRef.current && stream && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, draft, captureSource]);

  const clearPdfResult = useCallback(() => {
    if (pdfResultUrlRef.current) {
      revokeUrl(pdfResultUrlRef.current);
      pdfResultUrlRef.current = null;
    }
    setPdfResult(null);
  }, [revokeUrl]);

  const clearDraft = useCallback(() => {
    setDraft((prev) => {
      if (prev) revokeUrl(prev.url);
      return null;
    });
  }, [revokeUrl]);

  const openDraftFromFile = useCallback(
    async (file: File) => {
      const validation = validateImageFileForPdf(file);
      if (!validation.valid) {
        toast(validation.error || "Invalid image file", "error");
        return;
      }

      clearDraft();
      const url = createUrl(file);
      const id = generateItemId();

      setDraft({
        id,
        file,
        url,
        corners: DEFAULT_SCAN_CORNERS,
        filter: defaultFilter,
        deskewAngleDeg: 0,
        autoDeskew: true,
        bookSplitRatio: 0.5,
        readingOrder: "ltr",
      });

      setDetectingEdges(true);
      try {
        let detectedCorners: QuadCorners;
        if (typeof OffscreenCanvas !== "undefined") {
          const { workerManager } = await import("@/src/workers/manager");
          const buf = await file.arrayBuffer();
          detectedCorners = await workerManager.detectScanCorners(buf, file.type);
        } else {
          detectedCorners = await detectCornersOnMainThread(file);
        }
        setDraft((prev) =>
          prev && prev.id === id ? { ...prev, corners: detectedCorners } : prev
        );
      } catch {
        // Keep DEFAULT_SCAN_CORNERS if detection fails
      } finally {
        setDetectingEdges(false);
      }
    },
    [clearDraft, createUrl, defaultFilter, toast]
  );

  const captureFromVideo = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current || video.videoWidth === 0 || video.videoHeight === 0) {
      toast("Camera frame is not ready yet.", "error");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      toast("Could not capture video frame.", "error");
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.94)
    );
    if (!blob) {
      toast("Failed to encode captured frame.", "error");
      return;
    }

    const file = new File([blob], `scan-${Date.now()}.jpg`, { type: "image/jpeg" });
    await openDraftFromFile(file);
  }, [openDraftFromFile, toast]);

  const handleUploadedFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      if (list.length === 1) {
        await openDraftFromFile(list[0]!);
        return;
      }

      // Multi-file upload batch: process each with auto-detected edges + selected filter
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setStatus("processing");
      setProgressPercent(0);
      setExportError("");
      clearPdfResult();

      const added: ScannedPage[] = [];
      try {
        const canUseWorker = typeof OffscreenCanvas !== "undefined";
        const { workerManager } = await import("@/src/workers/manager");

        for (let i = 0; i < list.length; i++) {
          if (controller.signal.aborted) throw new Error("Task cancelled");
          const file = list[i]!;
          const validation = validateImageFileForPdf(file);
          if (!validation.valid) {
            toast(validation.error || `Skipped ${file.name}`, "error");
            continue;
          }

          setProgressMessage(`Enhancing image ${i + 1} of ${list.length}...`);
          setProgressPercent(Math.round((i / list.length) * 90));

          const rawBuf = await file.arrayBuffer();
          const corners = canUseWorker
            ? await workerManager.detectScanCorners(
                rawBuf.slice(0),
                file.type,
                undefined,
                controller.signal
              )
            : await detectCornersOnMainThread(file);

          const options = {
            mode: scanMode,
            corners,
            autoDeskew: true,
            filter: defaultFilter,
            bookSplitRatio: 0.5,
            readingOrder: "ltr" as BookReadingOrder,
          };

          const processed = canUseWorker
            ? await workerManager.processScannedDocument(
                rawBuf,
                file.type,
                options,
                undefined,
                controller.signal
              )
            : await processCaptureOnMainThread(file, options);

          processed.pages.forEach((p, splitIdx) => {
            const blob = new Blob([p.buffer], { type: p.mime });
            const suffix =
              processed.pages.length > 1 ? ` (P.${splitIdx + 1})` : "";
            added.push({
              id: generateItemId(),
              name: `${file.name.replace(/\.[^.]+$/, "")}${suffix}`,
              blob,
              url: createUrl(blob),
              width: p.width,
              height: p.height,
              rotation: 0,
              filterUsed: defaultFilter,
            });
          });
        }

        if (added.length > 0) {
          setPages((prev) => [...prev, ...added]);
          setStatus("complete");
          setProgressPercent(100);
          setProgressMessage(`Added ${added.length} scanned page(s)`);
          toast(`Added ${added.length} scanned page(s)`, "success");
        } else {
          setStatus("idle");
        }
      } catch (err: unknown) {
        added.forEach((p) => revokeUrl(p.url));
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === "Task cancelled" || controller.signal.aborted) {
          setStatus("cancelled");
          setProgressMessage("Cancelled");
        } else {
          setStatus("error");
          setExportError(formatError(err));
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      clearPdfResult,
      createUrl,
      defaultFilter,
      openDraftFromFile,
      revokeUrl,
      scanMode,
      toast,
    ]
  );

  const applyDraftAndAddPages = useCallback(async () => {
    if (!draft) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setProcessingDraft(true);
    setStatus("processing");
    setProgressPercent(10);
    setProgressMessage("Warping & enhancing scan...");
    setExportError("");

    try {
      const options = {
        mode: scanMode,
        corners: draft.corners,
        deskewAngleDeg: draft.deskewAngleDeg,
        autoDeskew: draft.autoDeskew,
        filter: draft.filter,
        bookSplitRatio: draft.bookSplitRatio,
        readingOrder: draft.readingOrder,
      };

      let result: {
        pages: Array<{ buffer: ArrayBuffer; mime: string; width: number; height: number }>;
        appliedDeskewDeg: number;
      };

      if (typeof OffscreenCanvas !== "undefined") {
        const { workerManager } = await import("@/src/workers/manager");
        const buf = await draft.file.arrayBuffer();
        result = await workerManager.processScannedDocument(
          buf,
          draft.file.type,
          options,
          (p) => {
            if (typeof p.percent === "number") setProgressPercent(p.percent);
            if (p.message) setProgressMessage(p.message);
          },
          controller.signal
        );
      } else {
        result = await processCaptureOnMainThread(draft.file, options);
      }

      if (controller.signal.aborted) throw new Error("Task cancelled");

      const baseIndex = pages.length + 1;
      const newPages: ScannedPage[] = result.pages.map((p, idx) => {
        const blob = new Blob([p.buffer], { type: p.mime });
        const label =
          result.pages.length > 1
            ? `Page ${baseIndex + idx} (${idx === 0 ? "1st" : "2nd"} half)`
            : `Page ${baseIndex}`;
        return {
          id: generateItemId(),
          name: label,
          blob,
          url: createUrl(blob),
          width: p.width,
          height: p.height,
          rotation: 0,
          filterUsed: draft.filter,
        };
      });

      clearPdfResult();
      setPages((prev) => [...prev, ...newPages]);
      clearDraft();
      setStatus("complete");
      setProgressPercent(100);
      setProgressMessage(
        `Added ${newPages.length} page${newPages.length !== 1 ? "s" : ""}`
      );
      toast(
        `Added ${newPages.length} scanned page${newPages.length !== 1 ? "s" : ""} to queue`,
        "success"
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "Task cancelled" || controller.signal.aborted) {
        setStatus("cancelled");
        setProgressMessage("Cancelled");
      } else {
        setStatus("error");
        setExportError(formatError(err));
        toast(formatError(err), "error");
      }
    } finally {
      setProcessingDraft(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    clearDraft,
    clearPdfResult,
    createUrl,
    draft,
    pages.length,
    scanMode,
    toast,
  ]);

  const handleAutoDetectDraft = useCallback(async () => {
    if (!draft) return;
    setDetectingEdges(true);
    try {
      let quad: QuadCorners;
      if (typeof OffscreenCanvas !== "undefined") {
        const { workerManager } = await import("@/src/workers/manager");
        const buf = await draft.file.arrayBuffer();
        quad = await workerManager.detectScanCorners(buf, draft.file.type);
      } else {
        quad = await detectCornersOnMainThread(draft.file);
      }
      setDraft((prev) => (prev ? { ...prev, corners: quad } : null));
    } catch {
      toast("Could not auto-detect edges; adjust corners manually.", "info");
    } finally {
      setDetectingEdges(false);
    }
  }, [draft, toast]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPages((items) => {
        const oldIdx = items.findIndex((i) => i.id === active.id);
        const newIdx = items.findIndex((i) => i.id === over.id);
        if (oldIdx === -1 || newIdx === -1) return items;
        return arrayMove(items, oldIdx, newIdx);
      });
    }
  }, []);

  const moveUp = useCallback((idx: number) => {
    if (idx <= 0) return;
    setPages((prev) => arrayMove(prev, idx, idx - 1));
  }, []);

  const moveDown = useCallback((idx: number) => {
    setPages((prev) => {
      if (idx < 0 || idx >= prev.length - 1) return prev;
      return arrayMove(prev, idx, idx + 1);
    });
  }, []);

  const rotatePage = useCallback((id: string) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, rotation: (((p.rotation + 90) % 360) as 0 | 90 | 180 | 270) }
          : p
      )
    );
  }, []);

  const removePage = useCallback(
    (id: string) => {
      setPages((prev) => {
        const target = prev.find((p) => p.id === id);
        if (target) revokeUrl(target.url);
        return prev.filter((p) => p.id !== id);
      });
      clearPdfResult();
    },
    [clearPdfResult, revokeUrl]
  );

  const clearAllPages = useCallback(() => {
    setPages((prev) => {
      prev.forEach((p) => revokeUrl(p.url));
      return [];
    });
    clearPdfResult();
    setExportError("");
    setStatus("idle");
    setProgressPercent(0);
    setProgressMessage("");
  }, [clearPdfResult, revokeUrl]);

  const triggerDownload = useCallback((url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const cancelTask = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const exportPdf = useCallback(async () => {
    if (pages.length === 0) {
      setExportError("Capture or upload at least one page before exporting PDF.");
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    clearPdfResult();
    setExportError("");
    setStatus("processing");
    setProgressPercent(0);
    setProgressMessage("Compiling PDF...");

    try {
      const canUseWorker = typeof OffscreenCanvas !== "undefined";
      const workerInputs = [];
      for (let i = 0; i < pages.length; i++) {
        if (controller.signal.aborted) throw new Error("Task cancelled");
        const page = pages[i]!;
        const rawBuffer = await page.blob.arrayBuffer();
        const rot = normalizeRotationDegrees(page.rotation);

        if (!canUseWorker && rot !== 0) {
          const rotated = await rasterizeImageForPdf(rawBuffer, page.blob.type, rot);
          workerInputs.push({
            buffer: rotated.buffer,
            mime: rotated.mime,
            rotation: 0,
          });
        } else {
          workerInputs.push({
            buffer: rawBuffer,
            mime: page.blob.type || "image/jpeg",
            rotation: rot,
          });
        }
      }

      const { workerManager } = await import("@/src/workers/manager");
      const bytes = await workerManager.convertImagesToPdf(
        workerInputs,
        pageSize,
        (p) => {
          if (typeof p.percent === "number") setProgressPercent(p.percent);
          if (p.message) setProgressMessage(p.message);
        },
        controller.signal,
        { orientation, margin }
      );

      if (controller.signal.aborted) throw new Error("Task cancelled");

      const pdfBuffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer;
      const blob = new Blob([pdfBuffer], { type: "application/pdf" });
      const url = createUrl(blob);
      pdfResultUrlRef.current = url;
      const filename = `scanned-document-${new Date().toISOString().slice(0, 10)}.pdf`;

      setPdfResult({
        url,
        blob,
        filename,
        pageCount: pages.length,
        sizeBytes: blob.size,
      });
      setStatus("complete");
      setProgressPercent(100);
      setProgressMessage("Scanned PDF ready");

      triggerDownload(url, filename);
      toast(`Exported ${pages.length}-page PDF (${formatBytes(blob.size)})`, "success");

      useWorkflowStore.getState().syncToolOutput("document-scanner", [
        { blob, name: filename, type: "pdf" },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === "Task cancelled" || controller.signal.aborted) {
        setStatus("cancelled");
        setExportError("PDF export was cancelled.");
        setProgressMessage("Cancelled");
      } else {
        setStatus("error");
        const friendly = formatError(err);
        setExportError(friendly);
        toast(friendly, "error");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    clearPdfResult,
    createUrl,
    margin,
    orientation,
    pageSize,
    pages,
    toast,
    triggerDownload,
  ]);

  const sendPagesToImageToPdf = useCallback(() => {
    if (pages.length === 0) return;
    useWorkflowStore.getState().setActiveItems(
      pages.map((p, idx) => ({
        blob: p.blob,
        name: `scan-page-${idx + 1}.jpg`,
        type: "image",
      }))
    );
    router.push("/pdf-tools/image-to-pdf/");
  }, [pages, router]);

  const isBusy = processingDraft || status === "processing";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PrivacyBadge message="Camera frames & scanned pages never leave your browser" />
        <StatusBadge
          status={status}
          {...(progressMessage ? { label: progressMessage } : {})}
        />
      </div>

      {/* Mode & Source Controls */}
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
            Scan Mode
          </span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Scan Mode">
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={scanMode === "document"}
              onClick={() => setScanMode("document")}
              className={cn(
                "min-h-11 px-3 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                scanMode === "document"
                  ? "bg-blue text-white"
                  : "bg-bg border border-border text-text-2 hover:border-blue hover:text-blue"
              )}
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>Single Document</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={scanMode === "book"}
              onClick={() => setScanMode("book")}
              className={cn(
                "min-h-11 px-3 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                scanMode === "book"
                  ? "bg-blue text-white"
                  : "bg-bg border border-border text-text-2 hover:border-blue hover:text-blue"
              )}
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Book (2-Page Split)</span>
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
            Capture Source
          </span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Capture Source">
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={captureSource === "camera"}
              onClick={() => setCaptureSource("camera")}
              className={cn(
                "min-h-11 px-3 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                captureSource === "camera"
                  ? "bg-blue text-white"
                  : "bg-bg border border-border text-text-2 hover:border-blue hover:text-blue"
              )}
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Live Camera</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={captureSource === "upload"}
              onClick={() => {
                stopCamera();
                setCaptureSource("upload");
              }}
              className={cn(
                "min-h-11 px-3 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                captureSource === "upload"
                  ? "bg-blue text-white"
                  : "bg-bg border border-border text-text-2 hover:border-blue hover:text-blue"
              )}
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Photos</span>
            </button>
          </div>
        </div>
      </div>

      {/* Draft Perspective/Filter Review Editor */}
      {draft ? (
        <div className="bg-surface border border-blue/30 rounded-2xl p-5 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-text flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue" aria-hidden="true" />
                <span>Adjust Corners, Deskew &amp; Scan Filter</span>
              </h2>
              <p className="text-xs text-text-3">
                {scanMode === "book"
                  ? "Book mode splits the cropped spread along the dashed green gutter into 2 pages."
                  : "Document mode warps the 4 corners into a flat, upright page."}
              </p>
            </div>
            <button
              type="button"
              onClick={clearDraft}
              disabled={processingDraft}
              className="min-h-11 px-3 rounded-xl text-xs font-semibold text-error hover:bg-error/10 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Discard Frame</span>
            </button>
          </div>

          <CornerQuadEditor
            imageUrl={draft.url}
            corners={draft.corners}
            onChange={(corners) => setDraft((prev) => (prev ? { ...prev, corners } : null))}
            mode={scanMode}
            bookSplitRatio={draft.bookSplitRatio}
            onAutoDetect={handleAutoDetectDraft}
            detecting={detectingEdges}
            disabled={processingDraft}
          />

          {/* Scan Filter + Deskew + Book Split Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border">
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
                Enhancement Filter
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Enhancement Filter">
                {(
                  [
                    { id: "magic", label: "Magic Color" },
                    { id: "bw", label: "B&W Text" },
                    { id: "grayscale", label: "Grayscale" },
                    { id: "original", label: "Original" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    disabled={processingDraft}
                    onClick={() =>
                      setDraft((prev) => (prev ? { ...prev, filter: f.id } : null))
                    }
                    className={cn(
                      "min-h-11 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
                      draft.filter === f.id
                        ? "bg-blue text-white"
                        : "bg-bg border border-border text-text-2 hover:border-blue"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="deskew-slider" className="text-xs font-bold uppercase tracking-wider text-text-3">
                  Deskew ({draft.autoDeskew ? "Auto" : `${draft.deskewAngleDeg}°`})
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-text-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.autoDeskew}
                    disabled={processingDraft}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, autoDeskew: e.target.checked } : null
                      )
                    }
                    className="w-4 h-4 accent-blue"
                  />
                  <span>Auto-Deskew</span>
                </label>
              </div>
              <input
                id="deskew-slider"
                type="range"
                min={-15}
                max={15}
                step={0.5}
                disabled={processingDraft || draft.autoDeskew}
                value={draft.deskewAngleDeg}
                onChange={(e) =>
                  setDraft((prev) =>
                    prev ? { ...prev, deskewAngleDeg: parseFloat(e.target.value) } : null
                  )
                }
                className="w-full accent-blue disabled:opacity-40"
              />
            </div>

            {scanMode === "book" && (
              <>
                <div className="space-y-2">
                  <label htmlFor="book-split-slider" className="block text-xs font-bold uppercase tracking-wider text-text-3">
                    Book Spine Split ({Math.round(draft.bookSplitRatio * 100)}%)
                  </label>
                  <input
                    id="book-split-slider"
                    type="range"
                    min={0.35}
                    max={0.65}
                    step={0.01}
                    disabled={processingDraft}
                    value={draft.bookSplitRatio}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev ? { ...prev, bookSplitRatio: parseFloat(e.target.value) } : null
                      )
                    }
                    className="w-full accent-blue"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
                    Book Page Order
                  </span>
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Book Reading Order">
                    <button
                      type="button"
                      disabled={processingDraft}
                      onClick={() =>
                        setDraft((prev) => (prev ? { ...prev, readingOrder: "ltr" } : null))
                      }
                      className={cn(
                        "min-h-11 px-3 py-2 rounded-xl text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
                        draft.readingOrder === "ltr"
                          ? "bg-blue text-white"
                          : "bg-bg border border-border text-text-2"
                      )}
                    >
                      Left → Right
                    </button>
                    <button
                      type="button"
                      disabled={processingDraft}
                      onClick={() =>
                        setDraft((prev) => (prev ? { ...prev, readingOrder: "rtl" } : null))
                      }
                      className={cn(
                        "min-h-11 px-3 py-2 rounded-xl text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
                        draft.readingOrder === "rtl"
                          ? "bg-blue text-white"
                          : "bg-bg border border-border text-text-2"
                      )}
                    >
                      Right → Left
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={applyDraftAndAddPages}
              disabled={processingDraft}
              className="flex-1 min-h-12 py-3.5 px-6 bg-blue text-white font-bold rounded-xl hover:opacity-95 inline-flex items-center justify-center gap-2 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
            >
              <Check className="w-5 h-5" aria-hidden="true" />
              <span>
                {processingDraft
                  ? "Processing Scan..."
                  : scanMode === "book"
                  ? "Split & Add 2 Book Pages"
                  : "Apply & Add Page"}
              </span>
            </button>
            {processingDraft && (
              <button
                type="button"
                onClick={cancelTask}
                className="min-h-12 px-5 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : captureSource === "camera" ? (
        <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-4">
          {videoDevices.length > 1 && (
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="scanner-camera-select" className="text-xs font-bold uppercase tracking-wider text-text-3">
                Camera Device
              </label>
              <select
                id="scanner-camera-select"
                value={selectedDeviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  if (stream) void startCamera(id);
                }}
                className="min-h-11 px-3 py-2 bg-bg border border-border rounded-xl text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
              >
                <option value="">Auto (Rear Preferred)</option>
                {videoDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-border flex items-center justify-center">
            {stream ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Alignment guide overlay */}
                <div
                  className="absolute inset-4 sm:inset-8 border-2 border-dashed border-white/50 rounded-xl pointer-events-none flex items-center justify-center"
                  aria-hidden="true"
                >
                  {scanMode === "book" && (
                    <div className="h-full w-0.5 border-l-2 border-dashed border-success/80" />
                  )}
                </div>
              </>
            ) : (
              <div className="p-6 text-center space-y-3 max-w-md">
                <VideoOff className="w-12 h-12 mx-auto text-white/30" aria-hidden="true" />
                <p className="text-sm text-white/80 font-medium">
                  {cameraStarting
                    ? "Requesting camera access..."
                    : "Start your camera to scan documents or book spreads locally."}
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void startCamera()}
                    className="min-h-11 px-5 py-2.5 bg-blue text-white font-semibold rounded-xl hover:opacity-95 inline-flex items-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    <span>{cameraStarting ? "Starting..." : "Start Camera"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="min-h-11 px-4 py-2.5 bg-white/10 text-white font-semibold rounded-xl hover:bg-white/20 inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>Native Camera / Photo</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <input
            ref={nativeCameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleUploadedFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />

          {cameraError && (
            <div
              role="alert"
              aria-live="assertive"
              className="p-4 bg-error/10 border border-error/25 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-error text-sm"
            >
              <span>{cameraError}</span>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="min-h-11 px-3 py-1.5 bg-error text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCaptureSource("upload")}
                  className="min-h-11 px-3 py-1.5 bg-bg border border-error/30 text-error rounded-lg text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                >
                  Use Upload Instead
                </button>
              </div>
            </div>
          )}

          {stream && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={stopCamera}
                className="min-h-11 px-4 py-2.5 bg-bg border border-border text-text-2 rounded-xl text-sm font-semibold hover:border-error hover:text-error inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <VideoOff className="w-4 h-4" aria-hidden="true" />
                <span>Stop Camera</span>
              </button>

              <button
                type="button"
                onClick={() => void captureFromVideo()}
                className="min-h-12 px-6 py-3 bg-blue text-white font-bold rounded-xl hover:opacity-95 inline-flex items-center gap-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <Camera className="w-5 h-5" aria-hidden="true" />
                <span>
                  {scanMode === "book" ? "Capture Book Spread" : "Capture Page"}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-surface border border-border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-text-3">
              Default Batch Filter (when selecting multiple photos)
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Default Scan Filter">
              {(
                [
                  { id: "magic", label: "Magic Color" },
                  { id: "bw", label: "B&W Text" },
                  { id: "grayscale", label: "Grayscale" },
                  { id: "original", label: "Original" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={defaultFilter === f.id}
                  onClick={() => setDefaultFilter(f.id)}
                  className={cn(
                    "min-h-11 px-3 py-1.5 rounded-xl text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus",
                    defaultFilter === f.id
                      ? "bg-blue text-white"
                      : "bg-bg border border-border text-text-2"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <DropZone
            onFilesSelected={(fl) => void handleUploadedFiles(fl)}
            accept="image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif"
            multiple
            title="Drop document or book photos here"
            description="Single photo opens the 4-corner perspective & filter editor; multiple photos batch-enhance automatically."
            icon={<Sparkles className="w-8 h-8" aria-hidden="true" />}
          />
        </div>
      )}

      {isBusy && (
        <div className="bg-surface border border-border p-4 rounded-2xl space-y-2" aria-live="polite">
          <div className="flex items-center justify-between text-xs font-semibold text-text-2">
            <span>{progressMessage || "Processing..."}</span>
            <span className="tabular-nums">{progressPercent}%</span>
          </div>
          <ProgressBar progress={progressPercent} />
        </div>
      )}

      {exportError && (
        <div
          role="alert"
          aria-live="assertive"
          className="p-4 bg-error/10 border border-error/25 rounded-xl text-error text-sm font-medium"
        >
          {exportError}
        </div>
      )}

      {/* Scanned Pages Review Queue */}
      {pages.length > 0 && (
        <div className="bg-surface border border-border p-5 rounded-2xl shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-text-2 text-sm uppercase tracking-wider">
              Scanned Pages ({pages.length}) — drag or use arrows to reorder
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={sendPagesToImageToPdf}
                disabled={isBusy}
                className="min-h-11 px-3 rounded-xl text-xs bg-blue/10 text-blue hover:bg-blue/20 font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                <span>Open in Image to PDF</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={clearAllPages}
                disabled={isBusy}
                className="min-h-11 px-3 rounded-xl text-xs text-error hover:bg-error/10 font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
              >
                Clear all
              </button>
            </div>
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={pages.map((p) => p.id)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {pages.map((page, idx) => (
                  <SortableScannedPageCard
                    key={page.id}
                    page={page}
                    index={idx}
                    total={pages.length}
                    disabled={isBusy}
                    onMoveUp={moveUp}
                    onMoveDown={moveDown}
                    onRotate={rotatePage}
                    onRemove={removePage}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {/* PDF Export Settings */}
          <div className="pt-4 border-t border-border grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
                PDF Page Size
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="PDF Page Size">
                {(
                  [
                    { id: "a4", label: "A4" },
                    { id: "letter", label: "Letter" },
                    { id: "fit", label: "Fit Page" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setPageSize(opt.id)}
                    className={cn(
                      "min-h-11 px-3.5 py-2 rounded-xl text-xs font-semibold",
                      pageSize === opt.id
                        ? "bg-blue text-white"
                        : "bg-bg border border-border text-text-2"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
                Orientation
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Orientation">
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "portrait", label: "Portrait" },
                    { id: "landscape", label: "Landscape" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isBusy || pageSize === "fit"}
                    onClick={() => setOrientation(opt.id)}
                    className={cn(
                      "min-h-11 px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-40",
                      orientation === opt.id && pageSize !== "fit"
                        ? "bg-blue text-white"
                        : "bg-bg border border-border text-text-2"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-text-3">
                Margin
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Margin">
                {(
                  [
                    { id: "none", label: "None" },
                    { id: "small", label: "Small" },
                    { id: "medium", label: "Medium" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setMargin(opt.id)}
                    className={cn(
                      "min-h-11 px-3.5 py-2 rounded-xl text-xs font-semibold",
                      margin === opt.id
                        ? "bg-blue text-white"
                        : "bg-bg border border-border text-text-2"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => void exportPdf()}
              disabled={isBusy}
              className="flex-1 min-h-12 py-4 px-6 bg-blue text-white font-bold rounded-xl hover:opacity-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
            >
              {status === "processing"
                ? "Exporting PDF..."
                : `Export ${pages.length} Scanned Page${pages.length !== 1 ? "s" : ""} to PDF`}
            </button>
            {status === "processing" && (
              <button
                type="button"
                onClick={cancelTask}
                className="min-h-12 px-6 bg-error/10 text-error font-bold rounded-xl hover:bg-error/20"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {pdfResult && (
        <div
          aria-live="polite"
          className="bg-success/5 border border-success/25 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <Check className="w-6 h-6 text-success shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold text-text text-sm tabular-nums">
                Scanned PDF ready ({pdfResult.pageCount} page{pdfResult.pageCount !== 1 ? "s" : ""} · {formatBytes(pdfResult.sizeBytes)})
              </p>
              <p className="text-xs text-text-3">
                All camera capture and PDF packaging stayed strictly inside your browser.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => triggerDownload(pdfResult.url, pdfResult.filename)}
            className="min-h-11 px-5 py-2.5 bg-success text-white font-semibold rounded-xl hover:opacity-95 inline-flex items-center justify-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
        </div>
      )}

      <WorkflowSuggestions />
    </div>
  );
}
