// Platform-free product search. Split the query into words, drop filler, and require every word to match.
// Chinese is often typed without spaces, so a Chinese word also matches when it contains a product keyword.
const STOP = ['国行', '国行版', '中国版', '能在美国用吗', '在美国能用吗', '美国能用吗', '能不能用', '可以用吗', '能用吗', '能用', '好用吗', '在美国', '美国', '带回', '带到',
  'china', 'chinese', 'version', 'market', 'usa', 'us', 'in', 'the', 'work', 'works', 'will', 'does', 'it', 'chine', 'chinoise', 'china-market', 'versión', 'china?'];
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
export const isPhoneQuery = (q: string) => /iphone|苹果|三星|samsung|galaxy|pixel|手机|频段|band/i.test(q) || isCnPhoneQuery(q);

/** China phone brands and lines. These land on the China-phone page even when the exact model is not listed. */
export const isCnPhoneQuery = (q: string) => /小米\s*\d|xiaomi\s*\d|redmi|红米|华为|huawei|mate\s*\d|荣耀|honor|vivo|oppo|一加|oneplus|realme|iqoo|魅族|meizu|nubia|努比亚/i.test(q);

/** Drone words. Drones are out of scope and get a short reason instead of an empty page. */
export const isDroneQuery = (q: string) => /无人机|航拍|drone|dron|mavic|avata|\bair\s*3|\bmini\s*[345]\b|\bneo\b|\bflip\b|穿越机|fpv/i.test(q);

const VOLTAGE_SRC = String.raw`电压|伏|\b(?:110|120|220)\s*v\b|volts?|voltage|变压|转换插头|插头|插座|电饭煲|电器|吹风机|rice cooker|hair dryer|appliance|plug|tension|voltaje|enchufe|prise`;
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

/** Extra search words per product, so 口袋, 一加 or anker find the right page. */
export const ALIASES: Record<string, string[]> = {
  'dji-pocket-4': ['口袋4', 'pocket4', 'op4', 'osmo', '大疆', 'dji'],
  'dji-pocket-3': ['口袋3', 'pocket3', 'op3', 'osmo', '大疆', 'dji'],
  'dji-osmo-360': ['360', 'osmo', '全景', '大疆', 'dji'],
  'dji-osmo-action': ['action6', '运动相机', 'osmo', '大疆', 'dji'],
  'bambu-a1': ['拓竹', 'bambu', '3d', '打印机', 'printer'],
  'bambu-p1s': ['拓竹', 'bambu', '3d', '打印机', 'printer'],
  'bambu-p2s': ['拓竹', 'bambu', '3d', '打印机', 'printer'],
  'bambu-h2d': ['拓竹', 'bambu', '3d', '打印机', 'printer'],
  'insta360-x5': ['影石', '全景', 'insta'],
  'xiaomi-home': ['米家', 'mijia', 'mihome', '小米', 'xiaomi', '扫地机', '摄像头', 'vacuum', 'camera'],
  'cn-phone-us': ['手机', '小米', 'xiaomi', '一加', 'oneplus', '华为', 'huawei', 'vivo', 'oppo', 'honor', '荣耀', 'phone', 'volte', 't-mobile'],
  'power-bank-3c': ['充电宝', '移动电源', '3c', 'ccc', 'anker', '安克', 'powerbank', '飞机', 'flight'],
};

/** Other models a page is close to but does not cover. A hit on these shows the page marked as the closest. */
export const NEAR_ALIASES: Record<string, string[]> = {
  'dji-osmo-action': ['gopro', 'hero'],
  'insta360-x5': ['x4', 'x3'],
  'bambu-a1': ['a1mini'],
  'bambu-p1s': ['p1p'],
  'bambu-h2d': ['h2s'],
};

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
  return { show, near, volt, phone, drone, notCovered: empty && !volt, request: empty && !drone && !!mq };
}
