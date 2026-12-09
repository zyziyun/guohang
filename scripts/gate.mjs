// Day-1 gate from judge/round1.md: every cell needs a dated, fetched source.
// Pass rule: at least 60% of all cells sourced overall, a product passes at 4 of 6,
// and at least 6 products must pass or the product is killed.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'research');
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isSourced(cell) {
  // A background source, flagged context, is shown on the page but backs nothing, so it does not make a cell sourced.
  return (cell.sources || []).some(
    (s) => !s.context && s.url && /^https?:\/\//.test(s.url) && DATE.test(s.date || '') && s.fetched !== false,
  );
}

// Strict: a cell counts only if it is sourced AND gives an answer, not "unknown".
export function isAnswered(cell) {
  return isSourced(cell) && cell.status !== 'unknown';
}

export function gate(cells) {
  const byProduct = new Map();
  for (const c of cells) {
    if (!byProduct.has(c.product)) byProduct.set(c.product, []);
    byProduct.get(c.product).push(c);
  }
  const products = [...byProduct.entries()].map(([slug, list]) => {
    const sourced = list.filter(isSourced).length;
    const answered = list.filter(isAnswered).length;
    return { slug, cells: list.length, sourced, answered, pass: answered >= 4 };
  });
  const total = cells.length;
  const sourced = cells.filter(isSourced).length;
  const answered = cells.filter(isAnswered).length;
  const passing = products.filter((p) => p.pass).length;
  const ratio = total ? answered / total : 0;
  let verdict = 'PASS';
  if (passing < 6) verdict = 'KILL';
  else if (ratio < 0.6) verdict = 'CUT';
  return { total, sourced, answered, ratio, products, passing, verdict };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('_meta.json'));
  const cells = files.flatMap((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  const r = gate(cells);
  console.log('| product | cells | sourced | answered | pass at 4 answered |\n|---|---|---|---|---|');
  for (const p of r.products) console.log(`| ${p.slug} | ${p.cells} | ${p.sourced} | ${p.answered} | ${p.pass ? 'yes' : 'no'} |`);
  console.log(`\nSourced ${r.sourced}/${r.total}. Answered with a source ${r.answered}/${r.total} = ${(r.ratio * 100).toFixed(1)}%. Products passing: ${r.passing} of ${r.products.length}. Verdict: ${r.verdict}`);
}
