// Renders public/og.png (1200x630) with Playwright.
import { chromium } from '@playwright/test';
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:630px;background:#f0f0f3;font-family:'PingFang SC','Noto Sans SC',sans-serif;display:flex;align-items:center;justify-content:center}
.c{width:1080px;height:510px;background:#fff;border-radius:40px;padding:56px 64px;box-sizing:border-box;display:flex;flex-direction:column}
.k{color:#008573;font-weight:800;font-size:30px}
h1{font-size:70px;line-height:1.2;margin:18px 0 0;color:#1c2024}
.row{display:flex;gap:14px;margin-top:auto;font-size:26px;font-weight:700}
.p{border-radius:999px;padding:10px 22px;background:#f0f0f3;color:#60646c}
.n{background:#feebec;color:#ce2c31}
</style></head><body><div class="c">
<div class="k">国行能用吗 · Will my China gadget work in the US</div>
<h1>国行带回美国<br/>逐项看证据，不猜</h1>
<div class="row"><span class="p n">DJI Pocket 4 美国无官方销售</span><span class="p">拓竹</span><span class="p">Insta360</span><span class="p">米家</span><span class="p">72 项 · 每项带日期</span></div>
</div></body></html>`;
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
await pg.setContent(html);
await pg.screenshot({ path: new URL('../public/og.png', import.meta.url).pathname });
await b.close();
console.log('wrote public/og.png');
