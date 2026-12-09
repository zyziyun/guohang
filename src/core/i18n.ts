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
/**
 * Every message string goes through nb once, so headings, labels and prose share one set of line-break rules.
 * Chinese strings also get zhWords, so short UI text set to keep-all breaks only between words, never inside 日期 or 失败.
 */
const deepNb = <T,>(v: T, l: Locale): T =>
  (typeof v === 'string' ? (l === 'zh' ? zhGlue(sentenceTail(zhWords(nb(v, l), l), l)) : sentenceTail(nb(v, l), l)) : Array.isArray(v) ? v.map((x) => deepNb(x, l)) : v && typeof v === 'object'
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
// Longer units first, so 美元, 毫安时 and 赫兹 are tied as a whole.
const ZH_UNIT = '毫安时|赫兹|美元|小时|分钟|余张|年|月|日|号|个|份|条|项|款|天|周|伏|瓦|元|次|位|万|亿|张|块|台';
const UNIT = '(?:VAC|VDC|V~?|kHz|MHz|GHz|Hz|Wh|kW|W|mAh|mm|GB|TB|USD|EUR|CNY|RMB|HKD|A)';
const NUM = '\\d+(?:[.,]\\d+)*';
/** Time words a written range keeps: "10 to 20 minutes". */
const TIME = 'minutes?|hours?|days?|minutos|horas|días|heures|jours';
/** Durations a number stays with: "1 year", "2 ans", "1 año", "48 hours", "12 mois". */
const DURATION = 'years?|months?|weeks?|days?|hours?|minutes?|ans?|années?|mois|semaines?|jours?|heures?|años?|mes(?:es)?|semanas?|días?|horas?|minutos?';
/** Words a count stays with, so "12 products" or "{n} sources" never split. Ordinary words after a number are left free. */
const COUNT = 'sources?|pages?|rows|products|cited|owner|official|other|shown|reports?|fuentes?|puntos|productos|reportes?|páginas?|otras?|points|produits|témoignages?|autres?';
/** Short names that read wrong when split. Each one is under 14 characters, so a tie never forces a word apart. */
const PHRASES = ['FCC ID', 'DJI Mimo', 'Xiaomi Home', 'Google Play', 'T-Mobile', 'Wi-Fi', 'USB-C', 'FY2025 NDAA', 'Bambu Lab', 'Section 1709', 'section 1709', 'sección 1709', 'Sección 1709', 'Mises à jour', 'mises à jour', 'Mise à jour', 'mise à jour', 'Care Refresh'];
/** Capitalized words that start a sentence or a clause, not a model line, so "In 12 days" stays free. */
const NOT_MODEL = new Set(['ID', 'VAC', 'VDC', 'V', 'W', 'Wh', 'Hz', 'GHz', 'MHz', 'kHz', 'The', 'Does', 'Do', 'Is', 'Can', 'Will', 'Est', 'Es', 'In', 'On', 'At', 'By', 'For', 'From', 'Since', 'Until', 'After', 'Before', 'And', 'Or', 'Of', 'To', 'Up', 'Only', 'About', 'Over', 'With',
  'Le', 'La', 'Les', 'Un', 'Une', 'De', 'Du', 'Des', 'En', 'Et', 'Sur', 'Dans', 'Avec', 'Depuis', 'Il', 'El', 'Los', 'Las', 'Una', 'Del', 'Con', 'Por', 'Para', 'Desde', 'Hasta', 'Y']);
/** Chinese words that read wrong when body text breaks inside them. */
const ZH_WORDS_RE = /大疆|小米|米家|拓竹|影石|国行|充电宝|充电|保修|固件|售后|美版/g;
const tieSpaces = (x: string) => x.replace(/ /g, '\u00a0');
const tieDash = (d: string) => (d === '-' ? '\u2011' : '\u2060–\u2060');

/**
 * Line-break rules for any text a reader sees, in one place. It only swaps spaces and hyphens for their
 * no-break forms, so the words stay the same. It ties short atomic tokens only: a number and its unit
 * ("220 V", "5.1 GHz", "50 赫兹"), a range ("100–240 VAC", "100 到 240 伏"), a model name and its suffix
 * ("Pocket 4", "17 Pro Max", "A1 mini"), a standard or document number ("PD 3.0", "DA 25-1086", "USD 549.99"),
 * an FCC ID with its hyphen, a written-out date, a count and its noun, "EE. UU." and "États-Unis", and French
 * thin spaces before ? ! : ; and inside « ». A number is never tied to an ordinary word after it.
 * Use plain() to undo it for meta tags, JSON-LD and search.
 */
export function nb(text: string, l: Locale): string {
  if (!text) return text;
  let t = text;
  for (const ph of PHRASES) t = t.split(ph).join(ph.replace(/ /g, '\u00a0').replace(/-/g, '\u2011'));
  // The IT之家 brand never breaks inside, in any language.
  t = t.replace(/IT之家/g, 'IT\u2060之\u2060家');
  // A separator never starts a line: "Xiaomi Home / écosystème Mijia" and "page · checked" keep it at the end of the line.
  t = t.replace(/ ([/·])(?= )/g, '\u00a0$1');
  // A spaced dash or bar stays with the word before it and lets no break in after it: "PF002A - A1", "v1.14.21 | 2026-11-12".
  // A short last part after the dash moves with it too, so "2A6J8-PF002A - A1" never leaves "A1" alone on a line.
  t = t.replace(/ - (?=[^\s]{1,8}$)/, '\u00a0\u2011\u00a0');
  t = t.replace(/ - /g, '\u00a0\u2011 ').replace(/ \| /g, '\u00a0|\u2060 ');
  // A short prefix or a word before a number keeps its hyphen: "e-mail" and "mi-2025" never break after the hyphen.
  t = t.replace(/(?<![\p{L}\d-])(\p{Ll}{1,2})-(?=\p{Ll}{2})/gu, '$1\u2011').replace(/(?<![\p{L}\d-])(\p{Ll}{1,4})-(?=\d)/gu, '$1\u2011');
  // Ranges keep their dash and unit on one line: 100-240V~, 100–240 VAC, 5.150-5.250 GHz, 100 to 240 V.
  t = t.replace(new RegExp(`(${NUM})( ?)([-–])( ?)(${NUM})( ?)(?=${UNIT}(?![A-Za-z]))`, 'g'), (_, a, s1, d, s2, b, s3) => a + tieSpaces(s1) + tieDash(d) + tieSpaces(s2) + b + tieSpaces(s3));
  t = t.replace(new RegExp(`(${NUM}) (to|à|a) (${NUM})( ?)(?=(?:${UNIT}|${TIME})(?![A-Za-z]))`, 'g'), (_, a, w, b, sp) => `${a}\u00a0${w}\u00a0${b}${tieSpaces(sp)}`);
  // A number stays with its unit, decimals included.
  t = t.replace(new RegExp(`(\\d) (?=${UNIT}(?![A-Za-z]))`, 'g'), '$1\u00a0');
  // A model name keeps its number: "Pocket 4", "Action 6", "iPhone 17", also before "." or ",", not a year or a version.
  t = t.replace(/(\b(?:[A-Z][A-Za-z]*|iPhone|iPad)) (?=\d{1,3}(?!\d|[.,:]\d|[-\u2011]\d))/g, (all, w) => (NOT_MODEL.has(w) ? all : `${w}\u00a0`));
  // Model suffixes stay with the model: "17 Pro Max", "15 Ultra", "A1 mini", "5 Pro".
  t = t.replace(/(\d[A-Za-z]*) (?=(?:Pro|Max|Ultra|mini|Mini|Plus|Lite|Combo|SE)\b)/g, '$1\u00a0');
  t = t.replace(/\b(Pro|Ultra|Plus) (?=(?:Max|Plus|Ultra|Combo)\b)/g, '$1\u00a0');
  // Standards, document numbers and amounts: "PD 3.0", "DA 25-1086", "USD 549.99".
  t = t.replace(/(?<!\d[ \u00a0])\b(?!(?:VAC|VDC|GHz|MHz|kHz|Wh|mAh|ID)\b)([A-Z]{2,4}) (?=\d)/g, '$1\u00a0');
  t = t.replace(/(\b[A-Z]{2,4}\u00a0\d+)-(?=\d)/g, '$1\u2011');
  // FCC IDs such as 2A6J8-PF003D: the grantee code and the product code stay together.
  t = t.replace(/\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)([A-Z0-9]{3,6})-(?=[A-Z0-9]{2,}\b)/g, '$1\u2011');
  // A short model code right after an FCC ID stays with it: "2A6J8-PF003D H2D" never leaves "H2D" alone.
  t = t.replace(/(\b[A-Z0-9]{3,6}\u2011[A-Z0-9]{2,}) (?=[A-Z0-9][A-Za-z0-9,]{0,7}$)/g, '$1\u00a0');
  // An ellipsis that marks cut text stays with the word before it, so no line starts with "…".
  t = t.replace(/ (…|\[…\])(?= )/g, '\u00a0$1');
  // A short two-part compound keeps its hyphen: "first-party", "China-market", "après-vente", "lui-même".
  // "step-up", "FCC-authorized" and "Royaume-Uni" too: the part after the hyphen may be short or capitalized.
  t = t.replace(/(?<![\p{L}\p{N}_.\/\u2011-])(\p{L}{2,8})-(\p{L}\p{Ll}{1,9})(?![\p{L}\p{N}_.\/\u2011-])/gu, (all, a, b) => (a.length + b.length < 14 ? `${a}\u2011${b}` : all));
  // "c'est-à-dire" never breaks at its hyphens.
  t = t.replace(/(\p{L})-à-(\p{L})/gu, '$1\u2011à\u2011$2');
  if (l === 'zh') {
    // "手机号/邮箱" never breaks after the slash.
    t = t.replace(/(?<=[一-鿿])\/(?=[一-鿿])/g, '/\u2060');
    // A Chinese brand keeps its model number: "小米 17 Pro Max", "一加 13".
    t = t.replace(/(小米|红米|一加|华为|荣耀|大疆|拓竹|影石|苹果|三星|魅族|努比亚) (?=\d)/g, '$1\u00a0');
    // Written ranges: "100 到 240 伏", "10 到 20 分钟", "100 到160Wh".
    t = t.replace(new RegExp(`(\\d)( ?)到( ?)(?=${NUM}[ \\u00a0]?(?:${ZH_UNIT}|${UNIT}))`, 'g'), (_, d, a, b) => d + (a ? '\u00a0' : '\u2060') + '到' + (b ? '\u00a0' : '\u2060'));
    // A space next to a number becomes a no-break space; with no space, a word joiner stops the break.
    t = t.replace(new RegExp(`(\\d|\\{[a-z]\\})( ?)(?=${ZH_UNIT})`, 'g'), (_, d, sp) => d + (sp ? '\u00a0' : '\u2060'));
    // A unit of two or more characters, such as 美元 or 赫兹, never breaks inside.
    t = t.replace(new RegExp(`(\\d[\\u00a0\\u2060])(${ZH_UNIT})`, 'g'), (_, d, u) => d + [...u].join('\u2060'));
    t = t.replace(/(年|月)( ?)(?=\d)/g, (_, w, sp) => w + (sp ? '\u00a0' : '\u2060'));
    // A date and the one short verb after it stay on one line: "2026-12-08 查看" never leaves 查看 alone.
    t = t.replace(/(\d{4}-\d{2}-\d{2}|\{d\}) (?=[一-鿿]{1,2}$)/g, '$1\u00a0');
    // "最近一次 2026-09-03" keeps its date with the word before it, so the date never sits alone.
    t = t.replace(/([一-鿿]) (?=(?:\d{4}-\d{2}-\d{2}|\{d\})$)/g, '$1\u00a0');
    return t;
  }
  // "2 de ellos", "Action 6 de": a number keeps the short "de" after it, so no line starts with "de" after a lone number.
  if (l === 'es' || l === 'fr') t = t.replace(/(\d) (?=de )/g, '$1\u00a0');
  t = t.replace(/EE\. UU\./g, 'EE.\u00a0UU.').replace(/États-Unis/g, 'États\u2011Unis');
  t = t.replace(RE_DAY_MONTH, tieSpaces).replace(RE_MONTH_YEAR, tieSpaces);
  // A duration stays with its number: "1 year", "2 ans", "1 año".
  t = t.replace(new RegExp(`(\\d|\\{[a-z]\\}) (?=(?:${DURATION})(?![\\p{L}]))`, 'gu'), '$1\u00a0');
  // A count, or a count placeholder such as {n}, stays with its noun.
  t = t.replace(new RegExp(`(\\d|\\{[a-z]\\}) (?=(?:${COUNT})(?![\\p{L}]))`, 'gu'), '$1\u00a0');
  // French guillemets take a narrow no-break space inside, whether the text had a space there or not.
  if (l === 'fr') t = t.replace(/ ([?!:;»])/g, '\u202f$1').replace(/«[ \u00a0]?/g, '«\u202f').replace(/(?<![\s\u202f])»/g, '\u202f»')
    // An inverted verb keeps its pronoun: "s'applique-t-il" and "vérifient-ils" never break at a hyphen.
    .replace(/(\p{L})-(?:t-)?(?=(?:il|elle|on|ils|elles|je|tu|nous|vous|le|la|les|lui|leur|moi|toi|en|y)(?![\p{L}]))/gu, (all) => all.replace(/-/g, '\u2011'));
  return t;
}

/**
 * The last word of a Latin heading or label moves down with the one before it, so a word never sits alone on the last line.
 * Only when both words together stay under max characters, so the tie never pushes text past a narrow box.
 */
export function noOrphan(text: string, max = 16): string {
  if (!text || /[一-鿿]/.test(text)) return text;
  // A long tied tail cannot fit after the word before it and leaves that word alone one line up, so only short tails are tied.
  // Longer endings are left to text-wrap: pretty and balance.
  max = Math.min(max, TIE_MAX);
  // Words already tied by nb, such as "Google Play", count as one word, so the whole unbreakable run is measured.
  const i = text.lastIndexOf(' ');
  if (i < 0) return text;
  // A last word after a dash or a bar, as in "PF001S - P1P,P1S", takes the word before the dash along too.
  if (!/[\p{L}\p{N}]/u.test(text.slice(text.lastIndexOf(' ', i - 1) + 1, i))) {
    const k = text.lastIndexOf(' ', i - 1);
    const j = text.lastIndexOf(' ', k - 1);
    if (k > 0 && text.length - j - 1 <= max) return `${text.slice(0, k)}\u00a0${text.slice(k + 1, i)}\u00a0${text.slice(i + 1)}`;
    return text;
  }
  // The run that moves down starts after the last space, or after a hyphen inside a long word, where the line may also break.
  // After a slash inside a long word, such as XiaoMi/ha_xiaomi_home, a zero-width space adds that break.
  const sp = text.lastIndexOf(' ', i - 1), hy = text.lastIndexOf('-', i - 1), sl = text.lastIndexOf('/', i - 1);
  const j = Math.max(sp, hy, sl);
  if (text.length - j - 2 >= max) return text;
  const head = j === sl && sl > sp ? `${text.slice(0, sl + 1)}\u200b${text.slice(sl + 1, i)}` : text.slice(0, i);
  return `${head}\u00a0${text.slice(i + 1)}`;
}

/** The longest run of the last two words that is ever tied, in characters. */
export const TIE_MAX = 14;

const ZH_SEG = new Intl.Segmenter('zh', { granularity: 'word' });
const HAN = /^[一-鿿]+$/;
/**
 * Chinese headings use word-break: keep-all, so they break only where this adds a zero-width space: between words,
 * never inside one such as 美国 or 失效, and never before punctuation. Single characters next to each other are
 * kept together, so 国行 and 带回 stay whole, and a last single character stays with the word before it.
 */
export function zhWords(text: string, l: Locale): string {
  if (l !== 'zh' || !text) return text;
  const segs = [...ZH_SEG.segment(text)].map((x) => x.segment);
  const chunks: string[] = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i], prev = chunks.at(-1);
    const single = s.length === 1 && HAN.test(s);
    const prevSingle = prev !== undefined && prev.length <= 3 && HAN.test(prev) && segs[i - 1]?.length === 1;
    const last = single && (i === segs.length - 1 || !HAN.test(segs[i + 1][0]));
    if (prev !== undefined && HAN.test(prev.slice(-1)) && HAN.test(s[0]) && ((single && prevSingle) || last)) chunks[chunks.length - 1] += s;
    else chunks.push(s);
  }
  // A last word of one or two characters, such as 日期 before the final 。, stays with the word before it.
  const lastHan = chunks.findLastIndex((c) => HAN.test(c));
  if (lastHan > 0 && chunks[lastHan].length <= 2 && chunks.slice(lastHan + 1).every((c) => !/[一-鿿A-Za-z0-9]/.test(c)) && HAN.test(chunks[lastHan - 1].slice(-1))) {
    chunks.splice(lastHan - 1, 2, chunks[lastHan - 1] + chunks[lastHan]);
  }
  const out = chunks.reduce((o, c) => (o && HAN.test(o.slice(-1)) && HAN.test(c[0]) ? o + '\u200b' + c : o + c), '');
  // Phrases the word splitter cuts in two, such as 最近 | 一次 or 查 | 不到, stay whole.
  return ZH_KEEP.reduce((o, [re, w]) => o.replace(re, w), out);
}

/** Chinese phrases that read wrong when split across lines. */
const ZH_KEEP = ['最近一次', '查看', '查找', '哪天', '查不到', '没查到', '写错', '链接', '保修', '国行机', '需复查'].map((w) => [new RegExp([...w].join('\u200b?'), 'g'), w] as const);

const ZH_TAIL_PUNCT = /[，、：；]/;
/**
 * The last few Chinese words of a sentence move down together, so a line never holds only 错了。 or 保修。 alone.
 * Whole words are taken from the end until at least min characters, at most max, then joined with word joiners.
 */
export function zhTail(text: string, min = 3, max = 5): string {
  if (!text) return text;
  const m = text.match(/([一-鿿\u200b\u2060，、：；]*[一-鿿])([^一-鿿]*)$/);
  if (!m || /[A-Za-z0-9]/.test(m[2])) return text;
  const run = m[1].replace(/^[，、：；\u200b\u2060]+/, '');
  const flat = run.replace(/[\u200b\u2060]/g, '');
  const segs = [...ZH_SEG.segment(flat)].map((x) => x.segment);
  let tail = '', han = 0;
  for (let i = segs.length - 1; i >= 0; i--) {
    const n = [...segs[i]].filter((c) => HAN.test(c)).length;
    if (han >= min || (han && han + n > max)) break;
    tail = segs[i] + tail; han += n;
  }
  // The segmenter can cut a word such as 链接 in two: a cut inside a phrase that must stay whole moves to its start.
  let cut = flat.length - tail.length;
  for (const [, w] of ZH_KEEP) for (let a = flat.indexOf(w); a >= 0; a = flat.indexOf(w, a + 1)) if (a < cut && cut < a + w.length) cut = a;
  tail = flat.slice(cut);
  if (ZH_TAIL_PUNCT.test(tail[0])) tail = tail.slice(1);
  if (tail.length < 2) return text;
  // Count the tail back in the original run, which may hold zero-width spaces, and replace it with the joined form.
  let k = m[1].length, left = tail.length;
  while (left > 0 && k > 0) { k--; if (!/[\u200b\u2060]/.test(m[1][k])) left--; }
  let head = text.slice(0, text.length - m[0].length) + m[1].slice(0, k);
  // A short tail after a Latin word, as in "FCC 授权。", keeps that word: the space before it becomes no-break.
  if (han < min && k === 0) head = head.replace(/ $/, '\u00a0');
  return head + [...tail].join('\u2060') + m[2];
}

/** Undoes nb: the text as typed, for meta tags, JSON-LD, search keywords and issue text. */
export const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2011/g, '-').replace(/[\u2060\u200b]/g, '');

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

export { localToday } from './report';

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

/** A Chinese sentence keeps its last words together; short labels are left to zhWords. */
const sentenceTail = (t: string, l: Locale) => (l === 'zh' ? (/[。！？]$/.test(t) && t.length >= 12 ? zhTail(t) : t)
  : /[.!?]$/.test(t) && t.length >= 40 && !t.includes('<') ? noOrphan(t) : t);

/**
 * Running text as a reader sees it: dates in the reader's style, then the no-break rules, and the last words tied,
 * so a paragraph, a step or a quote never ends on one word or on two Chinese characters alone.
 */
export const prose = (text: string, l: Locale, max = TIE_MAX) => zhGlue(tieEnd(nb(localizeDates(text, l), l), l, max));

/** Brand and product words in Chinese body text never break inside, such as 大疆 or 充电宝. Body text breaks between any two characters. */
export const zhGlue = (text: string) => (text && /[一-鿿]/.test(text) ? text.replace(ZH_WORDS_RE, (w) => [...w].join('\u2060')) : text);

/** The end of a paragraph as one unit: the last two Latin words up to max characters, or the last Chinese words. */
export function tieEnd(text: string, _l: Locale, max = 24): string {
  if (!text) return text;
  if (/[一-鿿][^一-鿿A-Za-z0-9]*$/.test(text)) return zhTail(text);
  // A short last word keeps its own hyphen, so "call-functionality" never leaves "functionality" alone.
  let t = text.replace(/(?<=^|[\s\u00a0])([^\s\u00a0-]{1,16})-([^\s\u00a0-]{1,16})$/, '$1\u2011$2');
  if (!/[一-鿿]/.test(t)) return noOrphan(t, max);
  // A number or word written right after Chinese, as in 证书编号为2026100914004173, keeps the two characters before it.
  const glued = t.match(/([一-鿿])([一-鿿])([A-Za-z0-9][^\s\u00a0一-鿿]*)$/);
  if (glued && glued[3].length <= max) return t.slice(0, glued.index) + glued[1] + '\u2060' + glued[2] + '\u2060' + glued[3];
  // Mixed text that ends in Latin, as in "暂不支持 Facebook、YouTube）": the last word keeps the two characters before it.
  const i = t.lastIndexOf(' ');
  if (i < 2 || t.length - i > max) return t;
  const before = t.slice(0, i);
  const tied = /[一-鿿]{2}$/.test(before) ? before.slice(0, -2) + before.at(-2) + '\u2060' + before.at(-1) : before;
  return tied + '\u00a0' + t.slice(i + 1).replace(/、(?=[A-Za-z])/g, '、\u2060');
}
