// Every ID, URL and switch the owner may change lives in this one file.
// Placeholders contain "XXXX" or are empty, and nothing renders until they are real.

export const SITE = {
  name: '国行能用吗',
  nameEn: 'Will My China Gadget Work',
  url: 'https://guohang.pages.dev',
  repo: 'https://github.com/zyziyun/guohang',
  // Date of the last full review of every row.
  lastReviewed: '2026-12-08',
};

// Reader data points open a prefilled GitHub issue. Nothing is stored by this site.
export const REPORT = {
  issueUrl: 'https://github.com/zyziyun/guohang/issues/new',
  // Optional inbox for readers without a GitHub account. Empty hides the email button.
  email: '',
};

// Before turning ads on: put the real client and slot IDs here, and set up a Google-certified consent
// message for EEA and UK visitors in AdSense. /ads.txt is generated from this block.
export const ADS = {
  enabled: false,
  client: 'ca-pub-XXXXXXXXXXXXXXXX',
  slots: { product: 'XXXXXXXXXX' },
};

// Affiliate slots. Off until the owner joins a program and pastes a real link.
export const AFFILIATE = {
  voltageConverter: { enabled: false, url: 'https://example.com/?tag=XXXX' },
  powerBank3c: { enabled: false, url: 'https://example.com/?tag=XXXX' },
};

export const PAYPAL = { enabled: false, url: 'https://www.paypal.com/paypalme/XXXX' };

export const ANALYTICS = {
  // Plausible domain. Empty loads nothing.
  plausibleDomain: '',
  scriptSrc: 'https://plausible.io/js/script.tagged-events.js',
};

export const SOCIAL = { xiaohongshu: '', x: '' };

// Shared footer with sibling products, 海外华人工具箱.
export const TOOLBOX: { names: Record<string, string>; urls: Record<string, string> }[] = [
  {
    names: { zh: '美签出行自查', en: 'Visa Travel Check', fr: 'Revalidation automatique du visa', es: 'Revalidación automática de visa' },
    urls: { zh: 'https://visa-travel-check.pages.dev/zh/', en: 'https://visa-travel-check.pages.dev/', fr: 'https://visa-travel-check.pages.dev/fr/', es: 'https://visa-travel-check.pages.dev/es/' },
  },
];

export const isPlaceholder = (v: string) => !v || v.includes('XXXX');
