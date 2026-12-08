// Renders public/og.png, one public/og/<slug>.png per product, favicon.ico source PNGs and apple-touch-icon.
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const tokens = JSON.parse(readFileSync(root + 'src/core/tokens.json', 'utf8')).color;
const c = (k) => tokens[k].hex;
const data = JSON.parse(readFileSync(root + 'src/core/products.json', 'utf8'));
const zh = JSON.parse(readFileSync(root + 'src/core/messages/zh.json', 'utf8'));
const dot = { works: c('ok'), works_with_steps: c('warn'), mixed: c('warn'), no: c('no'), unknown: c('mute') };
const glyph = { works: '✓', works_with_steps: '!', mixed: '±', no: '✕', unknown: '?' };
const shell = (inner) => `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:630px;background:${c('bg')};font-family:'PingFang SC','Noto Sans SC',sans-serif;display:flex;align-items:center;justify-content:center;color:${c('ink')}}
.c{width:1100px;height:540px;background:#fff;border-radius:40px;padding:52px 60px;box-sizing:border-box;display:flex;flex-direction:column}
.k{color:${c('acc')};font-weight:800;font-size:28px}
h1{font-size:64px;line-height:1.15;margin:16px 0 6px}
.en{font-size:30px;color:${c('mute')};font-weight:600}
.rows{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 18px;margin-top:auto}
.r{display:flex;align-items:center;gap:12px;font-size:26px;font-weight:700;background:${c('bg')};border-radius:16px;padding:10px 14px}
.i{width:38px;height:38px;border-radius:50%;color:#fff;display:grid;place-items:center;font-weight:900;font-size:22px;flex:none}
.p{border-radius:999px;padding:10px 22px;background:${c('bg')};color:${c('mute')};font-size:26px;font-weight:700}
.row{display:flex;gap:14px;margin-top:auto}
</style></head><body><div class="c">${inner}</div></body></html>`;
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
await pg.setContent(shell(`<div class="k">国行能用吗 · Will my China gadget work in the US</div><h1>国行带回美国<br/>逐项看证据，不猜</h1><div class="row"><span class="p" style="background:${c('no-bg')};color:${c('no')}">DJI Pocket 4 美国无官方销售</span><span class="p">拓竹</span><span class="p">Insta360</span><span class="p">米家</span><span class="p">72 项 · 每项带日期</span></div>`));
await pg.screenshot({ path: root + 'public/og.png' });
mkdirSync(root + 'public/og', { recursive: true });
for (const p of data.products) {
  const rows = p.rows.map((r) => `<div class="r"><span class="i" style="background:${dot[r.status]}">${glyph[r.status]}</span>${r.label_zh ?? zh.rows[r.key]}</div>`).join('');
  await pg.setContent(shell(`<div class="k">国行能用吗 · ${zh.status.short.works} / ${zh.status.short.no} / ${zh.status.short.unknown}，每项带来源</div><h1>${p.name_zh}</h1><div class="en">${p.name_en} · China-market unit in the US</div><div class="rows">${rows}</div>`));
  await pg.screenshot({ path: `${root}public/og/${p.slug}.png` });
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
console.log(`og: 1 site + ${data.products.length} products, icons written`);
