import { Metadata } from "next";
import { StructuredData } from "@/src/lib/seo";
import { TOOL_COUNT } from "@/src/shell-registry";
import HomeClient from "./HomeClient";

export const metadata: Metadata = {
  title: "KaruviLab — Browser Tools for Files, PDFs, Code, and Images",
  description:
    `${TOOL_COUNT} browser tools for PDFs, images, code, and math. Core utilities run locally with zero uploads or accounts; network tools state connections.`,
  alternates: {
    canonical: "https://karuvilab.com/",
  },
  openGraph: {
    title: "KaruviLab — Browser Tools for Files, PDFs, Code, and Images",
    description:
      `${TOOL_COUNT} browser utilities with a local-first core and no account required.`,
    type: "website",
    url: "https://karuvilab.com/",
    siteName: "KaruviLab",
    images: [
      {
        url: "https://karuvilab.com/og-image.webp",
        width: 1200,
        height: 630,
        alt: "KaruviLab",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "KaruviLab — Browser Tools for Files, PDFs, Code, and Images",
    description: `${TOOL_COUNT} browser utilities with a local-first core and no account required.`,
    images: ["https://karuvilab.com/og-image.webp"],
  },
  keywords: [
    "browser tools",
    "free online tools",
    "pdf tools",
    "image tools",
    "privacy tools",
    "local file processing",
    "no upload tools",
  ],
};

export default function Home() {
  return (
    <>
      <StructuredData />
      <HomeClient />
    </>
  );
}
