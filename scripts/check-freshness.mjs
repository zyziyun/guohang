// Weekly freshness check. Reports policy rows whose newest dated source is older than
// MAX_DAYS and source links that no longer resolve. Writes a markdown report to stdout
// and exits 1 when anything needs a human, so CI can open an issue.
import { readFileSync } from 'node:fs';

// Same threshold and spec rows as the 需复查 badge on the site.
const RULES = JSON.parse(readFileSync(new URL('../src/core/rules.json', import.meta.url)));
const MAX_DAYS = Number(process.env.MAX_DAYS || RULES.recheckDays);
const SPEC_ROWS = new Set(RULES.specRows);
const today = new Date(process.env.TODAY || new Date().toISOString().slice(0, 10));
const { products } = JSON.parse(readFileSync(new URL('../src/core/products.json', import.meta.url)));
const checkLinks = !process.argv.includes('--no-links');

const stale = [];
const urls = new Map();
for (const p of products) {
  for (const r of p.rows) {
    for (const s of r.sources) if (!urls.has(s.url)) urls.set(s.url, `${p.slug}/${r.key}`);
    if (SPEC_ROWS.has(r.key) || r.status === 'unknown') continue;
    const ref = r.last_date || r.checked;
    const age = ref ? Math.floor((today - new Date(ref)) / 864e5) : Infinity;
    if (age > MAX_DAYS) stale.push(`- ${p.slug} / ${r.key}: newest source ${ref ?? 'none'} (${age === Infinity ? 'undated' : age + ' days'})`);
  }
}

const broken = [];
if (checkLinks) {
  const list = [...urls.entries()];
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async ([url, where]) => {
      try {
        const res = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 guohang-freshness' } });
        // 401/403/429 usually mean bot blocking, not a dead page.
        if (res.status === 404 || res.status === 410 || res.status >= 500) broken.push(`- ${where}: ${res.status} ${url}`);
      } catch (e) { broken.push(`- ${where}: ${e.name} ${url}`); }
    }));
  }
}

const out = [`# Freshness report ${today.toISOString().slice(0, 10)}`, '',
  `Policy rows older than ${MAX_DAYS} days: ${stale.length}`, ...stale, '',
  checkLinks ? `Dead or failing links out of ${urls.size}: ${broken.length}` : 'Link check skipped', ...broken, ''];
console.log(out.join('\n'));
process.exit(stale.length || broken.length ? 1 : 0);
