// Renders public/og.png, public/og/<lang>.png, one public/og/<lang>/<slug>.png per product and locale, favicon.ico source PNGs and apple-touch-icon.
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { siteCounts } from '../src/core/counts.js';
const root = new URL('..', import.meta.url).pathname;
const tokens = JSON.parse(readFileSync(root + 'src/core/tokens.json', 'utf8')).color;
const c = (k) => tokens[k].hex;
const data = JSON.parse(readFileSync(root + 'src/core/products.json', 'utf8'));
const LOCALES = ['zh', 'en', 'fr', 'es'];
const msg = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(readFileSync(root + `src/core/messages/${l}.json`, 'utf8'))]));
const nRows = siteCounts(data.products).rows;
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// A chip that wraps never leaves one word alone on its second line: the last two words move down together.
// French puts a no-break space before ? ! : ;, so the mark never starts a line either.
const tieLast = (t, max = 18) => {
  const s = t.replace(/ ([?!:;»])/g, '\u00a0$1');
  const i = s.lastIndexOf(' ');
  return i > 0 && s.length - s.lastIndexOf(' ', i - 1) - 1 <= max ? s.slice(0, i) + '\u00a0' + s.slice(i + 1) : s;
};
const dot = { works: c('ok'), works_with_steps: c('warn'), mixed: c('warn'), depends: c('dep'), no: c('no'), unknown: c('mute') };
const glyph = { works: '✓', works_with_steps: '!', mixed: '±', depends: '≈', no: '✕', unknown: '?' };
const FONTS = { zh: "'PingFang SC','Noto Sans SC',sans-serif", other: "system-ui,-apple-system,'Helvetica Neue',sans-serif" };
let ff = FONTS.zh;
const shell = (inner) => `<!doctype html><html><head><meta charset="utf-8"><style>:root{--ff:${ff}}
body{margin:0;width:1200px;height:630px;background:${c('bg')};font-family:var(--ff);display:flex;align-items:center;justify-content:center;color:${c('ink')}}
.c{width:1100px;height:540px;background:#fff;border-radius:40px;padding:52px 60px;box-sizing:border-box;display:flex;flex-direction:column}
.k{color:${c("acc")};font-weight:800;font-size:24px}
h1{font-size:60px;line-height:1.12;margin:16px 0 6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
h1.long{font-size:46px}
h1.site{display:block;font-size:56px}
.en{font-size:30px;color:${c('mute')};font-weight:600;margin-bottom:24px}
.k.one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rows{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 18px;margin-top:auto}
.r{display:flex;align-items:center;gap:12px;font-size:24px;font-weight:700;background:${c('bg')};border-radius:16px;padding:10px 14px;min-width:0}
.r span.t{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.rows.wrap .r span.t{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:21px;line-height:1.2;text-wrap:balance}
.rows.wrap .r{padding:8px 14px}
.i{width:38px;height:38px;border-radius:50%;color:#fff;display:grid;place-items:center;font-weight:900;font-size:22px;flex:none}
.p{white-space:nowrap;border-radius:999px;padding:10px 22px;background:${c('bg')};color:${c('mute')};font-size:26px;font-weight:700}
.row{display:flex;flex-wrap:wrap;gap:14px;margin-top:auto}
.inf{flex:none;font-size:18px;font-weight:800;background:${c('warn-bg')};color:${c('warn-strong')};border-radius:999px;padding:3px 10px;margin-left:auto}
.rows.c2{grid-template-columns:repeat(2,1fr)}
</style></head><body><div class="c">${inner}</div></body></html>`;
// Every chip and title on a card is checked for a last line that holds one word alone, or one or two Chinese characters.
const lone = [];
const loneWords = () => [...document.querySelectorAll('h1, .r span.t, .p')].flatMap((e) => {
  const r = document.createRange(); const tops = new Map();
  const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const n = tw.currentNode; for (let i = 0; i < n.data.length; i++) { r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getClientRects()[0]; if (b) { const t = Math.round(b.top); tops.set(t, (tops.get(t) || '') + n.data[i]); } } }
  const lines = [...tops.keys()].sort((a, b) => a - b).map((t) => tops.get(t).trim());
  if (lines.length < 2) return [];
  const last = lines.at(-1);
  const han = last.replace(/[^一-鿿]/g, '');
  return (han ? han.length <= 2 && !/[A-Za-z0-9]/.test(last) : !/[\s\u00a0]/.test(last)) ? [`"${last}" in "${e.textContent}"`] : [];
});
// Text that does not fit: an ellipsis, a line clamp that hides a line, or a box that runs past the card.
// Widths are measured in the browser, so a Chinese label that is wider than its column counts, whatever its length.
const clipped = () => {
  const card = document.querySelector('.c').getBoundingClientRect();
  return [...document.querySelectorAll('.k, h1, .en, .r, .r span.t, .inf, .p')].flatMap((e) => {
    const b = e.getBoundingClientRect();
    // A line clamp hides lines: the box grows when the clamp is lifted. Tall Chinese glyphs alone do not count.
    let hidden = false;
    if (getComputedStyle(e).webkitLineClamp !== 'none') {
      const h = b.height; const st = e.style.cssText;
      e.style.webkitLineClamp = 'unset'; e.style.display = 'block';
      hidden = e.getBoundingClientRect().height > h + 2;
      e.style.cssText = st;
    }
    const cut = e.scrollWidth > e.clientWidth + 1 || hidden;
    const out = b.right > card.right + 0.5 || b.bottom > card.bottom + 0.5 || b.left < card.left - 0.5;
    return cut || out ? [`"${e.textContent}" ${cut ? 'is cut off' : 'runs past the card'}`] : [];
  });
};
const clips = [];
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
const siteCard = (l) => {
  const M = msg[l];
  return shell(`<div class="k">${esc(M.siteName)}</div><h1 class="site">${M.og.tagline.replace(/ ([?!:;])/g, '\u00a0$1')}</h1><div class="row"><span class="p" style="background:${c('no-bg')};color:${c('no')}">DJI Pocket 4 · ${esc(M.card.notSoldUs)}</span><span class="p">Bambu Lab</span><span class="p">Insta360</span><span class="p">${esc(M.og.chip.replace('{n}', nRows))}</span></div>`);
};
mkdirSync(root + 'public/og', { recursive: true });
ff = FONTS.zh;
await pg.setContent(siteCard('zh'));
await pg.screenshot({ path: root + 'public/og.png' });
for (const l of LOCALES) {
  const M = msg[l];
  ff = l === 'zh' ? FONTS.zh : FONTS.other;
  await pg.setContent(siteCard(l));
  for (const w of await pg.evaluate(loneWords)) lone.push(`${l} site card: ${w}`);
  for (const w of await pg.evaluate(clipped)) clips.push(`${l} site card: ${w}`);
  await pg.screenshot({ path: `${root}public/og/${l}.png` });
  mkdirSync(`${root}public/og/${l}`, { recursive: true });
  for (const p of data.products) {
    const t = p.i18n?.[l];
    const label = (r) => ((l === 'zh' ? r.label_zh : l === 'en' ? r.label_en : t?.rows?.[r.key]?.label) ?? M.rows[r.key] ?? r.key).replace(/EE\. UU\./g, 'EE.\u00a0UU.').replace(/États-Unis/g, 'États\u2011Unis');
    const name = l === 'zh' ? p.name_zh : t?.name ?? p.name_en;
    // An inferred row carries the same tag as on the site, so a share card never shows a bare check for it.
    const rows = p.rows.map((r) => `<div class="r"><span class="i" style="background:${dot[r.status]}">${glyph[r.status]}</span><span class="t">${esc(l === 'zh' ? label(r) : tieLast(label(r)))}</span>${r.inferred ? `<span class="inf">${esc(M.product.inferred)}</span>` : ''}</div>`).join('');
    // Topic pages such as power banks on flights are not "a China-market unit", so they show their category instead.
    const sub = ['phone', 'powerbank', 'xiaomi'].includes(p.group) ? M.groups[p.group] : M.og.sub;
    // Three columns when every label fits on one line, then two, then two with labels on up to two lines.
    // The browser measures each label, so the choice follows the real width of the text, not its character count.
    for (const layout of ['', ' c2', ' c2 wrap']) {
      await pg.setContent(shell(`<div class="k one">${esc(M.siteName)} · ${esc(M.og.sources)}</div><h1 class="${name.length > 28 ? 'long' : ''}">${esc(l === 'zh' ? name : tieLast(name.replace(/États-Unis/g, 'États\u2011Unis'), 24))}</h1><div class="en">${esc(sub)}</div><div class="rows${layout}">${rows}</div>`));
      if (!(await pg.evaluate(clipped)).length) break;
    }
    for (const w of await pg.evaluate(clipped)) clips.push(`${l}/${p.slug}: ${w}`);
    for (const w of await pg.evaluate(loneWords)) lone.push(`${l}/${p.slug}: ${w}`);
    await pg.screenshot({ path: `${root}public/og/${l}/${p.slug}.png` });
  }
}
// Icons from the SVG favicon.
const svg = readFileSync(root + 'public/favicon.svg', 'utf8');
for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-32.png', 32]]) {
  const ip = await b.newPage({ viewport: { width: size, height: size } });
  await ip.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await ip.screenshot({ path: root + 'public/' + name, omitBackground: true });
  await ip.close();
}
await b.close();
// favicon.ico that wraps the 32px PNG (ICO allows embedded PNG).
const png = readFileSync(root + 'public/icon-32.png');
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head.writeUInt8(32, 6); head.writeUInt8(32, 7); head.writeUInt8(0, 8); head.writeUInt8(0, 9);
head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
writeFileSync(root + 'public/favicon.ico', Buffer.concat([head, png]));
if (clips.length) { console.error(`og: text is cut off on ${clips.length} cards\n${clips.join('\n')}`); process.exitCode = 1; }
if (lone.length) { console.error(`og: a line holds one word alone on ${lone.length} cards\n${lone.join('\n')}`); process.exitCode = 1; }
console.log(`og: ${LOCALES.length + 1} site cards + ${data.products.length * LOCALES.length} product cards, icons written`);
