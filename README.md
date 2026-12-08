# 国行能用吗 · Will my China-market gadget work in the US?

A bilingual static site. It checks 12 China-market products in six rows each: account, app, firmware, power, FCC and US warranty. Every row carries dated sources.

- Data: `research/*.json`, written to the schema in `research/BRIEF.md`.
- `npm run gate` runs the day-1 evidence gate.
- `npm run build` validates the data, writes `src/data/products.json`, then runs the Astro build.
- Tests: `npm test` for unit tests. `npm run build && npx playwright test` for e2e tests, which include size and tap-target checks at 4 widths.
- Colors are Radix Colors scales: teal, slate, green, amber and red. `node scripts/contrast.mjs` checks WCAG contrast.
- IDs and switches are in `src/config/site.ts`, with placeholders only.

The information is for reference only. The maker and official sources always win. Nothing here is buying or legal advice.
