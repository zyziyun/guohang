// Primary links for product context notes. The note text itself lives in messages/<locale>.json under "notes".
export type NoteLinks = { links: { label: string; url: string; date: string }[] };
export const NOTES: Record<string, NoteLinks> = {
  'dji-pocket-4': {
    links: [
      { label: 'FCC DA 25-1086', url: 'https://docs.fcc.gov/public/attachments/DA-25-1086A1.pdf', date: '2025-12-22' },
      { label: 'FCC Covered List', url: 'https://www.fcc.gov/supplychain/coveredlist', date: '2026-07-21' },
      { label: 'DroneXL, Amazon US listings', url: 'https://dronexl.co/2026/07/29/dji-osmo-pocket-4-4p-amazon-us-prices/', date: '2026-07-29' },
      { label: 'DroneXL, $590 on Amazon', url: 'https://dronexl.co/2026/12/07/dji-flip-389-amazon-pocket-4-590-action-4-199/', date: '2026-12-07' },
    ],
  },
  'cn-phone-us': {
    links: [
      { label: 'Apple One Year Limited Warranty, US', url: 'https://www.apple.com/legal/warranty/products/ios-warranty-document-us.html', date: '2026-12-08' },
      { label: 'Kimovil frequency checker', url: 'https://www.kimovil.com/en/frequency-checker', date: '2026-12-08' },
    ],
  },
};
