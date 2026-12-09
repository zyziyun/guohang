// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import zeroWidth from './scripts/zw.mjs';
import { SITE } from './src/config/site.ts';
import { readFileSync } from 'node:fs';

// A product page's lastmod is its newest dated source; other pages use the last full review.
const { products } = JSON.parse(readFileSync(new URL('./src/core/products.json', import.meta.url), 'utf8'));
const newest = Object.fromEntries(products.map((p) => [p.slug, p.newest_source]));
const lastmodFor = (url) => new Date(newest[new URL(url).pathname.match(/\/p\/([^/]+)\//)?.[1]] ?? SITE.lastReviewed).toISOString();

export default defineConfig({
  site: 'https://guohang.pages.dev',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    // Swaps the zero-width break marks for <wbr> and no-wrap spans, so copied text is clean.
    zeroWidth(),
    sitemap({
      filter: (page) => !page.includes('/404') && new URL(page).pathname !== '/',
      // The integration emits the 4 locale alternates; add x-default pointing at the English page.
      serialize(item) {
        item.lastmod = lastmodFor(item.url);
        const en = item.links?.find((x) => x.lang === 'en');
        if (en && !item.links.some((x) => x.lang === 'x-default')) item.links.push({ lang: 'x-default', url: en.url });
        return item;
      },
      i18n: { defaultLocale: 'en', locales: { zh: 'zh-CN', en: 'en', fr: 'fr', es: 'es' } },
    }),
  ],
});
