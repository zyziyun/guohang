// Platform-free i18n: locales, message lookup, interpolation and plural selection.
// No DOM or framework imports, so any shell (web, mini program, native) can use it.
import zh from './messages/zh.json';
import en from './messages/en.json';
import fr from './messages/fr.json';
import es from './messages/es.json';

export const LOCALES = ['zh', 'en', 'fr', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export type Messages = typeof en;

const ALL: Record<Locale, Messages> = { zh, en, fr: fr as Messages, es: es as Messages };
export const m = (l: Locale): Messages => ALL[l];
export const isLocale = (x: string): x is Locale => (LOCALES as readonly string[]).includes(x);

export function fmt(s: string, vars: Record<string, string | number> = {}) {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Picks key_one or key_other from a message group by count. */
export function plural(group: Record<string, string>, base: string, n: number, l: Locale) {
  const cat = new Intl.PluralRules(l === 'zh' ? 'zh-CN' : l).select(n);
  return group[`${base}_${cat === 'one' ? 'one' : 'other'}`] ?? group[`${base}_other`];
}

export const localePath = (l: Locale, path: string) => `/${l}${path}`;

/** Best locale for an Accept-Language header value, falling back to en. */
export function pickLocale(acceptLanguage: string | null | undefined): Locale {
  const tags = (acceptLanguage || '').split(',').map((x) => x.split(';')[0].trim().toLowerCase()).filter(Boolean);
  for (const t of tags) {
    const base = t.split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/** Meta descriptions over ~155 characters get cut by search engines; cut at a word or clause boundary instead. */
export function clip(input: string, max = 155): string {
  // Keep "EE. UU." together so a cut never strands "EE." at the end.
  const text = input.replace(/EE\. UU\./g, 'EE.\u00a0UU.');
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  // Prefer ending on a full sentence when one ends in the last 45% of the budget.
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('。'), cut.lastIndexOf('? '), cut.lastIndexOf('？'), cut.lastIndexOf('! '));
  if (sentence > max * 0.55) return cut.slice(0, sentence + 1).trim();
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
  return new Intl.DateTimeFormat(DATE_LOCALE[l], opts).format(d);
}

/** Today's date in the reader's own time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
}

/** ISO dates inside running text, rewritten for en, fr and es. Chinese keeps ISO, which reads naturally there. */
export function localizeDates(text: string, l: Locale): string {
  if (l === 'zh' || !text) return text;
  let out = text.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (x) => fmtDate(x, l));
  // Translated prose sometimes writes "USD 549.99"; show it as each locale writes money.
  if (l !== 'en') out = out.replace(/\bUSD\s?(\d+(?:\.\d+)?)\b/g, (_, n) => fmtMoney(Number(n), 'USD', l));
  return out;
}

export function fmtMoney(n: number, currency: 'CNY' | 'USD', l: Locale): string {
  return new Intl.NumberFormat(DATE_LOCALE[l], { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
}
