// ads.txt for AdSense. It lists the publisher only once ADS is turned on with a real client ID.
import { ADS, isPlaceholder } from '../config/site';
export function GET() {
  const on = ADS.enabled && !isPlaceholder(ADS.client);
  const body = on ? `google.com, ${ADS.client.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n` : '# No ad networks are authorized on this site.\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
