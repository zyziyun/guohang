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
export function clip(text: string, max = 155): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const i = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('，'), cut.lastIndexOf('。'), cut.lastIndexOf(','), cut.lastIndexOf('、'));
  return cut.slice(0, i > max * 0.6 ? i : max).replace(/[\s,，、。.;；:：]+$/, '') + '…';
}
