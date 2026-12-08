// Platform-free i18n: locales, message lookup, interpolation and plural selection.
// No DOM or framework imports, so any shell (web, mini program, native) can use it.
import zh from './messages/zh.json';
import en from './messages/en.json';
import fr from './messages/fr.json';
import es from './messages/es.json';

import type { Locale } from './locale';
export { LOCALES, DEFAULT_LOCALE, isLocale, pickLocale, acceptedTags, type Locale } from './locale';
export type Messages = typeof en;

const RAW: Record<Locale, Messages> = { zh, en, fr: fr as Messages, es: es as Messages };
/** Every message string goes through nb once, so headings, labels and prose share one set of line-break rules. */
const deepNb = <T,>(v: T, l: Locale): T =>
  (typeof v === 'string' ? nb(v, l) : Array.isArray(v) ? v.map((x) => deepNb(x, l)) : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepNb(x, l)])) : v) as T;
const ALL = {} as Record<Locale, Messages>;
export const m = (l: Locale): Messages => (ALL[l] ??= deepNb(RAW[l], l));

export function fmt(s: string, vars: Record<string, string | number> = {}) {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Picks key_one or key_other from a message group by count. */
export function plural(group: Record<string, string>, base: string, n: number, l: Locale) {
  const cat = new Intl.PluralRules(l === 'zh' ? 'zh-CN' : l).select(n);
  return group[`${base}_${cat === 'one' ? 'one' : 'other'}`] ?? group[`${base}_other`];
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
  'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sept', 'Sep', 'Oct', 'Nov', 'Dec',
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
  'janv', 'févr', 'avr', 'juil', 'sept', 'oct', 'nov', 'déc',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  'ene', 'abr', 'ago', 'dic',
].sort((a, b) => b.length - a.length).join('|');
const S = '[ \\u00a0]';
const MON = `(?:${MONTHS})\\.?`;
const RE_DAY_MONTH = new RegExp(`(?<![\\p{L}\\d])\\d{1,2}(?:er)?${S}+(?:de${S}+)?${MON}(?:${S}+(?:de${S}+)?\\d{4})?(?![\\p{L}])`, 'gu');
const RE_MONTH_YEAR = new RegExp(`(?<![\\p{L}])${MON}${S}+(?:\\d{1,2},?${S}+)?(?:de${S}+)?\\d{4}(?!\\d)`, 'gu');
// Longer units first, so 美元 and 毫安时 are tied as a whole.
const ZH_UNIT = '毫安时|美元|小时|分钟|年|月|日|号|个|份|条|项|款|天|周|伏|瓦|元|次|位|万|亿';
const UNIT = '(?:VAC|VDC|V|Hz|Wh|W|mAh)';
/** Names that read wrong when their last word sits alone. */
const PHRASES = ['Google Play services', 'Google Play'];

/**
 * Line-break rules for any text a reader sees, in one place. It only swaps spaces and hyphens for their
 * no-break forms, so the words stay the same: "EE. UU." and "États-Unis" stay whole, a number stays with
 * its unit or the word after it ("220 V", "12 produits"), written-out dates hold together ("26 août 2025",
 * "2026 年 11 月 24 日"), and French gets a thin no-break space before ? ! : ; and inside « ».
 * Use plain() to undo it for meta tags, JSON-LD and search.
 */
export function nb(text: string, l: Locale): string {
  if (!text) return text;
  let t = text;
  // Rules for Latin numbers and model names, which also appear inside Chinese text.
  // Ranges such as 100-240V~ or 100–240 VAC keep their dash on one line.
  t = t.replace(new RegExp(`(\\d{2,4})([-–])(?=\\d{2,4} ?${UNIT}(?![A-Za-z]))`, 'g'), (_, a, d) => a + (d === '-' ? '\u2011' : '\u2060–\u2060'));
  t = t.replace(new RegExp(`(\\d) (?=${UNIT}(?![A-Za-z]))`, 'g'), '$1\u00a0');
  // A model name keeps its number: "Pocket 4", "Action 6", "Mate 70", also before "." or "," and inside Chinese text.
  t = t.replace(/(\b[A-Z][A-Za-z]*) (?=\d{1,3}(?!\d|[.,:]\d|[-\u2011]\d))/g, '$1\u00a0');
  for (const ph of PHRASES) t = t.split(ph).join(ph.replace(/ /g, '\u00a0'));
  if (l === 'zh') {
    // A space next to a number becomes a no-break space; with no space, a word joiner stops the break.
    t = t.replace(new RegExp(`(\\d|\\{[a-z]\\})( ?)(?=${ZH_UNIT})`, 'g'), (_, d, sp) => d + (sp ? '\u00a0' : '\u2060'));
    // A unit of two or more characters, such as 美元 or 小时, never breaks inside.
    t = t.replace(new RegExp(`(\\d[\\u00a0\\u2060])(${ZH_UNIT})`, 'g'), (_, d, u) => d + [...u].join('\u2060'));
    t = t.replace(/(年|月)( ?)(?=\d)/g, (_, w, sp) => w + (sp ? '\u00a0' : '\u2060'));
    return t;
  }
  t = t.replace(/EE\. UU\./g, 'EE.\u00a0UU.').replace(/États-Unis/g, 'États\u2011Unis');
  const tie = (x: string) => x.replace(/ /g, '\u00a0');
  t = t.replace(RE_DAY_MONTH, tie).replace(RE_MONTH_YEAR, tie);
  // A number, or a count placeholder such as {n}, stays with the word or unit after it.
  t = t.replace(/(\d|\{[a-z]\})[ ](?=[\p{L}%°])/gu, '$1\u00a0');
  if (l === 'fr') t = t.replace(/ ([?!:;»])/g, '\u202f$1').replace(/« /g, '«\u202f');
  return t;
}

/** Last word of a heading moves down with the one before it, so a short word never sits alone on the last line. */
export function noOrphan(text: string): string {
  if (/[一-鿿]/.test(text)) return text;
  return text.replace(/ (\S{1,11})$/, '\u00a0$1');
}

/** Undoes nb: the text as typed, for meta tags, JSON-LD, search keywords and issue text. */
export const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2011/g, '-').replace(/\u2060/g, '');

export const localePath = (l: Locale, path: string) => `/${l}${path}`;

/** Splits text into sentences. "EE. UU." stays inside its sentence, and "120 V." ends one only before a space. */
export function sentences(input: string): string[] {
  // "EE. UU." ends a sentence only when a capital letter follows, as in "en EE. UU. La cámara".
  const text = input.replace(/EE\.[ \u00a0]UU\.(?= [A-ZÁÉÍÓÚÑ¿¡])/g, 'EE\u0001\u00a0UU.').replace(/EE\.[ \u00a0]UU\./g, 'EE\u0001\u00a0UU\u0001');
  const parts = text.match(/[^.。!?！？]*(?:[。！？]+|[.!?]+(?=[ \n\t]|$)|$)/g) ?? [text];
  // Rejoin pieces that ended on a period not followed by a space, such as "3.5" or "v1.2".
  const out: string[] = [];
  let buf = '';
  for (const x of parts) {
    buf += x;
    if (/[。！？.!?]$/.test(buf) || x === '') { if (buf.trim()) out.push(buf.trim().replace(/\u0001/g, '.')); buf = ''; }
  }
  if (buf.trim()) out.push(buf.trim().replace(/\u0001/g, '.'));
  return out.length ? out : [input];
}

/** The leading whole sentences of a text that fit in max characters, or '' when not even the first one fits. */
export function fitSentences(input: string, l: Locale, max = 155): string {
  let fit = '';
  for (const x of sentences(input)) {
    const next = fit ? `${fit}${l === 'zh' ? '' : ' '}${x}` : x;
    if (next.length > max) break;
    fit = next;
  }
  return fit;
}

/** Meta descriptions over ~155 characters get cut by search engines; cut at a sentence, else a word or clause boundary. */
export function clip(input: string, max = 155, l: Locale = 'en'): string {
  const text = input;
  if (text.length <= max) return text;
  // Prefer ending on a full sentence when it keeps at least 45% of the budget.
  const whole = fitSentences(text, l, max);
  if (whole.length >= max * 0.45) return whole;
  const cut = text.slice(0, max);
  const i = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('，'), cut.lastIndexOf('。'), cut.lastIndexOf(','), cut.lastIndexOf('、'));
  return cut.slice(0, i > max * 0.6 ? i : max).replace(/[\s,，、。.;；:：]+$/, '') + '…';
}

const DATE_LOCALE: Record<Locale, string> = { zh: 'zh-CN', en: 'en-US', fr: 'fr-FR', es: 'es-ES' };

/**
 * Dates as each reader writes them: 2025-12-22 in Chinese, which is what Chinese sources print,
 * Dec 22, 2025 in English, 22 déc. 2025 in French, 22 dic 2025 in Spanish. Month-only dates work too.
 */
export function fmtDate(iso: string | null | undefined, l: Locale): string {
  if (!iso) return '';
  const day = /^\d{4}-\d{2}-\d{2}$/.test(iso), month = /^\d{4}-\d{2}$/.test(iso);
  if (l === 'zh' || (!day && !month)) return iso;
  const d = new Date((month ? iso + '-15' : iso) + 'T12:00:00Z');
  const opts: Intl.DateTimeFormatOptions = month ? { year: 'numeric', month: 'long', timeZone: 'UTC' } : { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' };
  // No-break spaces keep "Sep 22, 2026" on one line.
  const out = new Intl.DateTimeFormat(DATE_LOCALE[l], opts).format(d).replace(/\s/g, '\u00a0');
  // French writes the first day of a month as "1er déc.".
  return l === 'fr' && day && iso.endsWith('-01') ? out.replace(/^1(?=\u00a0)/, '1er') : out;
}

/** Today's date in the reader's own time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
}

/** ISO dates inside running text, rewritten for en, fr and es. Chinese uses ISO everywhere, so 2025 年 12 月 22 日 becomes 2025-12-22. */
export function localizeDates(text: string, l: Locale): string {
  if (!text) return text;
  if (l === 'zh') return text
    .replace(/(\d{4})[ \u00a0\u2060]?年[ \u00a0\u2060]?(\d{1,2})[ \u00a0\u2060]?月[ \u00a0\u2060]?(\d{1,2})[ \u00a0\u2060]?日/g, (_, y, mo, d) => `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`)
    // A space between an ISO date and Chinese text, as everywhere else on the site.
    .replace(/(?<=[一-鿿])(\d{4}-\d{2}-\d{2})/g, ' $1').replace(/(\d{4}-\d{2}-\d{2})(?=[一-鿿])/g, '$1 ');
  let out = text.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (x) => fmtDate(x, l));
  // Translated prose sometimes writes "USD 549.99" or "689 USD"; show it as each locale writes money, as the facts box does.
  if (l !== 'en') out = out.replace(/\bUSD\s?(\d+(?:\.\d+)?)\b/g, (_, n) => fmtMoney(Number(n), 'USD', l))
    .replace(/\b(\d+(?:[.,]\d+)?)[\s\u00a0\u202f]USD\b/g, (_, n) => fmtMoney(Number(n.replace(',', '.')), 'USD', l));
  return out;
}

export function fmtMoney(n: number, currency: 'CNY' | 'USD', l: Locale): string {
  return new Intl.NumberFormat(DATE_LOCALE[l], { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
}

/** Running text as a reader sees it: dates in the reader's style, then the no-break rules. */
export const prose = (text: string, l: Locale) => nb(localizeDates(text, l), l);
