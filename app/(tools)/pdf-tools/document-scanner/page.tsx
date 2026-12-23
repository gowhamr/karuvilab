import { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import DocumentScannerClientWrapper from "@/src/features/document-scanner/DocumentScannerClientWrapper";

const toolId = "document-scanner";
const cat = CATEGORIES.find((c) => c.id === "pdf");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function DocumentScannerPage() {
  return (
    <ToolShell
      title="Document & Book Scanner"
      description="Scan multi-page documents and 2-page book spreads with camera perspective crop, deskew, scan filters, and local PDF export."
      category={cat}
      toolId={toolId}
    >
      <DocumentScannerClientWrapper />

      <LearningHub title="How Browser Document Scanning Works">
        <LearningSection type="architecture" title="Planar Homography & Perspective Warp">
          <p>
            When you photograph a sheet of paper or an open book at an angle, parallel page edges converge toward vanishing points in perspective projection. To turn that trapezoid back into a flat rectangle, the scanner solves an <strong>8-degree-of-freedom planar homography matrix</strong> mapping the four corner handles you select onto an upright output grid.
          </p>
          <p className="mt-2">
            Instead of pushing source pixels forward (which leaves tiny gaps), the Web Worker iterates over every destination pixel, projects backward through the inverse homography, and performs <strong>bilinear interpolation</strong> across the four nearest source pixels in a single pass.
          </p>
        </LearningSection>

        <LearningSection type="api" title="Adaptive Thresholding & Summed-Area Tables">
          <p>
            Desk lamps and phone shadows create uneven brightness across paper, causing a simple global brightness cutoff to turn half the page solid black. Instead, the <strong>B&amp;W Text</strong> and <strong>Magic Color</strong> filters build an <strong>integral image (summed-area table)</strong> in a single linear pass.
          </p>
          <p className="mt-2">
            Using the summed-area table, the engine computes the local neighborhood brightness around any pixel in constant time, allowing shadowed backgrounds to normalize cleanly to white while keeping fine ink strokes sharp.
          </p>
        </LearningSection>

        <LearningSection type="performance" title="Scoped Camera Privacy & Off-Thread Execution">
          <p>
            Live camera capture uses <code>navigator.mediaDevices.getUserMedia()</code> with camera permissions scoped exclusively to camera-enabled routes via <code>Permissions-Policy</code>. All video frames, perspective warps, and <code>pdf-lib</code> PDF packaging stay strictly inside browser memory and Web Workers.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget
            questions={[
              {
                question: "Why does perspective correction use inverse mapping from destination pixels back to source coordinates?",
                options: [
                  "Because forward mapping leaves gaps or holes where destination pixels are skipped.",
                  "Because browsers cannot read source pixel colors.",
                  "To reduce the color palette to grayscale.",
                  "To upload smaller images to a server.",
                ],
                correctIndex: 0,
                explanation:
                  "Inverse mapping guarantees every pixel in the output rectangle is assigned an interpolated color from the source photograph with zero missing pixels.",
              },
              {
                question: "Why does adaptive thresholding handle shadows on paper better than a single global threshold?",
                options: [
                  "It deletes all dark pixels across the entire page.",
                  "It compares each pixel against the average brightness of its local neighborhood rather than a fixed page-wide value.",
                  "It increases the camera flash brightness after capture.",
                  "It converts text into vector fonts automatically.",
                ],
                correctIndex: 1,
                explanation:
                  "Because shadows change background brightness locally, comparing against a local neighborhood mean separates dark ink from shaded paper cleanly.",
              },
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
