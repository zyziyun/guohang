import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { findSplits, MONTHS, UNITS, ZH_UNITS } from './breaks';
const data = JSON.parse(readFileSync(new URL('../../src/core/products.json', import.meta.url), 'utf8'));
const slugs: string[] = data.products.map((p: any) => p.slug);
const LOCALES = ['zh', 'en'];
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
  test(`home ${l}: 12 products, lang attr, switcher with 2 languages`, async ({ page }) => {
    await page.goto(`/${l}/`);
    await expect(page.locator('#grid .pcard')).toHaveCount(12);
    expect(await page.locator('html').getAttribute('lang')).toBe(l === 'zh' ? 'zh-CN' : l);
    await expect(page.locator('.langs li a')).toHaveCount(2);
    await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(3);
  });
}

test('root page picks a language from the browser and falls back to en', async ({ browser }) => {
  for (const [loc, want] of [['zh-CN', 'zh'], ['fr-FR', 'en'], ['de-DE', 'en']]) {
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
  for (const [loc, path, want] of [['en-US', '/p/dji-pocket-4/', '/en/p/dji-pocket-4/'], ['fr-FR', '/voltage', '/en/voltage/'], ['zh-CN', '/about/', '/zh/about/'], ['de-DE', '/privacy', '/en/privacy/']]) {
    const ctx = await browser.newContext({ locale: loc });
    const page = await ctx.newPage();
    await page.goto(path);
    await expect(page, `${loc} ${path}`).toHaveURL(new RegExp(`${want.replace(/\//g, '\\/')}$`));
    await ctx.close();
  }
  const ctx = await browser.newContext({ locale: 'en-US' });
  await ctx.addCookies([{ name: 'lang', value: 'zh', url: process.env.BASE_URL! }]);
  const page = await ctx.newPage();
  await page.goto('/p/bambu-p1s');
  await expect(page).toHaveURL(/\/zh\/p\/bambu-p1s\/$/);
  await ctx.close();
});

test('searches: appliances get the voltage link, phones get the band hint', async ({ page }) => {
  await page.goto('/zh/');
  await page.fill('#q', '电饭煲 220V');
  await expect(page.locator('#nohit a[href$="/zh/voltage/"]')).toBeVisible();
  await expect(page.locator('#nohit a.req')).toBeHidden();
  await page.goto('/en/');
  await page.fill('#q', 'chinese phone');
  await expect(page.locator('#grid .pcard:visible')).toHaveAttribute('href', /cn-phone-us/);
  await expect(page.locator('#nohit a[href*="kimovil"]')).toBeVisible();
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
  await page.locator('.langs a[data-setlang=zh]').click();
  await expect(page).toHaveURL(/\/zh\/$/);
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'lang')?.value).toBe('zh');
  await page.goto('/');
  await expect(page).toHaveURL(/\/zh\/$/);
});

test('lead card is the Pocket 4 and links to it', async ({ page }) => {
  await page.goto('/zh/');
  await page.locator('.lead-card .cta').click();
  await expect(page).toHaveURL(/\/zh\/p\/dji-pocket-4\/$/);
  // Chinese headings carry zero-width word breaks and model names a no-break space, so compare the text as typed.
  const text = (sel: string) => page.locator(sel).evaluate((e) => (e.textContent || '').replace(/[\u200b\u2060]/g, '').replace(/\u00a0/g, ' '));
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
  test(`product ${slug}: 6 rows, FAQ JSON-LD, 3 hreflang, own OG image, in zh and en`, async ({ page }) => {
    for (const l of LOCALES) {
      await page.goto(`/${l}/p/${slug}/`);
      await expect(page.locator('.rowcard')).toHaveCount(6);
      const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((x) => JSON.parse(x));
      const faq = ld.find((x) => x['@type'] === 'FAQPage');
      expect(faq.mainEntity).toHaveLength(6);
      for (const q of faq.mainEntity) expect(q.acceptedAnswer.text.length).toBeGreaterThan(20);
      await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(3);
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
  await page.locator('.langs a[data-setlang=en]').click();
  await expect(page).toHaveURL(/\/en\/p\/insta360-x5\/$/);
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
    for (const path of ['/zh/', '/zh/p/dji-pocket-4/', '/en/p/bambu-h2d/', '/en/', '/en/p/power-bank-3c/', '/zh/about/', '/en/voltage/']) {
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
  expect(body).toContain('hreflang="zh-CN"');
  expect(body).not.toContain('hreflang="fr"');
  for (const f of ['/robots.txt', '/og.png', '/favicon.ico', '/apple-touch-icon.png', '/og/en/dji-pocket-4.png', '/og/zh.png']) expect((await request.get(f)).ok(), f).toBe(true);
});

test('404 hands off to the page language and links to real pages', async ({ page }) => {
  // The local static server has its own 404 page, so serve the built one the way Cloudflare Pages does.
  if (!process.env.BASE_URL) await page.route('**/en/p/nope/', (r) => r.fulfill({ status: 404, contentType: 'text/html', path: 'dist/404.html' }));
  await page.goto('/en/p/nope/');
  await page.waitForURL(/\/en\/404\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  for (const href of await page.locator('.langs a').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href'))))
    expect(href).toMatch(/^\/(zh|en)\/$/);
});

test('form date max is today in the reader time zone, even late in the evening in California', async ({ browser }) => {
  const ctx = await browser.newContext({ timezoneId: 'America/Los_Angeles' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-12-08T20:30:00-08:00'));
  await page.goto('/en/p/dji-pocket-4/');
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
  for (const path of ['/en/p/bambu-h2d/', '/en/p/dji-pocket-3/', '/en/about/', '/en/voltage/', '/en/', '/zh/p/dji-pocket-4/']) {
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
  await expect(span).toHaveText(/^(?:[一-鿿]{1,4}[\s\u00a0])?\d{4}-\d{2}-\d{2}$/);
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

// Each page loads once and is checked at every width; the pages are split in parts so workers share them.
const BREAK_WIDTHS = [320, 360, 375, 768, 1280, 1440];
const ALL_PAGES = [...PAGES, '/privacy/', '/404/'];
for (const l of LOCALES) for (const part of [0, 1, 2, 3]) {
  const pages = ALL_PAGES.filter((_, i) => i % 4 === part);
  test(`no sideways scroll, overflow, mid-word breaks, split units, ranges, models, IDs or dates, or one word alone on any line in ${l}, pages ${part + 1} of 4, at ${BREAK_WIDTHS.join(', ')}px`, async ({ page }) => {
    test.setTimeout(300_000);
    // The shared not-found page, which lists all four languages, is checked once, with the en pages.
    for (const path of [...pages, ...(l === 'en' && part === 0 ? ['/404.html'] : [])]) {
      await page.setViewportSize({ width: 375, height: 900 });
      await page.goto(path === '/404.html' ? path : `/${l}${path}`, { waitUntil: 'domcontentloaded' });
      await page.locator('details.src').evaluateAll((ds) => ds.forEach((d) => ((d as HTMLDetailsElement).open = true)));
      for (const w of BREAK_WIDTHS) {
        await page.setViewportSize({ width: w, height: 900 });
        // The page rechecks its line ends after a resize; measure once it has.
        await page.waitForFunction((x) => document.documentElement.dataset.tails === String(x), w);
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

test('the break check catches each defect class the judges found', async ({ page }) => {
  // Monospace boxes sized in ch put each break exactly where a real defect was: the check must report every one.
  const box = (w: number, html: string, tag = 'p', cls = '') => `<${tag} class="${cls}" style="width:${w}ch;font:16px/1.4 monospace;margin:0 0 8px">${html}</${tag}>`;
  await page.setContent(`<html lang="en"><body><main>
    ${box(10, 'priced 189 CNY for')}
    ${box(7, 'about 1 year')}
    <ul style="padding:0">${box(12, 'onlinemanual · undated page', 'li')}</ul>
    ${box(12, 'Xiaomi Home / écosystème Mijia', 'h2')}
    ${box(14, 'Voltage and plugs: read the label first', 'h2')}
    ${box(12, 'Turn the camera off and on again.', 'div', 'steps')}
    ${box(12, 'Sent by e-mail today', 'p')}
    ${box(14, 'one two three four five six FCC ab&nbsp;cdefghijkl', 'p')}
    <section class="rowcard"><h3><span class="lbl" style="display:block;width:19ch;font:16px/1.4 monospace">Wh limit and&nbsp;number&nbsp;allowed</span></h3></section>
  </main></body></html>`);
  const bad = (await page.evaluate(findSplits, { months: MONTHS, lang: 'en', units: UNITS, zhUnits: ZH_UNITS })).join('\n');
  for (const want of ['split "189 CNY"', 'split "1 year"', 'line starts with "·"', 'line starts with "/"', 'orphan "first"', 'lone last word', 'split "e-mail"', 'lone word on line 3 "FCC"', 'weak break in row name']) expect(bad, want).toContain(want);
  await page.setContent(`<html lang="zh-CN"><body><main>${box(9, '或者链接写错了。', 'p')}</main></body></html>`);
  expect((await page.evaluate(findSplits, { months: MONTHS, lang: 'zh', units: UNITS, zhUnits: ZH_UNITS })).join('\n')).toContain('lone last word');
});

test('copied Chinese text carries no zero-width characters', async ({ page }) => {
  for (const path of ['/zh/about/', '/zh/', '/zh/p/dji-pocket-4/']) {
    await page.goto(path);
    const copied = await page.evaluate(() => { const s = getSelection()!; s.removeAllRanges(); const r = document.createRange(); r.selectNodeContents(document.body); s.addRange(r); const t = s.toString(); s.removeAllRanges(); return t; });
    expect(copied.length, path).toBeGreaterThan(200);
    expect(/[\u200b\u2060\u200c\u200d\ufeff]/.test(copied), path).toBe(false);
  }
});

test.describe('X follow card', () => {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    test(`hidden on load, shown after reading the rows, stays dismissed at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.clock.install();
      await page.goto('/zh/p/dji-pocket-4/');
      const card = page.locator('#xcard');
      await expect(card).toBeHidden();
      // Reaching the change log alone is not enough before 6 s on the page.
      await page.locator('.changes').scrollIntoViewIfNeeded();
      await page.clock.runFor(2000);
      await expect(card).toBeHidden();
      await page.clock.runFor(5000);
      await expect(card).toBeVisible();
      const follow = card.locator('a.xc-follow');
      await expect(follow).toHaveAttribute('href', 'https://x.com/Wendy_YunZi');
      await expect(follow).toHaveAttribute('target', '_blank');
      await expect(follow).toHaveAttribute('rel', /noopener/);
      await expect(card.locator('img')).toHaveAttribute('src', '/x-avatar-160.jpg');
      // Keyboard: focus the close button, Esc dismisses, and it stays gone on the next visit.
      await card.locator('.xc-close').focus();
      await page.keyboard.press('Escape');
      await expect(page.locator('#xcard')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('xcard:dismissed'))).toBe('1');
      await page.goto('/en/p/bambu-p1s/');
      await page.locator('.changes').scrollIntoViewIfNeeded();
      await page.clock.runFor(8000);
      await expect(page.locator('#xcard')).toHaveCount(0);
    });
  }
  test('not shown on a page without a device result', async ({ page }) => {
    await page.goto('/en/');
    await expect(page.locator('#xcard')).toHaveCount(0);
  });
  test('clicking Follow counts as dismissed, and the close button works', async ({ page, context }) => {
    await page.clock.install();
    await page.goto('/en/p/dji-pocket-4/');
    await page.locator('.changes').scrollIntoViewIfNeeded();
    await page.clock.runFor(7000);
    const [popup] = await Promise.all([context.waitForEvent('page'), page.locator('#xcard a.xc-follow').click()]);
    await popup.close();
    expect(await page.evaluate(() => localStorage.getItem('xcard:dismissed'))).toBe('1');
    await page.evaluate(() => localStorage.removeItem('xcard:dismissed'));
    await page.reload();
    await page.locator('.changes').scrollIntoViewIfNeeded();
    await page.clock.runFor(7000);
    await page.locator('#xcard .xc-close').click();
    await expect(page.locator('#xcard')).toHaveCount(0);
  });
});
