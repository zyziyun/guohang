// Platform-free locale choice, shared by the Cloudflare root function, the root page and the UI.
// No message files here, so the edge function stays tiny.
export const LOCALES = ['zh', 'en', 'fr', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const isLocale = (x: string): x is Locale => (LOCALES as readonly string[]).includes(x);

/** Language tags from an Accept-Language value, highest q first: "de,zh;q=0.8" gives ["de", "zh"]. */
export function acceptedTags(acceptLanguage: string | null | undefined): string[] {
  return (acceptLanguage || '')
    .split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';');
      const q = Number(params.find((x) => x.trim().startsWith('q='))?.split('=')[1] ?? 1);
      return { tag, q: Number.isNaN(q) ? 0 : q, i };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i)
    .map((x) => x.tag);
}

/** The lang cookie wins, then the first supported language the reader accepts, then en. */
export function pickLocale(acceptLanguage: string | null | undefined, cookie = ''): Locale {
  const c = cookie.match(/(?:^|;\s*)lang=(\w+)/)?.[1];
  if (c && isLocale(c)) return c;
  for (const t of acceptedTags(acceptLanguage)) {
    const base = t.split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/**
 * Where a path with no language prefix should go, such as /p/dji-pocket-4 or /voltage: the same page under the
 * reader's language, picked like the root. Returns null for paths that are not a known page.
 */
export function localizedPath(pathname: string, acceptLanguage: string | null | undefined, cookie = ''): string | null {
  const m = pathname.match(/^\/(?:(p)\/([a-z0-9-]+)|(about|privacy|voltage))\/?$/);
  if (!m) return null;
  const l = pickLocale(acceptLanguage, cookie);
  return m[1] ? `/${l}/p/${m[2]}/` : `/${l}/${m[3]}/`;
}

const redirect = (to: string) =>
  new Response(null, { status: 307, headers: { Location: to, Vary: 'Cookie, Accept-Language', 'Cache-Control': 'private, no-store' } });

/** The redirect the Cloudflare root function sends for "/": the reader's language, with the query kept. */
export function rootRedirect(request: Request): Response {
  const url = new URL(request.url);
  return redirect(`/${pickLocale(request.headers.get('accept-language'), request.headers.get('cookie') ?? '')}/${url.search}`);
}

/** The redirect a Cloudflare function sends for a path with no language prefix, or null to fall through to the static 404. */
export function localeRedirect(request: Request): Response | null {
  const url = new URL(request.url);
  const to = localizedPath(url.pathname, request.headers.get('accept-language'), request.headers.get('cookie') ?? '');
  return to ? redirect(to + url.search) : null;
}

type PagesContext = { request: Request; next: () => Promise<Response> };
/** The one handler behind functions/p, about, privacy and voltage: redirect to the reader's language, else serve the static file. */
export const onUnprefixed = ({ request, next }: PagesContext) => localeRedirect(request) ?? next();
