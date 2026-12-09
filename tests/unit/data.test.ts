import { describe, it, expect } from 'vitest';
import { build, validateCell } from '../../scripts/build-data.mjs';
import { gate, isAnswered, isSourced } from '../../scripts/gate.mjs';
import { products, SITE_COUNTS, counted, statusLabel, verdictLabel, evidenceLine, faqJsonLd, reportUrl, tally, rowLabel, productTitle, pTldr, searchKeywords } from '../../src/core/evidence';
import { LOCALES, m, pickLocale, plural, sentences, fitSentences, clip, nb, plain, prose, noOrphan, zhWords } from '../../src/core/i18n';
import { searchOutcome, stripVoltage } from '../../src/core/search';
import W from '../../src/core/search-words.json';
import { readFileSync, readdirSync } from 'node:fs';
import { cleanZeroWidth } from '../../scripts/zw.mjs';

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
  it('row recency comes from dated counted sources only, never from a background link', () => {
    for (const p of built) for (const r of p.rows) {
      const max = r.sources.filter((s) => !s.context).map((s) => s.date).filter(Boolean).sort().at(-1) ?? null;
      expect(r.last_date).toBe(max);
    }
  });
  it('one count definition: a background link adds nothing to the source, dated or undated tallies', () => {
    const rows = products.flatMap((p) => p.rows);
    const own = (r: (typeof rows)[number]) => r.sources.filter((s) => !s.context);
    expect(SITE_COUNTS.rows).toBe(rows.length);
    expect(SITE_COUNTS.sources).toBe(new Set(rows.flatMap((r) => own(r).map((s) => s.url))).size);
    expect(SITE_COUNTS.dated + SITE_COUNTS.undated + SITE_COUNTS.none).toBe(rows.length);
    expect(SITE_COUNTS.sourced).toBe(rows.filter((r) => own(r).length > 0).length);
    // The Xiaomi Home FCC row shows only the Covered List as background, so it has no counted source and no date.
    const radio = products.find((p) => p.slug === 'xiaomi-home')!.rows.find((r) => r.key === 'radio')!;
    expect(counted(radio)).toEqual([]);
    expect(radio.last_date).toBeNull();
    expect(radio.checked).toBeNull();
    expect(evidenceLine(radio, 'en', '2026-12-08')).toMatch(/No reliable source found/);
    expect(SITE_COUNTS.none).toBe(rows.filter((r) => own(r).length === 0).length);
  });
  it('verdict types match their sources: Xiaomi Home power depends, the DJI warranty rows are paid repair with one exception', () => {
    const row = (slug: string, key: string) => products.find((p) => p.slug === slug)!.rows.find((r) => r.key === key)!;
    expect(row('xiaomi-home', 'power').status).toBe('depends');
    for (const slug of ['dji-pocket-3', 'dji-osmo-360', 'dji-osmo-action']) {
      const r = row(slug, 'warranty');
      expect(r.status, slug).toBe('no');
      expect(r.status_label_en, slug).toMatch(/Care Refresh/);
    }
    // Mixed is kept for rows where reports go both ways, so every mixed row cites at least two non-official sources.
    for (const p of products) for (const r of p.rows) if (r.status === 'mixed') expect(r.evidence.owner + r.evidence.media, `${p.slug}/${r.key}`).toBeGreaterThanOrEqual(2);
  });
  it('the depends status has a short label, a long label, a legend line and a card word in every locale', () => {
    for (const l of LOCALES) {
      const s = m(l);
      for (const v of [s.status.short.depends, s.status.long.depends, s.legend.depends, s.card.depends]) expect(v, l).toBeTruthy();
      expect(statusLabel(row('xiaomi-home', 'power'), l, products.find((p) => p.slug === 'xiaomi-home'))).toContain(s.status.long.depends);
    }
    function row(slug: string, key: string) { return products.find((p) => p.slug === slug)!.rows.find((r) => r.key === key)!; }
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
    expect(verdictLabel(radio, 'en', p4)).toBe('Not FCC\u2011authorized and not sold by DJI in the US');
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
    // Each part keeps its last two words together, so a line breaks only after the dots, never before one, and never ends on "page" alone.
    expect(evidenceLine(r, 'en', '2026-12-08')).toBe('2\u00a0owner\u00a0reports\u00a0· 1\u00a0official\u00a0page');
    // Chinese UI text carries a word break between 官方 and 页面, so keep-all never splits a word.
    expect(evidenceLine(r, 'zh', '2026-12-08')).toContain('官方\u200b页面');
    expect(evidenceLine(r, 'zh', '2026-12-08').replace(/\u200b/g, '')).toBe('用户实测\u00a02\u00a0份\u00a0· 官方页面\u00a01\u00a0个');
    expect(evidenceLine({ status: 'unknown', evidence: { owner: 0, official: 0, media: 0 } }, 'en', '2026-12-08')).toContain('searched Dec\u00a08,\u00a02026');
  });
  it('every row shows a date, no-data rows too, so the method copy holds', () => {
    for (const l of LOCALES) for (const p of products) for (const r of p.rows) {
      const shown = r.status === 'unknown' ? evidenceLine(r, l, '2026-12-08') : statusLabel(r, l, p);
      expect(plain(shown), `${l} ${p.slug}/${r.key}`).toMatch(/\d{4}/);
    }
    const acc = products.find((p) => p.slug === 'dji-pocket-4')!.rows.find((r) => r.key === 'account')!;
    expect(plain(evidenceLine(acc, 'en', '2026-12-08'))).toMatch(/ · latest \w{3} \d+, 2026$/);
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
    expect(nb('le 26 août 2025 à 50/60 Hz', 'fr')).toBe('le 26\u00a0août\u00a02025 à 50/60\u00a0Hz');
    expect(nb('el 24 de noviembre de 2026', 'es')).toBe('el 24\u00a0de\u00a0noviembre\u00a0de\u00a02026');
    expect(nb('since February 2023, 1320 W', 'en')).toBe('since February\u00a02023, 1320\u00a0W');
    expect(nb('100-240V', 'en')).toBe('100\u2011240V');
    expect(nb('2026 年 2 月和 3月27日', 'zh')).toBe('2026\u00a0年\u00a02\u00a0月和 3\u2060月\u206027\u2060日');
    // A date keeps a short closing verb such as 发布 or 查看 on its line.
    expect(prose('FCC 在 2025 年 12 月 22 日发布', 'zh').replace(/\u2060/g, '')).toBe('FCC 在 2025-12-22\u00a0发布');
    // Message text has already been through nb, and its dates still become ISO.
    expect(prose(nb('FCC 在 2025 年 12 月 22 日发布', 'zh'), 'zh').replace(/\u2060/g, '')).toBe('FCC 在 2025-12-22\u00a0发布');
    expect(nb('来源页面未标日期，{d} 查看', 'zh')).toBe('来源页面未标日期，{d}\u00a0查看');
    expect(nb('最近一次 {d}', 'zh')).toBe('最近一次\u00a0{d}');
    expect(nb("Le 3C s'applique-t-il aux vols ?", 'fr')).toBe("Le 3C s'applique\u2011t\u2011il aux vols\u202f?");
    expect(nb('Les vols vérifient-ils le 3C ?', 'fr')).toContain('vérifient\u2011ils');
  });
  it('ranges, quoted voltages, 美元 and model names never split', () => {
    expect(nb('100-240V~ 50/60Hz 或 220-240V~', 'zh')).toBe('100\u2011240V~ 50/60Hz 或 220\u2011240V~');
    expect(nb('Input Voltage: 100–240 VAC, 50/60 Hz', 'en')).toBe('Input Voltage: 100\u2060–\u2060240\u00a0VAC, 50/60\u00a0Hz');
    expect(nb('100-120 VAC / 200-240 VAC', 'zh')).toBe('100\u2011120\u00a0VAC\u00a0/ 200\u2011240\u00a0VAC');
    expect(nb('标准套装 590 美元', 'zh')).toBe('标准套装 590\u00a0美\u2060元');
    expect(nb('supports Osmo Pocket 4. DJI', 'en')).toBe('supports Osmo Pocket\u00a04. DJI');
    expect(nb('una Action 4, y', 'es')).toBe('una Action\u00a04, y');
    expect(nb('不卖 Pocket 4，比如 Osmo 360 和 Action 6', 'zh')).toBe('不卖 Pocket\u00a04，比如 Osmo\u00a0360 和 Action\u00a06');
    expect(nb('Version 1.2 and DA 25-1086', 'en')).toBe('Version 1.2 and DA\u00a025\u20111086');
    expect(nb('Google Play services', 'en')).toBe('Google\u00a0Play services');
    for (const l of LOCALES) for (const t of ['100–240 VAC', '590 美元', 'Pocket 4.']) expect(plain(nb(t, l))).toBe(t);
    // nb runs twice on some strings, and the second pass changes nothing.
    for (const l of LOCALES) for (const t of ['100–240 VAC 590 美元', '100-240V~ Pocket 4']) expect(nb(nb(t, l), l)).toBe(nb(t, l));
    for (const l of LOCALES) for (const t of ['EE. UU. 220 V', 'États-Unis : 26 août 2025 ?', '2026 年 2 月 3月27日']) expect(plain(nb(t, l))).toBe(t);
  });
  it('ties units, ranges, model suffixes, standards, IDs and amounts, and nothing longer', () => {
    // Every unit the e2e break test checks.
    for (const [t, want] of [['5.1 GHz', '5.1\u00a0GHz'], ['50 kHz', '50\u00a0kHz'], ['2400 MHz', '2400\u00a0MHz'], ['20000 mAh', '20000\u00a0mAh'], ['99.5 Wh', '99.5\u00a0Wh'],
      ['1320 W', '1320\u00a0W'], ['120 VAC', '120\u00a0VAC'], ['5 VDC', '5\u00a0VDC'], ['60 Hz', '60\u00a0Hz'], ['220 V', '220\u00a0V'], ['549.99 USD', '549.99\u00a0USD']] as const)
      expect(nb(t, 'en'), t).toBe(want);
    expect(nb('5.150-5.250 GHz', 'en')).toBe('5.150\u20115.250\u00a0GHz');
    expect(nb('100 to 120 V version', 'en')).toBe('100\u00a0to\u00a0120\u00a0V version');
    expect(nb('电源 100 到 240 伏，220 伏 50 赫兹，10 到 20 分钟，100 到160Wh', 'zh')).toBe('电源 100\u00a0到\u00a0240\u00a0伏，220\u00a0伏 50\u00a0赫\u2060兹，10\u00a0到\u00a020\u00a0分\u2060钟，100\u00a0到\u2060160Wh');
    expect(nb('近9000张、600余张', 'zh')).toBe('近9000\u2060张、600\u2060余\u2060张');
    expect(nb('小米17 Pro Max 和 17 Ultra，A1 mini', 'zh')).toBe('小米17\u00a0Pro\u00a0Max 和 17\u00a0Ultra，A1\u00a0mini');
    expect(nb('PD 3.0, USD 549.99, FCC ID 2A6J8-PF003D, 2AWWH-CINSAAHA, T-Mobile', 'en')).toBe('PD\u00a03.0, USD\u00a0549.99, FCC\u00a0ID 2A6J8\u2011PF003D, 2AWWH\u2011CINSAAHA, T\u2011Mobile');
    // A number is never tied to an ordinary word, so a date or a version never pulls the next word along.
    expect(nb('24 de noviembre de 2026 indican el mismo firmware', 'es')).toBe('24\u00a0de\u00a0noviembre\u00a0de\u00a02026 indican el mismo firmware');
    expect(nb('September 2026 warranty, 11.6.602.4004 warns, Osmo 360 utilise', 'fr')).toBe('September\u00a02026 warranty, 11.6.602.4004 warns, Osmo\u00a0360 utilise');
    expect(nb('In 12 days the 12 products', 'en')).toBe('In 12\u00a0days the 12\u00a0products');
    // ISO dates keep their plain hyphens, so the date component can still find them.
    expect(nb('2026-12-01 and 2025-12-22', 'en')).toBe('2026-12-01 and 2025-12-22');
    // No tied run in any message is long enough to force a word apart at 320px.
    const flat = (o: any): string[] => Object.values(o).flatMap((v: any) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v : flat(v)));
    for (const l of ['en', 'fr', 'es'] as const) for (const v of flat(m(l))) for (const run of v.split(/[ \n]/)) expect(run.replace(/\u2060/g, '').length <= 24 || !/[\u00a0\u2011]/.test(run), `${l}: ${run}`).toBe(true);
  });
  it('heading orphan ties stay short, and Chinese headings break only between words', () => {
    expect(noOrphan('Does 3C apply to international flights')).toBe('Does 3C apply to international flights');
    expect(noOrphan('Account and cloud')).toBe('Account and\u00a0cloud');
    expect(noOrphan('Bandes cellulaires')).toBe('Bandes cellulaires');
    // A last word of two characters stays with the word before it, so 失效 never sits alone on the last line.
    expect(zhWords('召回型号与证书失效', 'zh').split('\u200b')).toEqual(['召回', '型号', '与', '证书失效']);
    expect(zhWords('每一项都写明来源数量和日期。', 'zh').split('\u200b').at(-1)).toBe('和日期。');
    const h = zhWords('国行设备带回美国，哪几项真能用', 'zh');
    expect(h.split('\u200b')).toContain('美国，哪几项');
    expect(h).not.toMatch(/美\u200b国|\u200b[，。？]/);
    expect(zhWords('Bandes cellulaires', 'fr')).toBe('Bandes cellulaires');
    expect(plain(zhWords('召回型号与证书失效', 'zh'))).toBe('召回型号与证书失效');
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
  // The same haystack the product cards carry, with names and categories in every language.
  const cards = products.map((p) => ({ search: searchKeywords(p), near: p.near_aliases.join(' ') }));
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
  it('"h2d voltage" strips the whole word and lands on the H2D page in full', () => {
    expect(stripVoltage('h2d voltage')).toBe('h2d');
    expect(stripVoltage('h2d volts')).toBe('h2d');
    for (const q of ['h2d voltage', 'H2D 电压', 'h2d voltaje']) {
      expect(slugsOf(q), q).toEqual(['bambu-h2d']);
      expect(run(q).near, q).toBe(false);
      expect(run(q).volt, q).toBe(true);
    }
  });
  it('country and question words are filler in every language', () => {
    for (const q of ['will my china pocket 4 work in the us', 'pocket 4 work in america', 'pocket 4 états-unis', 'Pocket 4 aux États-Unis ?', 'pocket 4 estados unidos', 'pocket 4 en EE. UU.', 'can i use a china pocket 4 in the united states']) {
      expect(slugsOf(q), q).toEqual(['dji-pocket-4']);
      expect(run(q).near, q).toBe(false);
    }
  });
  it('fr and es appliance questions get the voltage link, not a product request', () => {
    for (const q of ['cuiseur à riz 220 V', 'olla arrocera 220 V', 'sèche-cheveux', 'secador de pelo 110v', 'rice cooker 220v', 'adaptador enchufe']) {
      const o = run(q);
      expect(o.volt, q).toBe(true);
      expect(o.request || o.notCovered, q).toBe(false);
      expect(o.show, q).toEqual([]);
    }
  });
  it('phone words in fr and es land on the phone page with the band hint', () => {
    for (const q of ['móvil chino', 'téléphone chinois', 'teléfono xiaomi 15', 'smartphone chinois']) {
      expect(run(q).phone, q).toBe(true);
      expect(slugsOf(q), q).toEqual(['cn-phone-us']);
    }
  });
  it('a Samsung TV is not a phone question', () => {
    const o = run('samsung tv');
    expect(o.phone).toBe(false);
    expect(slugsOf('samsung tv')).not.toContain('cn-phone-us');
    expect(run('samsung galaxy s25').phone).toBe(true);
  });
  it('drone words in Chinese get the drone note before any DJI camera matches on 大疆', () => {
    for (const q of ['大疆无人机', '大疆航拍', 'dji drone', 'drone dji', 'dron dji']) {
      const o = run(q);
      expect(o.drone, q).toBe(true);
      expect(o.show, q).toEqual([]);
      expect(o.request, q).toBe(false);
    }
  });
  it('Xiaomi and Huawei devices that are not phones never land on the phone page', () => {
    for (const q of ['小米空气净化器', '小米手环', '小米电视', 'xiaomi band 9', '华为手表', 'xiaomi tv', 'huawei watch']) {
      expect(slugsOf(q), q).not.toContain('cn-phone-us');
      expect(run(q).phone, q).toBe(false);
    }
    // The purifier is in the Xiaomi page's power row, so it is a full match; a band or a TV is only the closest page.
    expect(slugsOf('小米空气净化器')).toEqual(['xiaomi-home']);
    expect(run('小米空气净化器').near).toBe(false);
    for (const q of ['小米手环', '小米电视', 'xiaomi band 9']) expect(run(q).near, q).toBe(true);
    expect(run('华为手表').request).toBe(true);
    expect(run('小米 15').phone).toBe(true);
  });
  it('a model plus a row topic is a full match on that product', () => {
    for (const [q, slug] of [['osmo 360 firmware', 'dji-osmo-360'], ['bambu a1 warranty', 'bambu-a1'], ['p1s firmware', 'bambu-p1s'], ['pocket 4 固件', 'dji-pocket-4'],
      ['pocket 4 firmware', 'dji-pocket-4'], ['pocket 4 garantie', 'dji-pocket-4'], ['pocket 3 保修', 'dji-pocket-3'], ['拓竹 a1 保修', 'bambu-a1'], ['x5 garantía', 'insta360-x5'],
      ['mise à jour pocket 4', 'dji-pocket-4'], ['h2d 升级', 'bambu-h2d']]) {
      expect(slugsOf(q), q).toEqual([slug]);
      expect(run(q).near, q).toBe(false);
    }
  });
  it('a row topic alone is not a product request', () => {
    for (const q of ['保修', '固件', '账号', 'firmware', 'warranty', 'garantie', 'garantía']) {
      const o = run(q);
      expect(o.show, q).toHaveLength(12);
      expect(o.request || o.notCovered, q).toBe(false);
    }
  });
  it('口袋相机 and "cámara de bolsillo" are the Pocket line', () => {
    expect(slugsOf('口袋相机4')).toEqual(['dji-pocket-4']);
    expect(run('口袋相机4').near).toBe(false);
    expect(slugsOf('cámara de bolsillo dji')).toEqual(['dji-pocket-4', 'dji-pocket-3']);
    expect(slugsOf('cámara de bolsillo dji')).not.toContain('xiaomi-home');
  });
  it('a plain "phone" question lands on the China-phone page', () => {
    for (const q of ['google play on chinese phone', 'chinese phone', 'phone']) {
      expect(slugsOf(q), q).toEqual(['cn-phone-us']);
      expect(run(q).phone, q).toBe(true);
    }
  });
  it('Chinese question particles such as 吗 and 呢 are filler', () => {
    for (const q of ['h2d 能用 110v 吗', 'h2d 110v 吗', 'h2d 呢']) {
      expect(slugsOf(q), q).toEqual(['bambu-h2d']);
      expect(run(q).near, q).toBe(false);
    }
    expect(run('h2d 能用 110v 吗').volt).toBe(true);
  });
  it('filler alone, such as 国行, keeps every card and asks for nothing', () => {
    for (const q of ['国行', '国行版', 'china version', '吗']) {
      const o = run(q);
      expect(o.show, q).toHaveLength(12);
      expect(o.request || o.notCovered || o.near, q).toBe(false);
    }
  });
  it('a DJI gimbal never lists the phone page, "mobile" is not "T-Mobile"', () => {
    for (const q of ['osmo mobile 7', 'dji osmo mobile 7', '大疆 osmo mobile 7']) {
      expect(slugsOf(q), q).not.toContain('cn-phone-us');
      expect(run(q).phone, q).toBe(false);
    }
  });
  it('the closest page keeps the product line: "osmo action 5" shows the Action 6 alone', () => {
    expect(slugsOf('osmo action 5')).toEqual(['dji-osmo-action']);
    expect(run('osmo action 5').near).toBe(true);
    expect(slugsOf('osmo pocket4p')).toEqual(['dji-pocket-4']);
  });
  it('the search word lists have no duplicates', () => {
    for (const k of ['stop', 'topics', 'particles', 'otherDevice', 'otherDeviceZh', 'voltage'] as const) {
      const list = (W as Record<string, string[]>)[k];
      expect(list.length, k).toBe(new Set(list).size);
    }
  });
  it('modal and question words such as 能, 能不能, 可以 and a leftover 用 are filler', () => {
    for (const [q, slug] of [['国行pocket4在美国能激活吗', 'dji-pocket-4'], ['拓竹p1s能不能在美国用', 'bambu-p1s'], ['p1s在美国用啊', 'bambu-p1s'],
      ['pocket 4 国行在美国可以用吗', 'dji-pocket-4'], ['大疆pocket3在美国能保修吗', 'dji-pocket-3'], ['osmo action 6国行在美国可以激活吗', 'dji-osmo-action'],
      ['拓竹a1国行能用国际版app吗', 'bambu-a1'], ['大疆pocket4美版和国行区别', 'dji-pocket-4'], ['大疆pocket4在美国怎么激活', 'dji-pocket-4'],
      ['拓竹p2s国行和国际版有什么区别', 'bambu-p2s'], ['insta360 x5国行能不能保修', 'insta360-x5'], ['国行pocket4能用mimo吗', 'dji-pocket-4'],
      ['p1s 国行 能连 bambu handy 吗', 'bambu-p1s'], ['没有3c的充电宝能带吗', 'power-bank-3c'], ['没有3c标志的充电宝可以带上飞机吗', 'power-bank-3c'], ['20000毫安充电宝', 'power-bank-3c']]) {
      expect(slugsOf(q), q).toEqual([slug]);
      expect(run(q).near, q).toBe(false);
    }
  });
  it('"国行 pocket 3 带去美国" shows the Pocket 3 alone, and a bare model number ranks the closest page', () => {
    expect(slugsOf('国行 pocket 3 带去美国')).toEqual(['dji-pocket-3']);
    expect(run('国行 pocket 3 带去美国').near).toBe(false);
    expect(slugsOf('pocket 3 zzz')).toEqual(['dji-pocket-3']);
  });
  it('a phone question never lists Xiaomi Home: "小米手机在美国" is the phone page alone', () => {
    for (const q of ['小米手机在美国', '国行小米手机在美国有信号吗', 'chinese xiaomi phone in the us', 'teléfono xiaomi chino en estados unidos']) {
      expect(slugsOf(q), q).toEqual(['cn-phone-us']);
      expect(run(q).phone, q).toBe(true);
    }
  });
  it('"bands" is a phone word, a single "band" is still a fitness band', () => {
    for (const q of ['oppo find x9 bands', 'china phone lte bands usa']) {
      expect(slugsOf(q), q).toEqual(['cn-phone-us']);
      expect(run(q).request, q).toBe(false);
    }
    expect(slugsOf('xiaomi band 9')).not.toContain('cn-phone-us');
  });
  it('fr "appareil photo" reaches the cameras, es "batería externa" is the power bank page', () => {
    for (const q of ['appareil photo', 'appareils photo', 'cámara de fotos']) {
      const s = slugsOf(q);
      for (const slug of ['dji-pocket-4', 'dji-pocket-3', 'dji-osmo-360', 'dji-osmo-action', 'insta360-x5']) expect(s, q).toContain(slug);
      expect(run(q).near, q).toBe(false);
    }
    for (const q of ['batería externa', '¿puedo llevar una batería externa sin 3c en el avión?', 'can i bring a power bank without 3c on a plane', 'batterie externe sans 3c en avion']) {
      expect(slugsOf(q), q).toEqual(['power-bank-3c']);
      expect(run(q).near, q).toBe(false);
    }
  });
  it('Spanish ¿ and ¡ split words like ? and !', () => {
    expect(tokens('¿funciona el pocket 4 chino?')).toEqual(['pocket', '4']);
    for (const [q, slug] of [['¿funciona el pocket 4 chino?', 'dji-pocket-4'], ['¿funciona mi p1s chino en estados unidos?', 'bambu-p1s'],
      ['¿el pocket 3 chino tiene garantía en estados unidos?', 'dji-pocket-3'], ['¿puedo activar un pocket 4 chino en ee. uu.?', 'dji-pocket-4'],
      ['¡mi osmo action 6 chino no activa!', 'dji-osmo-action'], ['¿la bambu a1 china funciona con bambu handy?', 'bambu-a1'], ['¿puedo actualizar el firmware de una p1s china?', 'bambu-p1s']]) {
      expect(slugsOf(q), q).toEqual([slug]);
      expect(run(q).near, q).toBe(false);
    }
  });
  it('chargers and USB-C go to the voltage page, never to a product request', () => {
    for (const q of ['chargeur', 'cargador', 'charger', '充电器']) {
      const o = run(q);
      expect(o.volt && !o.request && !o.notCovered, q).toBe(true);
    }
    for (const q of ['chinese pocket 4 charger', 'chargeur usb-c pocket 4', 'cargador usb-c pocket 4']) {
      expect(slugsOf(q), q).toEqual(['dji-pocket-4']);
      expect(run(q).volt, q).toBe(true);
    }
    expect(slugsOf('h2d voltaje 120')).toEqual(['bambu-h2d']);
    expect(run('h2d voltaje 120').near).toBe(false);
  });
  it('natural questions in en, fr and es land on one page', () => {
    for (const [q, slug] of [['is the china version pocket 3 covered by warranty in the us', 'dji-pocket-3'], ['does the chinese bambu a1 work with bambu handy', 'bambu-a1'],
      ['will a chinese h2d run on 110v', 'bambu-h2d'], ['bambu p2s china region', 'bambu-p2s'], ['xiaomi air purifier 220v', 'xiaomi-home'], ['can i use mi home app in the us with a chinese device', 'xiaomi-home'],
      ['puis-je mettre à jour une a1 chinoise', 'bambu-a1'], ['la h2d chinoise marche-t-elle en 110 v ?', 'bambu-h2d'], ['puis-je activer un pocket 4 chinois ?', 'dji-pocket-4'],
      ["xiaomi purificateur d'air 220 v", 'xiaomi-home'], ['¿la h2d china funciona con 110 v?', 'bambu-h2d'], ['¿puedo usar la app mi home en ee. uu.?', 'xiaomi-home']]) {
      expect(slugsOf(q), q).toEqual([slug]);
      expect(run(q).near, q).toBe(false);
    }
  });
  it('a robot vacuum in fr or es finds the Xiaomi page alone', () => {
    expect(slugsOf('aspiradora xiaomi')).toEqual(['xiaomi-home']);
    expect(slugsOf('aspirateur xiaomi')).toEqual(['xiaomi-home']);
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
    expect(tokens('Will my China version X5 work')).toEqual(['x5']);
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
    expect(fmtDate('2026-12-01', 'fr')).toBe('1er\u00a0déc.\u00a02026');
    expect(fmtDate('2026-12-11', 'fr')).toBe('11\u00a0déc.\u00a02026');
    // Translated notes write "689 USD"; the page shows money the way the facts box does.
    expect(localizeDates('à 689 USD le', 'fr')).toBe(`à ${fmtMoney(689, 'USD', 'fr')} le`);
    expect(localizeDates('a 590\u00a0USD el', 'es')).toBe(`a ${fmtMoney(590, 'USD', 'es')} el`);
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
import { localizedPath, localeRedirect } from '../../src/core/locale';
describe('paths with no language prefix', () => {
  it('follow the cookie, then Accept-Language, then English', () => {
    expect(localizedPath('/p/dji-pocket-4/', 'en-US,en;q=0.9')).toBe('/en/p/dji-pocket-4/');
    expect(localizedPath('/p/dji-pocket-4', 'zh-CN')).toBe('/zh/p/dji-pocket-4/');
    expect(localizedPath('/voltage', 'fr-FR')).toBe('/fr/voltage/');
    expect(localizedPath('/voltage/', null)).toBe('/en/voltage/');
    expect(localizedPath('/about', 'es-MX', 'lang=zh')).toBe('/zh/about/');
    expect(localizedPath('/privacy/', 'de-DE')).toBe('/en/privacy/');
    expect(localizedPath('/voltage/x', 'en')).toBeNull();
    expect(localizedPath('/zh/voltage/', 'en')).toBeNull();
  });
  it('redirect with 307, keep the query and vary by cookie and language', () => {
    const r = localeRedirect(new Request('https://x.dev/p/bambu-p1s?q=1', { headers: { 'accept-language': 'es-ES' } }))!;
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe('/es/p/bambu-p1s/?q=1');
    expect(r.headers.get('vary')).toBe('Cookie, Accept-Language');
    expect(localeRedirect(new Request('https://x.dev/p/a/b'))).toBeNull();
  });
});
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

import { noOrphan as tie, nb as nbx } from '../../src/core/i18n';
describe('short labels', () => {
  it('group labels keep the brand and the last two words together', () => {
    expect(m('fr').groups.bambu).toContain('Bambu Lab');
    expect(tie(m('fr').groups.powerbank)).toBe('Batteries externes en Chine');
    expect(tie(nbx('Power banks on flights in or into China, 3C rule', 'en'))).toMatch(/3C rule$/);
    expect(tie(nbx('Smartphones de versión china', 'es'))).toMatch(/versión china$/);
  });
  it('a tie never makes an unbreakable run longer than its limit, counting words nb already tied', () => {
    expect(tie(nbx('Google Play services', 'en'), 14)).toBe(nbx('Google Play services', 'en'));
    expect(tie('Does 3C apply to international flights')).toBe('Does 3C apply to international flights');
  });
  it('Chinese UI text gets word breaks, so 日期, 失败 and 不猜 never split', () => {
    const L = m('zh').legend;
    expect(L.works).toMatch(/日期$/);
    expect(L.works).toContain('​');
    expect(L.mixed).not.toMatch(/失​败/);
    expect(L.unknown).toMatch(/不猜$/);
    expect(L.unknown).not.toMatch(/不​猜/);
  });
  it('About counts inferred verdicts by their basis from the data', () => {
    const inf = products.flatMap((p) => p.rows).filter((r) => r.inferred);
    const by = (b: string) => inf.filter((r) => r.inferred_basis === b).length;
    expect(by('spec') + by('global_unit') + by('media')).toBe(inf.length);
    expect(by('spec')).toBeLessThan(inf.length);
  });
});

import QUERIES from './queries.json';
describe('natural queries in 4 languages', () => {
  const cards = products.map((p) => ({ search: searchKeywords(p), near: p.near_aliases.join(' ') }));
  const phone = products.findIndex((p) => p.slug === 'cn-phone-us');
  const shown = (q: string) => {
    const o = searchOutcome(q, cards, phone);
    const s = o.show.length === products.length ? 'ALL' : o.show.map((i) => products[i].slug).join(',');
    const flags = [o.near && 'NEAR', o.volt && 'volt', o.phone && 'phone', o.drone && 'drone', o.notCovered && 'notCovered', o.request && 'REQ'].filter(Boolean).join(',');
    return [s, flags];
  };
  it(`${QUERIES.queries.length} reviewed queries keep their outcome`, () => {
    expect(QUERIES.queries.length).toBeGreaterThanOrEqual(600);
    for (const [l, q, s, f] of QUERIES.queries) expect(shown(q), `${l}: ${q}`).toEqual([s, f]);
  });
  it('appliance questions go to the voltage link, never to the phone page', () => {
    for (const q of ['xiaomi rice cooker 110v', 'cuiseur à riz xiaomi', 'arrocera xiaomi', 'xiaomi smart plug us', 'xiaomi kettle']) {
      const o = searchOutcome(q, cards, phone);
      expect(o.volt, q).toBe(true);
      expect(o.show, q).not.toContain(phone);
      expect(o.request, q).toBe(false);
    }
  });
  it('海外版 is filler, and 灵眸 and 运动相机 name DJI lines', () => {
    for (const q of ['海外版和国行区别', '海外版']) expect(shown(q), q).toEqual(['ALL', '']);
    expect(shown('灵眸口袋 4')).toEqual(['dji-pocket-4', '']);
    expect(shown('灵眸口袋3')).toEqual(['dji-pocket-3', '']);
    expect(shown('大疆运动相机')).toEqual(['dji-osmo-action', '']);
  });
  it('"volte" is a phone word, not a voltage word', () => {
    expect(shown('volte chinese phone at&t')).toEqual(['cn-phone-us', 'phone']);
  });
  it('zh purchase phrasing and 一样吗 are filler', () => {
    for (const q of ['国内买的pocket4', '国内买的 pocket 4 美国能用吗', '从国内带回来的pocket4', '带回来的pocket 4', '回国买的pocket4', '淘宝买的pocket4', 'pocket4 国行和美版一样吗', 'pocket4 到底一样不一样'])
      expect(shown(q), q).toEqual(['dji-pocket-4', '']);
    expect(shown('从国内带回来的h2d')).toEqual(['bambu-h2d', '']);
    expect(shown('国行和美版一样吗')).toEqual(['ALL', '']);
  });
  it('lamps, air conditioners, hair dryers and kettles go to the voltage link in 4 languages, never to the phone page', () => {
    for (const q of ['小米台灯 110v', '米家台灯美国能用吗', '小米空调', '格力空调美国', '戴森吹风机国行', '小米电水壶美国能用吗', '电水壶 110v', '热水壶',
      'xiaomi lamp 110v', 'desk lamp from china', 'air conditioner from china', 'chinese hair dryer in us', 'chinese kettle',
      'lampe chinoise', 'climatiseur chinois', 'sèche-cheveux chinois 220 v', 'bouilloire chinoise',
      'lámpara china', 'aire acondicionado chino', 'secador de pelo chino 220 v', 'hervidor chino']) {
      const o = searchOutcome(q, cards, phone);
      expect(o.volt, q).toBe(true);
      expect(o.show, q).not.toContain(phone);
      expect(o.phone, q).toBe(false);
      expect(o.request, q).toBe(false);
    }
  });
  it('a charger word keeps a power bank on its own page', () => {
    expect(shown('充电宝')).toEqual(['power-bank-3c', '']);
    expect(shown('pocket 4 充电器')).toEqual(['dji-pocket-4', 'volt']);
  });
  it('cámara de acción ranks the action cameras, and banco de energía and banque d\'énergie are power banks', () => {
    expect(shown('cámara de acción')).toEqual(['dji-osmo-action', '']);
    expect(shown('cámara de acción dji china')).toEqual(['dji-osmo-action', '']);
    for (const q of ['banco de energía', 'banco de energía chino en avión', "banque d'énergie", "banque d'énergie chinoise en avion", 'power bank'])
      expect(shown(q), q).toEqual(['power-bank-3c', '']);
  });
  it('a model with fcc or a charging word is a full match in every locale', () => {
    for (const q of ['pocket 4 fcc', 'pocket 4 fcc id', 'pocket 4 charging', 'pocket 4 charge', 'pocket 4 充电', 'pocket 4 recharge', 'pocket 4 recharger', 'pocket 4 carga', 'pocket 4 cargar']) {
      // "recharger" also holds the voltage word "charger", so it may add the voltage hint, but the Pocket 4 stays a full match.
      expect(shown(q)[0], q).toBe('dji-pocket-4');
      expect(searchOutcome(q, cards, phone).near, q).toBe(false);
    }
    expect(shown('x5 充电')).toEqual(['insta360-x5', '']);
    expect(shown('fcc')).toEqual(['ALL', '']);
  });
});

import { tieEnd, zhTail } from '../../src/core/i18n';
describe('line-break rules from the v14 review', () => {
  it('ties a number to a currency code and to a duration in every Latin locale', () => {
    expect(nbx('priced at 189 CNY for 1 year or 299 CNY for 2 years', 'en')).toBe('priced at 189 CNY for 1 year or 299 CNY for 2 years');
    expect(nbx('189 CNY pour 1 an ou 2 ans', 'fr')).toBe('189 CNY pour 1 an ou 2 ans');
    expect(nbx('189 CNY por 1 año o 2 años', 'es')).toBe('189 CNY por 1 año o 2 años');
  });
  it('keeps a separator at the end of a line in every locale', () => {
    expect(nbx('Xiaomi Home / écosystème Mijia', 'fr')).toBe('Xiaomi Home / écosystème Mijia');
    expect(nbx('官方页面 3 个 · 其他来源 1 个', 'zh')).toContain('个 · 其他');
    expect(evidenceLine({ status: 'works', evidence: { owner: 0, official: 3, media: 1 } }, 'es', '2026-12-08')).toContain(' · ');
    // The short code after the dash stays on the line with the dash and the code before it.
    expect(nbx('FCC ID 2A6J8-PF002A - A1', 'en')).toContain('2A6J8\u2011PF002A\u00a0\u2011\u00a0A1');
  });
  it('short prefixes and section numbers keep their hyphen or space', () => {
    expect(nbx('par e-mail depuis mi-2025, section 1709', 'fr')).toBe('par e‑mail depuis mi‑2025, section 1709');
    expect(nbx('gardez-le compressé', 'fr')).toBe('gardez‑le compressé');
    expect(nbx('zh-CN', 'en')).toBe('zh-CN');
  });
  it('the end of a paragraph, a step or a quote moves down as one unit', () => {
    expect(tieEnd('Contact DJI Support first.', 'en')).toBe('Contact DJI Support first.');
    expect(tieEnd('new messages automatically.', 'en')).toBe('new messages automatically.');
    expect(tieEnd('which disabled my call-functionality', 'en')).toBe('which disabled my call\u2011functionality');
    // A tail longer than TIE_MAX is left to text-wrap and the page's own line check, so it never pushes a word up alone.
    expect(tieEnd('Equipment on the list cannot receive new FCC equipment authorizations.', 'en')).not.toMatch(/\u00a0/);
    expect(zhTail('可能是产品还没收录，或者链接写错了。')).toBe('可能是产品还没收录，或者链⁠接⁠写⁠错⁠了。');
    expect(zhTail('依据是国际版的 FCC 授权。')).toBe('依据是国际版的 FCC 授⁠权。');
    expect(zhWords('最近一次是哪天。查不到就写没查到', 'zh')).not.toMatch(/最近​一次|哪​天|查​不到/);
  });});

import { zhGlue, TIE_MAX } from '../../src/core/i18n';
describe('line-break rules from the v15 review', () => {
  it('FCC ID stays together and ID is never read as a model code', () => {
    expect(nbx('Look up FCC ID 2A6J8-PF002A first', 'en')).toContain('FCC\u00a0ID');
    expect(nbx('Look up FCC ID 2A6J8-PF002A first', 'en')).not.toContain('ID\u00a02A6J8');
  });
  it('an ellipsis stays with the word before it', () => {
    expect(nbx('the README says … and more', 'en')).toContain('says\u00a0…');
    expect(nbx('le texte dit [...] ensuite', 'fr')).not.toMatch(/^ \[/);
  });
  it('short compounds keep a no-break hyphen, a language tag does not', () => {
    expect(nbx('a push-button here', 'en')).toContain('push\u2011button');
    expect(nbx('zh-CN', 'en')).toBe('zh-CN');
    expect(nbx('a very-longcompoundword here', 'en')).not.toContain('\u2011');
  });
  it('zh brand and topic words are glued, and a slash between Han characters breaks only after it', () => {
    expect(zhGlue('大疆充电宝保修')).toBe('大\u2060疆充\u2060电\u2060宝保\u2060修');
    expect(nbx('国行/美版', 'zh')).toBe('国行/\u2060美版');
  });
  it('a number before "de" stays with it in es and fr', () => {
    expect(nbx('el 14 de marzo', 'es')).toContain('14\u00a0de');
    expect(nbx('plus de 3 de ces', 'fr')).toContain('3\u00a0de');
  });
  it('a tied ending is never longer than TIE_MAX', () => {
    expect(TIE_MAX).toBe(14);
    expect(noOrphan('one two three four five six seven', 40)).not.toMatch(/\u00a0\S{15,}$/);
  });
});

describe('search cases from the v16 review', () => {
  const cards = products.map((p) => ({ search: searchKeywords(p), near: p.near_aliases.join(' ') }));
  const phone = products.findIndex((p) => p.slug === 'cn-phone-us');
  const out = (q: string) => searchOutcome(q, cards, phone);
  const slugs = (q: string) => out(q).show.map((i) => products[i].slug);
  it('import, release, availability, how to fix and switching to English are filler in 4 languages', () => {
    for (const [q, s] of [['pocket 4 china import', 'dji-pocket-4'], ['dji pocket 4 us release', 'dji-pocket-4'], ['osmo 360 us availability', 'dji-osmo-360'],
      ['osmo action 6 china import', 'dji-osmo-action'], ['pocket4 国行 激活不了怎么办', 'dji-pocket-4'], ['pocket 4 国行版 能切英文吗', 'dji-pocket-4'],
      ['pocket 4 how to fix activation', 'dji-pocket-4'], ['can pocket 4 switch to english', 'dji-pocket-4'], ['pocket 4 importée de chine', 'dji-pocket-4'],
      ['pocket 4 disponible aux états-unis', 'dji-pocket-4'], ['pocket 4 passer en anglais', 'dji-pocket-4'], ['pocket 4 importada', 'dji-pocket-4'],
      ['lanzamiento pocket 4 eeuu', 'dji-pocket-4'], ['pocket 4 cambiar a inglés', 'dji-pocket-4'], ['pocket4 进口', 'dji-pocket-4'], ['pocket4 美国有货吗', 'dji-pocket-4']]) {
      expect(slugs(q), q).toEqual([s]);
      expect(out(q).near, q).toBe(false);
    }
  });
  it('one named product plus words no card knows is a full match, but another model never is', () => {
    expect(slugs('pocket 4 grey market')).toEqual(['dji-pocket-4']);
    expect(out('pocket 4 grey market').near).toBe(false);
    for (const q of ['pocket 4 pro', 'pocket 4p china version', 'insta360 x4 china version', 'insta360 flow china version', 'dji mic 2', 'dji rs 4 china version', 'bambu a1 mini china version'])
      expect(out(q).near, q).toBe(true);
  });
  it('smart home, toothbrush and maison connectée never land on the phone page', () => {
    expect(slugs('小米智能家居 美国')).toEqual(['xiaomi-home']);
    expect(slugs('maison connectée xiaomi états-unis')).toEqual(['xiaomi-home']);
    expect(out('maison connectée xiaomi états-unis').near).toBe(false);
    for (const q of ['小米 电动牙刷 美国 能用吗', 'brosse à dents xiaomi', 'cepillo de dientes xiaomi', 'xiaomi electric toothbrush china']) {
      expect(slugs(q), q).toEqual(['xiaomi-home']);
      expect(out(q).volt, q).toBe(true);
      expect(out(q).phone, q).toBe(false);
    }
  });
  it('china rom with google play goes to the phone page, AirPods never do', () => {
    expect(slugs('china rom google play')).toEqual(['cn-phone-us']);
    expect(out('china rom google play').phone).toBe(true);
    for (const q of ['苹果 airpods 国行', 'airpods china version', 'airpods version chinoise']) {
      expect(slugs(q), q).toEqual([]);
      expect(out(q).phone, q).toBe(false);
      expect(out(q).request, q).toBe(true);
    }
  });
  it('appareil and aparato alone pick no product', () => {
    expect(out('appareil chinois aux usa').show).toHaveLength(products.length);
    expect(out('aparato chino en usa').show).toHaveLength(products.length);
    expect(slugs('tension 110 v appareil chinois')).toEqual([]);
    expect(out('tension 110 v appareil chinois').volt).toBe(true);
  });
  it('outlet and appliance questions go to the voltage link alone', () => {
    for (const q of ['美国 插座 中国 电器', '手机充电器 美国', 'outlet', '电热水壶 美国', '卷发棒 美国']) {
      expect(slugs(q), q).toEqual([]);
      expect(out(q).volt, q).toBe(true);
      expect(out(q).request, q).toBe(false);
    }
  });
  it('a comparison shows both products as full matches', () => {
    expect(slugs('pocket 4 vs pocket 3')).toEqual(['dji-pocket-4', 'dji-pocket-3']);
    expect(slugs('osmo 360 vs x5')).toEqual(['dji-osmo-360', 'insta360-x5']);
    expect(out('osmo 360 vs x5').near).toBe(false);
  });
  it('a portable charger is a power bank, and a brand never blocks it', () => {
    for (const q of ['cargador portátil vuelo china', 'chargeur portable avion chine', 'xiaomi power bank flight', '小米 充电宝 3c', '充电宝 托运']) {
      expect(slugs(q), q).toEqual(['power-bank-3c']);
      expect(out(q).near, q).toBe(false);
      expect(out(q).volt, q).toBe(false);
    }
  });
  it('en vivo is not the Vivo brand, and ban words are row topics', () => {
    expect(out('pocket 4 transmisión en vivo').phone).toBe(false);
    expect(slugs('dji ban')).toEqual(['dji-pocket-4', 'dji-pocket-3', 'dji-osmo-360', 'dji-osmo-action']);
    expect(out('is it legal to use').show).toHaveLength(products.length);
  });
});

describe('fixes from the v16 review', () => {
  it('every change log entry starts with a row label as the page shows it', () => {
    for (const p of products) {
      for (const c of p.changes ?? []) {
        for (const l of LOCALES) {
          const text = (c as Record<string, string>)[l];
          const labels = p.rows.map((r) => plain(rowLabel(p, r, l)));
          // A page launch entry names no row. Others start with one row label, or several joined by commas.
          if (/^(Page published|页面上线|Page publiée|Página publicada)/.test(text)) continue;
          const ok = labels.some((x) => [l === 'fr' ? ' :' : l === 'zh' ? '：' : ':', l === 'zh' ? '、' : ', '].some((sep) => text.startsWith(x + sep)) || (/[?？]$/.test(x) && text.startsWith(x + ' ')));
          expect(ok, `${p.slug} ${l}: ${text}`).toBe(true);
        }
      }
    }
  });

  it('marks the P2S account, app and firmware rows inferred from policy pages, not confirmed', () => {
    const p = products.find((x) => x.slug === 'bambu-p2s')!;
    for (const k of ['account', 'app', 'firmware']) {
      const r = p.rows.find((x) => x.key === k)!;
      expect(r.inferred, k).toBe(true);
      expect(r.inferred_basis, k).toBe('spec');
    }
  });

  it('cites the IT之家 Care Refresh price article on the Action 6 warranty row', () => {
    const p = products.find((x) => x.slug === 'dji-osmo-action')!;
    const r = p.rows.find((x) => x.key === 'warranty')!;
    expect(r.sources.some((s) => /ithome\.com/.test(s.url) && /189/.test(s.quote ?? ''))).toBe(true);
  });

  it('writes a space before V and A in Xiaomi Home voltages in every Latin locale', () => {
    const page = readFileSync('dist/en/p/xiaomi-home/index.html', 'utf8') + readFileSync('dist/fr/p/xiaomi-home/index.html', 'utf8') + readFileSync('dist/es/p/xiaomi-home/index.html', 'utf8');
    // Quotes stay verbatim, so only the site's own text is checked.
    const text = page.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<q\b[\s\S]*?<\/q>/g, '').replace(/<[^>]*>/g, ' ');
    expect(text).not.toMatch(/\d(?:V|A)\b(?!~)/);
  });

  it('puts narrow no-break spaces inside French guillemets', () => {
    expect(nb('\u00ab Mi Home \u00bb', 'fr')).toMatch(/^\u00ab\u202fMi[\u00a0 ]Home\u202f\u00bb$/);
  });

  it('swaps zero-width characters for markup that lays out the same', () => {
    const html = '<title>国\u2060行</title><p title="a\u200bb">能\u200b用\u2060吗</p><script>"\u200b"</script>';
    const out = cleanZeroWidth(html);
    expect(out).toBe('<title>国行</title><p title="ab">能<wbr><span class="nw">用吗</span></p><script>"\u200b"</script>');
  });

  it('leaves no zero-width character in any built page outside scripts', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.html') ? [`${d}/${e.name}`] : []));
    for (const f of walk('dist')) {
      const t = readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
      expect(/[\u200b\u2060\u200c\u200d\ufeff]/.test(t), f).toBe(false);
    }
  });
});
