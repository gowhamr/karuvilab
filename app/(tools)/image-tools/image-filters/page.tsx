import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import ImageFiltersClientWrapper from "./ImageFiltersClientWrapper";

const toolId = "image-filters";
const cat = CATEGORIES.find((c) => c.id === "image");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function ImageFiltersPage() {
  return (
    <ToolShell
      title="Image Filters & Color-Blindness Studio"
      description="Apply 15 local RGBA pixel filters, simulate 4 color-vision deficiencies, and inspect a 256-bin luminance histogram entirely in a Web Worker."
      category={cat}
      toolId={toolId}
    >
      <ImageFiltersClientWrapper />

      <LearningHub title="Pixel Convolution, Luminance Histograms, and Color-Vision Simulation">
        <LearningSection type="architecture" title="Off-Main-Thread Worker Pipeline">
          <p>
            Iterating across millions of RGBA pixels directly on the main thread drops frames and
            triggers long tasks exceeding 50 ms. This studio transfers the raw{" "}
            <code>ArrayBuffer</code> into KaruviLab&apos;s dedicated Web Worker via{" "}
            <code>WorkerOrchestrator</code>, decodes pixels using <code>createImageBitmap()</code>{" "}
            and <code>OffscreenCanvas</code>, executes pure math in{" "}
            <code>src/lib/image-filters.ts</code>, and transfers the encoded result back with zero
            server uploads.
          </p>
        </LearningSection>

        <LearningSection type="algorithm" title="Point Operations vs Convolution Kernels">
          <p>
            Filters like <strong>Grayscale</strong>, <strong>Sepia</strong>, <strong>Invert</strong>,{" "}
            <strong>Duotone</strong>, <strong>Posterize</strong>, <strong>Threshold</strong>,{" "}
            <strong>Gamma</strong>, <strong>Solarize</strong>, and <strong>Hue Shift</strong> are{" "}
            <em>point operations</em>: each output pixel depends only on its own input RGB value.
            By contrast, <strong>Emboss</strong>, <strong>Sharpen</strong>, and{" "}
            <strong>Edge Detect</strong> apply a 3×3 neighborhood <em>convolution kernel</em>,
            weighting surrounding pixels to accentuate or detect spatial contrast transitions.
          </p>
          <p className="mt-2">
            <strong>Pixelate</strong> partitions the image into square blocks and replaces each
            block with a uniform color sample, while <strong>Vignette</strong> attenuates brightness
            radially from the frame center. Every filter preserves the original alpha channel.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Accessibility & Color-Vision Deficiency (CVD)">
          <p>
            Protanopia (L-cone), Deuteranopia (M-cone), and Tritanopia (S-cone) reduce color
            discrimination across red-green or blue-yellow axes. This tool applies linear-sRGB 3×3
            simulation matrices approximating complete dichromacy (Machado, Oliveira, &amp;
            Fernandes, 2009), plus Rec. 709 luminance weighting for Achromatopsia, so designers and
            engineers can test charts, status badges, and UI screenshots before shipping.
          </p>
        </LearningSection>

        <LearningSection type="failures" title="Browser Support & Practical Limits">
          <p>
            This studio requires Web Worker and <code>OffscreenCanvas</code> support. Output
            preserves JPEG and WebP when supported, and falls back to lossless PNG for GIF/BMP
            inputs (animated GIFs flatten to a single static frame). The histogram reflects Rec. 709
            luminance across 256 intensity bins from pure shadow (<code>0</code>) to highlight (
            <code>255</code>).
          </p>
          <p className="mt-2">
            Color-vision matrices simulate complete dichromacy (severity 1.0) rather than milder
            anomalous trichromacy; treat simulations as accessibility diagnostics, not medical
            assessments.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "Which type of image filter depends on a 3×3 neighborhood of pixels?",
              options: ["Grayscale", "Invert", "Edge Detect (convolution kernel)", "Gamma"],
              correctIndex: 2,
              explanation:
                "Edge Detect, Sharpen, and Emboss compute weighted sums over neighboring pixels using a 3×3 convolution kernel.",
            },
            {
              question: "What does the 256-bin luminance histogram measure?",
              options: [
                "File compression ratio",
                "Pixel count distribution from shadow (0) to highlight (255)",
                "EXIF camera shutter speed",
                "Number of embedded ICC profiles",
              ],
              correctIndex: 1,
              explanation:
                "Each bin counts how many pixels fall at that Rec. 709 luminance value, helping spot clipping or low contrast.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
