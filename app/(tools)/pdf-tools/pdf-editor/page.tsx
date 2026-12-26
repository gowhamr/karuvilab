import { Metadata } from 'next';
import { CATEGORIES } from '@/src/tool-registry';
import { ToolShell } from '@/components/ui/ToolShell';
import { generateToolMetadata } from '@/src/lib/seo';
import { LearningHub, LearningSection } from '@/src/components/els/LearningHub';
import { QuizWidget } from '@/src/components/els/QuizWidget';

import PdfEditorClientWrapper from './PdfEditorClientWrapper';

const toolId = 'pdf-editor';
const cat = CATEGORIES.find(c => c.id === 'pdf');

export const metadata: Metadata = generateToolMetadata(toolId);

export default function Page() {
  return (
    <ToolShell 
      title="PDF Editor"
      description="View and annotate PDF documents. Add text, shapes, signatures, and visual black-out overlays."
      category={cat}
      toolId={toolId}
    >
      <PdfEditorClientWrapper />

      <LearningHub title="Understanding PDF Editing vs Annotating">
        
        <LearningSection type="architecture" title="Why Editing is Hard">
          <p>True PDF "editing" (like deleting or rewriting the original text of a document) is notoriously difficult because PDFs don't store fluid paragraphs of text.</p>
          <p className="mt-2">A PDF stores absolute X/Y coordinates for almost every letter. If you change a word from "cat" to "elephant", the PDF engine has to recalculate the coordinates for the rest of the line and potentially re-flow the entire page, which is highly complex.</p>
        </LearningSection>
        
        <LearningSection type="api" title="The Annotations Array">
          <p>Instead of altering the underlying text stream, most PDF Editors (including this one) rely on <strong>Annotations</strong> (<code>/Annots</code>).</p>
          <p className="mt-2">When you draw a circle or add a text box over a PDF, the original document's content stream is untouched. The editor simply appends an Annotation dictionary to the page object. This acts as a non-destructive, transparent overlay that sits on top of the original canvas.</p>
        </LearningSection>

        <LearningSection type="security" title="Warning: Flattening & Black Out vs True Redaction">
          <p>Because annotations are overlays, if you draw a black rectangle over sensitive text, the underlying text may still be embedded in the file. Anyone who opens the PDF can remove an unflattened overlay to reveal the text underneath.</p>
          <p className="mt-2">When you export from this Editor, annotations are flattened into page content and the <strong>Black Out</strong> tool attempts best-effort text-stream scrubbing. <em>However, KaruviLab does not yet provide a guaranteed cryptographic PDF redaction tool</em>: text inside transformed streams, Form XObjects, embedded images, CID fonts, annotations, or document metadata can still survive. Do not rely on visual black-out overlays alone for legally sensitive or classified redaction.</p>
        </LearningSection>

        <LearningSection type="general" title="Check Your Knowledge" fullWidth>
          <QuizWidget 
            questions={[
              {
                question: "What happens technically when you draw a shape in this PDF Editor?",
                options: [
                  "The shape becomes part of the original image.",
                  "An Annotation dictionary is appended to the page, acting as an overlay.",
                  "The PDF is converted into a Word document.",
                  "The shape replaces the text underneath it."
                ],
                correctIndex: 1,
                explanation: "Annotations are separate objects overlaid on top of the original page contents, meaning they are non-destructive and editable."
              },
              {
                question: "Is drawing a black box over sensitive text enough to secure it?",
                options: [
                  "Yes, it hides the text from everyone.",
                  "No, the original text is still underneath the overlay and can be exposed if the file is not flattened or properly redacted.",
                  "Yes, as long as you save the file.",
                  "No, because the black box will turn transparent when printed."
                ],
                correctIndex: 1,
                explanation: "Annotations are overlays. Without flattening or explicit redaction, the text remains fully intact and searchable in the file's data stream."
              }
            ]}
          />
        </LearningSection>
      </LearningHub>
    </ToolShell>
  );
}
