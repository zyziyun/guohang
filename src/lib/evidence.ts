import data from '../data/products.json';

export type Lang = 'zh' | 'en';
export type Status = 'works' | 'works_with_steps' | 'mixed' | 'no' | 'unknown';
export type Source = { url: string; title: string; publisher: string; type: string; date: string; fetched: boolean; quote: string };
export type Row = {
  key: string; label_zh: string | null; label_en: string | null; status: Status; count: number;
  last_date: string | null; inferred: boolean; summary_zh: string; summary_en: string;
  steps_zh: string; steps_en: string; sources: Source[];
};
export type Price = { amount: number; sale: number | null; note: string; url: string; date: string } | null;
export type Product = {
  slug: string; group: string; brand: string; name_zh: string; name_en: string; launch_date: string | null;
  cn_price: Price; us_price: Price; tldr_zh: string; tldr_en: string; newest_source: string | null; rows: Row[];
};

export const products = data.products as Product[];
export const generated = data.generated as string;
export const getProduct = (slug: string) => products.find((p) => p.slug === slug);

export const ROW_LABELS: Record<string, { zh: string; en: string }> = {
  account: { zh: '账号与云服务', en: 'Account and cloud' },
  app: { zh: 'App 与 +86 手机号', en: 'App and +86 number' },
  firmware: { zh: '固件更新', en: 'Firmware updates' },
  power: { zh: '电压与插头', en: 'Voltage and plug' },
  radio: { zh: 'FCC 与美国销售', en: 'FCC and US sale' },
  warranty: { zh: '美国保修', en: 'US warranty' },
};

export const rowLabel = (r: Row, lang: Lang) =>
  (lang === 'zh' ? r.label_zh : r.label_en) ?? ROW_LABELS[r.key]?.[lang] ?? r.key;

export const GROUPS: { key: string; zh: string; en: string }[] = [
  { key: 'dji', zh: '大疆手持相机', en: 'DJI handheld cameras' },
  { key: 'bambu', zh: '拓竹 3D 打印机', en: 'Bambu Lab 3D printers' },
  { key: 'insta360', zh: 'Insta360 全景相机', en: 'Insta360 cameras' },
  { key: 'xiaomi', zh: '米家智能家居', en: 'Xiaomi Home devices' },
  { key: 'phone', zh: '国行手机', en: 'China-market phones' },
  { key: 'powerbank', zh: '充电宝带回国', en: 'Power banks in China' },
];

/** Plain-language evidence label. Never a bare "works": always a count and a date. */
export function statusLabel(r: Pick<Row, 'status' | 'count' | 'last_date'>, lang: Lang): string {
  const n = Math.max(r.count, 1);
  const d = r.last_date ?? '';
  if (lang === 'zh') {
    switch (r.status) {
      case 'works': return `${n} 个来源确认可用，最近一次 ${d}`;
      case 'works_with_steps': return `能用但要折腾，${n} 个来源，最近一次 ${d}`;
      case 'mixed': return `有人成功也有人失败，最近一次 ${d}`;
      case 'no': return `确认不行，最近一次 ${d}`;
      default: return '没查到可靠记录';
    }
  }
  switch (r.status) {
    case 'works': return `Works per ${n} source${n > 1 ? 's' : ''}, latest ${d}`;
    case 'works_with_steps': return `Works with a workaround, ${n} source${n > 1 ? 's' : ''}, latest ${d}`;
    case 'mixed': return `Mixed reports, latest ${d}`;
    case 'no': return `Confirmed not working, latest ${d}`;
    default: return 'No reliable data yet';
  }
}

export const SHORT: Record<Status, { zh: string; en: string }> = {
  works: { zh: '可用', en: 'Works' },
  works_with_steps: { zh: '要折腾', en: 'Workaround' },
  mixed: { zh: '有分歧', en: 'Mixed' },
  no: { zh: '不行', en: 'No' },
  unknown: { zh: '没查到', en: 'No data' },
};

export function tally(p: Product) {
  const t: Record<Status, number> = { works: 0, works_with_steps: 0, mixed: 0, no: 0, unknown: 0 };
  for (const r of p.rows) t[r.status]++;
  return t;
}

export const productPath = (slug: string, lang: Lang) => (lang === 'zh' ? `/p/${slug}/` : `/en/p/${slug}/`);

export function faqJsonLd(p: Product, lang: Lang) {
  const name = lang === 'zh' ? p.name_zh : p.name_en;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: p.rows.map((r) => ({
      '@type': 'Question',
      name: lang === 'zh' ? `国行${name}在美国：${rowLabel(r, lang)}？` : `China-market ${name} in the US: ${rowLabel(r, lang)}?`,
      acceptedAnswer: {
        '@type': 'Answer',
        text: `${statusLabel(r, lang)}. ${lang === 'zh' ? r.summary_zh : r.summary_en}`,
      },
    })),
  };
}

export function reportUrl(base: string, p: Product, lang: Lang, rowKey?: string) {
  const title = `[data point] ${p.slug}${rowKey ? ' / ' + rowKey : ''}`;
  const body = lang === 'zh'
    ? `产品: ${p.name_zh}\n哪一项: ${rowKey ?? ''}\n结果 (能用/不行/要折腾):\n日期:\n固件或 App 版本:\n你在哪个州或城市:\n怎么做的:\n证据链接 (可选):\n`
    : `Product: ${p.name_en}\nRow: ${rowKey ?? ''}\nResult (works / does not / workaround):\nDate:\nFirmware or app version:\nState or city:\nWhat you did:\nEvidence link (optional):\n`;
  return `${base}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}&labels=data-point`;
}
