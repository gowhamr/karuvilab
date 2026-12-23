/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { blobManager } from "@/src/lib/blob-manager";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const detectScanCornersMock = vi.fn();
const processScannedDocumentMock = vi.fn();
const convertImagesToPdfMock = vi.fn();
const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("@/src/workers/manager", () => ({
  workerManager: {
    detectScanCorners: (...args: any[]) => detectScanCornersMock(...args),
    processScannedDocument: (...args: any[]) => processScannedDocumentMock(...args),
    convertImagesToPdf: (...args: any[]) => convertImagesToPdfMock(...args),
  },
}));

vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/ui/WorkflowSuggestions", () => ({
  WorkflowSuggestions: () => React.createElement("div", { "data-testid": "workflow-suggestions" }),
}));

vi.mock("@/src/store/useWorkflowStore", () => {
  const state = {
    activeItems: [],
    syncToolOutput: vi.fn(),
    setActiveItems: vi.fn(),
    clearWorkflow: vi.fn(),
  };
  const fn: any = () => state;
  fn.getState = () => state;
  return { useWorkflowStore: fn };
});

import DocumentScannerClient from "@/src/features/document-scanner/DocumentScannerClient";

describe("DocumentScannerClient", () => {
  let container: HTMLDivElement;
  let root: Root;
  let objectUrlSeq = 0;
  let originalCreateObjectURL: typeof URL.createObjectURL;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL;

  beforeEach(() => {
    blobManager.revokeAll();
    detectScanCornersMock.mockReset();
    processScannedDocumentMock.mockReset();
    convertImagesToPdfMock.mockReset();
    pushMock.mockReset();

    objectUrlSeq = 0;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => `blob:scan-mock-${++objectUrlSeq}`);
    URL.revokeObjectURL = vi.fn();

    vi.stubGlobal("OffscreenCanvas", class {});

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.unstubAllGlobals();
    blobManager.revokeAll();
  });

  function findButton(labelPart: string): HTMLButtonElement {
    const buttons = Array.from(container.querySelectorAll("button"));
    const match = buttons.find(
      (b) =>
        b.getAttribute("aria-label")?.includes(labelPart) ||
        b.textContent?.includes(labelPart)
    );
    if (!match) {
      throw new Error(`Button matching "${labelPart}" not found`);
    }
    return match;
  }

  it("handles camera permission denial gracefully and offers upload fallback", async () => {
    const deniedErr = new Error("Permission denied");
    deniedErr.name = "NotAllowedError";
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(deniedErr),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
    });

    await act(async () => {
      root.render(React.createElement(DocumentScannerClient));
    });

    await act(async () => {
      findButton("Start Camera").click();
    });

    await vi.waitFor(() => {
      const alert = container.querySelector('[role="alert"]');
      expect(alert?.textContent).toContain("Camera permission was denied");
    });

    // Switching to upload fallback clears camera view cleanly
    await act(async () => {
      findButton("Use Upload Instead").click();
    });
    expect(container.textContent).toContain("Drop document or book photos here");
  });

  it("stops all MediaStream camera tracks on unmount", async () => {
    const stopSpy = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopSpy }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: "videoinput", deviceId: "cam-1", label: "Rear Camera" },
        ]),
      },
    });

    await act(async () => {
      root.render(React.createElement(DocumentScannerClient));
    });

    await act(async () => {
      findButton("Start Camera").click();
    });

    await vi.waitFor(() => {
      expect(container.querySelector("video")).toBeTruthy();
    });

    await act(async () => {
      root.unmount();
    });

    expect(stopSpy).toHaveBeenCalledTimes(1);
  });

  it("processes a Book 2-page spread, reorders pages, exports PDF, and cleans up Blob URLs", async () => {
    await act(async () => {
      root.render(React.createElement(DocumentScannerClient));
    });

    // Select Book (2-Page Split) + Upload Photos
    await act(async () => {
      findButton("Book (2-Page Split)").click();
      findButton("Upload Photos").click();
    });

    detectScanCornersMock.mockResolvedValue([
      { x: 0.05, y: 0.05 },
      { x: 0.95, y: 0.05 },
      { x: 0.95, y: 0.95 },
      { x: 0.05, y: 0.95 },
    ]);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const spreadFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "spread.jpg", {
      type: "image/jpeg",
    });
    Object.defineProperty(fileInput, "files", { configurable: true, value: [spreadFile] });

    await act(async () => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("Adjust Corners, Deskew & Scan Filter");
    });

    // Switch filter to B&W Text and apply book split
    await act(async () => {
      findButton("B&W Text").click();
    });

    let capturedProcessOptions: any = null;
    processScannedDocumentMock.mockImplementation(async (_buf, _mime, options) => {
      capturedProcessOptions = options;
      return {
        pages: [
          { buffer: new Uint8Array([0xff, 0xd8]).buffer, mime: "image/jpeg", width: 500, height: 700 },
          { buffer: new Uint8Array([0xff, 0xd8]).buffer, mime: "image/jpeg", width: 500, height: 700 },
        ],
        appliedDeskewDeg: 1.5,
      };
    });

    await act(async () => {
      findButton("Split & Add 2 Book Pages").click();
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("Scanned Pages (2)");
    });

    expect(capturedProcessOptions?.mode).toBe("book");
    expect(capturedProcessOptions?.filter).toBe("bw");
    // 2 page Blob URLs in queue (draft Blob URL was revoked!)
    expect(blobManager.getStats().count).toBe(2);

    // Reorder 2nd half before 1st half
    await act(async () => {
      findButton("Move Page 2 (2nd half) earlier").click();
    });

    let capturedExportArgs: any[] | null = null;
    convertImagesToPdfMock.mockImplementation(
      async (inputs, pageSize, onProgress, signal, options) => {
        capturedExportArgs = [inputs, pageSize, signal, options];
        onProgress?.({ percent: 100, message: "Done" });
        return new TextEncoder().encode("%PDF-1.7\n");
      }
    );

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    await act(async () => {
      findButton("Export 2 Scanned Pages to PDF").click();
    });

    await vi.waitFor(() => {
      expect(convertImagesToPdfMock).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(container.textContent).toContain("Scanned PDF ready (2 pages");
    });

    expect(capturedExportArgs?.[1]).toBe("a4");
    expect(capturedExportArgs?.[2]).toBeInstanceOf(AbortSignal);
    // 2 scanned page URLs + 1 exported PDF URL
    expect(blobManager.getStats().count).toBe(3);

    anchorClickSpy.mockRestore();

    await act(async () => {
      findButton("Clear all").click();
    });
    expect(blobManager.getStats().count).toBe(0);
  });
});
