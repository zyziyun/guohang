// Platform-free product data and verdict logic. Reads the generated products.json.
import data from './products.json';
import { m, fmt, plural, localePath, fmtDate, localizeDates, type Locale } from './i18n';
import RULES from './rules.json';

export type Status = 'works' | 'works_with_steps' | 'mixed' | 'no' | 'unknown';
export type Source = { url: string; title: string; publisher: string; type: string; date: string | null; accessed: string | null; fetched: boolean; quote: string; owner_report?: boolean; context?: boolean };
export type Evidence = { owner: number; official: number; media: number };
export type Row = {
  key: string; label_zh: string | null; label_en: string | null; status: Status; evidence: Evidence;
  last_date: string | null; checked: string | null; inferred: boolean; inferred_basis: 'spec' | 'media' | 'global_unit' | null; summary_zh: string; summary_en: string;
  steps_zh: string; steps_en: string; sources: Source[];
};
export type Price = { amount: number; sale: number | null; note: string; url: string; date: string } | null;
type Tr = { name: string; tldr: string; rows: Record<string, { summary: string; steps: string; label?: string }> };
export type Product = {
  slug: string; group: string; brand: string; name_zh: string; name_en: string; launch_date: string | null;
  cn_price: Price; us_price: Price; tldr_zh: string; tldr_en: string; newest_source: string | null; rows: Row[];
  i18n: Partial<Record<Locale, Tr>>;
};

export const products = data.products as unknown as Product[];
export const getProduct = (slug: string) => products.find((p) => p.slug === slug);
export const GROUP_ORDER = ['dji', 'bambu', 'insta360', 'xiaomi', 'phone', 'powerbank'] as const;

const tr = (p: Product, l: Locale) => p.i18n?.[l];

export const pName = (p: Product, l: Locale) => (l === 'zh' ? p.name_zh : l === 'en' ? p.name_en : tr(p, l)?.name ?? p.name_en);
export const pTldr = (p: Product, l: Locale) => localizeDates(l === 'zh' ? p.tldr_zh : l === 'en' ? p.tldr_en : tr(p, l)?.tldr ?? p.tldr_en, l);

export function rowText(p: Product, r: Row, l: Locale) {
  if (l === 'zh') return { summary: r.summary_zh, steps: r.steps_zh };
  if (l === 'en') return { summary: localizeDates(r.summary_en, l), steps: r.steps_en && localizeDates(r.steps_en, l) };
  const t = tr(p, l)?.rows[r.key];
  const summary = t?.summary ?? r.summary_en, steps = t?.steps ?? r.steps_en;
  return { summary: localizeDates(summary, l), steps: steps && localizeDates(steps, l) };
}

export function rowLabel(p: Product, r: Row, l: Locale): string {
  const custom = l === 'zh' ? r.label_zh : l === 'en' ? r.label_en : tr(p, l)?.rows[r.key]?.label;
  return custom ?? (m(l).rows as Record<string, string>)[r.key] ?? r.key;
}

/** Verdict plus how recent the newest dated source is. Undated official pages say so. */
export function statusLabel(r: Pick<Row, 'status' | 'last_date' | 'checked'> & { evidence?: Evidence; inferred?: boolean }, l: Locale): string {
  const S = m(l).status;
  // A "works" with no owner report says what it rests on instead: official pages, or media only.
  const e = r.evidence;
  // An inferred "works" says so instead of leaning on pages about a different unit.
  const long = r.status === 'works' && r.inferred ? S.long.works_inferred
    : r.status === 'works' && e && e.owner === 0 ? (e.official > 0 ? S.long.works_official : S.long.works_media) : S.long[r.status];
  if (r.status === 'unknown') return long;
  const sep = l === 'zh' ? '，' : ', ';
  if (r.last_date) return long + sep + fmt(S.latest, { d: fmtDate(r.last_date, l) });
  return long + sep + fmt(S.undated, { d: fmtDate(r.checked, l) });
}

/** "2 owner reports · 1 official page". Never collapses owners and officials into one count. */
export function evidenceLine(r: Pick<Row, 'evidence' | 'status'>, l: Locale, checkedOn: string): string {
  const E = m(l).evidence as Record<string, string>;
  const parts: string[] = [];
  for (const k of ['owner', 'official', 'media'] as const) {
    const n = r.evidence[k];
    // A no-break space ties the count to its word, so "1 | other source" never splits.
    if (n) parts.push(fmt(plural(E, k, n, l), { n }).replace(/(\d) /, '$1\u00a0').replace(/ (\d)/, '\u00a0$1'));
  }
  if (!parts.length) return fmt(E.none, { d: fmtDate(checkedOn, l) });
  return parts.join(' · ');
}

/** Pages that are a topic rather than one device read badly in the device title template. */
export const isTopic = (p: Product) => ['phone', 'powerbank', 'xiaomi'].includes(p.group);
/** Name without the brand prefix, for compact chips: "Osmo Pocket 4", "P1S". */
export function shortName(p: Product, l: Locale) {
  // Topic pages have no model number to keep, so their chip is the category name.
  if (isTopic(p)) return (m(l).groups as Record<string, string>)[p.group];
  const brands = [p.brand, '大疆', '拓竹', '影石', 'DJI', 'Bambu Lab', 'Insta360'].filter(Boolean);
  const n = pName(p, l);
  const b = brands.find((x) => n.startsWith(x + ' ') && n.length > x.length + 3);
  return b ? n.slice(b.length + 1) : n;
}

export function productTitle(p: Product, l: Locale) {
  const P = m(l).product;
  const t = fmt(isTopic(p) ? P.topicTitle : P.title, { name: pName(p, l) });
  // Search results cut titles near 65 characters; a long topic name stands on its own.
  return t.length <= 68 ? t : pName(p, l);
}
/** Product name for headings: the Latin model name never breaks across lines, so "Osmo Pocket 4" stays whole. */
export function nbName(p: Product, l: Locale) {
  const n = pName(p, l);
  return isTopic(p) ? n : n.replace(/([A-Za-z0-9]) (?=[A-Za-z0-9])/g, '$1\u00a0');
}

export function productH1(p: Product, l: Locale) {
  const P = m(l).product;
  return fmt(isTopic(p) ? P.topicH1 : P.h1, { name: nbName(p, l) });
}

/** Extra search words per product, so 口袋, 一加 or anker find the right page. */
export const ALIASES: Record<string, string[]> = {
  'dji-pocket-4': ['口袋4', 'pocket4', 'op4', 'osmo', '大疆', 'dji'],
  'dji-pocket-3': ['口袋3', 'pocket3', 'op3', 'osmo', '大疆', 'dji'],
  'dji-osmo-360': ['360', 'osmo', '全景', '大疆', 'dji'],
  'dji-osmo-action': ['action6', '运动相机', 'gopro', 'osmo', '大疆', 'dji'],
  'bambu-a1': ['a1mini', '拓竹', 'bambu', '3d', '打印机', 'printer'],
  'bambu-p1s': ['p1p', '拓竹', 'bambu', '3d', '打印机', 'printer'],
  'bambu-p2s': ['拓竹', 'bambu', '3d', '打印机', 'printer'],
  'bambu-h2d': ['h2s', '拓竹', 'bambu', '3d', '打印机', 'printer'],
  'insta360-x5': ['x4', '影石', '全景', 'insta'],
  'xiaomi-home': ['米家', 'mijia', 'mihome', '小米', 'xiaomi', '扫地机', '摄像头', 'vacuum', 'camera'],
  'cn-phone-us': ['手机', '小米', 'xiaomi', '一加', 'oneplus', '华为', 'huawei', 'vivo', 'oppo', 'honor', '荣耀', 'phone', 'volte', 't-mobile'],
  'power-bank-3c': ['充电宝', '移动电源', '3c', 'ccc', 'anker', '安克', 'powerbank', '飞机', 'flight'],
};

/** Rows about policy (accounts, apps, firmware, warranty, flight rules) go stale; spec rows such as voltage do not. */
const SPEC_ROWS = new Set(RULES.specRows);
export const RECHECK_DAYS = RULES.recheckDays;
export function needsRecheck(r: Pick<Row, 'key' | 'status' | 'last_date'>, today: string): boolean {
  if (r.status === 'unknown' || SPEC_ROWS.has(r.key) || !r.last_date) return false;
  return (Date.parse(today) - Date.parse(r.last_date)) / 86400000 > RECHECK_DAYS;
}

export const shortLabel = (s: Status, l: Locale) => m(l).status.short[s];

export function tally(p: Product) {
  const t: Record<Status, number> = { works: 0, works_with_steps: 0, mixed: 0, no: 0, unknown: 0 };
  for (const r of p.rows) t[r.status]++;
  return t;
}

export const productPath = (slug: string, l: Locale) => localePath(l, `/p/${slug}/`);

/** Topic rows whose label is already a question keep it as is, so no "? ?" or "¿¿". */
function faqName(p: Product, r: Row, l: Locale): string {
  const row = rowLabel(p, r, l);
  if (isTopic(p) && /[?？]$/.test(row)) return row;
  // After a colon, French and Spanish continue in lower case: "… : compte et cloud ?". Acronyms such as FCC stay.
  const r2 = (l === 'fr' || l === 'es') && !isTopic(p) && /^[A-ZÀ-Ý][a-zà-ÿ]/.test(row) ? row[0].toLowerCase() + row.slice(1) : row;
  return fmt(isTopic(p) ? m(l).product.faqTopic : m(l).product.faqQ, { name: pName(p, l), row: r2 });
}

export function faqJsonLd(p: Product, l: Locale) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: m(l).meta.htmlLang,
    mainEntity: p.rows.map((r) => ({
      '@type': 'Question',
      name: faqName(p, r, l),
      acceptedAnswer: { '@type': 'Answer', text: `${statusLabel(r, l)}${l === 'zh' ? '。' : '. '}${rowText(p, r, l).summary}` },
    })),
  };
}

export interface ReportFields { row?: string; rowLabel?: string; result?: string; resultLabel?: string; date?: string; version?: string; city?: string; notes?: string; link?: string }

/** The issue text for a reader data point. Labels are in the reader's language; the title keeps stable keys for triage. */
export function reportText(p: Pick<Product, 'slug'>, name: string, labels: Record<string, string>, f: ReportFields = {}) {
  const title = ['[data point] ' + p.slug, f.row, f.result].filter(Boolean).join(' / ');
  const body = [
    `${labels.product}: ${name}`, `${labels.row}: ${f.rowLabel ?? f.row ?? ''}`, `${labels.result}: ${f.resultLabel ?? ''}`,
    `${labels.date}: ${f.date ?? ''}`, `${labels.version}: ${f.version ?? ''}`, `${labels.city}: ${f.city ?? ''}`,
    `${labels.notes}: ${f.notes ?? ''}`, `${labels.evidence}: ${f.link ?? ''}`,
  ].join('\n') + '\n';
  return { title, body };
}

export const issueUrl = (base: string, t: { title: string; body: string }) =>
  `${base}?title=${encodeURIComponent(t.title)}&body=${encodeURIComponent(t.body)}&labels=data-point`;

export const mailUrl = (to: string, t: { title: string; body: string }) =>
  `mailto:${to}?subject=${encodeURIComponent(t.title)}&body=${encodeURIComponent(t.body)}`;

export function reportUrl(base: string, p: Product, l: Locale, rowKey?: string) {
  const r = rowKey ? p.rows.find((x) => x.key === rowKey) : undefined;
  return issueUrl(base, reportText(p, pName(p, l), m(l).report.issue, { row: rowKey, rowLabel: r && rowLabel(p, r, l) }));
}
