import { describe, it, expect } from "vitest";
import { zipSync, strToU8, strFromU8 } from "fflate";
import {
  sanitizeArchivePath,
  inspectZipEntries,
  extractZipWithLimits,
} from "../lib/archive-security";
import {
  parseManifest,
  verifyManifestEntries,
  compareDigests,
  normalizeManifestPath,
} from "../lib/integrity";

describe("archive-security: sanitizeArchivePath", () => {
  it("accepts clean relative file and directory paths", () => {
    expect(sanitizeArchivePath("docs/readme.txt")).toEqual({
      safe: true,
      path: "docs/readme.txt",
      isDirectory: false,
    });
    expect(sanitizeArchivePath("./sub/dir/")).toEqual({
      safe: true,
      path: "sub/dir",
      isDirectory: true,
    });
    expect(sanitizeArchivePath("a\\b\\file.bin")).toEqual({
      safe: true,
      path: "a/b/file.bin",
      isDirectory: false,
    });
  });

  it("blocks zip-slip traversal, absolute paths, drive letters, and null bytes", () => {
    expect(sanitizeArchivePath("../evil.txt").safe).toBe(false);
    expect(sanitizeArchivePath("docs/../../etc/passwd").safe).toBe(false);
    expect(sanitizeArchivePath("..\\windows\\system32\\cmd.exe").safe).toBe(false);
    expect(sanitizeArchivePath("/etc/passwd").safe).toBe(false);
    expect(sanitizeArchivePath("\\\\server\\share\\file.txt").safe).toBe(false);
    expect(sanitizeArchivePath("C:\\Users\\secret.txt").safe).toBe(false);
    expect(sanitizeArchivePath("c:relative.txt").safe).toBe(false);
    expect(sanitizeArchivePath("good\0evil.txt").safe).toBe(false);
    expect(sanitizeArchivePath("./").safe).toBe(false);
    expect(sanitizeArchivePath("a".repeat(600)).safe).toBe(false);
  });
});

describe("archive-security: inspectZipEntries & extractZipWithLimits", () => {
  it("round-trips a clean multi-file ZIP and supports selective extraction", () => {
    const archive = zipSync({
      "hello.txt": strToU8("hello world"),
      "nested/data.json": strToU8('{"ok":true}'),
      "empty.bin": new Uint8Array(0),
    });

    const info = inspectZipEntries(archive);
    expect(info.entryCount).toBe(3);
    expect(info.hasEncryptedEntries).toBe(false);
    expect(info.hasUnsafeEntries).toBe(false);
    expect(info.hasSymlinks).toBe(false);

    const all = extractZipWithLimits(archive);
    expect(all.skipped).toEqual([]);
    expect(all.files).toHaveLength(3);
    const hello = all.files.find((f) => f.path === "hello.txt");
    expect(strFromU8(hello!.data)).toBe("hello world");
    const empty = all.files.find((f) => f.path === "empty.bin");
    expect(empty?.size).toBe(0);

    const selected = extractZipWithLimits(archive, {
      selectedPaths: ["nested/data.json"],
    });
    expect(selected.files).toHaveLength(1);
    expect(selected.files[0]?.path).toBe("nested/data.json");
  });

  it("blocks zip-slip entries during inspection and extraction while preserving safe entries", () => {
    const malicious = zipSync({
      "../pwn.txt": strToU8("bad"),
      "safe/ok.txt": strToU8("good"),
    });

    const info = inspectZipEntries(malicious);
    expect(info.hasUnsafeEntries).toBe(true);
    expect(info.entries.some((e) => !e.isSafe && e.rawName === "../pwn.txt")).toBe(true);

    const extracted = extractZipWithLimits(malicious);
    expect(extracted.files.map((f) => f.path)).toEqual(["safe/ok.txt"]);
    expect(extracted.skipped).toHaveLength(1);
    expect(extracted.skipped[0]?.path).toBe("../pwn.txt");
  });

  it("rejects archives exceeding maxEntries, maxSingleFileBytes, or expansion ratio (zip bomb)", () => {
    const manyEntries = zipSync({
      "a.txt": strToU8("1"),
      "b.txt": strToU8("2"),
      "c.txt": strToU8("3"),
    });
    expect(() => inspectZipEntries(manyEntries, { maxEntries: 2 })).toThrow(/exceeding the safety limit/i);

    // 2 MB of zeroes compresses to ~2 KB (~1000:1 expansion ratio)
    const bombPayload = new Uint8Array(2 * 1024 * 1024);
    const bombZip = zipSync({ "bomb.bin": bombPayload }, { level: 9 });

    expect(() =>
      extractZipWithLimits(bombZip, {
        limits: {
          maxExpansionRatio: 50,
          minBytesForRatioCheck: 1024 * 1024,
        },
      })
    ).toThrow(/zip bomb/i);

    expect(() =>
      extractZipWithLimits(bombZip, {
        limits: {
          maxSingleFileBytes: 512 * 1024,
        },
      })
    ).toThrow(/max single file limit/i);
  });

  it("rejects invalid or truncated ZIP buffers cleanly", () => {
    expect(() => inspectZipEntries(new Uint8Array([1, 2, 3, 4]))).toThrow(/End of Central Directory/i);
  });

  it("detects encrypted flag bit in Central Directory without decrypting", () => {
    const archive = zipSync({ "secret.txt": strToU8("classified") });
    const tampered = archive.slice();
    const view = new DataView(tampered.buffer, tampered.byteOffset, tampered.byteLength);
    // Find Central Directory signature 0x02014b50 and set general-purpose bit 0 (encrypted)
    let cdOffset = -1;
    for (let i = 0; i <= tampered.length - 46; i++) {
      if (view.getUint32(i, true) === 0x02014b50) {
        cdOffset = i;
        break;
      }
    }
    expect(cdOffset).toBeGreaterThanOrEqual(0);
    view.setUint16(cdOffset + 8, view.getUint16(cdOffset + 8, true) | 0x0001, true);

    const info = inspectZipEntries(tampered);
    expect(info.hasEncryptedEntries).toBe(true);
    const extracted = extractZipWithLimits(tampered);
    expect(extracted.files).toHaveLength(0);
    expect(extracted.skipped[0]?.reason).toMatch(/Encrypted/i);
  });
});

describe("integrity: parseManifest & verifyManifestEntries", () => {
  it("normalizes paths and compares hex case-insensitively vs base64 case-sensitively", () => {
    expect(normalizeManifestPath("./dir\\sub//file.txt")).toBe("dir/sub/file.txt");
    expect(compareDigests("ABCD", "abcd", "hex")).toBe(true);
    expect(compareDigests("AbCd", "abcd", "base64")).toBe(false);
    expect(compareDigests("", "", "hex")).toBe(false);
  });

  it("parses JSON, CSV (including formula prefix reversal), and sha256sum/BSD formats", () => {
    const jsonRes = parseManifest(
      JSON.stringify([{ path: "a.txt", size: 12, hash: "deadbeef" }]),
      "auto"
    );
    expect(jsonRes.format).toBe("json");
    expect(jsonRes.errors).toEqual([]);
    expect(jsonRes.entries).toEqual([{ path: "a.txt", size: 12, hash: "deadbeef" }]);

    const csvRes = parseManifest(
      'Path,Size (Bytes),Hash\n"\'=formula,file.txt",42,"abc123"\n',
      "auto"
    );
    expect(csvRes.format).toBe("csv");
    expect(csvRes.errors).toEqual([]);
    expect(csvRes.entries).toEqual([{ path: "=formula,file.txt", size: 42, hash: "abc123" }]);

    const sumRes = parseManifest(
      [
        "# comment line",
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  empty.txt",
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 *binary.bin",
        "SHA256 (bsd.txt) = e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        "malformed line",
      ].join("\n"),
      "auto"
    );
    expect(sumRes.format).toBe("sha256sum");
    expect(sumRes.entries).toHaveLength(3);
    expect(sumRes.errors).toHaveLength(1);
  });

  it("reports match, mismatch, missing, and extra entries accurately", () => {
    const verification = verifyManifestEntries(
      [
        { path: "match.txt", size: 10, hash: "AAAA" },
        { path: "tampered.txt", size: 10, hash: "bbbb" },
        { path: "gone.txt", size: 5, hash: "cccc" },
      ],
      [
        { path: "./match.txt", size: 10, hash: "aaaa" },
        { path: "tampered.txt", size: 11, hash: "dddd" },
        { path: "unexpected.txt", size: 3, hash: "eeee" },
      ],
      "hex"
    );

    expect(verification.summary).toEqual({
      match: 1,
      mismatch: 1,
      missing: 1,
      extra: 1,
      totalExpected: 3,
      totalActual: 3,
    });
    expect(verification.items.find((i) => i.path === "tampered.txt")?.sizeMismatch).toBe(true);
    expect(verification.items.find((i) => i.path === "gone.txt")?.status).toBe("missing");
    expect(verification.items.find((i) => i.path === "unexpected.txt")?.status).toBe("extra");
  });
});
