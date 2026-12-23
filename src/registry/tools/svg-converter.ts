import { ToolEntry } from '../types';

export const svgConverter: ToolEntry = {
  "id": "svg-converter",
  "name": "SVG to PNG",
  "desc": "Rasterize vector SVG graphics into crisp, transparent or custom-background PNG images at exact pixel scales in your browser.",
  "href": "/image-tools/svg-converter/",
  "category": "image",
  "input": "image",
  "output": "image",
  "difficulty": "beginner",
  "status": "stable",
  "related": ["image-converter", "image-resizer", "webp-converter"],
  "keywords": [
    "svg",
    "png",
    "convert",
    "vector",
    "raster",
    "transparent"
  ]
};
