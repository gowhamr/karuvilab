import { describe, it, expect } from "vitest";
import {
  QR_SAFE_CHUNK_BYTES,
  shouldChunkPayload,
  chunkPayloadForQr,
  parseQrTransferFrame,
  addTransferFrame,
  reassembleTransfer,
  estimateQrFrames,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  isLikelyBase64,
} from "@/src/lib/qr-transfer";

describe("qr-transfer", () => {
  it("keeps small payloads unchunked with zero header overhead", () => {
    const small = "https://karuvilab.com/developer-tools/base64/";
    expect(shouldChunkPayload(small, "M")).toBe(false);
    const plan = chunkPayloadForQr(small, "M", "abc123");
    expect(plan.isChunked).toBe(false);
    expect(plan.transferId).toBeNull();
    expect(plan.total).toBe(1);
    expect(plan.frames).toEqual([small]);
  });

  it("splits oversized Base64 payloads within ECC-specific byte budgets", () => {
    const payload = "A".repeat(5000);
    for (const ecc of ["L", "M", "Q", "H"] as const) {
      const plan = chunkPayloadForQr(payload, ecc, "tx99zz");
      expect(plan.isChunked).toBe(true);
      expect(plan.transferId).toBe("tx99zz");
      expect(plan.frames.length).toBeGreaterThan(1);
      for (const frame of plan.frames) {
        expect(new TextEncoder().encode(frame).byteLength).toBeLessThanOrEqual(QR_SAFE_CHUNK_BYTES[ecc]);
        const parsed = parseQrTransferFrame(frame);
        expect(parsed).not.toBeNull();
        expect(parsed!.transferId).toBe("tx99zz");
        expect(parsed!.total).toBe(plan.frames.length);
      }
    }
    const est = estimateQrFrames(payload, "H");
    expect(est.isChunked).toBe(true);
    expect(est.frameCount).toBe(chunkPayloadForQr(payload, "H", "tx99zz").total);
  });

  it("preserves multi-byte UTF-8 characters across chunk boundaries", () => {
    const utf8 = "கருவிLab🚀".repeat(250);
    const plan = chunkPayloadForQr(utf8, "H", "utf8id");
    expect(plan.isChunked).toBe(true);
    let map = {};
    let lastSession = null;
    for (const frame of plan.frames) {
      const parsed = parseQrTransferFrame(frame)!;
      const res = addTransferFrame(map, parsed);
      map = res.nextMap;
      lastSession = res.session;
    }
    expect(lastSession!.isComplete).toBe(true);
    expect(reassembleTransfer(lastSession!)).toBe(utf8);
  });

  it("ignores URLs, Wi-Fi, UPI, vCard, and malformed headers", () => {
    expect(parseQrTransferFrame("https://example.com:8080/1/2:foo")).toBeNull();
    expect(parseQrTransferFrame("WIFI:S:Home;T:WPA;P:pass;;")).toBeNull();
    expect(parseQrTransferFrame("upi://pay?pa=test@upi")).toBeNull();
    expect(parseQrTransferFrame("BEGIN:VCARD\nVERSION:3.0")).toBeNull();
    expect(parseQrTransferFrame("abc123:3/2:badindex")).toBeNull();
    expect(parseQrTransferFrame("abc123:1/1:single")).toBeNull();
  });

  it("handles out-of-order frames, duplicates, missing list, and conflicts", () => {
    const payload = "B".repeat(3000);
    const plan = chunkPayloadForQr(payload, "H", "xfer01");
    expect(plan.total).toBeGreaterThanOrEqual(3);

    const f1 = parseQrTransferFrame(plan.frames[0]!)!;
    const f2 = parseQrTransferFrame(plan.frames[1]!)!;
    const f3 = parseQrTransferFrame(plan.frames[2]!)!;

    // Add frame 3 first
    let res = addTransferFrame({}, f3, 100);
    expect(res.status).toBe("added");
    expect(res.session.receivedCount).toBe(1);
    expect(res.session.missingIndices).toContain(1);
    expect(res.session.missingIndices).toContain(2);
    expect(reassembleTransfer(res.session)).toBeNull();

    // Duplicate frame 3
    const dup = addTransferFrame(res.nextMap, f3, 101);
    expect(dup.status).toBe("duplicate");
    expect(dup.session.receivedCount).toBe(1);

    // Mismatched total conflict
    const conflict = addTransferFrame(res.nextMap, { transferId: "xfer01", index: 1, total: 99, payload: "X" }, 102);
    expect(conflict.status).toBe("conflict");

    // Add remaining frames out of order
    res = addTransferFrame(res.nextMap, f1, 103);
    res = addTransferFrame(res.nextMap, f2, 104);
    for (let i = 3; i < plan.frames.length; i++) {
      res = addTransferFrame(res.nextMap, parseQrTransferFrame(plan.frames[i]!)!, 105 + i);
    }
    expect(res.session.isComplete).toBe(true);
    expect(res.session.missingIndices).toEqual([]);
    expect(reassembleTransfer(res.session)).toBe(payload);
  });

  it("round-trips binary bytes through standard and URL-safe Base64", () => {
    const sample = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 255, 42]);
    const std = encodeBytesToBase64(sample, false);
    const url = encodeBytesToBase64(sample, true);
    expect(decodeBase64ToBytes(std)).toEqual(sample);
    expect(decodeBase64ToBytes(url)).toEqual(sample);
    expect(decodeBase64ToBytes(`${std.slice(0, 4)}\n ${std.slice(4)}`)).toEqual(sample);
    expect(isLikelyBase64(std)).toBe(true);
    expect(isLikelyBase64("https://karuvilab.com")).toBe(false);
    expect(() => decodeBase64ToBytes("not valid$$$")).toThrow();
  });
});
