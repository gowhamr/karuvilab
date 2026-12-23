import { ToolContent } from '../../registry/types';

export const bgRemover: ToolContent = {
  detailedDescription: `
<p>The Background Remover is a specialized image editing utility that allows you to isolate subjects by removing their backgrounds locally in your browser. Ideal for creating product photos for e-commerce, prepping profile pictures, or designing social media graphics, it supports both instant color-matching removal for solid backdrops and local AI neural segmentation (U²-NetP / RMBG 2.0) for complex scenes.</p>

<p>Unlike cloud background removal services that upload your photos to remote servers, KaruviLab's Background Remover processes all pixel and neural inference operations locally on your device. You can refine masks with threshold and edge-feathering sliders, touch up cutouts in the Brush Studio, swap in solid, studio-gradient, blurred, or custom image backdrops, and process multiple images in batch mode.</p>

<p>Once the background is removed, you can export your subject as a transparent PNG or download a composited PNG, WebP, or JPEG with your chosen backdrop.</p>
`,
  howTo: [
    "<strong>Upload Image:</strong> Select, drag, or paste (Ctrl+V) a photo into the tool area.",
    "<strong>Choose Removal Mode:</strong> Use <em>Instant Canvas</em> for solid backdrops or <em>AI Neural Removal</em> (U²-NetP / RMBG 2.0) for complex backgrounds.",
    "<strong>Refine &amp; Touch Up:</strong> Adjust color tolerance or AI mask threshold/feathering, or open the Brush Studio for manual edits.",
    "<strong>Swap Backdrop (Optional):</strong> Keep a transparent background or apply a solid color, studio gradient, blur, or custom photo.",
    "<strong>Download Result:</strong> Export a transparent PNG, copy to clipboard, or download your composited image.",
  ],
  faq: [
    { question: "Does it work on complex backgrounds?", answer: "Yes. Use the local AI Neural Removal mode (U²-NetP or RMBG 2.0) for complex scenes, hair, and varied lighting, or Instant Canvas mode for fast solid-color backgrounds." },
    { question: "Is the output a PNG?", answer: "Yes, transparent cutouts export as PNG with an alpha channel. When using a replacement backdrop, you can also export as PNG, WebP, or JPEG." },
    { question: "Can I remove people?", answer: "Yes, both modes can isolate people from backgrounds—AI Neural mode handles varied outdoor or indoor backgrounds especially well." },
    { question: "Does the AI mode upload my photos?", answer: "No. Neural models (U²-NetP or RMBG 2.0) are downloaded once to your browser cache and run locally via ONNX Runtime Web (WASM/WebGPU) without uploading your images." },
    { question: "Are my photos private?", answer: "100%. No image data ever leaves your browser. All processing is strictly local." }
  ],
  examples: [
    { label: "Product Photo", input: "Item on white backdrop", output: "Transparent PNG", description: "Isolating a product for an e-commerce listing." },
    { label: "Profile Pic", input: "Selfie on blue wall", output: "Isolated subject", description: "Removing a wall background for a professional headshot." },
    { label: "Logo Cleanup", input: "JPG logo with white BG", output: "Transparent Logo", description: "Converting a flat JPG logo into a usable transparent asset." }
  ]
};
