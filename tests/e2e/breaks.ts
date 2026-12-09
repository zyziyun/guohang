// Line-break checks shared by the e2e suite and ad hoc scans. findSplits runs inside the page.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
  'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sept', 'Sep', 'Oct', 'Nov', 'Dec',
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre', 'janv', 'févr', 'avr', 'juil', 'déc',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre', 'ene', 'abr', 'ago', 'dic'];

/** Every unit the no-break rules tie to a number. The e2e check fails when a number and one of these split. */
export const UNITS = ['VAC', 'VDC', 'V', 'kHz', 'MHz', 'GHz', 'Hz', 'Wh', 'W', 'mAh', 'A', 'USD', 'CNY', 'RMB', 'EUR'];
export const ZH_UNITS = ['伏', '瓦', '赫兹', '毫安时', '美元'];

/**
 * Everything that must stay on one line and does not, read the way a reader sees the text. Runs in the page.
 * It fails on a break inside a Latin word or number, a split protected token, a Chinese heading broken inside a word,
 * a heading that ends on one short word, and text that runs past its own box.
 */
export function findSplits({ months, lang, units, zhUnits }: { months: string[]; lang: string; units: string[]; zhUnits: string[] }) {
  // A version, a date or a model code (v01.01.32.02, 2023-12-14, P1P,P1S) is a value, not a word, and may sit alone.
  const VALUE = /^(?:[vV]?[\d.,:/\u2011-]+|(?=.*\d)[A-Z0-9][A-Z0-9,\u2011-]*)[.,;:]?$/;
  const mon = `(?:${months.sort((a, b) => b.length - a.length).join('|')})\\.?`;
  const sp = '[\\s\\u2060]';
  const wj = (u: string) => [...u].join('\\u2060?');
  const U = `(?:${units.join('|')})`;
  const ZU = `(?:${zhUnits.map(wj).join('|')})`;
  const NUM = '\\d+(?:[.,]\\d+)*';
  const pats = [
    /EE\.\sUU\./g,
    /États[-‑]Unis/g,
    // A number and its unit, decimals included: "220 V", "5.1 GHz", "549.99 USD", "50 赫兹", "590 美元".
    new RegExp(`${NUM}(?:/\\d+)?\\s?${U}(?![\\p{L}])`, 'gu'),
    new RegExp(`${NUM}[\\s\\u2060]*${ZU}`, 'g'),
    // Ranges with a hyphen, a no-break hyphen or an en dash, decimals too, and written ranges such as "100 到 240 伏".
    new RegExp(`${NUM}\\u2060?[-‑–]\\u2060?${NUM}\\s?${U}(?![A-Za-z])`, 'g'),
    new RegExp(`${NUM}\\s(?:to|à|a)\\s${NUM}\\s${U}(?![A-Za-z])`, 'g'),
    new RegExp(`${NUM}[\\s\\u2060]*到[\\s\\u2060]*${NUM}[\\s\\u2060]*(?:${ZU}|${U}|分\\u2060?钟|小\\u2060?时)`, 'g'),
    // Model names with their number and suffix: "Pocket 4", "小米17 Pro Max", "17 Ultra", "A1 mini".
    /\b(?:Pocket|Action|Osmo|Mate|Galaxy|iPhone|Pixel|Xiaomi|X)\s\d{1,3}(?!\d)/g,
    /(?<=小|一|华)(?:米|加|为)\s?\d{1,3}(?!\d)/g,
    /\d[A-Za-z]*\s(?:Pro|Max|Ultra|mini|Plus)(?:\s(?:Max|Plus))?\b/g,
    // Standards, document numbers, amounts and IDs: "PD 3.0", "DA 25-1086", "USD 549.99", "2A6J8-PF003D", "T-Mobile".
    /\bPD\s\d(?:\.\d)?/g, /\bDA\s\d+[-‑]\d+/g, /\bUSD\s\d+(?:\.\d+)?/g, /\bT[-‑]Mobile\b/g, /\bWi[-‑]Fi\b/g,
    /\b(?=[A-Z0-9]*[A-Z])(?=[A-Z0-9]*\d)[A-Z0-9]{3,6}[-‑][A-Z0-9]{2,}\b/g,
    // Dates, written out or ISO, in every language.
    new RegExp(`(?<![\\p{L}\\d])\\d{1,2}\\s(?:de\\s)?${mon}(?:\\s(?:de\\s)?\\d{4})?(?![\\p{L}])`, 'gu'),
    new RegExp(`(?<![\\p{L}])${mon}\\s(?:\\d{1,2},?\\s)?(?:de\\s)?\\d{4}`, 'gu'),
    /\d{4}-\d{2}(?:-\d{2})?/g,
    new RegExp(`\\d{4}${sp}*年(?:${sp}*\\d{1,2}${sp}*月(?:${sp}*\\d{1,2}${sp}*日)?)?`, 'g'),
    new RegExp(`\\d{1,2}${sp}*月${sp}*\\d{1,2}${sp}*日`, 'g'),
    /\d+\s(?:sources?|pages?|reports?|fuentes?|páginas?|relatos?|retours?|produits|productos|products|points|puntos|rows)\b/gi,
    // A duration stays with its number: "1 year", "2 ans", "1 año", "48 hours".
    /(?<![\p{L}\d.,])\d+\s(?:years?|months?|weeks?|days?|hours?|minutes?|ans?|années?|mois|semaines?|jours?|heures?|años?|meses|mes|semanas?|días?|horas?|minutos?)(?![\p{L}])/gu,
    // A short prefix keeps its hyphen: "e-mail", "mi-2025".
    /(?<![\p{L}\d-])\p{Ll}{1,2}[-‑]\p{Ll}{2,}|(?<![\p{L}\d-])\p{Ll}{1,4}[-‑]\d+/gu,
    /\b[Ss]ecci[oó]n\s\d+|\b[Ss]ection\s\d+/g,
    // A Latin word or number never breaks inside, unless it is longer than the line.
    /[A-Za-zÀ-ÖØ-öø-ÿ0-9]{2,}/g,
    ...(lang === 'fr' ? [/[\p{L}\d»)]\s[?!:;]/gu] : []),
  ];
  const bad: string[] = [];
  const r = document.createRange();
  const lines = (n: Text, a: number, b: number) => {
    r.setStart(n, a); r.setEnd(n, b);
    return new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top + x.height / 2)));
  };
  const check = (n: Text, re: RegExp) => {
    for (const mt of n.data.matchAll(re)) {
      if (lines(n, mt.index!, mt.index! + mt[0].length).size <= 1) continue;
      // A single word wider than its line may wrap; that is the only allowed break inside a word.
      r.setStart(n, mt.index!); r.setEnd(n, mt.index! + mt[0].length);
      const box = n.parentElement!.closest('p, li, h1, h2, h3, dd, dt, div, q, label')!.getBoundingClientRect();
      if (!/\s/.test(mt[0]) && r.getBoundingClientRect().width > box.width) continue;
      bad.push(`split "${mt[0]}"`);
    }
  };
  // Headings plus every short label: group labels, card titles, badges, legend sentence and items, tabs, verdicts, row names,
  // form labels, buttons and the short meta lines under each source and verdict.
  const heads = [...document.querySelectorAll('main h1, main h2, main h3, main .rowlist .name, main .pcard .grp, main .pcard b, main .flag, main .legend > b, main .legend > span, main .tabs a, main .verdict .short, main .vlist b, main label, main .cta, main button, main .eyebrow, main .srclist .m, main .evs, main .verdict .long, main .verdict .ev, main .vmeta > span, main .counts > span, main .date, main summary, main .rowreport, main .tag-inf, main .near-note, main .why, main .stats span, main .crumb, main .quick a, main .vlink a, main .jump, main .facts dt, footer h2, footer a')];
  for (const h of heads) {
    if (!(h as HTMLElement).offsetParent || h.closest('.visually-hidden, [hidden]')) continue;
    const chars: { c: string; top: number | null }[] = [];
    const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const n = tw.currentNode as Text;
      if (n.parentElement?.closest('.ic, select, option, textarea')) continue;
      // A Chinese heading breaks only between words: no break inside a run with no zero-width space.
      if (lang === 'zh') for (const mt of n.data.matchAll(/[一-鿿]{2,}/g)) if (lines(n, mt.index!, mt.index! + mt[0].length).size > 1) bad.push(`zh word split "${mt[0]}" in: ${h.textContent}`);
      for (let i = 0; i < n.data.length; i++) {
        if (n.data[i] === '\u2060' || n.data[i] === '\u200b') continue;
        r.setStart(n, i); r.setEnd(n, i + 1);
        const box = [...r.getClientRects()].find((x) => x.width > 0);
        chars.push({ c: n.data[i], top: box && n.data[i].trim() ? Math.round(box.top + box.height / 2) : null });
      }
    }
    // A space belongs to the line of the next letter.
    for (let i = chars.length - 2; i >= 0; i--) if (chars[i].top === null) chars[i].top = chars[i + 1].top;
    const tops = [...new Set(chars.map((x) => x.top).filter((t) => t !== null))].sort((a, b) => a! - b!);
    if (tops.length < 2) continue;
    const lineText = (t: number) => chars.filter((x) => x.top !== null && Math.abs(x.top - t) <= 4).map((x) => x.c).join('').trim();
    const last = lineText(tops.at(-1)!), prev = lineText(tops.at(-2)!);
    // A heading, label, badge, button or legend line never ends on one word alone, whatever its length,
    // nor on a lone Chinese word of one or two characters such as 查看, nor on a punctuation mark.
    const han = last.replace(/[^一-鿿]/g, '');
    const orphan = han ? han.length <= 2 && !/[A-Za-z0-9]/.test(last)
      // A source meta line may end on its date alone; it only gets the Chinese check.
      : !h.matches('.srclist .m') && !/[\s\u00a0\u202f]/.test(last) && prev.length > 0;
    if (orphan || /^[，。？！、；：）]/.test(last)) bad.push(`orphan "${last}" in: ${h.textContent}`);
  }
  // Running text: a paragraph, a list item, a step, a quote, a source title or a fact never ends on one word alone, nor on
  // one or two Chinese characters, and no line in any block starts with "/", "·" or closing punctuation.
  // A single token longer than 30 characters, such as a firmware file name, may wrap at its own hyphens.
  const lineStarts = /^[/·,.;:!?)»」）。，、！？：；]/;
  const blocks = [...document.querySelectorAll('main p, main li, main q, main .steps, main .sub, main .srclist a, main .srclist .m, main dd, main .changes li, main .vlink a, main .rowreport, main summary, main label, main .verdict .ev, main .verdict .long, main .evs, main .crumb, footer a, footer p')];
  // The box that lays out a text node: its nearest ancestor that is not inline. A nested block, inline-block or flex item
  // has its own lines, so each box is checked on its own text only.
  const formatting = (e: Element | null) => { while (e && /^(inline|contents)$/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
  for (const h of [...heads, ...blocks]) {
    if (!(h as HTMLElement).offsetParent || h.closest('.visually-hidden, [hidden], select')) continue;
    // Grid and flex boxes lay their children side by side, so their text has no single line order.
    if (/^(grid|flex)$/.test(getComputedStyle(h).display)) continue;
    const chars: { c: string; top: number | null; l?: number; r?: number }[] = [];
    const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const n = tw.currentNode as Text;
      if (n.parentElement?.closest('.ic, select, option, textarea')) continue;
      if (formatting(n.parentElement) !== h && !/^(inline-flex|inline-grid)$/.test(getComputedStyle(formatting(n.parentElement)!).display)) continue;
      for (let i = 0; i < n.data.length; i++) {
        if (n.data[i] === '\u2060' || n.data[i] === '\u200b') continue;
        r.setStart(n, i); r.setEnd(n, i + 1);
        const box = [...r.getClientRects()].find((x) => x.width > 0);
        chars.push({ c: n.data[i], top: box && n.data[i].trim() ? Math.round(box.top + box.height / 2) : null, l: box?.left, r: box?.right });
      }
    }
    for (let i = chars.length - 2; i >= 0; i--) if (chars[i].top === null) chars[i].top = chars[i + 1].top;
    const tops = [...new Set(chars.map((x) => x.top).filter((t) => t !== null))].sort((a, b) => a! - b!);
    if (tops.length < 2) continue;
    const onLine = (t: number) => chars.filter((x) => x.top !== null && Math.abs(x.top - t) <= 4);
    const lineText = (t: number) => onLine(t).map((x) => x.c).join('').trim();
    const lineWidth = (t: number) => { const xs = onLine(t).filter((x) => x.c.trim() && x.r !== undefined); return xs.length ? Math.max(...xs.map((x) => x.r!)) - Math.min(...xs.map((x) => x.l!)) : 0; };
    const texts = tops.map((t) => lineText(t!));
    const widths = tops.map((t) => lineWidth(t!));
    for (const t of texts.slice(1)) if (lineStarts.test(t)) bad.push(`line starts with "${t[0]}": "${t.slice(0, 30)}" in: ${h.textContent!.slice(0, 60)}`);
    // Every line, not only the last: a line before the last never holds one short word when a line next to it is
    // twice as wide, nor one or two Chinese characters alone. A value such as a version or a date may stand alone.
    const left = h.getBoundingClientRect().left + parseFloat(getComputedStyle(h).paddingLeft);
    for (let i = 0; i < texts.length - 1; i++) {
      const t = texts[i], hanT = t.replace(/[^一-鿿]/g, '');
      // A line that starts after a link or badge on the same visual line is not alone.
      const startsAfter = (onLine(tops[i]!).find((x) => x.c.trim())?.l ?? left) > left + 24;
      const nbr = Math.max(widths[i - 1] ?? 0, widths[i + 1]);
      const word = !/[\s\u00a0\u202f]/.test(t) && /\p{L}\p{L}/u.test(t) && !VALUE.test(t) && t.length <= 14;
      if (!startsAfter && ((hanT && hanT.length <= 2 && !/[A-Za-z0-9]/.test(t) && texts.join('').length >= 6) || (!hanT && word && widths[i] < nbr * 0.5))) bad.push(`lone word on line ${i + 1} "${t}" in ${h.tagName.toLowerCase()}.${(h as HTMLElement).className}: ${h.textContent!.slice(0, 60)}`);
    }
    if (heads.includes(h) || h.matches('.srclist .m, .verdict .long, .verdict .ev, .evs, .crumb')) continue;
    const last = texts.at(-1)!, prev = texts.at(-2)!;
    const han = last.replace(/[^一-鿿]/g, '');
    // A space before a line belongs to that line, so a last line that does not start with one continues a word.
    const rawLast = chars.filter((x) => x.top !== null && Math.abs(x.top - tops.at(-1)!) <= 4).map((x) => x.c).join('');
    const longToken = !/^[\s\u00a0]/.test(rawLast) && (prev.split(/[\s\u00a0]/).at(-1)! + last).length > 30 && !/[\s\u00a0]/.test(last);
    const lone = han ? han.length <= 2 && !/[A-Za-z0-9]/.test(last) : !/[\s\u00a0\u202f]/.test(last) && /[\p{L}\p{N}]/u.test(last) && !VALUE.test(last) && !longToken;
    if (lone) bad.push(`lone last word "${last}" in ${h.tagName.toLowerCase()}.${(h as HTMLElement).className}: ${h.textContent!.slice(0, 60)}`);
  }
  // A row name that wraps never leaves a short first line over a long second one, such as "Wh limits / and number allowed".
  for (const h of document.querySelectorAll('main :is(.rowcard h3 .lbl, .rowlist .name)')) {
    if (!(h as HTMLElement).offsetParent) continue;
    r.selectNodeContents(h);
    const lines: { top: number; l: number; r: number }[] = [];
    for (const x of r.getClientRects()) {
      if (x.width <= 0) continue;
      const mid = x.top + x.height / 2, line = lines.find((y) => Math.abs(y.top - mid) <= 4);
      if (line) { line.l = Math.min(line.l, x.left); line.r = Math.max(line.r, x.right); } else lines.push({ top: mid, l: x.left, r: x.right });
    }
    lines.sort((a, b) => a.top - b.top);
    if (lines.length >= 2 && lines[0].r - lines[0].l < 0.5 * (lines[1].r - lines[1].l)) bad.push(`weak break in row name: ${h.textContent}`);
  }
  // No text runs past its own box, such as a long heading past the card edge.
  // The category tabs wrap: the row is never wider than its box and no tab is cut off at either edge.
  for (const t of document.querySelectorAll<HTMLElement>('main .tabs')) {
    if (t.scrollWidth > t.clientWidth + 1) bad.push(`tabs row ${t.scrollWidth}px in a ${t.clientWidth}px box`);
    const tb = t.getBoundingClientRect();
    for (const a of t.querySelectorAll('a')) { const ab = a.getBoundingClientRect(); if (ab.right > tb.right + 1 || ab.left < tb.left - 1) bad.push(`tab cut off: ${a.textContent}`); }
  }
  for (const el of document.querySelectorAll('main :is(h1, h2, h3, p, li, dd, dt, q, b, .name, .v, .evs, label, summary, .tabs a, .grp, .legend > span)')) {
    const e = el as HTMLElement;
    if (!e.offsetParent || e.closest('.visually-hidden')) continue;
    const cs = getComputedStyle(e);
    if (cs.display.startsWith('inline') && !cs.display.includes('block') && !cs.display.includes('flex')) continue;
    const box = e.getBoundingClientRect();
    const right = box.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
    const left = box.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    r.selectNodeContents(e);
    for (const x of r.getClientRects()) if (x.width > 0 && (x.right > right + 1.5 || x.left < left - 1.5)) { bad.push(`overflow ${Math.round(x.right - right)}px in ${e.tagName.toLowerCase()}: ${e.textContent!.trim().slice(0, 40)}`); break; }
  }
  const walk = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    if (!n.parentElement?.offsetParent || n.parentElement.closest('.visually-hidden')) continue;
    for (const re of pats) check(n, re);
    // Chinese words in the lead card rows never break in the middle, such as 手机号 or 其他来源.
    // Short Chinese UI text set to keep-all, such as the legend, evidence lines, card labels and tabs, never breaks inside a word.
    // zhWords puts a zero-width space between words, so each run of Han characters without one is a word.
    if (lang === 'zh' && n.parentElement?.closest('.rowlist, .legend, .evs, .verdict, .vmeta, .grp, .pcard b, .counts, .tabs, .quick, .stats, .facts, .crumb, .srclist .m')) check(n, /[一-鿿]+/g);
  }
  return [...new Set(bad)];
}
