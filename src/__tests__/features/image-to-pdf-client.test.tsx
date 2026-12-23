/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { blobManager } from "@/src/lib/blob-manager";

// Enable React 19 act environment
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const convertImagesToPdfMock = vi.fn();

vi.mock("@/src/workers/manager", () => ({
  workerManager: {
    convertImagesToPdf: (...args: any[]) => convertImagesToPdfMock(...args),
  },
}));

vi.mock("@/components/ui/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/ui/WorkflowSuggestions", () => ({
  WorkflowSuggestions: () => React.createElement("div", { "data-testid": "workflow-suggestions" }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: any) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("@/src/store/useWorkflowStore", () => {
  const state = {
    activeItems: [],
    syncToolOutput: vi.fn(),
    clearWorkflow: vi.fn(),
  };
  const fn: any = () => state;
  fn.getState = () => state;
  return { useWorkflowStore: fn };
});

vi.mock("@/src/lib/hooks/useWorkflowInput", () => ({
  useWorkflowInput: vi.fn(),
}));

import ImageToPdfClient from "@/src/features/image-to-pdf/components/ImageToPdfClient";

describe("ImageToPdfClient", () => {
  let container: HTMLDivElement;
  let root: Root;
  let objectUrlSeq = 0;
  let originalCreateObjectURL: typeof URL.createObjectURL;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL;

  beforeEach(() => {
    blobManager.revokeAll();
    convertImagesToPdfMock.mockReset();

    objectUrlSeq = 0;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => `blob:mock-${++objectUrlSeq}`);
    URL.revokeObjectURL = vi.fn();

    // Stub OffscreenCanvas so worker-side normalization path is exercised cleanly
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

  function selectFiles(files: File[]) {
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeTruthy();
    Object.defineProperty(input, "files", {
      configurable: true,
      value: files,
    });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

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

  it("renders lightweight scanner link and converts JPG + WebP images with reordering, rotation, and cleanup", async () => {
    await act(async () => {
      root.render(React.createElement(ImageToPdfClient));
    });

    const scannerLink = container.querySelector('a[href="/pdf-tools/document-scanner/"]');
    expect(scannerLink).toBeTruthy();

    const file1 = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "photo.jpg", {
      type: "image/jpeg",
    });
    const file2 = new File(
      [new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])],
      "diagram.webp",
      { type: "image/webp" }
    );

    await act(async () => {
      selectFiles([file1, file2]);
    });

    expect(container.textContent).toContain("Pages (2)");
    expect(blobManager.getStats().count).toBe(2);

    // Move second item up so diagram.webp becomes first
    await act(async () => {
      findButton("Move diagram.webp earlier").click();
    });

    // Rotate diagram.webp by 90 degrees
    await act(async () => {
      findButton("Rotate diagram.webp 90 degrees clockwise").click();
    });

    // Select A4 first so Orientation buttons become enabled, then select Landscape
    await act(async () => {
      findButton("A4").click();
    });
    await act(async () => {
      findButton("Landscape").click();
    });

    // Mock worker PDF output + progress callback (capture args to assert outside try/catch)
    let capturedArgs: any[] | null = null;
    convertImagesToPdfMock.mockImplementation(
      async (inputs, pageSize, onProgress, abortSignal, options) => {
        capturedArgs = [inputs, pageSize, abortSignal, options];
        onProgress?.({ percent: 50, message: "Processing image 1 of 2..." });
        onProgress?.({ percent: 100, message: "Done" });
        return new TextEncoder().encode("%PDF-1.7\n");
      }
    );

    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    await act(async () => {
      findButton("Convert 2 images to PDF").click();
    });

    await vi.waitFor(() => {
      expect(convertImagesToPdfMock).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(container.textContent).toContain("PDF created (2 pages");
    });

    expect(capturedArgs).toBeTruthy();
    const [inputs, pageSize, abortSignal, options] = capturedArgs!;
    expect(pageSize).toBe("a4");
    expect(options).toEqual({ orientation: "landscape", margin: "none" });
    expect(abortSignal).toBeInstanceOf(AbortSignal);
    expect(inputs).toHaveLength(2);
    expect(inputs[0].mime).toBe("image/webp");
    expect(inputs[0].rotation).toBe(90);
    expect(inputs[1].mime).toBe("image/jpeg");
    expect(inputs[1].rotation).toBe(0);

    // 2 image preview URLs + 1 generated PDF URL
    expect(blobManager.getStats().count).toBe(3);

    anchorClickSpy.mockRestore();

    // Clear all revokes all Blob URLs
    await act(async () => {
      findButton("Clear all").click();
    });
    expect(blobManager.getStats().count).toBe(0);
  });

  it("propagates AbortSignal and cancels in-flight conversion cleanly", async () => {
    await act(async () => {
      root.render(React.createElement(ImageToPdfClient));
    });

    const file1 = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "page.png", {
      type: "image/png",
    });

    await act(async () => {
      selectFiles([file1]);
    });

    let capturedSignal: AbortSignal | undefined;
    convertImagesToPdfMock.mockImplementation(
      (_inputs, _pageSize, _onProgress, signal: AbortSignal) => {
        capturedSignal = signal;
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => {
            reject(new Error("Task cancelled"));
          });
        });
      }
    );

    await act(async () => {
      findButton("Convert 1 image to PDF").click();
    });

    expect(capturedSignal?.aborted).toBe(false);
    expect(container.textContent).toContain("Cancel");

    await act(async () => {
      findButton("Cancel").click();
    });

    expect(capturedSignal?.aborted).toBe(true);
    expect(container.textContent).toContain("PDF conversion was cancelled.");
  });

  it("revokes all managed Blob URLs on unmount", async () => {
    await act(async () => {
      root.render(React.createElement(ImageToPdfClient));
    });

    const file1 = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "page.png", {
      type: "image/png",
    });

    await act(async () => {
      selectFiles([file1]);
    });

    expect(blobManager.getStats().count).toBe(1);

    await act(async () => {
      root.unmount();
    });

    expect(blobManager.getStats().count).toBe(0);
  });
});
