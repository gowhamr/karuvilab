import { ToolContent } from '../../registry/types';

export const tiffConverter: ToolContent = {
  detailedDescription: `
<p>The KaruviLab TIFF Converter provides two-way lossless-capable conversion between archival TIFF/TIF images and standard web image formats right inside your browser. Operating 100% locally with zero uploads or server telemetry, it decodes multi-byte TIFF pixel buffers into crisp browser previews and exports PNG, JPEG, WebP, or fresh TIFF outputs without heavy desktop photo software.</p>

<p>Because mainstream web browsers do not render native TIFF files directly inside image tags, converting archival print scans or high-fidelity assets typically stalls workflows:</p>
<ul>
  <li><strong>Bidirectional Auto-Detection:</strong> Upload a TIFF/TIF image to default immediately to web PNG export (with optional JPEG or WebP), or upload PNG/JPEG/WebP to encode directly into uncompressed TIFF.</li>
  <li><strong>Quality Control for Lossy Targets:</strong> Fine-tune JPEG and WebP encoding quality from 10% to 100% with real-time file size delta comparisons.</li>
  <li><strong>Zero-Upload Privacy:</strong> Proprietary medical scans, prepress spreads, and studio photography stay entirely in client-side memory.</li>
</ul>
`,
  howTo: [
    "Drop a .tiff / .tif scan or any standard image (PNG, JPEG, WebP, BMP, HEIC, GIF) onto the upload zone.",
    "Let the converter auto-detect input format and choose your desired target format (PNG, JPEG, WebP, or TIFF).",
    "For JPEG or WebP exports, drag the Image Quality slider to balance compactness against visual detail.",
    "Compare original and converted file sizes, then click Download Converted Image to save locally.",
  ],
  faq: [
    {
      question: "Why can't I preview TIFF files natively in standard web browsers?",
      answer: "Chromium and Firefox do not decode TIFF inside native <img> tags. This converter decodes TIFF pixel data cleanly via client-side JavaScript and draws it onto HTML5 Canvas for instant previewing.",
    },
    {
      question: "Can I convert PNG or JPEG graphics into a TIFF file?",
      answer: "Yes. Uploading any PNG, JPEG, WebP, BMP, HEIC, or GIF image automatically pre-selects TIFF as the target format so you can export an uncompressed archival copy.",
    },
    {
      question: "Does converting TIFF to PNG preserve transparency?",
      answer: "Yes. Both PNG and WebP preserve alpha transparency channels from decoded RGBA canvases, while JPEG flattens transparent pixels cleanly.",
    },
    {
      question: "Why is an exported TIFF larger than the input PNG or JPEG?",
      answer: "PNG, JPEG, and WebP use compressed encodings, whereas standard TIFF output stores full uncompressed pixel strips for editing and print archival.",
    },
    {
      question: "Are confidential studio or document TIFF scans uploaded to servers?",
      answer: "No. Decoding, previewing, and re-encoding take place completely offline inside browser memory.",
    },
  ],
  useCases: [
    "Converting archived desktop scanner TIFF pages to compact PNG or WebP assets for web sharing.",
    "Preparing uncompressed TIFF files from high-res PNG renders for print publishers.",
    "Quickly inspecting the contents and dimensions of a .tif file without Photoshop or GIMP.",
    "Evaluating byte savings before deploying converted images online.",
  ],
  examples: [
    {
      label: "Scanner TIFF to Transparent PNG",
      input: "scan-blueprint.tiff (4.2 MB) -> Target Format: PNG",
      output: "scan-blueprint_converted.png rendered in canvas preview",
      description: "Converts desktop scanner archival output to universally viewable PNG.",
    },
    {
      label: "TIFF to Web-Optimized WebP",
      input: "studio-photo.tif -> Target Format: WebP | Quality: 85%",
      output: "studio-photo_converted.webp with significant file size reduction",
      description: "Shrinks heavy print masters for fast landing-page delivery.",
    },
    {
      label: "PNG Artwork to Archival TIFF",
      input: "poster-final.png -> Target Format: TIFF",
      output: "poster-final_converted.tif encoded locally",
      description: "Produces a clean uncompressed TIFF from standard web artwork.",
    },
  ],
  commonErrors: [
    {
      error: "Multi-Layer Proprietary Photoshop TIFF Failing to Decode",
      fix: "Flatten proprietary multi-layer channels or save as standard 8-bit RGB/RGBA TIFF before decoding.",
    },
    {
      error: "Browser Running Slowly on Gigapixel Scans",
      fix: "Large uncompressed pixel buffers allocate memory equal to width × height × 4 bytes—ensure sufficient free RAM for multi-hundred-megapixel scans.",
    },
  ],
  alternatives: ["Image Converter", "WebP Converter", "Image Compressor"],
};
