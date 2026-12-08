// Cloudflare Pages Function for "/" only: pick the language from the lang cookie, then Accept-Language, then en.
// Every other path is served as a static file.
const LOCALES = ['zh', 'en', 'fr', 'es'];

export function pick(cookie = '', acceptLanguage = '') {
  const c = cookie.match(/(?:^|;\s*)lang=(\w+)/)?.[1];
  if (c && LOCALES.includes(c)) return c;
  const first = acceptLanguage.split(',')[0]?.trim().toLowerCase().split('-')[0];
  return LOCALES.includes(first) ? first : 'en';
}

export function onRequest({ request }) {
  const url = new URL(request.url);
  const l = pick(request.headers.get('cookie') ?? '', request.headers.get('accept-language') ?? '');
  return new Response(null, { status: 307, headers: { Location: `/${l}/${url.search}`, Vary: 'Cookie, Accept-Language', 'Cache-Control': 'private, no-store' } });
}
