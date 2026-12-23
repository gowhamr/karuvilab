"use client";
import { ToolWorkspace } from "@/components/ui/ToolWorkspace";
import { PdfOrganizer } from "@/src/features/advanced-pdf-editor/components/PdfOrganizer";

export default function ReversePagesClient() {
  return (
    <ToolWorkspace
      layout="stacked"
      input={
        <PdfOrganizer
          mode="reverse"
          toolId="reverse-pages"
          title="Reverse PDF Pages"
          description="Automatically reverse the order of all pages in your PDF."
          actionLabel="Export Reversed PDF"
        />
      }
    />
  );
}
