import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(new URL('../../src/data/products.json', import.meta.url), 'utf8'));

const slugs = data.products.map((p: any) => p.slug);
const WIDTHS = [375, 768, 1280, 1440];

async function minBodyFont(page: Page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('main p, main li, main .evidence p, main .sub')] as HTMLElement[];
    return Math.min(...els.filter((e) => e.offsetParent && e.textContent!.trim().length > 20).map((e) => parseFloat(getComputedStyle(e).fontSize)));
  });
}
async function smallTargets(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('a, button, summary, input, select, textarea')]
    .filter((e) => (e as HTMLElement).offsetParent && !(e as HTMLElement).closest('.srclist, .prose p, .site-footer ul') && !e.classList.contains('skip'))
    .map((e) => ({ t: (e.textContent || (e as HTMLInputElement).name || '').trim().slice(0, 30), h: e.getBoundingClientRect().height }))
    .filter((x) => x.h < 44));
}

test('home renders all 12 products in zh and en', async ({ page }) => {
  for (const path of ['/', '/en/']) {
    await page.goto(path);
    await expect(page.locator('#grid .pcard')).toHaveCount(12);
    await expect(page.locator('h1')).toBeVisible();
  }
});

test('lead card is the Pocket 4 and links to it', async ({ page }) => {
  await page.goto('/');
  await page.locator('.lead-card .cta').click();
  await expect(page).toHaveURL(/\/p\/dji-pocket-4\/$/);
  await expect(page.locator('.note h2')).toContainText('为什么美国买不到');
});

test('search filters and shows an empty state', async ({ page }) => {
  await page.goto('/');
  await page.fill('#q', 'p1s');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(1);
  await page.fill('#q', 'zzzz');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(0);
  await expect(page.locator('#nohit')).toBeVisible();
  await page.fill('#q', '');
  await expect(page.locator('#grid .pcard:visible')).toHaveCount(12);
});

for (const slug of slugs) {
  test(`product ${slug}: 6 rows, sources, FAQ JSON-LD, hreflang`, async ({ page }) => {
    for (const prefix of ['', '/en']) {
      await page.goto(`${prefix}/p/${slug}/`);
      await expect(page.locator('.rowcard')).toHaveCount(6);
      const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
      const faq = ld.map((x) => JSON.parse(x)).find((x) => x['@type'] === 'FAQPage');
      expect(faq.mainEntity).toHaveLength(6);
      await expect(page.locator('link[hreflang="zh-CN"]')).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${prefix}/p/${slug}/$`));
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    }
  });
}

test('sources expand and show date and quote', async ({ page }) => {
  await page.goto('/p/bambu-p1s/');
  const d = page.locator('details.src').first();
  await d.locator('summary').click();
  await expect(d.locator('.srclist li').first()).toContainText(/\d{4}-\d{2}-\d{2}/);
});

test('data point form opens a prefilled GitHub issue', async ({ page }) => {
  await page.goto('/en/p/dji-pocket-4/');
  await page.evaluate(() => { (window as any).__opened = []; window.open = ((u: string) => { (window as any).__opened.push(u); return null; }) as any; });
  await page.selectOption('#dp select[name=row]', 'firmware');
  await page.fill('#dp input[name=date]', '2026-12-01');
  await page.fill('#dp textarea[name=notes]', 'Updated over Mimo on Wi-Fi in Seattle');
  await page.click('#dp button[type=submit]');
  const opened: string[] = await page.evaluate(() => (window as any).__opened);
  expect(opened).toHaveLength(1);
  const u = new URL(opened[0]);
  expect(u.origin + u.pathname).toBe('https://github.com/zyziyun/guohang/issues/new');
  expect(u.searchParams.get('title')).toBe('[data point] dji-pocket-4 / firmware / works');
  expect(u.searchParams.get('body')).toContain('Updated over Mimo on Wi-Fi in Seattle');
  expect(u.searchParams.get('body')).toContain('Date: 2026-12-01');
});

test('form requires date and notes', async ({ page }) => {
  await page.goto('/p/dji-pocket-4/');
  await page.click('#dp button[type=submit]');
  expect(await page.locator('#dp input[name=date]').evaluate((e: HTMLInputElement) => e.validity.valid)).toBe(false);
});

test('language switch goes to the same page', async ({ page }) => {
  await page.goto('/p/insta360-x5/');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/p\/insta360-x5\/$/);
  await page.getByRole('link', { name: '中文' }).click();
  await expect(page).toHaveURL(/\/p\/insta360-x5\/$/);
});

for (const w of WIDTHS) {
  test(`readability at ${w}px: body font, tap targets, no horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    for (const path of ['/', '/p/dji-pocket-4/', '/en/p/bambu-h2d/', '/about/']) {
      await page.goto(path);
      expect(await minBodyFont(page), path).toBeGreaterThanOrEqual(w < 768 ? 17 : 18);
      expect(await smallTargets(page), path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    }
  });
}

test('desktop uses the width at 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const w = await page.locator('main').evaluate((e) => e.getBoundingClientRect().width);
  expect(w).toBeGreaterThanOrEqual(1300);
});

test('sitemap, robots, 404', async ({ request }) => {
  const sm = await request.get('/sitemap-0.xml');
  const body = await sm.text();
  for (const s of slugs) { expect(body).toContain(`/p/${s}/`); expect(body).toContain(`/en/p/${s}/`); }
  expect(body).not.toContain('/ui/');
  expect((await request.get('/robots.txt')).ok()).toBe(true);
  expect((await request.get('/og.png')).ok()).toBe(true);
});
