// Platform-free product search. Split the query into words, drop filler, and require every word to match.
// Chinese is often typed without spaces, so a Chinese word also matches when it contains a product keyword.
const STOP = ['国行', '国行版', '中国版', '能在美国用吗', '在美国能用吗', '美国能用吗', '能不能用', '可以用吗', '能用吗', '能用', '好用吗', '在美国', '美国', '带回', '带到',
  'china', 'chinese', 'version', 'market', 'usa', 'us', 'in', 'the', 'work', 'works', 'will', 'does', 'it', 'chine', 'chinoise', 'china-market', 'versión', 'china?'];
const CJK = /[一-鿿]/;

export function tokens(query: string): string[] {
  let q = query.toLowerCase();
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
