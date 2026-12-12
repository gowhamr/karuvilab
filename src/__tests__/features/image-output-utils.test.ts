import { describe, it, expect } from 'vitest';
import { getCompressedFilename } from '@/src/features/image-compressor/utils';

describe('getCompressedFilename', () => {
  it('replaces input extension with the encoded output MIME extension', () => {
    expect(getCompressedFilename('photo.png', 'image/webp')).toBe('compressed-photo.webp');
    expect(getCompressedFilename('scan.WEBP', 'image/jpeg')).toBe('compressed-scan.jpg');
    expect(getCompressedFilename('hero.jpg', 'image/png')).toBe('compressed-hero.png');
    expect(getCompressedFilename('avatar.png', 'image/avif')).toBe('compressed-avatar.avif');
  });

  it('handles multi-dot and extensionless filenames safely', () => {
    expect(getCompressedFilename('my.vacation.photo.jpeg', 'image/webp')).toBe('compressed-my.vacation.photo.webp');
    expect(getCompressedFilename('raw_upload', 'image/jpeg')).toBe('compressed-raw_upload.jpg');
  });

  it('falls back to original extension when MIME type is unknown', () => {
    expect(getCompressedFilename('doc.png', 'application/octet-stream')).toBe('compressed-doc.png');
  });
});
