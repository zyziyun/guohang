// Platform-free product data and verdict logic. Reads the generated products.json.
import data from './products.json';
import { m, fmt, plural, localePath, fmtDate, prose, nb, noOrphan, zhWords, plain, LOCALES, type Locale } from './i18n';
import { reportText, issueUrl } from './report';
export { reportText, issueUrl, mailUrl, type ReportFields } from './report';
import RULES from './rules.json';
import { siteCounts } from './counts.js';
export { counted } from './counts.js';
/** Every count the site prints, with one definition of a cited source: background links never count. */
export const SITE_COUNTS = siteCounts(data.products as unknown as Product[]);

export type Status = 'works' | 'works_with_steps' | 'mixed' | 'depends' | 'no' | 'unknown';
export type Source = { url: string; title: string; publisher: string; type: string; date: string | null; accessed: string | null; fetched: boolean; quote: string; owner_report?: boolean; context?: boolean };
export type Evidence = { owner: number; official: number; media: number };
export type Row = {
  key: string; label_zh: string | null; label_en: string | null; status: Status; evidence: Evidence;
  status_label_zh?: string | null; status_label_en?: string | null;
  last_date: string | null; checked: string | null; inferred: boolean; inferred_basis: 'spec' | 'media' | 'global_unit' | null; summary_zh: string; summary_en: string;
  steps_zh: string; steps_en: string; sources: Source[];
};
/** One dated line of a product's change log, in every locale. */
export type Change = { date: string } & Record<Locale, string>;
export type Price = { amount: number; sale: number | null; note: string; url: string; date: string } | null;
type Tr = { name: string; tldr: string; rows: Record<string, { summary: string; steps: string; label?: string; status_label?: string }> };
export type Product = {
  slug: string; group: string; brand: string; name_zh: string; name_en: string; launch_date: string | null;
  cn_price: Price; us_price: Price; tldr_zh: string; tldr_en: string; newest_source: string | null; rows: Row[];
  aliases: string[]; near_aliases: string[]; brand_prefixes: string[];
  changes: Change[];
  i18n: Partial<Record<Locale, Tr>>;
};

export const products = data.products as unknown as Product[];
export const getProduct = (slug: string) => products.find((p) => p.slug === slug);
/** Groups in the order products.json lists them, which build-data sets from PRODUCT_ORDER. */
export const GROUP_ORDER = [...new Set(products.map((p) => p.group))];

const tr = (p: Product, l: Locale) => p.i18n?.[l];

/** Everything a search can match for a product: its name and category in every language, slug, brand and aliases. */
export const searchKeywords = (p: Product) =>
  plain([...LOCALES.map((l) => pName(p, l)), ...LOCALES.map((l) => (m(l).groups as Record<string, string>)[p.group]), p.slug, p.brand, ...p.aliases].join(' ').toLowerCase());

export const pName = (p: Product, l: Locale) => (l === 'zh' ? p.name_zh : l === 'en' ? p.name_en : tr(p, l)?.name ?? p.name_en);
export const pTldr = (p: Product, l: Locale) => prose(l === 'zh' ? p.tldr_zh : l === 'en' ? p.tldr_en : tr(p, l)?.tldr ?? p.tldr_en, l);

/** Summary and steps as the reader sees them, with dates and line breaks done in core. */
export function rowText(p: Product, r: Row, l: Locale) {
  const t = l === 'zh' || l === 'en' ? undefined : tr(p, l)?.rows[r.key];
  const summary = l === 'zh' ? r.summary_zh : l === 'en' ? r.summary_en : t?.summary ?? r.summary_en;
  const steps = l === 'zh' ? r.steps_zh : l === 'en' ? r.steps_en : t?.steps ?? r.steps_en;
  return { summary: prose(summary, l), steps: steps && prose(steps, l) };
}

export function rowLabel(p: Product, r: Row, l: Locale): string {
  const custom = l === 'zh' ? r.label_zh : l === 'en' ? r.label_en : tr(p, l)?.rows[r.key]?.label;
  return zhWords(noOrphan(custom ? nb(custom, l) : (m(l).rows as Record<string, string>)[r.key] ?? r.key, 14), l);
}

type LabelRow = Pick<Row, 'status' | 'last_date' | 'checked'> & Partial<Pick<Row, 'key' | 'evidence' | 'inferred' | 'status_label_zh' | 'status_label_en'>>;

/** The long verdict alone. A row can carry its own wording where the generic one would misread it. */
/** The verdict as a row heading shows it, its last two words tied so one word never sits alone. */
export const verdictShown = (r: LabelRow, l: Locale, p?: Product) => noOrphan(verdictLabel(r, l, p), 19);

export function verdictLabel(r: LabelRow, l: Locale, p?: Product): string {
  const S = m(l).status;
  const own = l === 'zh' ? r.status_label_zh : l === 'en' ? r.status_label_en : p && r.key ? tr(p, l)?.rows[r.key]?.status_label : undefined;
  if (own) return zhWords(nb(own, l), l);
  const e = r.evidence;
  // An inferred verdict says so instead of leaning on pages about a different unit.
  if (r.inferred && r.status === 'works') return S.long.works_inferred;
  if (r.inferred && r.status === 'no') return S.long.no_inferred;
  // A "works" with no owner report says what it rests on instead: official pages, or media only.
  if (r.status === 'works' && e && e.owner === 0) return e.official > 0 ? S.long.works_official : S.long.works_media;
  // "Confirmed not working" reads wrong on a warranty row, which is about service, not the device.
  if (r.status === 'no' && r.key === 'warranty') return S.long.no_warranty;
  return S.long[r.status];
}

/** How recent the newest dated source is, or the day an undated page was checked. '' when a row has no source. */
export function dateNote(r: Pick<Row, 'last_date' | 'checked'>, l: Locale): string {
  const S = m(l).status;
  if (r.last_date) return fmt(S.latest, { d: fmtDate(r.last_date, l) });
  if (r.checked) return fmt(S.undated, { d: fmtDate(r.checked, l) });
  return '';
}

/** How recent the newest dated source is, as shown under the verdict. Undated official pages say so. */
export function dateLine(r: Pick<Row, 'last_date' | 'checked'>, l: Locale): string {
  const d = dateNote(r, l) || fmt(m(l).status.undated, { d: fmtDate(r.checked, l) });
  return l === 'zh' ? d : d[0].toUpperCase() + d.slice(1);
}

/** True when a verdict already says it is inferred, so the separate Inferred tag would repeat it. */
export const saysInferred = (verdict: string, _l?: Locale) => /inferred|推断|dédu|deduc/i.test(plain(verdict));

/** Verdict plus how recent the newest dated source is. Undated official pages say so. */
export function statusLabel(r: LabelRow, l: Locale, p?: Product): string {
  const long = verdictLabel(r, l, p);
  if (r.status === 'unknown') return long;
  const sep = l === 'zh' ? '，' : ', ';
  return long + sep + (dateNote(r, l) || fmt(m(l).status.undated, { d: fmtDate(r.checked, l) }));
}

/**
 * "2 owner reports · 1 official page". Never collapses owners and officials into one count.
 * A no-data row has no verdict line, so its date goes here: every row on the site shows a date.
 */
export function evidenceLine(r: Pick<Row, 'evidence' | 'status'> & Partial<Pick<Row, 'last_date' | 'checked'>>, l: Locale, checkedOn: string): string {
  const E = m(l).evidence as Record<string, string>;
  const parts: string[] = [];
  for (const k of ['owner', 'official', 'media'] as const) {
    const n = r.evidence[k];
    // A short part such as "2 owner reports" is one unit: lines break only at the dots, so "1 | other source" never
    // splits and a line never ends on "sources" alone. A longer part keeps its count with its word.
    if (n) { const x = nb(fmt(plural(E, k, n, l), { n }), l).replace(/ (\d)/, '\u00a0$1'); parts.push(x.length <= 22 ? x.replace(/ /g, '\u00a0') : x); }
  }
  if (!parts.length) return nb(fmt(E.none, { d: fmtDate(checkedOn, l) }), l);
  if (r.status === 'unknown') {
    const d = dateNote({ last_date: r.last_date ?? null, checked: r.checked ?? null }, l);
    if (d) parts.push(d);
  }
  // The dot ends a line and never starts one: a no-break space ties it to the part before it.
  return parts.join('\u00a0· ');
}

/** Pages that are a topic rather than one device read badly in the device title template. */
export const isTopic = (p: Product) => ['phone', 'powerbank', 'xiaomi'].includes(p.group);
/** Name without the brand prefix, for compact chips: "Osmo Pocket 4", "P1S". */
export function shortName(p: Product, l: Locale) {
  // Topic pages have no model number to keep, so their chip is the category name.
  if (isTopic(p)) return (m(l).groups as Record<string, string>)[p.group];
  // The brand words to drop live in each product's meta, so a new brand needs no code change.
  const brands = p.brand_prefixes ?? [];
  const n = pName(p, l);
  const b = brands.find((x) => n.startsWith(x + ' ') && n.length > x.length + 3);
  return b ? n.slice(b.length + 1) : n;
}

export function productTitle(p: Product, l: Locale) {
  const P = m(l).product;
  const tpl = isTopic(p) ? P.topicTitle : P.title;
  // Search results cut titles near 60 characters: drop the brand first, then let a long topic name stand on its own.
  for (const name of [pName(p, l), shortName(p, l)]) {
    const t = fmt(tpl, { name });
    if (plain(t).length <= 60) return t;
  }
  return pName(p, l);
}
/**
 * Product name for headings. The end of the Latin model name is tied while it stays short, so "Osmo Pocket 4" and
 * "Bambu Lab P1S" stay whole, and a longer name such as "DJI Osmo Pocket 4" can still wrap before "Osmo" on a phone.
 */
export function nbName(p: Product, l: Locale) {
  const n = zhWords(nb(pName(p, l), l), l);
  if (isTopic(p)) return noOrphan(n);
  return n.replace(/[A-Za-z0-9][A-Za-z0-9 \u00a0]*[A-Za-z0-9]/g, (run) => {
    const words = run.split(/[ \u00a0]/);
    let tail = words.pop()!;
    while (words.length && (words.at(-1)! + ' ' + tail).length <= 14) tail = words.pop()! + '\u00a0' + tail;
    return [...words, tail].join(' ');
  });
}

export function productH1(p: Product, l: Locale) {
  const P = m(l).product;
  return zhWords(fmt(isTopic(p) ? P.topicH1 : P.h1, { name: nbName(p, l) }), l);
}

/** Rows about policy (accounts, apps, firmware, warranty, flight rules) go stale; spec rows such as voltage do not. */
const SPEC_ROWS = new Set(RULES.specRows);
export const RECHECK_DAYS = RULES.recheckDays;
export function needsRecheck(r: Pick<Row, 'key' | 'status' | 'last_date'>, today: string): boolean {
  if (r.status === 'unknown' || SPEC_ROWS.has(r.key) || !r.last_date) return false;
  return (Date.parse(today) - Date.parse(r.last_date)) / 86400000 > RECHECK_DAYS;
}

export const shortLabel = (s: Status, l: Locale) => m(l).status.short[s];

export function tally(p: Product) {
  const t: Record<Status, number> = { works: 0, works_with_steps: 0, mixed: 0, depends: 0, no: 0, unknown: 0 };
  for (const r of p.rows) t[r.status]++;
  return t;
}

/** The change log as a reader sees it: the date in the reader's style and the text with the line-break rules. */
export const changeLog = (p: Product, l: Locale) => (p.changes ?? []).map((c) => ({ date: fmtDate(c.date, l), text: prose(c[l], l, 24) }));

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
      name: plain(faqName(p, r, l)),
      acceptedAnswer: { '@type': 'Answer', text: plain(`${statusLabel(r, l, p)}${l === 'zh' ? '。' : '. '}${rowText(p, r, l).summary}`) },
    })),
  };
}

export function reportUrl(base: string, p: Product, l: Locale, rowKey?: string) {
  const r = rowKey ? p.rows.find((x) => x.key === rowKey) : undefined;
  const labels = Object.fromEntries(Object.entries(m(l).report.issue).map(([k, v]) => [k, plain(v)]));
  return issueUrl(base, reportText(p, pName(p, l), labels, { row: rowKey, rowLabel: r && plain(rowLabel(p, r, l)) }));
}

/** Second-level suffixes that belong to the registrable domain, as in airchina.com.cn. */
const SUFFIX2 = /\.(?:com|gov|org|net|edu|co)\.(?:cn|tw|hk|uk|jp|au)$/;
/**
 * A publisher split where a line may break: only before the registrable domain of a long host, so the domain itself
 * is never cut. "onlinemanual.insta360.com" gives ["onlinemanual.", "insta360.com"], "ithome.com" stays whole.
 */
export function hostParts(publisher: string): string[] {
  const m = publisher.match(/^(?:[a-z0-9\u2011-]+\.)+[a-z]{2,}/i);
  if (!m) return [publisher];
  const host = m[0], rest = publisher.slice(host.length);
  const labels = host.split('.');
  const keep = SUFFIX2.test(host) ? 3 : 2;
  if (labels.length <= keep) return [publisher];
  const head = labels.slice(0, -keep).join('.') + '.';
  return [head, labels.slice(-keep).join('.') + rest];
}

