import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { workerOrchestrator } from "../engine/workers/WorkerOrchestrator";
import * as Comlink from "comlink";

vi.mock("comlink", async () => {
  const actual = await vi.importActual("comlink") as any;
  return {
    ...actual,
    wrap: vi.fn(),
    proxy: vi.fn(fn => fn),
    releaseProxy: Symbol("releaseProxy"),
  };
});

describe("WorkerOrchestrator Governance", () => {
  let mockWorker: any;
  let mockApi: any;

  beforeEach(() => {
    // Save original globals
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla",
      hardwareConcurrency: 4,
    });

    mockWorker = {
      terminate: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      postMessage: vi.fn(),
    };
    (globalThis as any).__mockWorker = mockWorker;

    // Stub global Worker
    vi.stubGlobal("Worker", vi.fn(function() { return mockWorker; }));

    mockApi = {
      compressImage: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
    };
    (globalThis as any).__mockComlinkApi = mockApi;
    (Comlink as any).wrap = vi.fn().mockReturnValue(mockApi);
    
    // Reset orchestrator state
    workerOrchestrator.terminateAll();
    // Re-initialize orchestrator internal variables
    (workerOrchestrator as any).initialized = false;
    (workerOrchestrator as any).pool = [];
    (workerOrchestrator as any).queue = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("should validate payload size before dispatching", async () => {
    const hugePayload = new ArrayBuffer(60 * 1024 * 1024); // 60MB
    await expect(
      workerOrchestrator.dispatch("compressImage", [hugePayload], undefined, undefined, undefined, true, 2, 50)
    ).rejects.toThrow("Payload size (60.00MB) exceeds limit of 50MB.");
  });

  it("should compute UTF-8 string byte length accurately including surrogate pairs", async () => {
    // 300,000 emoji ('😀' = 2 UTF-16 code units, 4 UTF-8 bytes) = 1.2 MB > 1 MB limit
    const emojiPayload = "😀".repeat(300_000);
    await expect(
      workerOrchestrator.dispatch("processJson", [emojiPayload], undefined, undefined, undefined, true, 2, 1)
    ).rejects.toThrow("Payload size (1.14MB) exceeds limit of 1MB.");
  });

  it("should abort and return TIMEOUT error if task exceeds timeout", async () => {
    // Mock the api call to never resolve
    const api = mockApi || (globalThis as any).__mockComlinkApi || { compressImage: vi.fn() };
    const w = mockWorker || (globalThis as any).__mockWorker;
    api.compressImage.mockImplementation(() => new Promise(() => {}));

    const promise = workerOrchestrator.dispatch("compressImage", [new ArrayBuffer(10)], undefined, undefined, undefined, true, 2, 50, 10);
    await expect(promise).rejects.toThrow("TIMEOUT");
    if (w) expect(w.terminate).toHaveBeenCalled();
  });

  it("should retry task if worker crashes and task is idempotent", async () => {
    let callCount = 0;
    let rejectFirstCall: any;
    const api = mockApi || (globalThis as any).__mockComlinkApi || { compressImage: vi.fn() };
    const w = mockWorker || (globalThis as any).__mockWorker;
    api.compressImage.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        // Simulate a crash during the call by triggering onerror
        setTimeout(() => {
          if (w && w.onerror) {
            w.onerror({ type: "error", message: "Simulated worker crash" } as any);
          }
          if (rejectFirstCall) {
            rejectFirstCall(new Error("Worker terminated"));
          }
        }, 10);
        return new Promise((resolve, reject) => {
          rejectFirstCall = reject;
        });
      }
      return Promise.resolve(new Uint8Array([4, 5, 6]));
    });

    const result = await workerOrchestrator.dispatch("compressImage", [new ArrayBuffer(10)], undefined, undefined, undefined, true, 2);
    expect(result).toEqual(new Uint8Array([4, 5, 6]));
    expect(callCount).toBe(2); // Retried
  });

  it("sends cooperative cancel control messages on AI pool abort without terminating warm worker when it settles", async () => {
    let rejectActive: ((err: Error) => void) | undefined;
    const posted: Array<{ __kvControl?: string; taskId?: string }> = [];
    const w = mockWorker;
    w.postMessage = vi.fn((msg: { __kvControl?: string; taskId?: string }) => {
      posted.push(msg);
      if (msg.__kvControl === "cancel") {
        // Simulate worker aborting fetch cooperatively and settling promptly
        setTimeout(() => {
          rejectActive?.(new DOMException("Aborted", "AbortError"));
        }, 10);
      }
    });
    mockApi.aiRunRmbgPipeline = vi.fn(() => new Promise((_res, rej) => {
      rejectActive = rej;
    }));

    const controller = new AbortController();
    const promise = workerOrchestrator.dispatch(
      "aiRunRmbgPipeline",
      ["u2netp-mobile", {}, {}, "wasm"],
      undefined,
      undefined,
      controller.signal,
      false,
      0
    );

    await new Promise((r) => setTimeout(r, 15));
    controller.abort();

    await expect(promise).rejects.toThrow("Task cancelled");
    // Give cooperative settle time to complete
    await new Promise((r) => setTimeout(r, 40));

    expect(posted.some((m) => m.__kvControl === "begin" && typeof m.taskId === "string")).toBe(true);
    const beginMsg = posted.find((m) => m.__kvControl === "begin");
    const cancelMsg = posted.find((m) => m.__kvControl === "cancel");
    expect(cancelMsg?.taskId).toBe(beginMsg?.taskId);
    expect(w.terminate).not.toHaveBeenCalled();
  });

  it("falls back to hard terminate if an AI worker ignores cooperative cancel past grace period", async () => {
    const w = mockWorker;
    w.postMessage = vi.fn();
    mockApi.aiRunRmbgPipeline = vi.fn(() => new Promise(() => {}));

    const controller = new AbortController();
    const promise = workerOrchestrator.dispatch(
      "aiRunRmbgPipeline",
      ["u2netp-mobile", {}, {}, "wasm"],
      undefined,
      undefined,
      controller.signal,
      false,
      0
    );

    await new Promise((r) => setTimeout(r, 15));
    controller.abort();
    await expect(promise).rejects.toThrow("Task cancelled");
    expect(w.terminate).not.toHaveBeenCalled();

    // Past AI_CANCEL_GRACE_MS (1500ms), hard terminate fallback kicks in
    await new Promise((r) => setTimeout(r, 1600));
    expect(w.terminate).toHaveBeenCalledTimes(1);
  });
});
