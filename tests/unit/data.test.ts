import { describe, it, expect } from 'vitest';
import { build, validateCell } from '../../scripts/build-data.mjs';
import { gate, isAnswered, isSourced } from '../../scripts/gate.mjs';
import { products, statusLabel, verdictLabel, evidenceLine, faqJsonLd, reportUrl, tally, rowLabel, productTitle, pTldr } from '../../src/core/evidence';
import { LOCALES, m, pickLocale, plural, sentences, fitSentences, clip, nb, plain, prose } from '../../src/core/i18n';
import { searchOutcome, ALIASES, NEAR_ALIASES } from '../../src/core/search';
import { readFileSync, readdirSync } from 'node:fs';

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
      expect(r.sources.some((s) => s.fetched && /^\d{4}-\d{2}-\d{2}$/.test(s.date ?? s.accessed ?? '')), `${p.slug}/${r.key}`).toBe(true);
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
  it('never dates a source in the future, and access dates are not publish dates', () => {
    for (const p of built) for (const r of p.rows) for (const s of r.sources) {
      if (s.date) expect(s.date < '2026-12-08', `${s.url} ${s.date}`).toBe(true);
      else expect(s.accessed).toBe('2026-12-08');
    }
  });
  it('strips research notes from source titles', () => {
    for (const p of built) for (const r of p.rows) for (const s of r.sources) expect(s.title).not.toMatch(/accessed|undated|updateTime/i);
  });
  it('row recency comes from dated sources only', () => {
    for (const p of built) for (const r of p.rows) {
      const max = r.sources.map((s) => s.date).filter(Boolean).sort().at(-1) ?? null;
      expect(r.last_date).toBe(max);
    }
  });
  it('src/core/products.json is in sync with research/', () => {
    expect(products.map((p) => p.rows.map((r) => r.status + r.summary_en))).toEqual(built.map((p) => p.rows.map((r) => r.status + r.summary_en)));
  });
});

describe('validateCell', () => {
  const ok = { product: 'x', row: 'power', status: 'works', summary_zh: 'a', summary_en: 'b', sources: [{ url: 'https://a.com', type: 'official', date: '2026-01-01', fetched: true }] };
  it('accepts a good cell', () => expect(validateCell(ok)).toEqual([]));
  it('rejects a verdict with only unfetched sources', () => expect(validateCell({ ...ok, sources: [{ url: 'https://a.com', type: 'official', date: '2026-01-01', fetched: false }] }).length).toBe(1));
  it('rejects banned sources and bad dates', () => expect(validateCell({ ...ok, sources: [{ url: 'https://electronics.alibaba.com/x', type: 'official', date: '2026', fetched: true }] }).length).toBe(2));
  it('needs an explicit owner_report on forum and GitHub sources, and a known type', () => {
    expect(validateCell({ ...ok, sources: [{ url: 'https://f.com', type: 'forum_dp', date: '2026-01-01', fetched: true }] }).length).toBe(1);
    expect(validateCell({ ...ok, sources: [{ url: 'https://f.com', type: 'forum_dp', owner_report: false, date: '2026-01-01', fetched: true }] })).toEqual([]);
    expect(validateCell({ ...ok, sources: [{ url: 'https://f.com', type: 'blog', date: '2026-01-01', fetched: true }] }).length).toBe(1);
  });
  it('counts only flagged first-hand posts as owner reports', () => {
    for (const p of built) for (const r of p.rows) {
      const flagged = r.sources.filter((x: any) => x.owner_report && ['forum_dp', 'github'].includes(x.type)).length;
      expect(r.evidence.owner, `${p.slug}/${r.key}`).toBe(flagged);
    }
  });
  it('rejects a reseller page typed official', () => {
    expect(validateCell({ ...ok, sources: [{ url: 'https://www.djiusa.com/pages/x', type: 'official', date: '2026-01-01', fetched: true }] }).length).toBe(1);
    expect(validateCell({ ...ok, sources: [{ url: 'https://www.djiusa.com/pages/x', type: 'third_party', date: '2026-01-01', fetched: true }] })).toEqual([]);
  });
  it('an inferred works says inferred, not official', () => {
    expect(statusLabel({ status: 'works', last_date: '2026-01-01', checked: null, inferred: true, evidence: { owner: 0, official: 2, media: 0 } } as any, 'en')).toMatch(/^Likely works, inferred/);
  });
  it('an inferred no says inferred, never confirmed', () => {
    const r = { status: 'no', last_date: '2026-01-01', checked: null, inferred: true, evidence: { owner: 0, official: 2, media: 0 } } as any;
    for (const l of LOCALES) expect(verdictLabel(r, l)).toBe(m(l).status.long.no_inferred);
    const h2d = products.find((p) => p.slug === 'bambu-h2d')!.rows.find((x) => x.key === 'power')!;
    expect(statusLabel(h2d, 'en')).toMatch(/^Likely does not work, inferred/);
  });
  it('a row can carry its own verdict wording in every locale', () => {
    const p4 = products.find((p) => p.slug === 'dji-pocket-4')!;
    const radio = p4.rows.find((x) => x.key === 'radio')!;
    expect(verdictLabel(radio, 'en', p4)).toBe('Not FCC-authorized and not sold by DJI in the US');
    for (const l of LOCALES) expect(verdictLabel(radio, l, p4), l).not.toBe(m(l).status.long.no);
    const pb = products.find((p) => p.slug === 'power-bank-3c')!;
    for (const r of pb.rows.filter((x) => x.status === 'no')) for (const l of LOCALES) expect(verdictLabel(r, l, pb), `${l} ${r.key}`).not.toBe(m(l).status.long.no);
  });
  it('the Pocket 4 summary says DJI does not sell it, matching the Amazon note', () => {
    const p4 = products.find((p) => p.slug === 'dji-pocket-4')!;
    expect(pTldr(p4, 'en')).toMatch(/through its US channels/);
    expect(pTldr(p4, 'en')).not.toMatch(/is not sold in the US/);
  });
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
  it('never renders a bare works label: every verdict carries a date or says the page is undated', () => {
    for (const l of LOCALES) for (const p of products) for (const r of p.rows) {
      if (r.status === 'unknown') continue;
      expect(statusLabel(r, l), `${l} ${p.slug}/${r.key}`).toMatch(/\b\d{4}\b/);
    }
  });
  it('separates owner reports from official pages', () => {
    const r = { status: 'works' as const, evidence: { owner: 2, official: 1, media: 0 } };
    expect(evidenceLine(r, 'en', '2026-12-08')).toBe('2\u00a0owner reports · 1\u00a0official page');
    expect(evidenceLine(r, 'zh', '2026-12-08')).toBe('车主实测\u00a02\u00a0份 · 官方页面\u00a01\u00a0个');
    expect(evidenceLine({ status: 'unknown', evidence: { owner: 0, official: 0, media: 0 } }, 'en', '2026-12-08')).toContain('searched Dec\u00a08,\u00a02026');
  });
  it('says when a verdict rests on undated pages', () => {
    expect(statusLabel({ status: 'works', last_date: null, checked: '2026-12-08' }, 'en')).toBe('Works, source pages are undated, checked Dec\u00a08,\u00a02026');
  });
  it('uses custom row labels for the power bank page in every locale', () => {
    const pb = products.find((p) => p.slug === 'power-bank-3c')!;
    for (const l of LOCALES) for (const r of pb.rows) expect(rowLabel(pb, r, l)).not.toBe(r.key);
  });
  it('topic pages do not run through the device title template', () => {
    for (const slug of ['cn-phone-us', 'power-bank-3c', 'xiaomi-home']) {
      const p = products.find((x) => x.slug === slug)!;
      for (const l of LOCALES) expect(productTitle(p, l)).not.toMatch(/China-market China|国行国行|国行.*国行/);
    }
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
    expect(u.searchParams.get('body')).toContain('State or city');
    expect(u.searchParams.get('title')).toBe('[data point] dji-pocket-4 / firmware');
    expect(u.searchParams.get('labels')).toBe('data-point');
    expect(u.searchParams.get('body')).toContain('DJI Osmo Pocket 4');
  });
});

describe('i18n core', () => {
  it('sentence cutting keeps EE. UU. whole and never ends mid-sentence', () => {
    expect(sentences('Funciona en EE. UU. con 120 V. Hay garantía.')).toHaveLength(2);
    expect(fitSentences('Funciona en EE. UU. con 120 V. Hay garantía.', 'es', 35)).toMatch(/120 V\.$/);
    expect(fitSentences('一句话。第二句话。', 'zh', 6)).toBe('一句话。');
    expect(clip('A'.repeat(80) + '. ' + 'B'.repeat(120) + '.', 155)).toBe('A'.repeat(80) + '.');
  });

  const keys = (o: any, pre = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, pre + k + '.') : [pre + k]));
  it('no-break rules tie the pieces that must not split', () => {
    expect(nb('Funciona en EE. UU. con 220 V', 'es')).toBe('Funciona en EE.\u00a0UU. con 220\u00a0V');
    expect(nb('aux États-Unis ?', 'fr')).toBe('aux États\u2011Unis\u202f?');
    expect(nb('le 26 août 2025 à 50/60 Hz', 'fr')).toBe('le 26\u00a0août\u00a02025\u00a0à 50/60\u00a0Hz');
    expect(nb('el 24 de noviembre de 2026', 'es')).toBe('el 24\u00a0de\u00a0noviembre\u00a0de\u00a02026');
    expect(nb('since February 2023, 1320 W', 'en')).toBe('since February\u00a02023, 1320\u00a0W');
    expect(nb('100-240V', 'en')).toBe('100\u2011240V');
    expect(nb('2026 年 2 月和 3月27日', 'zh')).toBe('2026\u00a0年\u00a02\u00a0月和 3\u2060月\u206027\u2060日');
    expect(prose('FCC 在 2025 年 12 月 22 日发布', 'zh')).toBe('FCC 在 2025-12-22 发布');
    for (const l of LOCALES) for (const t of ['EE. UU. 220 V', 'États-Unis : 26 août 2025 ?', '2026 年 2 月 3月27日']) expect(plain(nb(t, l))).toBe(t);
  });
  it('meta and JSON-LD text carries no no-break characters', () => {
    for (const l of LOCALES) for (const p of products) expect(JSON.stringify(faqJsonLd(p, l))).not.toMatch(/[\u00a0\u202f\u2011\u2060]/);
  });
  it('every locale has exactly the English key set', () => {
    const en = keys(m('en')).sort();
    for (const l of LOCALES) expect(keys(m(l)).sort(), l).toEqual(en);
  });
  it('no message is left untranslated or has an em-dash', () => {
    const flat = (o: any): string[] => Object.values(o).flatMap((v: any) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v : flat(v)));
    for (const l of LOCALES) for (const v of flat(m(l))) expect(v, l).not.toContain('—');
    for (const l of ['fr', 'es'] as const) {
      const same = keys(m(l)).filter((k) => { const g = (o: any) => k.split('.').reduce((a, b) => a?.[b], o); return typeof g(m(l)) === 'string' && g(m(l)) === g(m('en')) && g(m('en')).length > 25; });
      expect(same, l).toEqual([]);
    }
  });
  it('every product row has fr and es text', () => {
    for (const p of products) for (const l of ['fr', 'es'] as const) for (const r of p.rows) expect(p.i18n[l]?.rows[r.key]?.summary, `${l} ${p.slug}/${r.key}`).toBeTruthy();
  });
  it('picks a locale from Accept-Language with en fallback', () => {
    expect(pickLocale('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh');
    expect(pickLocale('fr-CA,fr;q=0.9')).toBe('fr');
    expect(pickLocale('es-MX')).toBe('es');
    expect(pickLocale('de-DE,ja;q=0.8')).toBe('en');
    expect(pickLocale('de-DE,zh;q=0.8')).toBe('zh');
    expect(pickLocale('')).toBe('en');
  });
  it('plural picks one and other', () => {
    const g = { x_one: 'one', x_other: 'other' };
    expect(plural(g, 'x', 1, 'en')).toBe('one');
    expect(plural(g, 'x', 2, 'en')).toBe('other');
    expect(plural(g, 'x', 1, 'fr')).toBe('one');
  });
  it('core stays platform-free: no DOM, Astro or framework imports', () => {
    const dir = new URL('../../src/core/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      expect(src, f).not.toMatch(/from ['"](astro|react|vue)|document\.|window\./);
    }
  });
});

describe('search outcome', () => {
  const cards = products.map((p) => ({ search: [p.name_en, p.name_zh, p.slug, ...(ALIASES[p.slug] ?? [])].join(' ').toLowerCase(), near: (NEAR_ALIASES[p.slug] ?? []).join(' ') }));
  const phone = products.findIndex((p) => p.slug === 'cn-phone-us');
  const run = (q: string) => searchOutcome(q, cards, phone);
  const slugsOf = (q: string) => run(q).show.map((i) => products[i].slug);
  it('an empty query shows every card and no hint', () => {
    const o = run('  ');
    expect(o.show).toHaveLength(12);
    expect(o.notCovered || o.request || o.volt || o.phone).toBe(false);
  });
  it('full matches, aliases and Chinese filler', () => {
    expect(slugsOf('P1S国行能用吗')).toEqual(['bambu-p1s']);
    expect(slugsOf('pocket 4 国行')).toEqual(['dji-pocket-4']);
    expect(run('pocket 4 国行').near).toBe(false);
  });
  it('a voltage-only query leads with the voltage page, not the request link', () => {
    for (const q of ['220v 电饭煲', '吹风机', '110v']) {
      const o = run(q);
      expect(o.show, q).toEqual([]);
      expect(o.volt && !o.notCovered && !o.request, q).toBe(true);
    }
    expect(slugsOf('H2D 电压')).toEqual(['bambu-h2d']);
    expect(run('H2D 电压').near).toBe(false);
  });
  it('a different model of a covered line shows as the closest page', () => {
    expect(slugsOf('insta360 x4')).toEqual(['insta360-x5']);
    expect(run('insta360 x4').near).toBe(true);
    expect(slugsOf('GoPro')).toEqual(['dji-osmo-action']);
    expect(run('GoPro').near).toBe(true);
    expect(run('action 5 pro').near).toBe(true);
  });
  it('phones land on the phone page, drones get the FAA note', () => {
    expect(slugsOf('iPhone 17')).toEqual(['cn-phone-us']);
    expect(run('小米 15').phone).toBe(true);
    const d = run('mavic 4');
    expect(d.drone && !d.request && d.show.length === 0).toBe(true);
    expect(run('asdfgh').request).toBe(true);
  });
});

describe('design tokens', () => {
  it('global.css only references tokens that tokens.css defines', () => {
    const css = readFileSync(new URL('../../src/styles/global.css', import.meta.url), 'utf8');
    const tok = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
    const defined = new Set([...tok.matchAll(/--([\w-]+):/g)].map((x) => x[1]));
    const used = [...new Set([...css.matchAll(/var\(--([\w-]+)\)/g)].map((x) => x[1]))];
    expect(used.filter((u) => !defined.has(u))).toEqual([]);
  });
});

import { tokens, matches, isPhoneQuery } from '../../src/core/search';
import { needsRecheck } from '../../src/core/evidence';

describe('search', () => {
  it('drops filler words, including Chinese typed without spaces', () => {
    expect(tokens('pocket 4 国行')).toEqual(['pocket', '4']);
    expect(tokens('P1S国行能用吗')).toEqual(['p1s']);
    expect(tokens('Will my China version X5 work')).toEqual(['my', 'x5']);
  });
  it('needs every word to match, ignoring spaces inside names', () => {
    expect(matches('DJI Osmo Pocket 4 大疆', 'pocket4 国行')).toBe(true);
    expect(matches('米家 Xiaomi Home 扫地机 空气净化器', '米家 扫地机')).toBe(true);
    expect(matches('Bambu Lab P1S', 'P1S H2D')).toBe(false);
  });
  it('matches Chinese typed without spaces by product keywords', () => {
    const xiaomi = '国行米家设备 xiaomi home 米家 mijia 扫地机 摄像头', pb = '充电宝 3c 与中国航班 安克 移动电源';
    expect(matches(xiaomi, '米家扫地机器人')).toBe(true);
    expect(matches(xiaomi, '米家摄像头')).toBe(true);
    expect(matches(pb, '安克充电宝')).toBe(true);
    expect(matches('dji osmo pocket 4 大疆', 'pocket 4 能在美国用吗')).toBe(true);
    expect(matches(pb, '米家扫地机器人')).toBe(false);
  });
  it('spots phone band questions', () => {
    expect(isPhoneQuery('iPhone 17 国行')).toBe(true);
    expect(isPhoneQuery('Pocket 4')).toBe(false);
  });
});

describe('labels and freshness', () => {
  it('never lists the same page twice in a row', () => {
    for (const p of built) for (const r of p.rows) {
      const urls = r.sources.map((x: any) => x.url.replace(/#.*$/, '').replace(/\/$/, ''));
      expect(new Set(urls).size, `${p.slug}/${r.key}`).toBe(urls.length);
    }
  });
  it('labels a media-only works row as media, not official', () => {
    expect(statusLabel({ status: 'works', last_date: '2026-10-01', checked: null, evidence: { owner: 0, official: 0, media: 1 } } as any, 'en')).toContain(m('en').status.long.works_media);
  });
  it('says "official pages say it works" when no owner has confirmed', () => {
    expect(statusLabel({ status: 'works', last_date: '2026-10-01', checked: null, evidence: { owner: 0, official: 1, media: 0 } } as any, 'zh')).toContain(m('zh').status.long.works_official);
    expect(statusLabel({ status: 'works', last_date: '2026-10-01', checked: null, evidence: { owner: 2, official: 0, media: 0 } } as any, 'zh')).toContain(m('zh').status.long.works);
  });
  it('flags policy rows older than 180 days but never spec rows or unknowns', () => {
    expect(needsRecheck({ key: 'app', status: 'works', last_date: '2026-01-01' }, '2026-12-08')).toBe(true);
    expect(needsRecheck({ key: 'app', status: 'works', last_date: '2026-10-01' }, '2026-12-08')).toBe(false);
    expect(needsRecheck({ key: 'power', status: 'works', last_date: '2020-01-01' }, '2026-12-08')).toBe(false);
    expect(needsRecheck({ key: 'app', status: 'unknown', last_date: '2020-01-01' }, '2026-12-08')).toBe(false);
  });
});

describe('FAQ questions', () => {
  it('never doubles question marks', () => {
    for (const p of products) for (const l of LOCALES) for (const q of (faqJsonLd(p, l) as any).mainEntity)
      expect(q.name, `${p.slug} ${l}`).not.toMatch(/[?？]\s*[?？]|¿¿/);
  });
});

import { fmtDate, localizeDates, fmtMoney, localToday } from '../../src/core/i18n';
describe('locale formatting', () => {
  it('writes dates and prices the way each reader does', () => {
    expect(fmtDate('2025-12-22', 'zh')).toBe('2025-12-22');
    expect(fmtDate('2023-07', 'fr')).toBe('juillet\u00a02023');
    expect(fmtDate('2023-07', 'en')).toBe('July\u00a02023');
    expect(fmtDate('2025-12-22', 'en')).toBe('Dec\u00a022,\u00a02025');
    expect(fmtDate('2025-12-22', 'fr')).toMatch(/^22\u00a0déc\.?\u00a02025$/);
    expect(localizeDates('Le 2025-12-22, la FCC', 'fr')).not.toContain('2025-12-22');
    expect(localizeDates('2025-12-22 起', 'zh')).toBe('2025-12-22 起');
    expect(fmtMoney(2999, 'CNY', 'fr')).toMatch(/2\s?999/);
    expect(fmtMoney(2999, 'USD', 'en')).toBe('$2,999');
    expect(localToday(new Date(2026, 11, 8, 23, 30))).toBe('2026-12-08');
  });
});

import { shortName } from '../../src/core/evidence';
describe('chips', () => {
  it('keep model names and use the category for topic pages', () => {
    for (const l of LOCALES) for (const p of products) {
      const n = shortName(p, l);
      expect(n.length, `${l} ${p.slug} ${n}`).toBeLessThanOrEqual(40);
      expect(n, `${l} ${p.slug}`).not.toMatch(/^(Home|and)\b/);
    }
  });
});

import { onRequest } from '../../functions/index';
describe('Cloudflare root redirect', () => {
  const go = (h: Record<string, string>) => onRequest({ request: new Request('https://x.dev/?q=p1s', { headers: h }) }).headers.get('location');
  it('uses the cookie, then Accept-Language by q, then English, and keeps the query', () => {
    expect(go({ cookie: 'lang=fr', 'accept-language': 'zh-CN' })).toBe('/fr/?q=p1s');
    expect(go({ 'accept-language': 'zh-CN,zh;q=0.9' })).toBe('/zh/?q=p1s');
    expect(go({ 'accept-language': 'de-DE,zh;q=0.8' })).toBe('/zh/?q=p1s');
    expect(go({ 'accept-language': 'en;q=0.5,es;q=0.9' })).toBe('/es/?q=p1s');
    expect(go({ 'accept-language': 'de-DE', cookie: 'lang=xx' })).toBe('/en/?q=p1s');
  });
});

describe('inferred rows', () => {
  it('say what they were inferred from, and the basis matches the sources', () => {
    for (const p of built) for (const r of p.rows) {
      if (!r.inferred) continue;
      const id = `${p.slug}/${r.key}`;
      expect(['spec', 'media', 'global_unit'], id).toContain(r.inferred_basis);
      if (r.inferred_basis === 'spec') expect(r.evidence.official, id).toBeGreaterThan(0);
      if (r.inferred_basis === 'media') expect(r.evidence.official + r.evidence.owner, id).toBe(0);
    }
  });
  it('never counts a context source as support', () => {
    for (const p of built) for (const r of p.rows) {
      const counted = r.sources.filter((x: any) => !x.context).length;
      expect(r.evidence.owner + r.evidence.official + r.evidence.media, `${p.slug}/${r.key}`).toBe(counted);
    }
  });
});
