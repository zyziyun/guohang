// Checks every text/background role pair the site uses against WCAG, in light and dark, from src/core/tokens.json.
import { readFileSync } from 'node:fs';
const tokens = JSON.parse(readFileSync(new URL('../src/core/tokens.json', import.meta.url), 'utf8'));
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const PAIRS = [
  ['ink', 'card', 4.5], ['ink', 'bg', 4.5], ['mute', 'card', 4.5], ['mute', 'bg', 4.5], ['acc', 'card', 4.5], ['acc-ink', 'acc', 4.5],
  ['acc-strong', 'bg', 4.5, 'eyebrow, crumb and links on the grey page'], ['ink', 'acc-soft', 4.5], ['acc-ink', 'ink', 4.5], ['ok', 'card', 4.5], ['warn', 'card', 4.5], ['no', 'card', 4.5],
  ['no', 'no-bg', 4.5], ['warn-strong', 'card', 4.5], ['warn-strong', 'warn-bg', 4.5], ['ink', 'soft', 3],
  // Source links sit on the grey list items, so they use teal-12; teal-11 there is 4.01:1.
  ['acc-strong', 'bg', 4.5, 'source links in .srclist'],
  ['acc-ink', 'ok', 3], ['acc-ink', 'warn', 3], ['acc-ink', 'no', 3], ['acc-ink', 'unk', 3], ['dep', 'card', 4.5, 'depends verdict text'], ['acc-ink', 'dep', 3, 'depends icon'],
  // Colors the browser would pick on its own, each replaced by a token and checked here.
  ['mute', 'bg', 4.5, 'search placeholder on the idle field, ::placeholder'],
  ['mute', 'card', 4.5, 'search placeholder on the focused field and report form placeholders'],
  ['ink', 'bg', 4.5, 'typed search text, color set on the input'],
  ['ink', 'card', 4.5, 'typed text in report form fields'],
  ['line', 'card', 3, 'search field outline against the hero card'],
  ['line', 'bg', 3, 'search field outline against the field fill'],
  ['acc', 'card', 3, 'focused search field outline and focus rings on cards'],
  ['acc', 'bg', 3, 'focus rings on the grey page'],
  ['card', 'acc', 3, 'report form field edge on the teal panel'],
  ['acc-strong', 'card', 4.5, 'jump button text on the hero card'],
];
let bad = 0;
for (const [mode, set] of [['light', tokens.color], ['dark', tokens.colorDark]]) {
  const ratio = (a, b) => { const [x, y] = [lum(set[a].hex), lum(set[b].hex)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [fg, bg, min, where] of PAIRS) {
    const r = ratio(fg, bg);
    if (r < min) bad++;
    console.log(`${mode} ${fg} on ${bg}: ${r.toFixed(2)} ${r >= min ? 'ok' : 'FAIL'} (min ${min})${where ? ` ${where}` : ''}`);
  }
}
console.log(`${PAIRS.length * 2} pairs, ${bad} failing`);
process.exit(bad ? 1 : 0);
