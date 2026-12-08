// Platform-free product search: split the query into words, drop filler words, require every word to match.
const STOP = ['国行', '国行版', '中国版', '能用吗', '能用', '美国', '带回', 'china', 'chinese', 'version', 'market', 'usa', 'us', 'in', 'the', 'work', 'works', 'will', 'chine', 'chinoise', 'china-market', 'versión', 'china?'];

export function tokens(query: string): string[] {
  let q = query.toLowerCase();
  // Remove Chinese filler that is usually typed without spaces, longest first.
  for (const w of [...STOP].sort((a, b) => b.length - a.length)) if (/[一-鿿]/.test(w)) q = q.split(w).join(' ');
  return q.split(/[\s,，、/]+/).map((t) => t.trim()).filter((t) => t && !STOP.includes(t));
}

/** True when every query word appears in the haystack. Spaces are ignored inside words, so "pocket4" finds "pocket 4". */
export function matches(haystack: string, query: string): boolean {
  const hay = haystack.toLowerCase().replace(/\s+/g, '');
  const ts = tokens(query);
  return ts.every((t) => hay.includes(t.replace(/\s+/g, '')));
}

/** Words that mean the reader is after phone bands, which this site leaves to Kimovil. */
export const isPhoneQuery = (q: string) => /iphone|苹果|三星|samsung|galaxy|pixel|手机|频段|band/i.test(q) || isCnPhoneQuery(q);

/** China phone brands and lines. These land on the China-phone page even when the exact model is not listed. */
export const isCnPhoneQuery = (q: string) => /小米\s*\d|xiaomi\s*\d|redmi|红米|华为|huawei|mate\s*\d|荣耀|honor|vivo|oppo|一加|oneplus|realme|iqoo|魅族|meizu|nubia|努比亚/i.test(q);

/** Drone words. Drones are out of scope and get a short reason instead of an empty page. */
export const isDroneQuery = (q: string) => /无人机|航拍|drone|dron|mavic|avata|\bair\s*3|\bmini\s*[345]\b|\bneo\b|\bflip\b|穿越机|fpv/i.test(q);
