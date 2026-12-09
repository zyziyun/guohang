// Weekly freshness check. Reports policy rows whose newest dated source is older than MAX_DAYS, links that are
// gone (404 or 410), server errors, and links this runner could not reach, each in its own list. Links cover row
// sources plus the other links a page shows: price links, URLs inside steps and note links.
// Writes a markdown report to stdout and exits 1 when a row is stale or a link is dead, so CI can open an issue.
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
// Links on the pages that are not row sources: price links, URLs written inside steps and note links.
// They are checked the same way and reported apart, so a dead price link never hides among the sources.
const pageLinks = new Map();
const NOTES = JSON.parse(readFileSync(new URL('../src/core/notes.json', import.meta.url))).notes;
const URL_IN_TEXT = /https?:\/\/[^\s，。；、)）]*[^\s，。；、)）.,;:]/g;
const addPage = (url, where) => { if (url && !urls.has(url) && !pageLinks.has(url)) pageLinks.set(url, where); };
for (const p of products) {
  for (const r of p.rows) {
    for (const s of r.sources) if (!urls.has(s.url)) urls.set(s.url, `${p.slug}/${r.key}`);
    if (SPEC_ROWS.has(r.key) || r.status === 'unknown') continue;
    const ref = r.last_date || r.checked;
    const age = ref ? Math.floor((today - new Date(ref)) / 864e5) : Infinity;
    if (age > MAX_DAYS) stale.push(`- ${p.slug} / ${r.key}: newest source ${ref ?? 'none'} (${age === Infinity ? 'undated' : age + ' days'})`);
  }
}

for (const p of products) {
  for (const [k, pr] of [['cn price', p.cn_price], ['us price', p.us_price]]) if (pr?.url) addPage(pr.url, `${p.slug} ${k}`);
  for (const r of p.rows) {
    const texts = [r.steps_zh, r.steps_en, ...Object.values(p.i18n || {}).map((t) => t.rows?.[r.key]?.steps)];
    for (const t of texts) for (const u of (t || '').match(URL_IN_TEXT) || []) addPage(u, `${p.slug}/${r.key} steps`);
  }
  for (const l of NOTES[p.slug]?.links || []) addPage(l.url, `${p.slug} note`);
}
for (const [u, w] of pageLinks) urls.set(u, w);

// Dead means the server answered that the page is gone: HTTP 404 or 410. A network error is not proof of that,
// so it is retried with backoff and then reported apart as unreachable: DNS, connect, reset or timeout.
const dead = [];
const serverErr = [];
const unreachable = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BACKOFF = [0, 2000, 6000];
async function probe(url) {
  let last;
  for (const wait of BACKOFF) {
    if (wait) await sleep(wait);
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 guohang-freshness' } });
      // 401/403/429 usually mean bot blocking, not a dead page.
      if (res.status === 404 || res.status === 410) return { kind: 'dead', detail: String(res.status) };
      if (res.status >= 500) { last = { kind: 'server', detail: String(res.status) }; continue; }
      return { kind: 'ok' };
    } catch (e) {
      const code = e.cause?.code || e.cause?.name || e.name;
      // A host this runner cannot resolve will not resolve on a retry either.
      if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return { kind: 'unreachable', detail: `DNS ${code}` };
      last = { kind: 'unreachable', detail: code };
    }
  }
  return last;
}
if (checkLinks) {
  const list = [...urls.entries()];
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async ([url, where]) => {
      const r = await probe(url);
      const line = `- ${where}${pageLinks.has(url) ? ' (page link)' : ''}: ${r.detail} ${url}`;
      if (r.kind === 'dead') dead.push(line);
      else if (r.kind === 'server') serverErr.push(line);
      else if (r.kind === 'unreachable') unreachable.push({ line, host: new URL(url).hostname });
    }));
  }
}
// A host whose every link is unreachable is listed once, as a host this runner cannot reach, not as dead links.
const byHost = new Map();
for (const [url] of urls) { const h = new URL(url).hostname; byHost.set(h, (byHost.get(h) || 0) + 1); }
const failHosts = new Map();
for (const u of unreachable) failHosts.set(u.host, (failHosts.get(u.host) || 0) + 1);
const wholeHosts = [...failHosts].filter(([h, n]) => n === byHost.get(h)).map(([h, n]) => `- ${h}: ${n === 1 ? 'its one link is' : `all ${n} links are`} unreachable from this runner`);
const looseLinks = unreachable.filter((u) => failHosts.get(u.host) !== byHost.get(u.host)).map((u) => u.line);

const out = [`# Freshness report ${today.toISOString().slice(0, 10)}`, '',
  `Policy rows older than ${MAX_DAYS} days: ${stale.length}`, ...stale, ''];
if (checkLinks) out.push(
  `Links checked: ${urls.size}, ${urls.size - pageLinks.size} row sources and ${pageLinks.size} page links: prices, steps and notes. Network errors were retried ${BACKOFF.length - 1} times with backoff.`, '',
  `Dead links, HTTP 404 or 410: ${dead.length}`, ...dead, '',
  `Server errors after retries, HTTP 5xx: ${serverErr.length}`, ...serverErr, '',
  `Unreachable from this runner, not counted as dead: ${unreachable.length}`, ...wholeHosts, ...looseLinks, '');
else out.push('Link check skipped', '');
console.log(out.join('\n'));
// Only what needs a human fails the run: a stale policy row or a page that is gone.
process.exit(stale.length || dead.length ? 1 : 0);
