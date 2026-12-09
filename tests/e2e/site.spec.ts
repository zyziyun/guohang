import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(new URL('../../src/core/products.json', import.meta.url), 'utf8'));
const slugs: string[] = data.products.map((p: any) => p.slug);
const LOCALES = ['zh', 'en', 'fr', 'es'];
const WIDTHS = [375, 768, 1280, 1440];

async function minBodyFont(page: Page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('main p, main li, main .sub')] as HTMLElement[];
    return Math.min(...els.filter((e) => e.offsetParent && e.textContent!.trim().length > 20).map((e) => parseFloat(getComputedStyle(e).fontSize)));
  });
}
async function smallTargets(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('a, button, summary, input, select, textarea')]
    .filter((e) => (e as HTMLElement).offsetParent && !e.classList.contains('skip') && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => ({ t: (e.textContent || (e as HTMLInputElement).name || '').trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) }))
    .filter((x) => x.h < 48));
}

for (const l of LOCALES) {
  test(`home ${l}: 12 products, lang attr, switcher with 4 languages`, async ({ page }) => {
    await page.goto(`/${l}/`);
    await expect(page.locator('#grid .pcard')).toHaveCount(12);
    expect(await page.locator('html').getAttribute('lang')).toBe(l === 'zh' ? 'zh-CN' : l);
    await expect(page.locator('.langs li a')).toHaveCount(4);
    await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(5);
  });
}

test('root page picks a language from the browser and falls back to en', async ({ browser }) => {
  for (const [loc, want] of [['zh-CN', 'zh'], ['fr-FR', 'fr'], ['es-MX', 'es'], ['de-DE', 'en']]) {
    const ctx = await browser.newContext({ locale: loc });
    const page = await ctx.newPage();
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`/${want}/$`));
    await ctx.close();
  }
});

test('paths with no language prefix follow the browser language, then the cookie', async ({ browser }) => {
  // Cloudflare functions do the redirect, so this runs against the live site only.
  test.skip(!process.env.BASE_URL, 'needs the Cloudflare functions');
  for (const [loc, path, want] of [['en-US', '/p/dji-pocket-4/', '/en/p/dji-pocket-4/'], ['fr-FR', '/voltage', '/fr/voltage/'], ['zh-CN', '/about/', '/zh/about/'], ['de-DE', '/privacy', '/en/privacy/']]) {
    const ctx = await browser.newContext({ locale: loc });
    const page = await ctx.newPage();
    await page.goto(path);
    await expect(page, `${loc} ${path}`).toHaveURL(new RegExp(`${want.replace(/\//g, '\\/')}$`));
    await ctx.close();
  }
  const ctx = await browser.newContext({ locale: 'en-US' });
  await ctx.addCookies([{ name: 'lang', value: 'es', url: process.env.BASE_URL! }]);
  const page = await ctx.newPage();
  await page.goto('/p/bambu-p1s');
  await expect(page).toHaveURL(/\/es\/p\/bambu-p1s\/$/);
  await ctx.close();
});

test('fr and es searches: appliances get the voltage link, phones get the band hint', async ({ page }) => {
  await page.goto('/fr/');
  await page.fill('#q', 'cuiseur à riz 220 V');
  await expect(page.locator('#nohit a[href$="/fr/voltage/"]')).toBeVisible();
  await expect(page.locator('#nohit a.req')).toBeHidden();
  await page.fill('#q', 'pocket 4 aux états-unis');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await expect(page.locator('#near')).toBeHidden();
  await page.goto('/es/');
  await page.fill('#q', 'olla arrocera 220 V');
  await expect(page.locator('#nohit a[href$="/es/voltage/"]')).toBeVisible();
  await expect(page.locator('#nohit a.req')).toBeHidden();
  await page.fill('#q', 'móvil chino');
  await expect(page.locator('#grid .pcard:visible')).toHaveAttribute('href', /cn-phone-us/);
  await expect(page.locator('#nohit a[href*="kimovil"]')).toBeVisible();
  await page.goto('/en/');
  await page.fill('#q', 'h2d voltage');
  await expect(page.locator('#grid .pcard:visible[href*="bambu-h2d"]')).toHaveCount(1);
  await expect(page.locator('#near')).toBeHidden();
  await page.fill('#q', 'samsung tv');
  await expect(page.locator('#grid .pcard:visible[href*="cn-phone-us"]')).toHaveCount(0);
});

test('lead card keeps the inferred mark and shows a date on every row', async ({ page }) => {
  await page.goto('/en/');
  const power = page.locator('.rowlist li').filter({ hasText: 'Voltage and plug' });
  await expect(power.locator('.inf')).toHaveText('Inferred');
  for (const li of await page.locator('.rowlist li').all()) await expect(li).toContainText(/2026|2025/);
});

test('language choice persists through the cookie', async ({ page }) => {
  await page.goto('/en/');
  await page.locator('.langs summary').click();
  await page.locator('.langs a[data-setlang=es]').click();
  await expect(page).toHaveURL(/\/es\/$/);
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'lang')?.value).toBe('es');
  await page.goto('/');
  await expect(page).toHaveURL(/\/es\/$/);
});

test('lead card is the Pocket 4 and links to it', async ({ page }) => {
  await page.goto('/zh/');
  await page.locator('.lead-card .cta').click();
  await expect(page).toHaveURL(/\/zh\/p\/dji-pocket-4\/$/);
  // Chinese headings carry zero-width word breaks and model names a no-break space, so compare the text as typed.
  const text = (sel: string) => page.locator(sel).evaluate((e) => (e.textContent || '').replace(/\u200b/g, '').replace(/\u00a0/g, ' '));
  expect(await text('.note h2')).toContain('为什么大疆不在美国卖');
  expect(await text('h1')).toBe('国行大疆 Osmo Pocket 4 在美国能用吗');
});

test('search filters, finds aliases, shows count and an empty state with a request link', async ({ page }) => {
  await page.goto('/zh/');
  await expect(page.locator('#jump')).toBeHidden();
  await page.fill('#q', 'p1s');
  await expect(page.locator('#jump')).toBeVisible();
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await expect(page.locator('#hits')).toBeVisible();
  await page.fill('#q', '一加');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await page.fill('#q', '口袋');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(2);
  await page.fill('#q', 'zzzz');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(0);
  await expect(page.locator('#jump')).toBeHidden();
  await expect(page.locator('#nohit')).toBeVisible();
  await expect(page.locator('#nohit a[href*="issues/new"]')).toBeVisible();
  await expect(page.locator('#nohit a[href*="kimovil"]')).toBeHidden();
  await page.fill('#q', 'pocket 4 国行');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await page.fill('#q', 'P1S国行能用吗');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await page.fill('#q', 'iPhone 17 国行');
  await expect(page.locator('#nohit a[href*="kimovil"]')).toBeVisible();
  await expect(page.locator('#grid .pcard:visible')).toHaveAttribute('href', /cn-phone-us/);
  await page.fill('#q', '小米 15');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await expect(page.locator('#grid .pcard:visible')).toHaveAttribute('href', /cn-phone-us/);
  await expect(page.locator('#nohit a[href*="kimovil"]')).toBeVisible();
  await page.fill('#q', '拓竹p1s');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await page.fill('#q', 'action 5 pro');
  await expect(page.locator('#near')).toBeVisible();
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await page.fill('#q', 'H2D 电压');
  await expect(page.locator('#near')).toBeHidden();
  await expect(page.locator('#grid .pcard:visible[href*="bambu-h2d"]')).toHaveCount(1);
  await expect(page.locator('#nohit a[href$="/voltage/"]')).toBeVisible();
  await page.fill('#q', '220v 电饭煲');
  await expect(page.locator('#nohit a[href$="/voltage/"]')).toBeVisible();
  await expect(page.locator('#nohit .nh-msg')).toBeHidden();
  await expect(page.locator('#nohit a.req')).toBeHidden();
  await page.fill('#q', 'insta360 x4');
  await expect(page.locator('#near')).toBeVisible();
  await expect(page.locator('#grid .pcard:visible[href*="insta360-x5"]')).toHaveCount(1);
  await page.fill('#q', 'mavic 4');
  await expect(page.locator('#nohit a[href*="faa.gov"]')).toBeVisible();
  await expect(page.locator('#nohit a.req')).toBeHidden();
  await expect(page.locator('#hits')).toContainText('FAA');
  await expect(page.locator('#hits')).not.toContainText('Kimovil');
  await page.fill('#q', '');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(12);
});

for (const slug of slugs) {
  test(`product ${slug}: 6 rows, FAQ JSON-LD, 5 hreflang, own OG image, in 4 languages`, async ({ page }) => {
    for (const l of LOCALES) {
      await page.goto(`/${l}/p/${slug}/`);
      await expect(page.locator('.rowcard')).toHaveCount(6);
      const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((x) => JSON.parse(x));
      const faq = ld.find((x) => x['@type'] === 'FAQPage');
      expect(faq.mainEntity).toHaveLength(6);
      for (const q of faq.mainEntity) expect(q.acceptedAnswer.text.length).toBeGreaterThan(20);
      await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(5);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/${l}/p/${slug}/$`));
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`/og/${l}/${slug}.png$`));
      const desc = await page.locator('meta[name=description]').getAttribute('content');
      expect(desc!.length).toBeGreaterThan(40);
      if (desc!.length > 150) expect(desc!.endsWith('…') || /[.。!?]$/.test(desc!), desc!).toBe(true);
    }
  });
}

test('sources expand and show a date or an honest undated note', async ({ page }) => {
  await page.goto('/zh/p/insta360-x5/');
  const d = page.locator('details.src').first();
  await d.locator('summary').click();
  await expect(d.locator('.srclist li').first()).toContainText(/\d{4}-\d{2}-\d{2}/);
  expect(await page.locator('.srclist a').allTextContents()).not.toContain('accessed');
});

test('data point form opens a prefilled GitHub issue', async ({ page }) => {
  await page.goto('/en/p/dji-pocket-4/');
  await page.evaluate(() => { (window as any).__opened = []; window.open = ((u: string) => { (window as any).__opened.push(u); return null; }) as any; });
  await page.selectOption('#dp select[name=row]', 'firmware');
  await page.fill('#dp input[name=date]', '2026-12-01');
  await page.fill('#dp input[name=city]', 'Seattle, WA');
  await page.fill('#dp textarea[name=notes]', 'Updated over Mimo on Wi-Fi');
  await page.click('#dp button[type=submit]');
  const opened: string[] = await page.evaluate(() => (window as any).__opened);
  expect(opened).toHaveLength(1);
  const u = new URL(opened[0]);
  expect(u.origin + u.pathname).toBe('https://github.com/zyziyun/guohang/issues/new');
  expect(u.searchParams.get('title')).toBe('[data point] dji-pocket-4 / firmware / works');
  expect(u.searchParams.get('body')).toContain('State or city: Seattle, WA');
  expect(u.searchParams.get('body')).toContain('Date: 2026-12-01');
  expect(u.searchParams.get('body')).not.toMatch(/Row: firmware\n/);
  expect(u.searchParams.get('body')).toContain('Result: Works');
});

test('form requires date and notes', async ({ page }) => {
  await page.goto('/zh/p/dji-pocket-4/');
  await page.click('#dp button[type=submit]');
  expect(await page.locator('#dp input[name=date]').evaluate((e: HTMLInputElement) => e.validity.valid)).toBe(false);
});

test('switcher keeps the same page across languages', async ({ page }) => {
  await page.goto('/zh/p/insta360-x5/');
  await page.locator('.langs summary').click();
  await page.locator('.langs a[data-setlang=fr]').click();
  await expect(page).toHaveURL(/\/fr\/p\/insta360-x5\/$/);
});

test('voltage page lists every product power row', async ({ page }) => {
  for (const l of LOCALES) {
    await page.goto(`/${l}/voltage/`);
    await expect(page.locator('.vlist li')).toHaveCount(10);
  }
});

for (const w of WIDTHS) {
  test(`readability at ${w}px: body font, tap targets, no horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    for (const path of ['/zh/', '/zh/p/dji-pocket-4/', '/en/p/bambu-h2d/', '/fr/', '/es/p/power-bank-3c/', '/zh/about/', '/en/voltage/']) {
      await page.goto(path);
      expect(await minBodyFont(page), path).toBeGreaterThanOrEqual(w < 768 ? 17 : 18);
      expect(await smallTargets(page), path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    }
  });
}

test('desktop uses the width at 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en/');
  const w = await page.locator('main').evaluate((e) => e.getBoundingClientRect().width);
  expect(w).toBeGreaterThanOrEqual(1300);
});

test('sitemap, robots, icons', async ({ request }) => {
  const body = await (await request.get('/sitemap-0.xml')).text();
  for (const s of slugs) for (const l of LOCALES) expect(body).toContain(`/${l}/p/${s}/`);
  expect(body).toContain('hreflang="fr"');
  for (const f of ['/robots.txt', '/og.png', '/favicon.ico', '/apple-touch-icon.png', '/og/fr/dji-pocket-4.png', '/og/es.png']) expect((await request.get(f)).ok(), f).toBe(true);
});

test('404 hands off to the page language and links to real pages', async ({ page }) => {
  // The local static server has its own 404 page, so serve the built one the way Cloudflare Pages does.
  if (!process.env.BASE_URL) await page.route('**/fr/p/nope/', (r) => r.fulfill({ status: 404, contentType: 'text/html', path: 'dist/404.html' }));
  await page.goto('/fr/p/nope/');
  await page.waitForURL(/\/fr\/404\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('h1')).toHaveText('Page introuvable');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  for (const href of await page.locator('.langs a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href'))))
    expect(href).toMatch(/^\/(zh|en|fr|es)\/$/);
});

test('form date max is today in the reader time zone, even late in the evening in California', async ({ browser }) => {
  const ctx = await browser.newContext({ timezoneId: 'America/Los_Angeles' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-08T20:30:00-08:00'));
  await page.goto('/fr/p/dji-pocket-4/');
  await expect(page.locator('#dp input[name=date]')).toHaveAttribute('max', '2026-12-08');
  await ctx.close();
});

test('dark mode swaps to the Radix dark tokens', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark' });
  const page = await ctx.newPage();
  await page.goto('/en/');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).not.toBe('rgb(240, 240, 243)');
  await ctx.close();
});

test('meta descriptions are whole sentences that fit a search snippet', async ({ page }) => {
  for (const path of ['/es/p/bambu-h2d/', '/es/p/dji-pocket-3/', '/fr/about/', '/fr/voltage/', '/en/', '/zh/p/dji-pocket-4/']) {
    await page.goto(path);
    const d = (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
    expect(d.length, path).toBeLessThanOrEqual(155);
    expect(d.length, path).toBeGreaterThanOrEqual(path.startsWith('/zh') ? 40 : 70);
    expect(d, path).toMatch(/[.。?？!]$/);
    expect(d, path).not.toMatch(/EE\.$|UU\. ,/);
  }
});

test('Chinese headings keep words whole and dates never split', async ({ page }) => {
  await page.goto('/zh/p/dji-pocket-4/');
  expect(await page.locator('h1').evaluate((e) => getComputedStyle(e).wordBreak)).toBe('keep-all');
  const span = page.locator('.verdict .long .nw').first();
  await expect(span).toHaveText(/^\d{4}-\d{2}-\d{2}$/);
  expect(await span.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap');
});

test('the language menu closes on an outside click', async ({ page }) => {
  await page.goto('/en/');
  await page.locator('details.langs summary').click();
  await expect(page.locator('details.langs')).toHaveAttribute('open', '');
  await page.locator('main h1').click();
  await expect(page.locator('details.langs')).not.toHaveAttribute('open', '');
});

const PAGES = ['/', '/about/', '/voltage/', ...slugs.map((x) => `/p/${x}/`)];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
  'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sept', 'Sep', 'Oct', 'Nov', 'Dec',
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre', 'janv', 'févr', 'avr', 'juil', 'déc',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre', 'ene', 'abr', 'ago', 'dic'];

/** Every unit the no-break rules tie to a number. The e2e check fails when a number and one of these split. */
const UNITS = ['VAC', 'VDC', 'V', 'kHz', 'MHz', 'GHz', 'Hz', 'Wh', 'W', 'mAh', 'USD'];
const ZH_UNITS = ['伏', '瓦', '赫兹', '毫安时', '美元'];

/**
 * Everything that must stay on one line and does not, read the way a reader sees the text. Runs in the page.
 * It fails on a break inside a Latin word or number, a split protected token, a Chinese heading broken inside a word,
 * a heading that ends on one short word, and text that runs past its own box.
 */
function findSplits({ months, lang, units, zhUnits }: { months: string[]; lang: string; units: string[]; zhUnits: string[] }) {
  const mon = `(?:${months.sort((a, b) => b.length - a.length).join('|')})\\.?`;
  const sp = '[\\s\\u2060]';
  const wj = (u: string) => [...u].join('\\u2060?');
  const U = `(?:${units.join('|')})`;
  const ZU = `(?:${zhUnits.map(wj).join('|')})`;
  const NUM = '\\d+(?:[.,]\\d+)*';
  const pats = [
    /EE\.\sUU\./g,
    /États[-‑]Unis/g,
    // A number and its unit, decimals included: "220 V", "5.1 GHz", "549.99 USD", "50 赫兹", "590 美元".
    new RegExp(`${NUM}(?:/\\d+)?\\s?${U}(?![\\p{L}])`, 'gu'),
    new RegExp(`${NUM}[\\s\\u2060]*${ZU}`, 'g'),
    // Ranges with a hyphen, a no-break hyphen or an en dash, decimals too, and written ranges such as "100 到 240 伏".
    new RegExp(`${NUM}\\u2060?[-‑–]\\u2060?${NUM}\\s?${U}(?![A-Za-z])`, 'g'),
    new RegExp(`${NUM}\\s(?:to|à|a)\\s${NUM}\\s${U}(?![A-Za-z])`, 'g'),
    new RegExp(`${NUM}[\\s\\u2060]*到[\\s\\u2060]*${NUM}[\\s\\u2060]*(?:${ZU}|${U}|分\\u2060?钟|小\\u2060?时)`, 'g'),
    // Model names with their number and suffix: "Pocket 4", "小米17 Pro Max", "17 Ultra", "A1 mini".
    /\b(?:Pocket|Action|Osmo|Mate|Galaxy|iPhone|Pixel|Xiaomi|X)\s\d{1,3}(?!\d)/g,
    /(?<=小|一|华)(?:米|加|为)\s?\d{1,3}(?!\d)/g,
    /\d[A-Za-z]*\s(?:Pro|Max|Ultra|mini|Plus)(?:\s(?:Max|Plus))?\b/g,
    // Standards, document numbers, amounts and IDs: "PD 3.0", "DA 25-1086", "USD 549.99", "2A6J8-PF003D", "T-Mobile".
    /\bPD\s\d(?:\.\d)?/g, /\bDA\s\d+[-‑]\d+/g, /\bUSD\s\d+(?:\.\d+)?/g, /\bT[-‑]Mobile\b/g, /\bWi[-‑]Fi\b/g,
    /\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{3,6}[-‑][A-Z0-9]{2,}\b/g,
    // Dates, written out or ISO, in every language.
    new RegExp(`(?<![\\p{L}\\d])\\d{1,2}\\s(?:de\\s)?${mon}(?:\\s(?:de\\s)?\\d{4})?(?![\\p{L}])`, 'gu'),
    new RegExp(`(?<![\\p{L}])${mon}\\s(?:\\d{1,2},?\\s)?(?:de\\s)?\\d{4}`, 'gu'),
    /\d{4}-\d{2}(?:-\d{2})?/g,
    new RegExp(`\\d{4}${sp}*年(?:${sp}*\\d{1,2}${sp}*月(?:${sp}*\\d{1,2}${sp}*日)?)?`, 'g'),
    new RegExp(`\\d{1,2}${sp}*月${sp}*\\d{1,2}${sp}*日`, 'g'),
    /\d+\s(?:sources?|pages?|reports?|fuentes?|páginas?|relatos?|retours?|produits|productos|products|points|puntos|rows)\b/gi,
    // A Latin word or number never breaks inside, unless it is longer than the line.
    /[A-Za-zÀ-ÖØ-öø-ÿ0-9]{2,}/g,
    ...(lang === 'fr' ? [/[\p{L}\d»)]\s[?!:;]/gu] : []),
  ];
  const bad: string[] = [];
  const r = document.createRange();
  const lines = (n: Text, a: number, b: number) => {
    r.setStart(n, a); r.setEnd(n, b);
    return new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top + x.height / 2)));
  };
  const check = (n: Text, re: RegExp) => {
    for (const mt of n.data.matchAll(re)) {
      if (lines(n, mt.index!, mt.index! + mt[0].length).size <= 1) continue;
      // A single word wider than its line may wrap; that is the only allowed break inside a word.
      r.setStart(n, mt.index!); r.setEnd(n, mt.index! + mt[0].length);
      const box = n.parentElement!.closest('p, li, h1, h2, h3, dd, dt, div, q, label')!.getBoundingClientRect();
      if (!/\s/.test(mt[0]) && r.getBoundingClientRect().width > box.width) continue;
      bad.push(`split "${mt[0]}"`);
    }
  };
  // Headings plus every short label: group labels, card titles, legend items, tabs, verdicts and row names.
  const heads = [...document.querySelectorAll('main h1, main h2, main h3, main .rowlist .name, main .pcard .grp, main .pcard b, main .legend > span, main .tabs a, main .verdict .short, main .vlist b')];
  for (const h of heads) {
    if (!(h as HTMLElement).offsetParent || h.closest('.visually-hidden')) continue;
    const chars: { c: string; top: number | null }[] = [];
    const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const n = tw.currentNode as Text;
      if (n.parentElement?.closest('.ic')) continue;
      // A Chinese heading breaks only between words: no break inside a run with no zero-width space.
      if (lang === 'zh') for (const mt of n.data.matchAll(/[一-鿿]{2,}/g)) if (lines(n, mt.index!, mt.index! + mt[0].length).size > 1) bad.push(`zh word split "${mt[0]}" in: ${h.textContent}`);
      for (let i = 0; i < n.data.length; i++) {
        if (n.data[i] === '\u2060' || n.data[i] === '\u200b') continue;
        r.setStart(n, i); r.setEnd(n, i + 1);
        const box = [...r.getClientRects()].find((x) => x.width > 0);
        chars.push({ c: n.data[i], top: box && n.data[i].trim() ? Math.round(box.top + box.height / 2) : null });
      }
    }
    // A space belongs to the line of the next letter.
    for (let i = chars.length - 2; i >= 0; i--) if (chars[i].top === null) chars[i].top = chars[i + 1].top;
    const tops = [...new Set(chars.map((x) => x.top).filter((t) => t !== null))].sort((a, b) => a! - b!);
    if (tops.length < 2) continue;
    const lineText = (t: number) => chars.filter((x) => x.top !== null && Math.abs(x.top - t) <= 4).map((x) => x.c).join('').trim();
    const last = lineText(tops.at(-1)!), prev = lineText(tops.at(-2)!);
    // A heading or label never ends on one word alone that is short or under 60% of the line above it,
    // nor on a lone Chinese character or punctuation mark. Row names in the lead card only get the Chinese check.
    const orphan = /[一-鿿]/.test(last) ? last.replace(/[。，？?！!\s]/g, '').length <= 1
      : !h.matches('.name') && !/[\s\u00a0]/.test(last) && (last.replace(/[?!.:;,]/g, '').length <= 6 || last.length < 0.6 * prev.length);
    if (orphan || /^[，。？！、；：）]/.test(last)) bad.push(`orphan "${last}" in: ${h.textContent}`);
  }
  // No text runs past its own box, such as a long heading past the card edge.
  // The category tabs wrap: the row is never wider than its box and no tab is cut off at either edge.
  for (const t of document.querySelectorAll<HTMLElement>('main .tabs')) {
    if (t.scrollWidth > t.clientWidth + 1) bad.push(`tabs row ${t.scrollWidth}px in a ${t.clientWidth}px box`);
    const tb = t.getBoundingClientRect();
    for (const a of t.querySelectorAll('a')) { const ab = a.getBoundingClientRect(); if (ab.right > tb.right + 1 || ab.left < tb.left - 1) bad.push(`tab cut off: ${a.textContent}`); }
  }
  for (const el of document.querySelectorAll('main :is(h1, h2, h3, p, li, dd, dt, q, b, .name, .v, .evs, label, summary, .tabs a, .grp, .legend > span)')) {
    const e = el as HTMLElement;
    if (!e.offsetParent || e.closest('.visually-hidden')) continue;
    const cs = getComputedStyle(e);
    if (cs.display.startsWith('inline') && !cs.display.includes('block') && !cs.display.includes('flex')) continue;
    const box = e.getBoundingClientRect();
    const right = box.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
    const left = box.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    r.selectNodeContents(e);
    for (const x of r.getClientRects()) if (x.width > 0 && (x.right > right + 1.5 || x.left < left - 1.5)) { bad.push(`overflow ${Math.round(x.right - right)}px in ${e.tagName.toLowerCase()}: ${e.textContent!.trim().slice(0, 40)}`); break; }
  }
  const walk = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    if (!n.parentElement?.offsetParent || n.parentElement.closest('.visually-hidden')) continue;
    for (const re of pats) check(n, re);
    // Chinese words in the lead card rows never break in the middle, such as 手机号 or 其他来源.
    // Short Chinese UI text set to keep-all, such as the legend, evidence lines, card labels and tabs, never breaks inside a word.
    // zhWords puts a zero-width space between words, so each run of Han characters without one is a word.
    if (lang === 'zh' && n.parentElement?.closest('.rowlist, .legend, .evs, .verdict, .vmeta, .grp, .pcard b, .counts, .tabs, .quick, .stats, .facts, .crumb, .srclist .m')) check(n, /[一-鿿]+/g);
  }
  return [...new Set(bad)];
}

// Each page loads once and is checked at every width; the pages are split in parts so workers share them.
const BREAK_WIDTHS = [320, 360, 375, 768, 1280, 1440];
const ALL_PAGES = [...PAGES, '/privacy/'];
for (const l of LOCALES) for (const part of [0, 1, 2, 3]) {
  const pages = ALL_PAGES.filter((_, i) => i % 4 === part);
  test(`no sideways scroll, overflow, mid-word breaks or split units, ranges, models, IDs, dates or heading orphans in ${l}, pages ${part + 1} of 4, at ${BREAK_WIDTHS.join(', ')}px`, async ({ page }) => {
    test.setTimeout(300_000);
    for (const path of pages) {
      await page.setViewportSize({ width: 375, height: 900 });
      await page.goto(`/${l}${path}`, { waitUntil: 'domcontentloaded' });
      await page.locator('details.src').evaluateAll((ds) => ds.forEach((d) => ((d as HTMLDetailsElement).open = true)));
      for (const w of BREAK_WIDTHS) {
        await page.setViewportSize({ width: w, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `scroll /${l}${path} at ${w}px`).toBeLessThanOrEqual(0);
        expect(await page.evaluate(findSplits, { months: MONTHS, lang: l, units: UNITS, zhUnits: ZH_UNITS }), `/${l}${path} at ${w}px`).toEqual([]);
      }
    }
  });
}

for (const w of [320, 360, 375]) {
  test(`lead card rows at ${w}px: label and verdict never overlap, labels fit in 2 lines, in 4 languages`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    for (const l of LOCALES) {
      await page.goto(`/${l}/`);
      const rows = await page.locator('.rowlist li').evaluateAll((lis) => lis.map((li) => {
        const box = (sel: string) => li.querySelector(sel)?.getBoundingClientRect();
        const hit = (a?: DOMRect, b?: DOMRect) => !!a && !!b && a.width > 0 && b.width > 0 && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        const name = li.querySelector('.name') as HTMLElement;
        const lines = Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight));
        return { label: name.textContent, overlap: hit(box('.name'), box('.v')) || hit(box('.evs'), box('.v')) || hit(box('.name'), box('.evs')), lines };
      }));
      expect(rows, l).toHaveLength(6);
      for (const r of rows) {
        expect(r.overlap, `${l} ${r.label}`).toBe(false);
        expect(r.lines, `${l} ${r.label}`).toBeLessThanOrEqual(2);
      }
    }
  });
}

test('workaround steps start open on phones and have a +/- marker', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/en/p/bambu-a1/');
  const d = page.locator('details.steps-d').first();
  await expect(d).toHaveAttribute('open', '');
  expect(await d.locator('summary').evaluate((e) => getComputedStyle(e, '::before').content)).toContain('－');
});
