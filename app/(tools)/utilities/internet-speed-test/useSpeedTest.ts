"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export type TestStatus = 'idle' | 'ping' | 'download' | 'upload' | 'completed' | 'error';

export interface TestResult {
  id: string;
  timestamp: number;
  download: number;
  upload: number;
  ping: number;
  jitter: number;
}

const DOWNLOAD_ENDPOINT = "https://speed.cloudflare.com/__down?bytes=25000000";
const LATENCY_ENDPOINT = "https://speed.cloudflare.com/__down?bytes=0";
const UPLOAD_ENDPOINT = "https://speed.cloudflare.com/__up";

async function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function useSpeedTest() {
  const [status, setStatus] = useState<TestStatus>('idle');
  const [ping, setPing] = useState(0);
  const [jitter, setJitter] = useState(0);
  const [download, setDownload] = useState(0);
  const [upload, setUpload] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const abortController = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortController.current?.abort();
    };
  }, []);

  const startTest = useCallback(async () => {
    abortController.current?.abort();
    const controller = new AbortController();
    abortController.current = controller;

    setError(null);
    setProgress(0);
    setPing(0);
    setJitter(0);
    setDownload(0);
    setUpload(0);

    const runPingTest = async () => {
      setStatus('ping');
      const samples: number[] = [];
      for (let i = 0; i < 10; i++) {
        if (controller.signal.aborted) return;
        const start = performance.now();
        try {
          await fetch(LATENCY_ENDPOINT, {
            mode: 'no-cors',
            cache: 'no-store',
            signal: controller.signal,
          });
          samples.push(performance.now() - start);
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
        }
        const latestPing = samples.length ? samples[samples.length - 1] : undefined;
        if (latestPing !== undefined) setPing(latestPing);
        setProgress((i + 1) * 10);
        await waitWithAbort(100, controller.signal);
      }

      if (samples.length === 0) {
        throw new Error("Latency probe failed. Check your internet connection or ad-blocker settings.");
      }

      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      setPing(avg);

      if (samples.length > 1) {
        let totalJitter = 0;
        for (let i = 1; i < samples.length; i++) {
          const s1 = samples[i];
          const s0 = samples[i - 1];
          if (s1 !== undefined && s0 !== undefined) {
            totalJitter += Math.abs(s1 - s0);
          }
        }
        setJitter(totalJitter / (samples.length - 1));
      }
    };

    const runDownloadTest = async () => {
      setStatus('download');
      const startTime = performance.now();
      let loadedBytes = 0;
      const durationLimit = 5000;

      try {
        const response = await fetch(DOWNLOAD_ENDPOINT, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const reader = response.body?.getReader();
        if (!reader) throw new Error("Response stream unavailable");

        while (true) {
          if (controller.signal.aborted) break;
          const { done, value } = await reader.read();
          if (done) break;

          loadedBytes += value.length;
          const elapsed = Math.max(0.001, (performance.now() - startTime) / 1000);
          const speedMbps = (loadedBytes * 8) / (elapsed * 1000000);
          setDownload(speedMbps);
          setProgress(Math.min((elapsed / 5) * 100, 100));

          if (elapsed * 1000 >= durationLimit) {
            await reader.cancel();
            break;
          }
        }
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          throw new Error(err instanceof Error && err.message ? err.message : "Download test failed. Network issue or CORS restriction.");
        }
      }
    };

    const runUploadTest = async () => {
      setStatus('upload');
      const size = 2 * 1024 * 1024; // 2 MiB upload payload
      const payload = new Uint8Array(size);
      const startTime = performance.now();

      try {
        await fetch(UPLOAD_ENDPOINT, {
          method: 'POST',
          body: new Blob([payload], { type: 'application/octet-stream' }),
          headers: {
            'Content-Type': 'application/octet-stream',
          },
          cache: 'no-store',
          mode: 'cors',
          signal: controller.signal,
        });
        const elapsed = Math.max(0.001, (performance.now() - startTime) / 1000);
        const speedMbps = (size * 8) / (elapsed * 1000000);
        setUpload(speedMbps);
        setProgress(100);
      } catch (err: unknown) {
        if (!controller.signal.aborted) {
          throw new Error(err instanceof Error && err.message ? err.message : "Upload test failed. Network issue or CORS restriction.");
        }
      }
    };

    try {
      await runPingTest();
      await runDownloadTest();
      await runUploadTest();
      if (!controller.signal.aborted) {
        setStatus('completed');
      }
    } catch (err: unknown) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Test failed');
        setStatus('error');
      }
    }
  }, []);

  const cancelTest = useCallback(() => {
    abortController.current?.abort();
    setStatus('idle');
  }, []);

  return {
    status,
    ping,
    jitter,
    download,
    upload,
    progress,
    error,
    startTest,
    cancelTest,
  };
}
