"use client";

import { useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';

import ImageSeoClient from './components/ImageSeoClient';
import MetaTagsGeneratorClient from './components/MetaTagsGeneratorClient';
import OgPreviewClient from './components/OgPreviewClient';
import RobotsTxtBuilderClient from './components/RobotsTxtBuilderClient';
import SeoTitleTesterClient from './components/SeoTitleTesterClient';
import SitemapGeneratorClient from './components/SitemapGeneratorClient';
import SlugGeneratorClient from './components/SlugGeneratorClient';
import LlmsTxtGeneratorClient from '@/app/(tools)/developer-tools/llms-txt-generator/ToolClient';

const tabs = [
  { id: 'meta-tags', label: 'Meta Tags' },
  { id: 'robots', label: 'Robots.txt' },
  { id: 'sitemap', label: 'Sitemap' },
  { id: 'image-seo', label: 'Image SEO' },
  { id: 'slug', label: 'Slug Generator' },
  { id: 'og-preview', label: 'OG Preview' },
  { id: 'seo-title', label: 'SERP Tester' },
  { id: 'llms-txt', label: 'LLMs.txt' },
];

export default function SeoToolsClient() {
  const [activeTab, setActiveTab] = useState(tabs[0]?.id || 'meta-tags');

  return (
    <div className="space-y-8">
      {/* Tab Navigation */}
      <div className="flex overflow-x-auto hide-scrollbar gap-2 pb-2" role="tablist" aria-label="SEO utilities">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`seo-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`seo-panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-11 whitespace-nowrap px-4 py-2 rounded-xl text-sm font-bold transition-all relative ${
              activeTab === tab.id
                ? 'text-white'
                : 'text-text-3 hover:bg-hover hover:text-text'
            }`}
          >
            {activeTab === tab.id && (
              <m.div
                layoutId="seoTabsBg"
                className="absolute inset-0 bg-primary rounded-xl z-base"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-content">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Render Active Tool */}
      <AnimatePresence mode="wait">
        <m.div
          key={activeTab}
          role="tabpanel"
          id={`seo-panel-${activeTab}`}
          aria-labelledby={`seo-tab-${activeTab}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'meta-tags' && <MetaTagsGeneratorClient />}
          {activeTab === 'robots' && <RobotsTxtBuilderClient />}
          {activeTab === 'sitemap' && <SitemapGeneratorClient />}
          {activeTab === 'image-seo' && <ImageSeoClient />}
          {activeTab === 'slug' && <SlugGeneratorClient />}
          {activeTab === 'og-preview' && <OgPreviewClient />}
          {activeTab === 'seo-title' && <SeoTitleTesterClient />}
          {activeTab === 'llms-txt' && <LlmsTxtGeneratorClient />}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
