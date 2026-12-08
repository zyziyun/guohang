// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { SITE } from './src/config/site.ts';

export default defineConfig({
  site: 'https://guohang.vercel.app',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/404') && new URL(page).pathname !== '/',
      // The integration emits the 4 locale alternates; add x-default pointing at the English page.
      serialize(item) {
        // Every page changes when the data is reviewed, so lastmod is the last full review date.
        item.lastmod = new Date(SITE.lastReviewed).toISOString();
        const en = item.links?.find((x) => x.lang === 'en');
        if (en && !item.links.some((x) => x.lang === 'x-default')) item.links.push({ lang: 'x-default', url: en.url });
        return item;
      },
      i18n: { defaultLocale: 'en', locales: { zh: 'zh-CN', en: 'en', fr: 'fr', es: 'es' } },
    }),
  ],
});
