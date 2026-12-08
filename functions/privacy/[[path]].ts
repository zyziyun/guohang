// Paths with no language prefix follow the reader's language like "/": the lang cookie, then Accept-Language, then en.
import { localeRedirect } from '../../src/core/locale';

export const onRequest = ({ request, next }: { request: Request; next: () => Promise<Response> }) => localeRedirect(request) ?? next();
