// Primary links for product context notes. The note text itself lives in messages/<locale>.json under "notes".
export type NoteLinks = { links: { label: string; url: string; date: string }[] };
export const NOTES: Record<string, NoteLinks> = {
  'dji-pocket-4': {
    links: [
      { label: 'FCC DA 25-1086', url: 'https://docs.fcc.gov/public/attachments/DA-25-1086A1.pdf', date: '2025-12-22' },
      { label: 'FCC Covered List', url: 'https://www.fcc.gov/supplychain/coveredlist', date: '2026-07-21' },
    ],
  },
};
