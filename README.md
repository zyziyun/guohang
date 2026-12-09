# 国行能用吗 · Will my China-market gadget work in the US?

A static reference site in Chinese, English, French and Spanish. It checks 12 China-market products, six rows each, such as account, app, firmware, power, FCC and US warranty. Every row shows a source count and a date: the newest dated source, the day an undated page was checked, or for a row with no source, the day it was searched.

- Data: `research/*.json`, written to the schema in `research/BRIEF.md`. fr and es translations are in `research/i18n/`.
- `npm run gate` runs the day-1 evidence gate.
- `npm run build` builds the color tokens, validates the data, writes `src/core/products.json`, then runs the Astro build.
- `src/core` is platform-free TypeScript: data, verdict logic, search, i18n messages, design tokens and the freshness rules. Any future shell imports it.
- Tests: `npm test` for unit tests, `npm run build && npx playwright test` for e2e. The e2e suite opens every page in all 4 languages with every source list open and, at 320, 360, 375, 768, 1280 and 1440, fails on sideways scroll, text past its box, a break inside a Latin word or number, a Chinese heading or short Chinese label broken inside a word, a heading or label ending on one word that is short or under 60% of the line above, a category tab cut off or a tab row wider than its box, or a split number and unit, range, model name, standard, FCC ID or date. Labels covered: row names, verdicts, card group labels, card titles, legend items, tabs and voltage list names. It also checks body size and 48px tap targets on 7 sample pages.
- Line breaks: `nb()` in `src/core/i18n.ts` ties only short tokens such as "5.1 GHz", "100 到 240 伏", "17 Pro Max", "PD 3.0" and FCC IDs. Latin text uses `overflow-wrap: break-word`, so a word breaks only when it alone is wider than the line. Every zh message string gets word breaks from `zhWords()`, so Chinese headings and short UI text such as the legend, evidence lines, card labels and tabs use `keep-all` and break only between words. `noOrphan()` ties the last two words of a Latin heading or label while the tied run stays short.
- Search: `searchOutcome()` in `src/core/search.ts` is a pure function with unit tests. Its filler words, question particles, row topics, phone, device, drone and voltage word lists are in `src/core/search-words.json`. Product aliases are in `research/*_meta.json`.
- `node scripts/check-freshness.mjs` lists stale policy rows and dead links. A weekly GitHub Action runs it and opens or updates an issue.
- `node scripts/og.mjs` renders the OG cards for every locale and product.
- Colors are Radix Colors scales: teal, slate, green, amber and red. `node scripts/contrast.mjs` checks WCAG contrast for every text and background role, the search field outline at 3:1 and every color the browser would otherwise pick, such as the placeholder.
- IDs and switches live in `src/config/site.ts`, with placeholders only.
- Hosting is Cloudflare Pages at https://guohang.pages.dev. `npm run deploy` builds and uploads with wrangler. `functions/index.ts` sends `/` to a language by the `lang` cookie, then Accept-Language, then en, using `src/core/locale.ts`. `functions/p`, `functions/voltage`, `functions/about` and `functions/privacy` apply the same rule to paths without a language prefix; all four re-export one handler from `src/core/locale.ts`, because Pages routes by file. `public/_redirects` only keeps `/sitemap.xml`.

The information is for reference only. The maker and official sources always win. Nothing here is buying or legal advice.
