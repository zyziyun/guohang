// Cloudflare Pages Function for "/" only. Every other path is a static file.
import { rootRedirect } from '../src/core/locale';

export const onRequest = ({ request }: { request: Request }) => rootRedirect(request);
