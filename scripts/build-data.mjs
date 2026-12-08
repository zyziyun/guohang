// Merge research/*.json into src/data/products.json, normalize meta and validate every cell.
// Fails the build on any cell that breaks the evidence rules, so bad data never ships.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rdir = join(root, 'research');

export const PRODUCT_ORDER = [
  ['dji-pocket-4', 'dji'], ['dji-pocket-3', 'dji'], ['dji-osmo-360', 'dji'], ['dji-osmo-action', 'dji'],
  ['bambu-a1', 'bambu'], ['bambu-p1s', 'bambu'], ['bambu-p2s', 'bambu'], ['bambu-h2d', 'bambu'],
  ['insta360-x5', 'insta360'], ['xiaomi-home', 'xiaomi'], ['cn-phone-us', 'phone'], ['power-bank-3c', 'powerbank'],
];
export const DEVICE_ROWS = ['account', 'app', 'firmware', 'power', 'radio', 'warranty'];
export const STATUSES = ['works', 'works_with_steps', 'mixed', 'no', 'unknown'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const BANNED = /alibaba\.com|reboot-hub|hardreset\.info/i;

function price(p) {
  if (!p) return null;
  const amount = p.value ?? p.price ?? null;
  if (amount == null) return null;
  return { amount, sale: p.sale_price ?? null, note: p.note ?? '', url: p.source_url ?? p.url ?? '', date: p.date ?? '' };
}

export function validateCell(c) {
  const errs = [];
  const id = `${c.product}/${c.row}`;
  if (!STATUSES.includes(c.status)) errs.push(`${id}: bad status ${c.status}`);
  if (!c.summary_zh || !c.summary_en) errs.push(`${id}: missing summary`);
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
  const products = PRODUCT_ORDER.map(([slug, group]) => {
    const m = metas.find((x) => x.slug === slug);
    if (!m) { errors.push(`${slug}: no meta`); return null; }
    const rows = cells.filter((c) => c.product === slug).map((c) => ({
      key: c.row,
      label_zh: c.row_label_zh ?? null,
      label_en: c.row_label_en ?? null,
      status: c.status,
      count: c.confirm_count ?? 0,
      last_date: c.last_date ?? null,
      inferred: !!c.inferred,
      summary_zh: c.summary_zh, summary_en: c.summary_en,
      steps_zh: c.steps_zh ?? '', steps_en: c.steps_en ?? '',
      sources: (c.sources || []).map((s) => ({ url: s.url, title: s.title, publisher: s.publisher, type: s.type, date: s.date, fetched: s.fetched !== false, quote: s.quote ?? '' })),
    }));
    if (group !== 'phone' && group !== 'powerbank') {
      rows.sort((a, b) => DEVICE_ROWS.indexOf(a.key) - DEVICE_ROWS.indexOf(b.key));
    }
    if (rows.length !== 6) errors.push(`${slug}: ${rows.length} rows, expected 6`);
    const dates = rows.flatMap((r) => r.sources.map((s) => s.date)).sort();
    return {
      slug, group, brand: m.brand, name_zh: m.name_zh, name_en: m.name_en,
      launch_date: m.launch_date ?? null,
      cn_price: price(m.cn_price_cny), us_price: price(m.us_price_usd),
      tldr_zh: m.tldr_zh, tldr_en: m.tldr_en,
      newest_source: dates.at(-1) ?? null,
      rows,
    };
  }).filter(Boolean);
  return { products, errors };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { products, errors } = build();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  writeFileSync(join(root, 'src/data/products.json'), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), products }, null, 1) + '\n');
  console.log(`products.json: ${products.length} products, ${products.reduce((n, p) => n + p.rows.length, 0)} rows`);
}
