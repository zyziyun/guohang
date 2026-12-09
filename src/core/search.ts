// Platform-free product search. Split the query into words, drop filler, and require every word to match.
// Chinese is often typed without spaces, so a Chinese word also matches when it contains a product keyword.
// The word lists live in search-words.json, so adding a filler word or a device needs no code change.
import W from './search-words.json';

/** Filler: question words, country words and "China version" in every language, so "will my china pocket 4 work in america" lands on the Pocket 4 alone. */
const STOP = new Set(W.stop);
const CJK = /[一-鿿]/;
/** Characters that end a word in every language, Spanish ¿ and ¡ included, so "¿funciona" is the filler word "funciona". */
const SEP = '\\s,，、/?？!！¿¡;；:：。';
const SEP_RE = new RegExp(`[${SEP}]+`);
/** Single Chinese characters such as 能, 用 or 带 that are left over once filler is removed. They narrow nothing. */
const ZH_FILLER = new Set(W.zhFillerChars);
/** Phrases another language writes in two words, such as "appareil photo", rewritten to the word the cards carry. */
const SYNONYMS = W.synonyms.map(([from, to]) => [new RegExp(`(?<![\\p{L}])${from}(?![\\p{L}])`, 'giu'), to] as const);
const CJK_STOP = W.stop.filter((w) => CJK.test(w)).sort((a, b) => b.length - a.length);
/** Chinese question particles such as 吗 and 呢 at the end of a phrase are filler too: "h2d 能用 110v 吗". */
const PARTICLE_RE = new RegExp(`[${W.particles.join('')}](?=$|[${SEP}])`, 'g');

/**
 * Row topics such as firmware, warranty or 保修. Every product has these rows, so they narrow nothing: "osmo 360 firmware"
 * is a request for the Osmo 360 page. Longer phrases first, so "mise à jour" goes as a whole.
 */
const TOPICS = W.topics;
const TOPIC_RE = new RegExp(`(?:^|(?<=[${SEP}]))(?:${[...TOPICS].sort((a, b) => b.length - a.length).join('|')})(?=$|[${SEP}])`, 'g');
/** Chinese topics typed without spaces. 充电 is a topic, but not inside 充电宝, 充电器 or 充电头, which name a device. */
const CJK_TOPIC_RE = new RegExp(`(?:${TOPICS.filter((w) => CJK.test(w)).sort((a, b) => b.length - a.length).join('|')})(?![宝器头])`, 'g');

function split(query: string): { words: string[]; topic: boolean } {
  // "拓竹p1s" is two words: split where Chinese meets Latin letters or digits.
  let q = query.toLowerCase().replace(/([一-鿿])([a-z0-9])/g, '$1 $2').replace(/([a-z0-9])([一-鿿])/g, '$1 $2');
  for (const [re, to] of SYNONYMS) q = q.replace(re, to);
  // A capacity such as "20000毫安" or "10000 mAh" is a power bank word, not a model number.
  q = q.replace(/\d+\s*(?:毫安时|毫安|mah)/g, ' mah ');
  // French elision and inversion: "d'air" is "air", "puis-je" is "puis", "marche-t-elle" is "marche".
  q = q.replace(/(?<![\p{L}])(?:[ldjmnst]|qu)['’](?=\p{L})/gu, ' ').replace(/-(?:t-)?(?:je|il|elle|on|ils|elles|vous|nous)(?![\p{L}])/gu, ' ');
  // Remove Chinese filler that is usually typed without spaces, longest first.
  for (const w of CJK_STOP) q = q.split(w).join(' ');
  q = q.replace(PARTICLE_RE, ' ');
  let topic = false;
  q = q.replace(CJK_TOPIC_RE, () => { topic = true; return ' '; });
  q = q.replace(TOPIC_RE, () => { topic = true; return ' '; });
  const words = q.split(SEP_RE).map((t) => zhTrim(t.trim())).filter((t) => t && !STOP.has(t) && !W.particles.includes(t));
  return { words, topic };
}

/** "能连" or "要" left after filler is removed: single filler characters at either end of a Chinese word are dropped. */
function zhTrim(t: string): string {
  if (!/^[一-鿿]+$/.test(t)) return t;
  const c = [...t];
  while (c.length && ZH_FILLER.has(c[0])) c.shift();
  while (c.length && ZH_FILLER.has(c[c.length - 1])) c.pop();
  return c.join('');
}

/** The words a search matches on: filler and row topics removed. */
export const tokens = (query: string): string[] => split(query).words;
/** True when the query is only about a row topic, such as 保修 or "firmware", with no product named. */
export const isTopicOnly = (query: string) => { const s = split(query); return s.topic && !s.words.length; };

/**
 * True when every query word matches the haystack. Spaces inside words are ignored, so "pocket4" finds "pocket 4".
 * A Chinese word such as "米家扫地机器人" also matches when it contains one of the product's keywords of 2+ characters.
 */
export function matches(haystack: string, query: string): boolean {
  const lower = haystack.toLowerCase();
  const hay = lower.replace(/\s+/g, '');
  const words = lower.split(/\s+/).filter((w) => w.length >= 2 && CJK.test(w));
  return tokens(query).every((t) => {
    const tt = t.replace(/\s+/g, '');
    return hay.includes(tt) || (CJK.test(tt) && words.some((w) => tt.includes(w)));
  });
}

/** How many characters of the Chinese query words a card's Chinese keywords cover. Overlapping keywords count once. */
export function cjkCover(haystack: string, query: string): number {
  const words = haystack.toLowerCase().split(/\s+/).filter((w) => w.length >= 2 && CJK.test(w));
  let n = 0;
  for (const t of tokens(query).filter((x) => CJK.test(x))) {
    const hit = new Array(t.length).fill(false);
    for (const w of words) for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) hit.fill(true, i, i + w.length);
    n += hit.filter(Boolean).length;
  }
  return n;
}

const PHONE_RE = new RegExp(W.phone, 'i');
const CN_PHONE_RE = new RegExp(W.cnPhone, 'i');
/** Words that mean the reader is after phone bands, which this site leaves to Kimovil. */
export const isPhoneQuery = (q: string) => !isOtherDevice(q) &&
  (PHONE_RE.test(q) || isCnPhoneQuery(q));

/** China phone brands and lines. These land on the China-phone page even when the exact model is not listed. */
export const isCnPhoneQuery = (q: string) => !isOtherDevice(q) && CN_PHONE_RE.test(q);

/** Devices from phone brands that are not phones: a Xiaomi band, a Huawei watch, a Xiaomi TV or air purifier. */
const OTHER_DEVICE = new RegExp(`${W.otherDeviceZh.join('|')}|(?<![\\p{L}\\d])(?:${W.otherDevice.join('|')})(?![\\p{L}\\d])`, 'giu');
export const isOtherDevice = (q: string) => (q.match(OTHER_DEVICE) ?? []).length > 0;

/** Drone words. Drones are out of scope and get a short reason instead of an empty page. */
const DRONE_RE = new RegExp(W.drone, 'i');
export const isDroneQuery = (q: string) => DRONE_RE.test(q);

// Longer words first, so "voltage" is removed whole and never leaves "age" behind.
const VOLTAGE_SRC = [...W.voltage].sort((a, b) => b.length - a.length).join('|');
/** Voltage, plug and appliance words. These go to the voltage page. */
export const isVoltageQuery = (q: string) => new RegExp(VOLTAGE_SRC, 'i').test(q);
/** The query without its voltage words, so "H2D 电压" matches the H2D page in full. */
export const stripVoltage = (q: string) => q.replace(new RegExp(VOLTAGE_SRC, 'gi'), ' ')
  // A bare mains voltage left behind, as in "h2d voltaje 120", is part of the voltage question too.
  .replace(/(?<!\d)(?:100|110|120|127|220|230|240)(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

/** One query word on one card, loosely: a Latin word must start a word of the card, so "mobile" never matches "t-mobile". */
function nearHit(haystack: string, t: string): boolean {
  if (CJK.test(t)) return matches(haystack, t);
  const lower = haystack.toLowerCase();
  const words = lower.split(/\s+/);
  const hit = (x: string) => words.some((w) => w.startsWith(x)) || (/\d/.test(x) && lower.replace(/\s+/g, '').includes(x));
  // "pocket4p" or "x5s": a model with a letter after its number still points at that model.
  return hit(t) || (/\d[a-z]+$/.test(t) && hit(t.replace(/(?<=\d)[a-z]+$/, '')));
}

/**
 * The closest cards when nothing matches every word: the cards that match the most query words, so
 * "osmo action 5" ranks the Action 6 above the other Osmo cameras. Empty haystacks never match.
 */
export function nearest(haystacks: string[], query: string): number[] {
  const all = tokens(query);
  // A bare model number counts when it follows a line word, so "pocket 3" ranks the Pocket 3 above the Pocket 4.
  const models = all.flatMap((t, i) => (/^\d+$/.test(t) && i > 0 && /^[a-z]+$/.test(all[i - 1]) ? [all[i - 1] + t] : []));
  const ts = [...all.filter((t) => !/^\d+$/.test(t) && t.length >= 2), ...models];
  if (!ts.length) return [];
  const score = haystacks.map((h) => (h ? ts.filter((t) => nearHit(h, t)).length : 0));
  const best = Math.max(0, ...score);
  return best ? score.map((n, i) => (n === best ? i : -1)).filter((i) => i >= 0) : [];
}

export type SearchCard = { search: string; near?: string };
export interface Outcome {
  /** Indices of the cards to show. Every card when the query is empty. */
  show: number[];
  /** The cards shown are the closest pages, not full matches. */
  near: boolean;
  /** Which hints to show, and whether the "not covered" line and the request link appear. */
  volt: boolean; phone: boolean; drone: boolean; notCovered: boolean; request: boolean;
}

/**
 * What the search box shows for a query, as a pure function the page and the unit tests share.
 * A voltage or appliance query leads with the voltage page; phone queries land on the China-phone page.
 */
export function searchOutcome(query: string, cards: SearchCard[], phoneIndex = -1): Outcome {
  const v = query.trim();
  const none = { near: false, volt: false, phone: false, drone: false, notCovered: false, request: false };
  if (!v) return { show: cards.map((_, i) => i), ...none };
  // Drones are out of scope, so "大疆无人机" or "dji drone" gets the FAA note before any DJI camera can match on 大疆.
  if (isDroneQuery(v)) return { show: [], ...none, drone: true, notCovered: true };
  // A row topic alone, such as 保修 or "firmware", applies to every product, so every card stays and nothing is requested.
  if (isTopicOnly(v)) return { show: cards.map((_, i) => i), ...none };
  const volt = isVoltageQuery(v);
  const mq = volt ? stripVoltage(v) : v;
  // Only filler, such as 国行 or "china version", narrows nothing, so every card stays and nothing is requested.
  if (!volt && !tokens(v).length) return { show: cards.map((_, i) => i), ...none };
  const phone = isPhoneQuery(v);
  // A Xiaomi or Huawei device that is not a phone, such as "小米空气净化器" or "华为手表", never lands on the China-phone page.
  const other = isOtherDevice(v);
  const keep = (i: number) => i !== phoneIndex || !other;
  // Such a device is a full match only on a page that names it, so "小米手环" shows Xiaomi Home as the closest page, not a match.
  const devices = (v.toLowerCase().match(OTHER_DEVICE) ?? []).map((w) => w.replace(/\s+/g, ''));
  const full = (c: SearchCard) => matches(c.search, mq) && devices.every((w) => c.search.toLowerCase().replace(/\s+/g, '').includes(w));
  let show = mq && tokens(mq).length ? cards.map((c, i) => (full(c) && keep(i) ? i : -1)).filter((i) => i >= 0) : [];
  // A Chinese word typed without spaces, such as 大疆运动相机, can contain the keywords of several cards. The cards
  // whose keywords cover more of it win, so 运动相机 picks the Action over the other DJI cameras that only match 大疆.
  if (show.length > 1) {
    const cover = show.map((i) => cjkCover(cards[i].search, mq));
    const best = Math.max(...cover);
    if (best > Math.min(...cover)) show = show.filter((_, k) => cover[k] === best);
  }
  // A phone question that the phone page answers lands there alone: "小米手机" also contains 小米, which is not the Xiaomi Home page.
  if (phone && show.includes(phoneIndex)) show = [phoneIndex];
  if (!show.length && phone && phoneIndex >= 0) show = [phoneIndex];
  let near = false;
  if (!show.length && mq && tokens(mq).length) {
    const wide = cards.map((c) => `${c.search} ${c.near ?? ''}`);
    show = wide.map((h, i) => (matches(h, mq) && keep(i) ? i : -1)).filter((i) => i >= 0);
    if (!show.length) show = nearest(wide.map((h, i) => (keep(i) ? h : '')), mq);
    near = show.length > 0;
  }
  const empty = !show.length;
  // A voltage or appliance question is answered by the voltage page, so it never turns into a product request.
  return { show, near, volt, phone, drone: false, notCovered: empty && !volt, request: empty && !volt && !!mq && tokens(mq).length > 0 };
}
