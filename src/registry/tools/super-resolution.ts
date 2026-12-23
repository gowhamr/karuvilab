import { ToolEntry } from '../types';

export const superResolution: ToolEntry = {
  "id": "super-resolution",
  "name": "Image Upscaler (2x / 4x)",
  "desc": "Upscale PNG, JPEG, and WebP images 2x or 4x locally in your browser with split comparison and local ONNX runtime pipeline.",
  "href": "/image-tools/super-resolution/",
  "category": "image",
  "input": "image",
  "output": "image",
  "difficulty": "beginner",
  "status": "stable",
  "related": ["image-resizer", "image-compress", "image-converter", "webp-converter"],
  "keywords": [
    "image",
    "upscale",
    "super resolution",
    "resize 2x 4x",
    "enlarge image"
  ],
  "popular": true
};
