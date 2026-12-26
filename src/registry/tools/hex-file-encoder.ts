import { ToolEntry } from '../types';

export const hexFileEncoder: ToolEntry = {
  id: 'hex-file-encoder',
  name: 'Hex File Encoder',
  desc: 'Encode binary files to formatted hexadecimal text or decode hex dumps back to binary locally in your browser with magic-byte detection.',
  href: '/developer-tools/hex-file-encoder/',
  category: 'developer',
  subCategory: 'Encoding & Formats',
  status: 'new',
  lastAdded: '2026-12-26',
  keywords: [
    'hex file encoder',
    'hex encoder',
    'hex decoder',
    'binary to hex',
    'hex to binary',
    'hex dump converter',
    'magic bytes',
  ],
  input: 'any-file',
  output: 'any-file',
  related: [
    'binary-viewer',
    'base64',
    'numeral-converter',
    'hash-generator',
  ],
  difficulty: 'beginner',
  searchIntent: 'transactional',
  priority: 0.8,
  requiresNetwork: false,
  schemaType: 'WebApplication',
};
