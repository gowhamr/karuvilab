import type { Metadata } from "next";
import { ALL_TOOLS, CATEGORIES } from "@/src/tool-registry";
import { ToolCard } from "@/components/ToolCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { StructuredData } from "@/src/lib/seo";

export const metadata: Metadata = {
  title: "Calculators — Financial, Date, and Math Tools",
  description: "Free, private online calculators — EMI, SIP, age, compound interest, GST, salary, and more. Core calculators run locally; exchange-rate lookups disclose network use.",
  keywords: ["online calculators", "emi calculator", "sip calculator", "gst calculator", "age calculator", "financial tools"],
  alternates: {
    canonical: "/calculators/",
  },
};

export default function CalculatorsPage() {
  const cat = CATEGORIES.find(c => c.id === "calculators")!;
  const tools = ALL_TOOLS.filter(t => t.category === "calculators");
  
  const groups = tools.reduce((acc, tool) => {
    const sub = tool.subCategory || 'Other';
    if (!acc[sub]) acc[sub] = [];
    acc[sub].push(tool);
    return acc;
  }, {} as Record<string, typeof tools>);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 pt-6 pb-16 space-y-10">
      <StructuredData category={cat} />
      <div className="space-y-3">
        <Breadcrumbs category={cat} />
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-text">{cat.label}</h1>
        <p className="text-text-2 text-base max-w-2xl leading-relaxed">Financial and everyday calculators built for browser execution, with clear disclosures where tools fetch live rates.</p>
      </div>

      <div className="space-y-10">
        {Object.entries(groups).map(([groupName, groupTools]) => (
          <section key={groupName} className="space-y-5">
            <h2 className="text-lg font-medium tracking-tight text-text flex items-center gap-3">
              <span className="w-6 h-px bg-border-strong" aria-hidden="true" />
              <span>{groupName}</span>
            </h2>
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4 min-w-0 max-w-full">
              {groupTools.map(tool => <ToolCard key={tool.id} tool={tool} compact hideCategory />)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
