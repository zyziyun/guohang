// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://guohang.vercel.app',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      lastmod: new Date('2026-12-08'),
      filter: (page) => !page.includes('/404') && new URL(page).pathname !== '/',
      i18n: { defaultLocale: 'en', locales: { zh: 'zh-CN', en: 'en', fr: 'fr', es: 'es' } },
    }),
  ],
});
