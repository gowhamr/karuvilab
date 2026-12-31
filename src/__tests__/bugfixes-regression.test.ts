import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { PDFDocument } from "pdf-lib";

const { exposedApis } = vi.hoisted(() => ({
  exposedApis: [] as Array<Record<string, (...args: unknown[]) => Promise<unknown>>>,
}));

vi.mock("comlink", async () => {
  const actual = await vi.importActual<typeof import("comlink")>("comlink");
  return {
    ...actual,
    expose: vi.fn((api: Record<string, (...args: unknown[]) => Promise<unknown>>) => {
      exposedApis.push(api);
    }),
    transfer: vi.fn((val: unknown) => val),
    wrap: vi.fn(),
    proxy: vi.fn((fn: unknown) => fn),
    releaseProxy: Symbol("releaseProxy"),
  };
});

import "../workers/karuvi.worker";
import "../workers/compute.worker";
import * as Comlink from "comlink";
import { workerOrchestrator } from "../engine/workers/WorkerOrchestrator";

const karuviApi = exposedApis[0]!;
const computeApi = exposedApis[1]!;

describe("Bugfix regression tests", () => {
  describe("Worker evaluateMath factorial support", () => {
    it("evaluates factorial(5) in karuvi.worker and compute.worker", async () => {
      expect(await karuviApi.evaluateMath!("factorial(5)")).toBe(120);
      expect(await computeApi.evaluateMath!("factorial(5) + 2")).toBe(122);
    });

    it("rejects non-math characters with strict validation", async () => {
      await expect(karuviApi.evaluateMath!("process.exit(1)")).rejects.toThrow(
        "Invalid characters in expression"
      );
      await expect(computeApi.evaluateMath!("globalThis")).rejects.toThrow(
        "Invalid characters in expression"
      );
    });
  });

  describe("karuvi.worker rotatePdf and parseLogs fixes", () => {
    it("preserves explicit 0 degree page rotation in rotatePdf", async () => {
      const doc = await PDFDocument.create();
      doc.addPage([200, 200]);
      doc.addPage([200, 200]);
      const inputBytes = await doc.save();

      const outBytes = (await karuviApi.rotatePdf!(
        inputBytes,
        false,
        90,
        [0, 180],
        undefined
      )) as Uint8Array;

      const outDoc = await PDFDocument.load(outBytes);
      const pages = outDoc.getPages();
      expect(pages[0]!.getRotation().angle).toBe(0);
      expect(pages[1]!.getRotation().angle).toBe(180);
    });

    it("assigns sequential IDs across 5000-line chunks in parseLogs", async () => {
      const totalLines = 5002;
      const lines = Array.from({ length: totalLines }, (_, idx) => `INFO line ${idx + 1}`);
      const parsed = (await karuviApi.parseLogs!(lines.join("\n"))) as Array<{ id: number }>;

      expect(parsed).toHaveLength(totalLines);
      expect(parsed[4999]?.id).toBe(5000);
      expect(parsed[5000]?.id).toBe(5001);
      expect(parsed[5001]?.id).toBe(5002);
    });

    it("computes accurate diffs with prefix/suffix trimming and flat Int32Array DP", async () => {
      const prefix = Array.from({ length: 2500 }, (_, i) => `same-head-${i}`);
      const suffix = Array.from({ length: 2500 }, (_, i) => `same-tail-${i}`);
      const textA = [...prefix, "old-line", ...suffix].join("\n");
      const textB = [...prefix, "new-line", ...suffix].join("\n");

      // 5001 x 5001 > 10M previously bypassed LCS and marked every line removed/added
      const diffKaruvi = (await karuviApi.computeDiff!(textA, textB, false)) as Array<{
        type: string;
        text: string;
        lineA?: number;
        lineB?: number;
      }>;
      const diffCompute = (await computeApi.computeDiff!(textA, textB, false)) as typeof diffKaruvi;

      expect(diffKaruvi).toHaveLength(5002);
      expect(diffKaruvi[2500]).toEqual({ type: "removed", text: "old-line", lineA: 2501 });
      expect(diffKaruvi[2501]).toEqual({ type: "added", text: "new-line", lineB: 2501 });
      expect(diffKaruvi[5001]).toEqual({
        type: "equal",
        text: "same-tail-2499",
        lineA: 5001,
        lineB: 5001,
      });
      expect(diffCompute).toEqual(diffKaruvi);

      // Ignore whitespace parity
      const wsDiff = (await karuviApi.computeDiff!("  alpha  \nbeta", "alpha\nbeta", true)) as typeof diffKaruvi;
      expect(wsDiff.every((line) => line.type === "equal")).toBe(true);
    });
  });

  describe("WorkerOrchestrator abort draining and transferable retry safety", () => {
    let workers: Array<{
      terminate: ReturnType<typeof vi.fn>;
      addEventListener: ReturnType<typeof vi.fn>;
      removeEventListener: ReturnType<typeof vi.fn>;
      postMessage: ReturnType<typeof vi.fn>;
      onerror?: (e: unknown) => void;
    }>;
    let mockApi: { compressImage: ReturnType<typeof vi.fn> };

    beforeEach(() => {
      workers = [];
      vi.stubGlobal("window", { addEventListener: vi.fn() });
      vi.stubGlobal("navigator", {
        userAgent: "Mozilla/5.0",
        hardwareConcurrency: 1,
        deviceMemory: 2,
      });

      vi.stubGlobal(
        "Worker",
        vi.fn(function () {
          const w = {
            terminate: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            postMessage: vi.fn(),
          };
          workers.push(w);
          return w;
        })
      );

      mockApi = {
        compressImage: vi.fn(),
      };
      (globalThis as { __mockComlinkApi?: unknown }).__mockComlinkApi = mockApi;
      vi.mocked(Comlink.wrap).mockReturnValue(mockApi as unknown as Comlink.Remote<unknown>);

      workerOrchestrator.terminateAll();
      const internal = workerOrchestrator as unknown as {
        initialized: boolean;
        maxWorkers: number;
      };
      internal.initialized = false;
      internal.maxWorkers = 1;
    });

    afterEach(() => {
      workerOrchestrator.terminateAll();
      delete (globalThis as { __mockComlinkApi?: unknown }).__mockComlinkApi;
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("drains queued tasks when the active task is aborted", async () => {
      let callCount = 0;
      mockApi.compressImage.mockImplementation(() => {
        callCount += 1;
        if (callCount === 1) {
          return new Promise(() => {});
        }
        return Promise.resolve(new Uint8Array([9, 8, 7]));
      });

      const controller = new AbortController();
      const firstPromise = workerOrchestrator.dispatch(
        "compressImage",
        [new ArrayBuffer(8)],
        undefined,
        undefined,
        controller.signal
      );
      const secondPromise = workerOrchestrator.dispatch(
        "compressImage",
        [new ArrayBuffer(8)]
      );

      // Allow the first task to claim the single worker slot
      await new Promise((r) => setTimeout(r, 15));
      controller.abort();

      await expect(firstPromise).rejects.toThrow("Task cancelled");
      await expect(secondPromise).resolves.toEqual(new Uint8Array([9, 8, 7]));
      expect(callCount).toBe(2);
    });

    it("does not retry a crashed task after its ArrayBuffer transferables were transferred", async () => {
      let callCount = 0;
      let rejectCall: ((err: Error) => void) | undefined;

      mockApi.compressImage.mockImplementation(() => {
        callCount += 1;
        setTimeout(() => {
          const activeWorker = workers[workers.length - 1];
          activeWorker?.onerror?.({ type: "error", message: "Crash" });
          rejectCall?.(new Error("Worker terminated"));
        }, 10);
        return new Promise((_resolve, reject) => {
          rejectCall = reject;
        });
      });

      const buf = new ArrayBuffer(16);
      await expect(
        workerOrchestrator.dispatch(
          "compressImage",
          [buf],
          [buf],
          undefined,
          undefined,
          true,
          2
        )
      ).rejects.toThrow("Task failed due to a worker crash.");

      expect(callCount).toBe(1);
    });
  });
});
