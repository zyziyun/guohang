// Cloudflare Pages Function for "/" only. Every other path is a static file.
import { pickLocale } from '../src/core/locale';

export const onRequest = ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  const l = pickLocale(request.headers.get('accept-language'), request.headers.get('cookie') ?? '');
  return new Response(null, { status: 307, headers: { Location: `/${l}/${url.search}`, Vary: 'Cookie, Accept-Language', 'Cache-Control': 'private, no-store' } });
};
