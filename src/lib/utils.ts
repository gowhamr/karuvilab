import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a number as currency (INR).
 */
export function formatCurrency(value: number, decimals: number = 0): string {
  return "₹" + value.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Safely resolves a CSS variable color on the client.
 */
export function getThemeColor(variableName: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const val = window.getComputedStyle(document.documentElement).getPropertyValue(variableName).trim();
  return val || fallback;
}

/**
 * Decodes a Base64 (or URL-safe Base64) string into a binary Blob without using fetch().
 * Avoids CSP connect-src restrictions on data: URLs.
 */
export function base64ToBlob(base64: string, mimeType: string = "application/octet-stream"): Blob {
  let cleaned = base64.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!cleaned || /[^A-Za-z0-9+/=]/.test(cleaned)) {
    throw new Error("Invalid Base64 data");
  }
  while (cleaned.length % 4 !== 0) {
    cleaned += "=";
  }
  let binary: string;
  try {
    binary = atob(cleaned);
  } catch {
    throw new Error("Invalid Base64 data");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Converts a base64-encoded data: URL directly into a Blob without using fetch().
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIndex === -1) {
    throw new Error("Invalid data URL");
  }
  const header = dataUrl.slice(5, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  const parts = header.split(";").filter(Boolean);
  const mimeType = parts[0] && !parts[0].includes("=") && parts[0].includes("/")
    ? parts[0]
    : "application/octet-stream";

  if (parts.includes("base64")) {
    return base64ToBlob(payload, mimeType);
  }
  const decoded = decodeURIComponent(payload);
  return new Blob([decoded], { type: mimeType });
}
