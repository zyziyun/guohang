// Merge research/*.json into src/core/products.json, normalize meta and validate every cell.
// Fails the build on any cell that breaks the evidence rules, so bad data never ships.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { counted } from '../src/core/counts.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rdir = join(root, 'research');

export const PRODUCT_ORDER = [
  ['dji-pocket-4', 'dji'], ['dji-pocket-3', 'dji'], ['dji-osmo-360', 'dji'], ['dji-osmo-action', 'dji'],
  ['bambu-a1', 'bambu'], ['bambu-p1s', 'bambu'], ['bambu-p2s', 'bambu'], ['bambu-h2d', 'bambu'],
  ['insta360-x5', 'insta360'], ['xiaomi-home', 'xiaomi'], ['cn-phone-us', 'phone'], ['power-bank-3c', 'powerbank'],
];
export const DEVICE_ROWS = ['account', 'app', 'firmware', 'power', 'radio', 'warranty'];
export const STATUSES = ['works', 'works_with_steps', 'mixed', 'depends', 'no', 'unknown'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const BANNED = /alibaba\.com|reboot-hub|hardreset\.info/i;

function price(p) {
  if (!p) return null;
  const amount = p.value ?? p.price ?? null;
  if (amount == null) return null;
  return { amount, sale: p.sale_price ?? null, note: p.note ?? '', url: p.source_url ?? p.url ?? '', date: p.date ?? '' };
}

export const ACCESS_DATE = '2026-12-08';
// Only a source flagged as a first-hand account counts as an owner report. Forum and GitHub posts that
// are questions, plans or advice fall into "other sources", together with news, reviews and third-party mirrors.
const OWNER_TYPES = new Set(['forum_dp', 'github']);
export const SOURCE_TYPES = ['official', 'forum_dp', 'github', 'news', 'review', 'third_party'];
// Resellers can look official; djiusa.com is run by an authorized reseller, not by DJI.
export const RESELLER_DOMAINS = ['djiusa.com'];
const isOwner = (s) => OWNER_TYPES.has(s.type) && s.owner_report === true;

/** Split research notes out of a source title and tell a real publish date from an access date. */
export function normalizeSource(s) {
  const raw = s.title || '';
  const m = raw.match(/^(.*?)\s*[(（]([^()（）]*)[)）]\s*$/);
  const title = (m ? m[1] : raw).trim();
  const note = m ? m[2] : '';
  // A date equal to the access date is when we looked, not when it was published. Other dates on
  // "undated" pages are real event dates, such as a firmware release, so they stay.
  const undated = s.date === ACCESS_DATE;
  return {
    url: s.url, title, publisher: s.publisher, type: s.type, owner_report: s.owner_report === true, context: s.context === true,
    date: undated ? null : s.date, accessed: undated ? s.date : null,
    fetched: s.fetched !== false, quote: s.quote ?? '',
  };
}

/** One entry per URL. Two quotes from the same page become one item, so counts mean distinct pages. */
export function dedupeSources(list) {
  const byUrl = new Map();
  for (const s of list) {
    const key = s.url.replace(/#.*$/, '').replace(/\/$/, '');
    const prev = byUrl.get(key);
    if (!prev) { byUrl.set(key, { ...s }); continue; }
    if (s.quote && !prev.quote.includes(s.quote)) prev.quote = prev.quote ? `${prev.quote} … ${s.quote}` : s.quote;
    if (s.date && (!prev.date || s.date > prev.date)) prev.date = s.date;
    if (!prev.date && s.accessed) prev.accessed = s.accessed;
    if (prev.date) prev.accessed = null;
    prev.fetched = prev.fetched || s.fetched;
    prev.owner_report = prev.owner_report || s.owner_report;
  }
  return [...byUrl.values()];
}

export function evidence(sources) {
  const e = { owner: 0, official: 0, media: 0 };
  for (const s of sources) {
    // Context sources, such as the FCC Covered List behind a "works" row, are shown but do not count as support.
    if (s.context) continue;
    if (isOwner(s)) e.owner++;
    else if (s.type === 'official') e.official++;
    else e.media++;
  }
  return e;
}

export function validateCell(c) {
  const errs = [];
  const id = `${c.product}/${c.row}`;
  if (!STATUSES.includes(c.status)) errs.push(`${id}: bad status ${c.status}`);
  if (c.inferred && !['spec', 'media', 'global_unit'].includes(c.inferred_basis)) errs.push(`${id}: inferred needs inferred_basis spec, media or global_unit`);
  for (const s of c.sources || []) {
    if (!SOURCE_TYPES.includes(s.type)) errs.push(`${id}: bad source type ${s.type}`);
    if (s.type === 'official' && RESELLER_DOMAINS.some((d) => new URL(s.url).hostname.endsWith(d))) errs.push(`${id}: ${s.url} is a reseller, not official`);
    if (OWNER_TYPES.has(s.type) && typeof s.owner_report !== 'boolean') errs.push(`${id}: ${s.url} needs owner_report true or false`);
  }
  if (!c.summary_zh || !c.summary_en) errs.push(`${id}: missing summary`);
  if (!c.status_label_en !== !c.status_label_zh) errs.push(`${id}: status_label needs both zh and en`);
  for (const s of c.sources || []) {
    if (!/^https?:\/\//.test(s.url || '')) errs.push(`${id}: bad url ${s.url}`);
    if (!DATE.test(s.date || '')) errs.push(`${id}: bad date ${s.date} on ${s.url}`);
    if (BANNED.test(s.url || '')) errs.push(`${id}: banned source ${s.url}`);
  }
  if (c.status !== 'unknown' && !(c.sources || []).some((s) => s.fetched !== false)) {
    errs.push(`${id}: verdict ${c.status} without a fetched source`);
  }
  if (/—/.test((c.summary_zh || '') + (c.summary_en || ''))) errs.push(`${id}: em-dash in summary`);
  return errs;
}

export function build() {
  const files = readdirSync(rdir).filter((f) => f.endsWith('.json'));
  const cells = files.filter((f) => !f.endsWith('_meta.json')).flatMap((f) => JSON.parse(readFileSync(join(rdir, f), 'utf8')));
  const metas = files.filter((f) => f.endsWith('_meta.json')).flatMap((f) => JSON.parse(readFileSync(join(rdir, f), 'utf8')));
  const errors = cells.flatMap(validateCell);
  const tr = {};
  for (const l of ['fr', 'es']) {
    const f = join(rdir, 'i18n', `${l}.json`);
    try { tr[l] = JSON.parse(readFileSync(f, 'utf8')); } catch { errors.push(`missing translation file research/i18n/${l}.json`); tr[l] = {}; }
  }
  // What changed on each page, newest first. Every product needs at least one dated entry in all 4 locales.
  const changelog = JSON.parse(readFileSync(join(rdir, 'history', 'changelog.json'), 'utf8'));
  const products = PRODUCT_ORDER.map(([slug, group]) => {
    const m = metas.find((x) => x.slug === slug);
    if (!m) { errors.push(`${slug}: no meta`); return null; }
    const rows = cells.filter((c) => c.product === slug).map((c) => {
      const sources = dedupeSources((c.sources || []).map(normalizeSource));
      // Dates come from counted sources only, so a background link never sets a row's date.
      const own = counted({ sources });
      const dated = own.map((x) => x.date).filter(Boolean).sort();
      return {
      key: c.row,
      label_zh: c.row_label_zh ?? null,
      label_en: c.row_label_en ?? null,
      // A row-specific verdict line, for rows where the generic "Confirmed not working" would misread the row.
      status_label_zh: c.status_label_zh ?? null,
      status_label_en: c.status_label_en ?? null,
      status: c.status,
      evidence: evidence(sources),
      last_date: dated.at(-1) ?? null,
      checked: own.some((x) => x.accessed) ? ACCESS_DATE : null,
      inferred: !!c.inferred, inferred_basis: c.inferred ? c.inferred_basis : null,
      summary_zh: c.summary_zh, summary_en: c.summary_en,
      steps_zh: c.steps_zh ?? '', steps_en: c.steps_en ?? '',
      sources,
    }; });
    if (group !== 'phone' && group !== 'powerbank') {
      rows.sort((a, b) => DEVICE_ROWS.indexOf(a.key) - DEVICE_ROWS.indexOf(b.key));
    }
    if (rows.length !== 6) errors.push(`${slug}: ${rows.length} rows, expected 6`);
    const i18n = {};
    for (const [l, all] of Object.entries(tr)) {
      const t = all[slug];
      if (!t) { errors.push(`${slug}: no ${l} translation`); continue; }
      for (const r of rows) {
        const x = t.rows?.[r.key];
        if (!x?.summary) errors.push(`${slug}/${r.key}: no ${l} summary`);
        else if (/—/.test(x.summary + (x.steps || ''))) errors.push(`${slug}/${r.key}: em-dash in ${l}`);
        if (r.steps_en && !x?.steps) errors.push(`${slug}/${r.key}: no ${l} steps`);
        if (r.label_en && !x?.label) errors.push(`${slug}/${r.key}: no ${l} label`);
        if (r.status_label_en && !x?.status_label) errors.push(`${slug}/${r.key}: no ${l} status_label`);
      }
      i18n[l] = { name: t.name || m.name_en, tldr: t.tldr, rows: t.rows };
    }
    const changes = changelog[slug] ?? [];
    if (!changes.length) errors.push(`${slug}: no change log entry`);
    for (const c of changes) {
      if (!DATE.test(c.date || '')) errors.push(`${slug}: change log entry with bad date ${c.date}`);
      for (const l of ['zh', 'en', 'fr', 'es']) {
        if (!c[l]) errors.push(`${slug}: change log entry ${c.date} has no ${l} text`);
        else if (/—/.test(c[l])) errors.push(`${slug}: em-dash in change log ${l}`);
      }
    }
    if (changes.some((c, i) => i && c.date > changes[i - 1].date)) errors.push(`${slug}: change log is not newest first`);
    const dates = rows.flatMap((r) => counted(r).map((s) => s.date)).filter(Boolean).sort();
    return {
      slug, group, brand: m.brand, name_zh: m.name_zh, name_en: m.name_en,
      launch_date: m.launch_date ?? null,
      cn_price: price(m.cn_price_cny), us_price: price(m.us_price_usd),
      tldr_zh: m.tldr_zh, tldr_en: m.tldr_en,
      newest_source: dates.at(-1) ?? null,
      // Extra search words, and other models the page is close to but does not cover.
      aliases: m.aliases ?? [], near_aliases: m.near_aliases ?? [],
      // Brand words a compact chip drops from the front of the name: "DJI Osmo Pocket 4" shows as "Osmo Pocket 4".
      brand_prefixes: m.brand_prefixes ?? [],
      rows,
      changes,
      i18n,
    };
  }).filter(Boolean);
  // fr/es were translated from research/i18n/source.json. Any English text that changed since then must be re-translated.
  const snapPath = join(rdir, 'i18n', 'source.json');
  const snap = JSON.parse(readFileSync(snapPath, 'utf8'));
  for (const p of products) {
    const sp = snap[p.slug];
    if (!sp) { errors.push(`${p.slug}: not in translation snapshot`); continue; }
    if (sp.tldr_en !== p.tldr_en) errors.push(`${p.slug}/tldr: English changed since translation`);
    for (const r of p.rows) {
      const sr = sp.rows?.[r.key] || {};
      if ((sr.summary_en || '') !== r.summary_en || (sr.steps_en || '') !== (r.steps_en || '')) errors.push(`${p.slug}/${r.key}: English changed since translation`);
    }
  }
  return { products, errors };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { products, errors } = build();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  writeFileSync(join(root, 'src/core/products.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), products }, null, 1) + '\n');
  console.log(`products.json: ${products.length} products, ${products.reduce((n, p) => n + p.rows.length, 0)} rows`);
}
