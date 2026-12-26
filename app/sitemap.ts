import { MetadataRoute } from 'next';
import { ALL_TOOLS, CATEGORIES, matchesToolCategory } from '@/src/tool-registry';
import { articles } from '@/src/content/blog/articles';
import { getArticleMetadata } from '@/src/content/blog/utils';

const BASE_URL = 'https://karuvilab.com';
const DEFAULT_LAST_MODIFIED = new Date('2026-08-31T00:00:00.000Z');

export const dynamic = 'force-static';

function parseDateSafe(value?: string | null): Date {
  if (!value) return DEFAULT_LAST_MODIFIED;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? DEFAULT_LAST_MODIFIED : parsed;
}

/**
 * Generates a single, comprehensive sitemap for all KaruviLab pages.
 * Consolidating into one file for simplicity and reliability.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  // 1. Static Pages
  const staticPages: MetadataRoute.Sitemap = [
    '',
    '/about',
    '/affiliate-disclosure',
    '/help',
    '/privacy',
    '/cookies',
    '/terms',
    '/disclaimer',
    '/contact',
    '/all-tools',
    '/blog',
  ].map(route => ({
    url: `${BASE_URL}${route}/`,
    lastModified: DEFAULT_LAST_MODIFIED,
    changeFrequency: 'monthly',
    priority: route === '' ? 1.0 : 0.8,
  }));

  // 2. Category Hubs
  const categoryPages: MetadataRoute.Sitemap = CATEGORIES.map(cat => {
    const catDates = ALL_TOOLS
      .filter(t => matchesToolCategory(t, cat.id))
      .map(t => parseDateSafe(t.lastUpdated || t.lastAdded).getTime());
    const latestCatDate = catDates.length > 0 ? new Date(Math.max(...catDates)) : DEFAULT_LAST_MODIFIED;
    return {
      url: `${BASE_URL}/${cat.href.replace(/^\/+|\/+$/g, '')}/`,
      lastModified: latestCatDate,
      changeFrequency: 'monthly',
      priority: 0.9,
    };
  });

  // 3. Individual Tools
  const toolPages: MetadataRoute.Sitemap = ALL_TOOLS
    .map(tool => ({
    url: `${BASE_URL}/${tool.href.replace(/^\/+|\/+$/g, '')}/`,
    lastModified: parseDateSafe(tool.lastUpdated || tool.lastAdded),
    changeFrequency: 'monthly',
    priority: tool.category === 'break-time' ? 0.5 : (tool.priority || 0.8),
  }));

  // 4. Blog Articles
  const blogPages: MetadataRoute.Sitemap = Object.entries(articles).map(([slug, article]) => {
    const meta = getArticleMetadata(slug, article);
    return {
      url: `${BASE_URL}/blog/${slug}/`,
      lastModified: new Date(meta.isoDate),
      changeFrequency: 'monthly',
      priority: 0.7,
    };
  });

  return [...staticPages, ...categoryPages, ...toolPages, ...blogPages];
}
