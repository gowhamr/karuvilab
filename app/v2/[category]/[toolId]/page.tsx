// app/v2/[category]/[toolId]/page.tsx
import { notFound } from "next/navigation";
import { toolConfigMap, ALL_TOOL_CONFIGS } from "@/src/tool-engine/registry";
import V2ToolClientWrapper from "./V2ToolClientWrapper";
import { Metadata } from "next";

interface PageProps {
  params: Promise<{
    category: string;
    toolId: string;
  }>;
}

export async function generateStaticParams() {
  return ALL_TOOL_CONFIGS.map((config) => ({
    category: config.category,
    toolId: config.id,
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category, toolId } = await params;
  const config = toolConfigMap.get(toolId);
  
  if (!config) return {};

  return {
    title: config.seo.title,
    description: config.seo.description,
    keywords: config.seo.keywords,
    alternates: { canonical: `https://karuvilab.com/v2/${category}/${toolId}/` },
    robots: { index: false, follow: false },
  };
}

export default async function ToolEnginePage({ params }: PageProps) {
  const { toolId } = await params;
  const config = toolConfigMap.get(toolId);

  if (!config) {
    notFound();
  }

  return <V2ToolClientWrapper toolId={toolId} />;
}
