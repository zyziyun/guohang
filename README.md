# 国行能用吗 · Will my China-market gadget work in the US?

A static reference site in Chinese, English, French and Spanish. It checks 12 China-market products, six rows each, such as account, app, firmware, power, FCC and US warranty. Every row shows a source count and a date: the newest dated source, or the day an undated page was checked.

- Data: `research/*.json`, written to the schema in `research/BRIEF.md`. fr and es translations are in `research/i18n/`.
- `npm run gate` runs the day-1 evidence gate.
- `npm run build` builds the color tokens, validates the data, writes `src/core/products.json`, then runs the Astro build.
- `src/core` is platform-free TypeScript: data, verdict logic, search, i18n messages, design tokens and the freshness rules. Any future shell imports it.
- Tests: `npm test` for unit tests, `npm run build && npx playwright test` for e2e. The e2e suite checks body size, 48px tap targets and horizontal scroll at 375, 768, 1280 and 1440.
- `node scripts/check-freshness.mjs` lists stale policy rows and dead links. A weekly GitHub Action runs it and opens or updates an issue.
- `node scripts/og.mjs` renders the OG cards for every locale and product.
- Colors are Radix Colors scales: teal, slate, green, amber and red. `node scripts/contrast.mjs` checks WCAG contrast.
- IDs and switches live in `src/config/site.ts`, with placeholders only.
- Hosting is Cloudflare Pages at https://guohang.pages.dev. `npm run deploy` builds and uploads with wrangler. `functions/index.ts` sends `/` to a language by the `lang` cookie, then Accept-Language, then en, using `src/core/locale.ts`. `public/_redirects` keeps old URLs on 308.

The information is for reference only. The maker and official sources always win. Nothing here is buying or legal advice.
