// After fr/es are updated, record the English they were translated from.
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build-data.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = {};
for (const p of build().products) {
  out[p.slug] = { name_en: p.name_en, tldr_en: p.tldr_en, tldr_zh: p.tldr_zh, rows: Object.fromEntries(p.rows.map((r) => [r.key, Object.fromEntries(Object.entries({ label_en: r.label_en, summary_en: r.summary_en, steps_en: r.steps_en, summary_zh: r.summary_zh }).filter(([, v]) => v))])) };
}
writeFileSync(join(root, 'research/i18n/source.json'), JSON.stringify(out, null, 1));
console.log('snapshot written');
