import { ToolContent } from '../../registry/types';

export const gifCreatorContent: ToolContent = {
  detailedDescription: `
<p>The <strong>GIF Creator</strong> turns collections of static <strong>PNG</strong>, <strong>JPG</strong>, and <strong>WebP</strong> images into smooth looping animated GIF files completely inside your browser. Load multiple image frames, reorder or remove frames interactively, set custom millisecond frame timing, and encode the resulting GIF cleanly inside a background Web Worker.</p>

<p>Understanding GIF design constraints helps keep exports sharp: GIF frames use quantized 256-color palettes with LZW compression, and our encoder matches every frame cleanly to your first image's aspect ratio locally without sending draft screenshots or mockups to third-party servers.</p>
`,
  howTo: [
    "Drop two or more PNG, JPG, or WebP images onto the upload drop zone to create your frame storyboard.",
    "Reorder frames using the left/right arrow controls on each tile, add extra frames via '+', or remove unwanted shots.",
    "Adjust frame delay in milliseconds (default 200ms = 5 fps) to control playback pacing and total loop duration.",
    "Click Create Animated GIF to build frames off-screen and encode inside a Web Worker, then preview and download.",
  ],
  examples: [
    {
      label: "Build UI Feature Walkthrough Loop",
      input: "4 UI PNG screenshots at 600ms delay",
      output: "Clean 2.4s animated product GIF for README docs or issue trackers",
      description: "Demonstrates workflows clearly where video embeds aren't supported.",
    },
    {
      label: "Fast Stop-Motion Photo Sequence",
      input: "8 JPG burst photos at 150ms delay",
      output: "Compact 1.2s animated GIF loop encoded locally",
      description: "Produces shareable animations completely offline.",
    },
    {
      label: "Tweak Ordering & Delay Without Re-Uploading",
      input: "Reorder frame 3 earlier, adjust delay to 250ms, click Regenerate GIF",
      output: "Updated animated GIF rebuilt cleanly from live browser frames",
      description: "Preserves loaded frames safely across unlimited regenerations.",
    },
  ],
  faq: [
    {
      question: "Does GIF Creator accept video files like MP4, or image frames?",
      answer: "GIF Creator accepts static image files (PNG, JPG, WebP) as frames. To clip video segments first, use Video Trimmer.",
    },
    {
      question: "Are my screenshots or photos uploaded to a server?",
      answer: "No. Canvas sizing and GIF encoding execute 100% inside local browser workers with zero network transfers.",
    },
    {
      question: "How is output GIF width and height determined?",
      answer: "The dimensions of the first frame in your storyboard set the canvas resolution; subsequent frames scale cleanly to fit.",
    },
    {
      question: "Can I change frame timing or reorder photos after creating a GIF?",
      answer: "Yes. Adjust the millisecond Delay field or use the frame move buttons and click Regenerate GIF anytime.",
    },
    {
      question: "Does it work without internet access?",
      answer: "Yes. Once loaded, frame assembly and GIF worker encoding work completely offline.",
    },
  ],
  useCases: [
    "Creating lightweight looping UI demos for GitHub pull requests and docs.",
    "Turning sequential slides or charts into compact embeddable animations.",
    "Assembling stop-motion frames privately offline without SaaS watermarks.",
  ],
  commonErrors: [
    {
      error: "Minimum 2 Frames Required",
      fix: "Add at least two valid PNG/JPG/WebP images before generating an animated GIF.",
    },
  ],
  alternatives: ["Image Compressor", "WebP Converter", "Video Trimmer"],
};
