// Cloudflare Pages Function for "/": sends the reader to their language. The unprefixed paths /p/, /about/, /privacy/
// and /voltage/ have their own functions in this folder, and both share the handler in src/core/locale.ts.
import { rootRedirect } from '../src/core/locale';

export const onRequest = ({ request }: { request: Request }) => rootRedirect(request);
