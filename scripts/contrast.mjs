// Checks text/background pairs used by the site against WCAG, using the Radix hex values.
import { readFileSync } from 'node:fs';
const hex = {};
for (const c of ['slate', 'teal', 'green', 'amber', 'red']) {
  const css = readFileSync(new URL(`../node_modules/@radix-ui/colors/${c}.css`, import.meta.url), 'utf8').split('@supports')[0];
  for (const [, k, v] of css.matchAll(/--([a-z]+-\d+):\s*(#[0-9a-f]{6})/g)) hex[k] = v;
}
hex.white = '#ffffff';
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(hex[a]), lum(hex[b])].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const PAIRS = [
  ['slate-12', 'white', 4.5], ['slate-12', 'slate-3', 4.5], ['slate-11', 'white', 4.5], ['slate-11', 'slate-3', 4.5],
  ['teal-11', 'white', 4.5], ['white', 'teal-11', 4.5], ['teal-12', 'slate-3', 4.5], ['slate-12', 'teal-3', 4.5],
  ['green-11', 'white', 4.5], ['amber-11', 'white', 4.5], ['red-11', 'white', 4.5], ['red-11', 'red-3', 4.5], ['amber-12', 'amber-3', 4.5], ['slate-12', 'slate-6', 3],
  ['white', 'green-11', 3], ['white', 'amber-11', 3], ['white', 'red-11', 3], ['white', 'slate-11', 3],
];
let bad = 0;
for (const [fg, bg, min] of PAIRS) { const r = ratio(fg, bg); if (r < min) bad++; console.log(`${fg} on ${bg}: ${r.toFixed(2)} ${r >= min ? 'ok' : 'FAIL'} (min ${min})`); }
process.exit(bad ? 1 : 0);
