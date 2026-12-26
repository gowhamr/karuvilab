// src/security/fileValidation.ts
import {
  MAGIC_HEADER_READ_BYTES,
  bytesToHexUpper,
  getStrictMagicPrefixesForExtension,
} from "@/src/lib/file-magic";

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates file extension against allowed list.
 */
export function validateExtension(fileName: string, allowedExtensions: string[]): boolean {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext ? allowedExtensions.map(e => e.toLowerCase()).includes(ext) : false;
}

/**
 * Validates file size.
 */
export function validateFileSize(fileSize: number, maxMB: number): boolean {
  const maxBytes = maxMB * 1024 * 1024;
  return fileSize <= maxBytes;
}

/**
 * Verifies magic bytes of a file against known signatures to prevent MIME spoofing.
 */
export async function verifyMagicBytes(file: File): Promise<boolean> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  const expectedSignatures = ext ? getStrictMagicPrefixesForExtension(ext) : [];
  if (expectedSignatures.length === 0) {
    // If we don't have a strict signature rule for this type, pass it
    return true;
  }

  // Read up to 12 bytes to support RIFF/KVENC headers
  const blob = file.slice(0, MAGIC_HEADER_READ_BYTES);
  const buffer = await blob.arrayBuffer();
  const header = bytesToHexUpper(new Uint8Array(buffer));

  // Check if header matches any expected uppercase prefix
  return expectedSignatures.some((sig) => header.startsWith(sig));
}

/**
 * Comprehensive client-side file pre-processing validation.
 */
export async function validateImportedFile(
  file: File,
  allowedExtensions: string[],
  maxMB: number
): Promise<FileValidationResult> {
  // 1. Validate size
  if (!validateFileSize(file.size, maxMB)) {
    return { valid: false, error: `File exceeds maximum size of ${maxMB}MB` };
  }

  // 2. Validate extension
  if (!validateExtension(file.name, allowedExtensions)) {
    return { valid: false, error: `Invalid file extension. Allowed: ${allowedExtensions.join(", ")}` };
  }

  // 3. Verify magic bytes to counter spoofing
  try {
    const verified = await verifyMagicBytes(file);
    if (!verified) {
      return { valid: false, error: `Security check failed: File header does not match extension ${file.name}.` };
    }
  } catch (err) {
    return { valid: false, error: `Security error: Unable to read file header signatures.` };
  }

  return { valid: true };
}
