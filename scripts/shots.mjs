import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
// Usage: node scripts/shots.mjs [distDir] [outDir] [routesJson]. Defaults shoot the zh home and the Pocket 4 page.
import { mkdirSync } from 'node:fs';
const root = process.argv[2] ?? 'dist', out = process.argv[3] ?? '/tmp/guohang-shots';
const routes = JSON.parse(process.argv[4] ?? '[["home-zh","/zh/"],["pocket4-zh","/zh/p/dji-pocket-4/"]]');
mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.json': 'application/json' };
const srv = createServer((q, r) => { let p = join(root, decodeURIComponent(q.url.split('?')[0])); if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html'); if (!existsSync(p)) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); r.end(readFileSync(p)); }).listen(4391);
const b = await chromium.launch();
for (const [name, route] of routes) for (const w of [375, 1440]) {
  const pg = await b.newPage({ viewport: { width: w, height: w === 375 ? 812 : 900 }, deviceScaleFactor: 1 });
  await pg.goto('http://localhost:4391' + route); await pg.screenshot({ path: `${out}/${name}_${w}.png`, fullPage: true }); await pg.close();
}
await b.close(); srv.close();
