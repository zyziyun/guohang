// Platform-free product search. Split the query into words, drop filler, and require every word to match.
// Chinese is often typed without spaces, so a Chinese word also matches when it contains a product keyword.
const STOP = ['国行', '国行版', '中国版', '能在美国用吗', '在美国能用吗', '美国能用吗', '能不能用', '可以用吗', '能用吗', '能用', '好用吗', '在美国', '美国', '带回', '带到',
  // English question and country words, so "will my china pocket 4 work in america" lands on the Pocket 4 alone.
  'china', 'chinese', 'version', 'market', 'usa', 'us', 'u.s.', 'america', 'american', 'united', 'states', 'in', 'the', 'a', 'to', 'my', 'i', 'can', 'use', 'bring',
  'work', 'works', 'working', 'will', 'does', 'do', 'it', 'is', 'china-market', 'china?',
  // French and Spanish filler and country words.
  'chine', 'chinois', 'chinoise', 'version', 'aux', 'aux?', 'états-unis', 'etats-unis', 'états', 'etats', 'unis', 'amérique', 'est-ce', 'que', 'marche', 'fonctionne', 'le', 'la', 'les', 'mon', 'ma', 'en', 'de', 'du',
  'versión', 'chino', 'china', 'estados', 'unidos', 'eeuu', 'ee.uu.', 'ee.', 'uu.', 'américa', 'funciona', 'el', 'los', 'mi', 'un', 'una'];
const CJK = /[一-鿿]/;

export function tokens(query: string): string[] {
  // "拓竹p1s" is two words: split where Chinese meets Latin letters or digits.
  let q = query.toLowerCase().replace(/([一-鿿])([a-z0-9])/g, '$1 $2').replace(/([a-z0-9])([一-鿿])/g, '$1 $2');
  // Remove Chinese filler that is usually typed without spaces, longest first.
  for (const w of [...STOP].sort((a, b) => b.length - a.length)) if (CJK.test(w)) q = q.split(w).join(' ');
  return q.split(/[\s,，、/?？!！]+/).map((t) => t.trim()).filter((t) => t && !STOP.includes(t));
}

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

/** Words that mean the reader is after phone bands, which this site leaves to Kimovil. */
export const isPhoneQuery = (q: string) =>
  /iphone|苹果|三星(?!\s*电视)|samsung(?!\s*(?:tv|television|monitor|fridge|frigo|washer))|galaxy|pixel|手机|频段|band|smartphone|t[ée]l[ée]phone|tel[ée]fono|m[óo]vil|celular/i.test(q) || isCnPhoneQuery(q);

/** China phone brands and lines. These land on the China-phone page even when the exact model is not listed. */
export const isCnPhoneQuery = (q: string) => /小米\s*\d|xiaomi\s*\d|redmi|红米|华为|huawei|mate\s*\d|荣耀|honor|vivo|oppo|一加|oneplus|realme|iqoo|魅族|meizu|nubia|努比亚/i.test(q);

/** Drone words. Drones are out of scope and get a short reason instead of an empty page. */
export const isDroneQuery = (q: string) => /无人机|航拍|drone|dron|mavic|avata|\bair\s*3|\bmini\s*[345]\b|\bneo\b|\bflip\b|穿越机|fpv/i.test(q);

// Longer words first, so "voltage" is removed whole and never leaves "age" behind.
const VOLTAGE_SRC = [
  '电压', '伏', String.raw`\b(?:110|120|220|230|240)\s*v\b`, 'voltage', 'voltaje', 'volts?', '变压器?', '转换插头', '插头', '插座', '电饭煲', '电器', '吹风机',
  'rice cookers?', 'hair dryers?', 'kettle', 'appliances?', 'converter', 'adapter', 'transformer', 'plugs?',
  'cuiseur à riz', 'cuiseur', 'sèche-cheveux', 'bouilloire', 'électroménager', 'convertisseur', 'adaptateur', 'transformateur', 'tension', 'prises?',
  'olla arrocera', 'arrocera', 'secador(?: de pelo)?', 'hervidor', 'electrodomésticos?', 'convertidor', 'adaptador', 'transformador', 'enchufes?',
].join('|');
/** Voltage, plug and appliance words. These go to the voltage page. */
export const isVoltageQuery = (q: string) => new RegExp(VOLTAGE_SRC, 'i').test(q);
/** The query without its voltage words, so "H2D 电压" matches the H2D page in full. */
export const stripVoltage = (q: string) => q.replace(new RegExp(VOLTAGE_SRC, 'gi'), ' ').replace(/\s+/g, ' ').trim();

/** Cards that match at least one meaningful word, used as "closest pages" when nothing matches every word. */
export function nearest(haystacks: string[], query: string): number[] {
  const ts = tokens(query).filter((t) => !/^\d+$/.test(t) && t.length >= 2);
  if (!ts.length) return [];
  return haystacks.map((h, i) => (ts.some((t) => matches(h, t)) ? i : -1)).filter((i) => i >= 0);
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
  const volt = isVoltageQuery(v);
  const mq = volt ? stripVoltage(v) : v;
  const phone = isPhoneQuery(v);
  let show = mq ? cards.map((c, i) => (matches(c.search, mq) ? i : -1)).filter((i) => i >= 0) : [];
  if (!show.length && phone && phoneIndex >= 0) show = [phoneIndex];
  const drone = !show.length && isDroneQuery(v);
  let near = false;
  if (!show.length && !drone && mq) {
    const wide = cards.map((c) => `${c.search} ${c.near ?? ''}`);
    show = wide.map((h, i) => (matches(h, mq) ? i : -1)).filter((i) => i >= 0);
    if (!show.length) show = nearest(wide, mq);
    near = show.length > 0;
  }
  const empty = !show.length;
  // A voltage or appliance question is answered by the voltage page, so it never turns into a product request.
  return { show, near, volt, phone, drone, notCovered: empty && !volt, request: empty && !drone && !volt && !!mq };
}
