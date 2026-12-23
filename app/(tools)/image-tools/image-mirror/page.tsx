import { Metadata } from 'next';
import { CATEGORIES } from '@/src/tool-registry';
import { ToolShell } from '@/components/ui/ToolShell';
import { generateToolMetadata } from '@/src/lib/seo';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';
import ImageMirrorClientWrapper from './ImageMirrorClientWrapper';

const toolId = 'image-mirror';
const cat = CATEGORIES.find(c => c.id === 'image');

export const metadata: Metadata = generateToolMetadata(toolId);

export default function Page() {
  return (
    <ToolShell 
      title="Image Mirror"
      description="Mirror images with a horizontal reflection"
      category={cat}
      toolId={toolId}
    >
      <ImageMirrorClientWrapper />

      <LearningHub title="Understanding Symmetrical Canvas Rendering">
        
        <LearningSection type="architecture" title="Horizontal Reflection on Canvas">
          <p>Horizontal mirroring reverses an image left-to-right across its vertical center axis while keeping the original width and height unchanged.</p>
          <p className="mt-2">Because the pixel dimensions stay identical to the source image, the output preserves the exact aspect ratio and resolution without cropping or padding.</p>
        </LearningSection>
        
        <LearningSection type="algorithm" title="Negative Scale Matrix Transform">
          <p>If you upload a 1000px wide image, the tool creates an HTML5 Canvas with the exact same 1000px width and applies an affine matrix transform:</p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li>First, it calls <code>scale(-1, 1)</code> on the 2D canvas context to invert the horizontal X-axis.</li>
            <li>Because scaling by -1 reflects coordinates into negative X space, the draw origin is shifted by <code>-width</code>.</li>
            <li>Finally, <code>drawImage(img, -width, 0, width, height)</code> renders every pixel column in reverse horizontal order into the <code>[0, width]</code> viewport.</li>
          </ul>
        </LearningSection>

        <LearningSection type="performance" title="Memory Considerations">
          <p>Because horizontal mirroring keeps the exact same canvas dimensions (<code>width × height</code>), memory usage scales linearly with the source image resolution rather than multiplying.</p>
          <p className="mt-2">Canvas rendering and format encoding run locally in your browser using the canvas engine so high-resolution photos convert privately without server uploads.</p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget 
            questions={[
              {
                question: "If you upload an 800x600 photo and mirror it horizontally, what are the dimensions of the final exported image?",
                options: [
                  "800x600",
                  "1600x600",
                  "800x1200",
                  "600x800"
                ],
                correctIndex: 0,
                explanation: "Horizontal mirroring flips the image across its vertical axis inside a canvas of the exact same dimensions (800x600)."
              },
              {
                question: "How does the 2D Canvas API render a horizontal mirror reflection?",
                options: [
                  "By applying scale(-1, 1) and drawing at x = -width.",
                  "By asking a server to reverse the pixels.",
                  "By doubling the canvas width and drawing twice.",
                  "By applying a CSS blur filter."
                ],
                correctIndex: 0,
                explanation: "The browser's Canvas API reflects the coordinate system with scale(-1, 1) and draws at x = -width so the mirrored image lands inside the canvas bounds."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
