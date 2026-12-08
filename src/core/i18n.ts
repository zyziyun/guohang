// Platform-free i18n: locales, message lookup, interpolation and plural selection.
// No DOM or framework imports, so any shell (web, mini program, native) can use it.
import zh from './messages/zh.json';
import en from './messages/en.json';
import fr from './messages/fr.json';
import es from './messages/es.json';

import type { Locale } from './locale';
export { LOCALES, DEFAULT_LOCALE, isLocale, pickLocale, acceptedTags, type Locale } from './locale';
export type Messages = typeof en;

const ALL: Record<Locale, Messages> = { zh, en, fr: fr as Messages, es: es as Messages };
export const m = (l: Locale): Messages => ALL[l];

export function fmt(s: string, vars: Record<string, string | number> = {}) {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Picks key_one or key_other from a message group by count. */
export function plural(group: Record<string, string>, base: string, n: number, l: Locale) {
  const cat = new Intl.PluralRules(l === 'zh' ? 'zh-CN' : l).select(n);
  return group[`${base}_${cat === 'one' ? 'one' : 'other'}`] ?? group[`${base}_other`];
}

export const localePath = (l: Locale, path: string) => `/${l}${path}`;

/** Splits text into sentences. "EE. UU." stays inside its sentence, and "120 V." ends one only before a space. */
export function sentences(input: string): string[] {
  const text = input.replace(/EE\. UU\./g, 'EE\u0001\u00a0UU\u0001');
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
  return new Intl.DateTimeFormat(DATE_LOCALE[l], opts).format(d).replace(/\s/g, '\u00a0');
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
