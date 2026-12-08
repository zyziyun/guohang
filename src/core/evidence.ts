// Platform-free product data and verdict logic. Reads the generated products.json.
import data from './products.json';
import { m, fmt, plural, localePath, type Locale } from './i18n';

export type Status = 'works' | 'works_with_steps' | 'mixed' | 'no' | 'unknown';
export type Source = { url: string; title: string; publisher: string; type: string; date: string | null; accessed: string | null; fetched: boolean; quote: string };
export type Evidence = { owner: number; official: number; media: number };
export type Row = {
  key: string; label_zh: string | null; label_en: string | null; status: Status; evidence: Evidence;
  last_date: string | null; checked: string | null; inferred: boolean; summary_zh: string; summary_en: string;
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
export const pTldr = (p: Product, l: Locale) => (l === 'zh' ? p.tldr_zh : l === 'en' ? p.tldr_en : tr(p, l)?.tldr ?? p.tldr_en);

export function rowText(p: Product, r: Row, l: Locale) {
  if (l === 'zh') return { summary: r.summary_zh, steps: r.steps_zh };
  if (l === 'en') return { summary: r.summary_en, steps: r.steps_en };
  const t = tr(p, l)?.rows[r.key];
  return { summary: t?.summary ?? r.summary_en, steps: t?.steps ?? r.steps_en };
}

export function rowLabel(p: Product, r: Row, l: Locale): string {
  const custom = l === 'zh' ? r.label_zh : l === 'en' ? r.label_en : tr(p, l)?.rows[r.key]?.label;
  return custom ?? (m(l).rows as Record<string, string>)[r.key] ?? r.key;
}

/** Verdict plus how recent the newest dated source is. Undated official pages say so. */
export function statusLabel(r: Pick<Row, 'status' | 'last_date' | 'checked'> & { evidence?: Evidence }, l: Locale): string {
  const S = m(l).status;
  // A "works" with no owner report is labeled as resting on official information.
  const long = r.status === 'works' && r.evidence && r.evidence.owner === 0 ? S.long.works_official : S.long[r.status];
  if (r.status === 'unknown') return long;
  const sep = l === 'zh' ? '，' : ', ';
  if (r.last_date) return long + sep + fmt(S.latest, { d: r.last_date });
  return long + sep + fmt(S.undated, { d: r.checked ?? '' });
}

/** "2 owner reports · 1 official page". Never collapses owners and officials into one count. */
export function evidenceLine(r: Pick<Row, 'evidence' | 'status'>, l: Locale, checkedOn: string): string {
  const E = m(l).evidence as Record<string, string>;
  const parts: string[] = [];
  for (const k of ['owner', 'official', 'media'] as const) {
    const n = r.evidence[k];
    if (n) parts.push(fmt(plural(E, k, n, l), { n }));
  }
  if (!parts.length) return fmt(E.none, { d: checkedOn });
  return parts.join(' · ');
}

/** Pages that are a topic rather than one device read badly in the device title template. */
export const isTopic = (p: Product) => ['phone', 'powerbank', 'xiaomi'].includes(p.group);
export function productTitle(p: Product, l: Locale) {
  const P = m(l).product;
  return fmt(isTopic(p) ? P.topicTitle : P.title, { name: pName(p, l) });
}
export function productH1(p: Product, l: Locale) {
  const P = m(l).product;
  return fmt(isTopic(p) ? P.topicH1 : P.h1, { name: pName(p, l) });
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
const SPEC_ROWS = new Set(['power', 'radio', 'capacity', 'cnca_lookup', 'bands']);
export const RECHECK_DAYS = 180;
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
  return fmt(isTopic(p) ? m(l).product.faqTopic : m(l).product.faqQ, { name: pName(p, l), row });
}

export function faqJsonLd(p: Product, l: Locale) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: m(l).meta.htmlLang,
    mainEntity: p.rows.map((r) => ({
      '@type': 'Question',
      name: faqName(p, r, l),
      acceptedAnswer: { '@type': 'Answer', text: `${statusLabel(r, l)}. ${rowText(p, r, l).summary}` },
    })),
  };
}

export function reportUrl(base: string, p: Product, l: Locale, rowKey?: string) {
  const I = m(l).report.issue;
  const title = `[data point] ${p.slug}${rowKey ? ' / ' + rowKey : ''}`;
  const body = [`${I.product}: ${pName(p, l)}`, `${I.row}: ${rowKey ?? ''}`, `${I.result}:`, `${I.date}:`, `${I.version}:`, `${I.city}:`, `${I.notes}:`, `${I.evidence}:`].join('\n') + '\n';
  return `${base}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=data-point`;
}
