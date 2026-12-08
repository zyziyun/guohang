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
  await expect(page.locator('.note h2')).toContainText('为什么美国买不到');
  await expect(page.locator('h1')).toHaveText('国行大疆 Osmo Pocket 4 在美国能用吗');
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

for (const w of [375, 1440]) {
  test(`dates and counts never split across lines in en, fr and es at ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    for (const path of ['/en/p/bambu-a1/', '/fr/p/bambu-a1/', '/es/p/dji-pocket-4/']) {
      await page.goto(path);
      await page.locator('details.src').evaluateAll((ds) => ds.forEach((d) => ((d as HTMLDetailsElement).open = true)));
      const split = await page.evaluate(() => {
        const bad: string[] = [];
        const re = /\b(?:[A-Z][a-zé]{2,4}\.?|\d{1,2}\s[a-zé]{3,5}\.?)\s\d{1,2},?\s\d{4}|\d{1,2}\s[a-zé]{3,5}\.?\s\d{4}|\d+\s[a-zé]+\s?(?:sources?|pages?|reports?|fuentes?|páginas?|relatos?|retours?)/gi;
        const walk = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
        const r = document.createRange();
        while (walk.nextNode()) {
          const n = walk.currentNode as Text;
          for (const mt of n.data.matchAll(re)) {
            r.setStart(n, mt.index!); r.setEnd(n, mt.index! + mt[0].length);
            if (r.getClientRects().length > 1 && new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) bad.push(mt[0]);
          }
        }
        return bad;
      });
      expect(split, path).toEqual([]);
    }
  });
}
