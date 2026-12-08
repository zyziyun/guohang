import { describe, it, expect } from 'vitest';
import { build, validateCell } from '../../scripts/build-data.mjs';
import { gate, isAnswered, isSourced } from '../../scripts/gate.mjs';
import { products, statusLabel, faqJsonLd, reportUrl, tally, rowLabel } from '../../src/lib/evidence';

const { products: built, errors } = build();

describe('research data', () => {
  it('builds with zero validation errors', () => expect(errors).toEqual([]));
  it('has 12 products with exactly 6 rows each', () => {
    expect(built).toHaveLength(12);
    for (const p of built) expect(p.rows, p.slug).toHaveLength(6);
  });
  it('leads with the DJI Pocket 4', () => expect(built[0].slug).toBe('dji-pocket-4'));
  it('has no drones, appliances or band tables', () => {
    for (const p of built) expect(p.slug).not.toMatch(/mini|mavic|avata|air-|drone|cooker|kettle/);
  });
  it('every non-unknown row has at least one fetched source with a date', () => {
    for (const p of built) for (const r of p.rows) {
      if (r.status === 'unknown') continue;
      expect(r.sources.some((s) => s.fetched && /^\d{4}-\d{2}-\d{2}$/.test(s.date)), `${p.slug}/${r.key}`).toBe(true);
    }
  });
  it('never cites a banned AI buying-guide domain', () => {
    for (const p of built) for (const r of p.rows) for (const s of r.sources) expect(s.url).not.toMatch(/alibaba\.com|reboot-hub|hardreset\.info/);
  });
  it('has no em-dashes in user-facing summaries or tldrs', () => {
    for (const p of built) {
      expect(p.tldr_zh + p.tldr_en).not.toContain('—');
      for (const r of p.rows) expect(r.summary_zh + r.summary_en).not.toContain('—');
    }
  });
  it('never dates a source in the future', () => {
    for (const p of built) for (const r of p.rows) for (const s of r.sources) expect(s.date <= '2026-12-08', s.url).toBe(true);
  });
  it('src/data/products.json is in sync with research/', () => {
    expect(products.map((p) => p.rows.map((r) => r.status + r.summary_en))).toEqual(built.map((p) => p.rows.map((r) => r.status + r.summary_en)));
  });
});

describe('validateCell', () => {
  const ok = { product: 'x', row: 'power', status: 'works', summary_zh: 'a', summary_en: 'b', sources: [{ url: 'https://a.com', date: '2026-01-01', fetched: true }] };
  it('accepts a good cell', () => expect(validateCell(ok)).toEqual([]));
  it('rejects a verdict with only unfetched sources', () => expect(validateCell({ ...ok, sources: [{ url: 'https://a.com', date: '2026-01-01', fetched: false }] }).length).toBe(1));
  it('rejects banned sources and bad dates', () => expect(validateCell({ ...ok, sources: [{ url: 'https://electronics.alibaba.com/x', date: '2026', fetched: true }] }).length).toBe(2));
  it('rejects em-dashes', () => expect(validateCell({ ...ok, summary_en: 'a — b' }).length).toBe(1));
});

describe('day-1 gate', () => {
  const cell = (product: string, status: string, sourced = true) => ({ product, status, sources: sourced ? [{ url: 'https://a.com', date: '2026-01-01' }] : [] });
  it('counts unknown cells as not answered even with sources', () => {
    expect(isSourced(cell('a', 'unknown'))).toBe(true);
    expect(isAnswered(cell('a', 'unknown'))).toBe(false);
  });
  it('kills below 6 passing products', () => {
    const cells = Array.from({ length: 5 }, (_, i) => Array.from({ length: 6 }, () => cell('p' + i, 'works'))).flat();
    expect(gate(cells).verdict).toBe('KILL');
  });
  it('passes the real dataset above 60%', () => {
    const cells = built.flatMap((p) => p.rows.map((r) => ({ product: p.slug, status: r.status, sources: r.sources })));
    const g = gate(cells);
    expect(g.ratio).toBeGreaterThanOrEqual(0.6);
    expect(g.verdict).toBe('PASS');
  });
});

describe('labels', () => {
  it('never renders a bare works label', () => {
    for (const p of products) for (const r of p.rows) {
      const zh = statusLabel(r, 'zh');
      if (r.status === 'works') expect(zh).toMatch(/\d+ 个来源确认可用，最近一次 \d{4}-\d{2}-\d{2}/);
      expect(zh).not.toBe('能用');
    }
  });
  it('labels unknown honestly in both languages', () => {
    expect(statusLabel({ status: 'unknown', count: 0, last_date: null }, 'zh')).toBe('没查到可靠记录');
    expect(statusLabel({ status: 'unknown', count: 0, last_date: null }, 'en')).toBe('No reliable data yet');
  });
  it('pluralizes English source counts', () => {
    expect(statusLabel({ status: 'works', count: 1, last_date: '2026-01-01' }, 'en')).toContain('1 source,');
    expect(statusLabel({ status: 'works', count: 3, last_date: '2026-01-01' }, 'en')).toContain('3 sources');
  });
  it('uses custom row labels for the power bank page', () => {
    const pb = products.find((p) => p.slug === 'power-bank-3c')!;
    for (const r of pb.rows) expect(rowLabel(r, 'zh')).not.toBe(r.key);
  });
  it('tally sums to 6', () => {
    for (const p of products) expect(Object.values(tally(p)).reduce((a, b) => a + b, 0)).toBe(6);
  });
});

describe('structured data and report links', () => {
  it('builds a FAQPage with one question per row', () => {
    const ld = faqJsonLd(products[0], 'zh') as any;
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(6);
  });
  it('prefills a GitHub issue with product and row', () => {
    const u = new URL(reportUrl('https://github.com/zyziyun/guohang/issues/new', products[0], 'en', 'firmware'));
    expect(u.searchParams.get('title')).toBe('[data point] dji-pocket-4 / firmware');
    expect(u.searchParams.get('labels')).toBe('data-point');
    expect(u.searchParams.get('body')).toContain('DJI Osmo Pocket 4');
  });
});
