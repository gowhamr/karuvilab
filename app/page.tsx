import { Metadata } from "next";
import HomeClient from "./HomeClient";

export const metadata: Metadata = {
  title: "KaruviLab — Browser Tools for Files, PDFs, Code, and Images",
  description:
    "215 browser tools for files, text, images, PDFs, calculators, and developer workflows. " +
    "Core tools run locally without an account; network utilities state connections.",
  alternates: {
    canonical: "https://karuvilab.com/",
  },
  openGraph: {
    title: "KaruviLab — Browser Tools for Files, PDFs, Code, and Images",
    description:
      "215 browser utilities with a local-first core and no account required.",
    type: "website",
    url: "https://karuvilab.com/",
    siteName: "KaruviLab",
  },
  twitter: {
    card: "summary_large_image",
    title: "KaruviLab — Browser Tools for Files, PDFs, Code, and Images",
    description: "215 browser utilities with a local-first core and no account required.",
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
      <HomeClient />
    </>
  );
}
