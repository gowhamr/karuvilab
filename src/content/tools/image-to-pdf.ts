import { ToolContent } from '../../registry/types';

export const imageToPdf: ToolContent = {
  detailedDescription:
    "Combine one or more images (JPEG, PNG, WebP, GIF, BMP, AVIF) into a single PDF document using pdf-lib inside a local Web Worker. Drag to reorder pages, rotate individual images, choose page size (Fit Image, A4, Letter), orientation, and margins, and download the result instantly. WebP and non-JPEG/PNG formats are automatically converted locally, and EXIF camera orientation is normalized so photos appear upright. No images are ever uploaded to any server.",
  howTo: [
    "Drop or select one or more images (JPG, PNG, WebP, GIF, BMP, AVIF) using the upload area.",
    "Drag cards or use the arrow buttons to reorder pages, and rotate individual pages if needed.",
    "Choose page size (Fit Image, A4, or Letter), orientation (Auto, Portrait, or Landscape), and margin.",
    "Click 'Convert to PDF' to compile and download your multi-page PDF locally.",
  ],
  faq: [
    {
      question: "Does each image become one page?",
      answer:
        "Yes. Each uploaded image is placed on its own PDF page, scaled proportionally within your chosen page dimensions and margins.",
    },
    {
      question: "Are WebP images and phone camera photos supported?",
      answer:
        "Yes. WebP, GIF, BMP, and AVIF images are decoded locally and converted into PDF-compatible image streams, and JPEG EXIF orientation tags are normalized automatically.",
    },
    {
      question: "Is image quality reduced in the PDF?",
      answer:
        "Standard PNG and unrotated JPEG files without EXIF rotation are embedded directly at their original bytes. Other formats or rotated images are rendered at high quality inside a local Web Worker.",
    },
    {
      question: "Can I scan physical documents or books directly with my camera?",
      answer:
        "Yes. Use the 'Open Camera Scanner' link inside this tool to launch KaruviLab's dedicated Document & Book Scanner for multi-shot capture, perspective cropping, 2-page book splitting, and scan enhancement.",
    },
  ],
  useCases: [
    "Combining receipt photos into a single PDF for expense reporting",
    "Converting WebP screenshots and photos into a universal PDF",
    "Creating a multi-page photo portfolio or handout in PDF format",
    "Submitting multiple images as a single document to an online portal",
  ],
  commonErrors: [
    {
      error: "PDF file is very large",
      fix: "Compress high-resolution source photos first using the Image Compressor tool before converting to PDF.",
    },
    {
      error: "Unsupported file format",
      fix: "Ensure your files are standard images (JPG, PNG, WebP, GIF, BMP, or AVIF) and under 50MB per image.",
    },
  ],
  alternatives: ["ilovepdf.com", "Smallpdf.com", "Adobe Acrobat"],
};
