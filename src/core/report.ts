// Platform-free reader report builder. No product data or message files, so the product page form stays a few KB.
export interface ReportFields { row?: string; rowLabel?: string; result?: string; resultLabel?: string; date?: string; version?: string; city?: string; notes?: string; link?: string }

/** The issue text for a reader data point. Labels are in the reader's language; the title keeps stable keys for triage. */
export function reportText(p: { slug: string }, name: string, labels: Record<string, string>, f: ReportFields = {}) {
  const title = ['[data point] ' + p.slug, f.row, f.result].filter(Boolean).join(' / ');
  const body = [
    `${labels.product}: ${name}`, `${labels.row}: ${f.rowLabel ?? f.row ?? ''}`, `${labels.result}: ${f.resultLabel ?? ''}`,
    `${labels.date}: ${f.date ?? ''}`, `${labels.version}: ${f.version ?? ''}`, `${labels.city}: ${f.city ?? ''}`,
    `${labels.notes}: ${f.notes ?? ''}`, `${labels.evidence}: ${f.link ?? ''}`,
  ].join('\n') + '\n';
  return { title, body };
}

export const issueUrl = (base: string, t: { title: string; body: string }) =>
  `${base}?title=${encodeURIComponent(t.title)}&body=${encodeURIComponent(t.body)}&labels=data-point`;

export const mailUrl = (to: string, t: { title: string; body: string }) =>
  `mailto:${to}?subject=${encodeURIComponent(t.title)}&body=${encodeURIComponent(t.body)}`;

/** Today's date in the reader's own time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
}
