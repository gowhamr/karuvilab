import type { Metadata } from "next";
import { TOOL_COUNT } from "@/src/shell-registry";

const siteConfig = {
  name: "KaruviLab",
  fullName: "KaruviLab",
  description: `KaruviLab — ${TOOL_COUNT} browser utilities for files, PDFs, images, code, and math. Core tools run locally without accounts; network tools disclose links.`,
  url: "https://karuvilab.com",
  ogImage: "https://karuvilab.com/og-image.webp",
  links: {
    twitter: "https://twitter.com/karuvilab",
    github: "https://github.com/karuvilab",
  },
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.name + " — Browser Tools for Files, Code, and Media",
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: [
    "KaruviLab",
    "online tools",
    "privacy first",
    "browser tools",
    "developer tools",
    "pdf tools",
    "image tools",
    "calculators",
    "no-upload tools",
    "client-side processing"
  ],
  authors: [{ name: "KaruviLab", url: siteConfig.url }],
  creator: "KaruviLab",
  publisher: "KaruviLab",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    title: siteConfig.name + " — Browser Tools for Files, Code, and Media",
    description: siteConfig.description,
    siteName: siteConfig.name,
    images: [
      {
        url: siteConfig.ogImage,
        width: 1200,
        height: 630,
        alt: siteConfig.name,
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name + " — Browser Tools for Files, Code, and Media",
    description: siteConfig.description,
    images: [siteConfig.ogImage],
    creator: "@karuvilab",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: siteConfig.fullName,
  },
  manifest: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/manifest.json`,
};

// basePath is automatically applied by Next.js to metadata properties like manifest

