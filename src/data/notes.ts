// Extra context blocks for specific product pages. Facts only, each with a primary link.
export type Note = { title_zh: string; title_en: string; body_zh: string[]; body_en: string[]; links: { label: string; url: string; date: string }[] };

export const NOTES: Record<string, Note> = {
  'dji-pocket-4': {
    title_zh: '为什么美国买不到 Pocket 4',
    title_en: 'Why the Pocket 4 is not sold in the US',
    body_zh: [
      'FCC 在 2025 年 12 月 22 日发布公告 DA 25-1086，把 FY2025 NDAA 第 1709 条点名的通信和视频设备加入 Covered List，大疆在其中。进了这个清单的设备不能再拿新的 FCC 设备授权。',
      'Pocket 4 在 2026 年 4 月 16 日发布，大疆说它的美国授权申请还在等待中，所以大疆美国官网和百思买都不卖。之前已经拿到授权的型号，比如 Pocket 3，不受这次影响。',
      '本站只列事实和原始链接，不判断个人带回或进口是否合规。',
    ],
    body_en: [
      'On 2025-12-22 the FCC released Public Notice DA 25-1086. It added the communications and video equipment named in Section 1709 of the FY2025 NDAA to the Covered List, and DJI is named there. Equipment on the list cannot receive new FCC equipment authorizations.',
      'The Pocket 4 launched on 2026-04-16. DJI says its US authorization is still pending, so neither DJI US nor Best Buy sells it. Models authorized earlier, such as the Pocket 3, are not affected by this action.',
      'This site lists facts and primary links only. It does not judge whether bringing one in or importing one is allowed.',
    ],
    links: [
      { label: 'FCC DA 25-1086', url: 'https://docs.fcc.gov/public/attachments/DA-25-1086A1.pdf', date: '2025-12-22' },
      { label: 'FCC Covered List', url: 'https://www.fcc.gov/supplychain/coveredlist', date: '2026-07-21' },
    ],
  },
};
