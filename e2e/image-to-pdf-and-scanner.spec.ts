import fs from "fs";
import { test, expect } from "@playwright/test";

const systemChromium = "/usr/bin/chromium";
if (fs.existsSync(systemChromium)) {
  test.use({
    launchOptions: {
      executablePath: systemChromium,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  });
}

test.describe("Image to PDF & Document Scanner Browser E2E", () => {
  test("verifies scoped Permissions-Policy headers across camera and non-camera routes", async ({
    request,
  }) => {
    const imgToPdfRes = await request.get("/pdf-tools/image-to-pdf/");
    expect(imgToPdfRes.status()).toBe(200);
    expect(imgToPdfRes.headers()["permissions-policy"]).toContain("camera=()");

    const scannerRes = await request.get("/pdf-tools/document-scanner/");
    expect(scannerRes.status()).toBe(200);
    expect(scannerRes.headers()["permissions-policy"]).toContain("camera=(self)");

    const barcodeRes = await request.get("/utilities/barcode-scanner/");
    expect(barcodeRes.status()).toBe(200);
    expect(barcodeRes.headers()["permissions-policy"]).toContain("camera=(self)");

    const micCamRes = await request.get("/utilities/mic-camera-tester/");
    expect(micCamRes.status()).toBe(200);
    const micCamPolicy = micCamRes.headers()["permissions-policy"] || "";
    expect(micCamPolicy).toContain("camera=(self)");
    expect(micCamPolicy).toContain("microphone=(self)");
  });

  test("Image to PDF converts real PNG and WebP images via Web Worker and downloads valid PDF", async ({
    page,
  }) => {
    await page.goto("/pdf-tools/image-to-pdf/");
    await expect(
      page.locator('a[href="/pdf-tools/document-scanner/"]')
    ).toBeVisible();

    // Generate real PNG and WebP blobs in the browser using Canvas
    const filePayloads = await page.evaluate(async () => {
      const makeImageBytes = async (mime: string, color: string) => {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 48;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 64, 48);
        const blob = await new Promise<Blob>((r) =>
          canvas.toBlob((b) => r(b!), mime)
        );
        const buf = new Uint8Array(await blob.arrayBuffer());
        return Array.from(buf);
      };
      return {
        png: await makeImageBytes("image/png", "#4f46e5"),
        webp: await makeImageBytes("image/webp", "#16a34a"),
      };
    });

    const input = page.locator('input[type="file"]');
    await input.setInputFiles([
      {
        name: "page1.png",
        mimeType: "image/png",
        buffer: Buffer.from(filePayloads.png),
      },
      {
        name: "page2.webp",
        mimeType: "image/webp",
        buffer: Buffer.from(filePayloads.webp),
      },
    ]);

    await expect(page.getByText("Pages (2)")).toBeVisible();

    await page.getByRole("button", { name: "A4", exact: true }).click();
    await page.getByRole("button", { name: "Landscape", exact: true }).click();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Convert 2 images to PDF" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("images.pdf");

    const path = await download.path();
    expect(path).toBeTruthy();
    const fs = await import("fs");
    const pdfBytes = fs.readFileSync(path!);
    expect(pdfBytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
  });

  test("Document Scanner handles camera denial, runs Book 2-page split in worker, and exports PDF", async ({
    page,
  }) => {
    // Simulate browser camera permission denial before navigation
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: () => {
            const err = new Error("Permission denied");
            err.name = "NotAllowedError";
            return Promise.reject(err);
          },
          enumerateDevices: () => Promise.resolve([]),
        },
      });
    });

    await page.goto("/pdf-tools/document-scanner/");
    await page.getByRole("button", { name: "Start Camera" }).click();

    await expect(page.getByRole("alert")).toContainText(
      "Camera permission was denied"
    );

    // Switch to upload fallback and Book (2-Page Split) mode
    await page.getByRole("button", { name: "Use Upload Instead" }).click();
    await page.getByRole("button", { name: "Book (2-Page Split)" }).click();

    const spreadPng = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 100;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 160, 100);
      ctx.fillStyle = "#111827";
      ctx.fillRect(20, 20, 40, 10);
      ctx.fillRect(100, 20, 40, 10);
      const blob = await new Promise<Blob>((r) =>
        canvas.toBlob((b) => r(b!), "image/png")
      );
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });

    await page.locator('input[type="file"]').setInputFiles({
      name: "book-spread.png",
      mimeType: "image/png",
      buffer: Buffer.from(spreadPng),
    });

    await expect(
      page.getByText("Adjust Corners, Deskew & Scan Filter")
    ).toBeVisible();

    await page.getByRole("button", { name: "B&W Text" }).click();
    await page.getByRole("button", { name: "Split & Add 2 Book Pages" }).click();

    await expect(page.getByText("Scanned Pages (2)")).toBeVisible({
      timeout: 20000,
    });

    const downloadPromise = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Export 2 Scanned Pages to PDF" })
      .click();
    const download = await downloadPromise;

    const path = await download.path();
    expect(path).toBeTruthy();
    const fs = await import("fs");
    const pdfBytes = fs.readFileSync(path!);
    expect(pdfBytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(pdfBytes.byteLength).toBeGreaterThan(500);
  });
});
