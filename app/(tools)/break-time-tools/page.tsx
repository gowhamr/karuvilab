import type { Metadata } from "next";
import { ALL_TOOLS, CATEGORIES } from "@/src/tool-registry";
import { ToolCard } from "@/components/ToolCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { StructuredData } from "@/src/lib/seo";

export const metadata: Metadata = {
  title: "Break Time — Brain-Training Games & Focus Breaks",
  description:
    "Five-minute brain breaks including Tic-Tac-Toe, 2048, Memory Match, Sudoku, Minesweeper, and Snake. Offline-ready browser games with zero ads or accounts.",
  keywords: ["break time", "games", "brain training", "tic tac toe", "2048", "memory match", "offline games"],
  alternates: {
    canonical: "/break-time-tools/",
  },
};

export default function BreakTimePage() {
  const cat = CATEGORIES.find((c) => c.id === "break-time")!;
  const tools = ALL_TOOLS
    .filter((t) => t.category === "break-time")
    .sort((a, b) => (b.priority || 0.5) - (a.priority || 0.5));
    
  // Group tools by subCategory
  const toolsBySubCategory = tools.reduce((acc, tool) => {
    const subCat = tool.subCategory || "Other";
    if (!acc[subCat]) acc[subCat] = [];
    acc[subCat].push(tool);
    return acc;
  }, {} as Record<string, typeof tools>);

  // Define a nice order for subcategories
  const subCategoryOrder = ["Games", "Puzzles", "Brain Training", "Skill Tests", "Word Games", "Other"];
  
  const sortedSubCategories = Object.keys(toolsBySubCategory).sort((a, b) => {
    const idxA = subCategoryOrder.indexOf(a);
    const idxB = subCategoryOrder.indexOf(b);
    if (idxA === -1 && idxB === -1) return a.localeCompare(b);
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-16 space-y-10">
      <StructuredData category={cat} />
      <div className="space-y-3">
        <Breadcrumbs category={cat} />
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-text">{cat.label}</h1>
        <p className="text-text-2 text-base max-w-2xl leading-relaxed">{cat.description}</p>
      </div>
      
      <div className="space-y-10">
        {sortedSubCategories.map((subCat) => {
          const categoryTools = toolsBySubCategory[subCat];
          if (!categoryTools || categoryTools.length === 0) return null;
          
          return (
            <section key={subCat} className="space-y-5">
              <h2 className="text-lg font-medium tracking-tight text-text flex items-center gap-3">
                <span className="w-6 h-px bg-border-strong" aria-hidden="true" />
                <span>{subCat}</span>
              </h2>
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4 min-w-0 max-w-full">
                {categoryTools.map((tool) => (
                  <ToolCard key={tool.id} tool={tool} compact hideCategory />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
