// Keeps every line of running text and every label holding more than one word, at the width the reader has.
// The build ties only short endings, because a long tied ending that does not fit after the word before it
// leaves that word alone one line up, and text-wrap: pretty leaves a long last word alone. So this measures
// the real lines: a line holding one word joins that word to the word before it with a no-break space,
// and the change is kept only when it leaves fewer lone lines and nothing runs past the box.
// Chinese text breaks between characters and is handled at build time, so blocks with Han characters are skipped.

const SEL = 'main p, main li, main q, main div, main span, main a, main b, main dd, main dt, main h1, main h2, main h3, main summary, main label, main button, footer p, footer a, footer h2';
const HAN = /[一-鿿]/;
/** A word has letters. A value such as a version, a date or a model code (v01.01.32.02, 2023-12-14, P1P,P1S) may sit alone. */
const WORD = /\p{L}\p{L}/u;
const VALUE = /^(?:[vV]?[\d.,:/\u2011-]+|(?=.*\d)[A-Z0-9][A-Z0-9,\u2011-]*)[.,;:]?$/;
const NBSP = '\u00a0';

type Ch = { n: Text; i: number };
const original = new Map<Text, string>();

const formatting = (el: Element) => {
  let e: Element | null = el;
  while (e && /^(inline|contents)$/.test(getComputedStyle(e).display)) e = e.parentElement;
  return e;
};

/** The characters of el that it lays out itself, not those of a nested block or inline-block. */
function chars(el: Element): Ch[] {
  const out: Ch[] = [];
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) {
    const n = tw.currentNode as Text;
    if (!n.parentElement || formatting(n.parentElement) !== el) continue;
    for (let i = 0; i < n.data.length; i++) out.push({ n, i });
  }
  return out;
}

const range = document.createRange();
function rect(c: Ch) {
  range.setStart(c.n, c.i); range.setEnd(c.n, c.i + 1);
  const rs = range.getClientRects();
  return rs.length ? rs[rs.length - 1] : null;
}

type Tok = { start: number; end: number; top: number; endTop: number; right: number; left: number; text: string };
/** Words split at ordinary spaces, each with the line its first and last letters sit on. */
function tokens(cs: Ch[]): Tok[] {
  const toks: Tok[] = [];
  let s = -1;
  const flush = (e: number) => {
    if (s < 0) return;
    const a = rect(cs[s]), b = rect(cs[e - 1]);
    if (a && b) toks.push({ start: s, end: e, top: a.top + a.height / 2, endTop: b.top + b.height / 2, left: a.left, right: b.right, text: cs.slice(s, e).map((c) => c.n.data[c.i]).join('') });
    s = -1;
  };
  cs.forEach((c, k) => { const ch = c.n.data[c.i]; if (ch === ' ' || ch === '\n' || ch === '\t') flush(k); else if (s < 0) s = k; });
  flush(cs.length);
  return toks;
}

/** Lone lines: a line that holds one word only, in a block of three or more words. A long word that fills its line is fine. */
function lone(el: Element, toks: Tok[]): number[] {
  if (toks.length < 3) return [];
  const box = el.getBoundingClientRect();
  const st = getComputedStyle(el);
  const width = box.width - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
  const lines: Tok[][] = [];
  for (const t of toks) {
    const l = lines.at(-1);
    if (l && Math.abs(l.at(-1)!.endTop - t.top) < 4) l.push(t); else lines.push([t]);
  }
  if (lines.length < 2) return [];
  const bad: number[] = [];
  lines.forEach((l, k) => {
    if (l.length !== 1) return;
    const t = l[0];
    if (!WORD.test(t.text) || VALUE.test(t.text) || /[\u00a0\u202f]/.test(t.text) || Math.abs(t.top - t.endTop) > 4) return;
    const last = k === lines.length - 1;
    // An interior line is lone when its one word is short next to the box; the last line always is.
    if (!last && t.right - t.left > width * 0.5) return;
    bad.push(toks.indexOf(t));
  });
  return bad;
}

/** The widths of a box and the boxes around it up to main. A flex or grid item grows with its text instead of wrapping it. */
const chain = (el: Element) => { const out: number[] = []; for (let e: Element | null = el; e && e.tagName !== 'BODY'; e = e.parentElement) { out.push(e.getBoundingClientRect().width); if (e.tagName === 'MAIN') break; } return out; };
/** True when the text runs past its own box, or the tie made a box around it wider than it was. */
const overflows = (el: Element, before: number[]) => {
  const b = el.getBoundingClientRect(), st = getComputedStyle(el);
  const right = b.right - parseFloat(st.paddingRight) - parseFloat(st.borderRightWidth) + 1;
  range.selectNodeContents(el);
  if ([...range.getClientRects()].some((r) => r.width > 0 && r.right > right)) return true;
  return chain(el).some((w, i) => w > before[i] + 0.5) || document.documentElement.scrollWidth > document.documentElement.clientWidth;
};

function setChar(c: Ch, v: string) {
  if (!original.has(c.n)) original.set(c.n, c.n.data);
  c.n.data = c.n.data.slice(0, c.i) + v + c.n.data.slice(c.i + 1);
}

function fix(el: Element) {
  if (HAN.test(el.textContent || '') || !(el as HTMLElement).offsetParent) return;
  const cs = chars(el);
  if (cs.length < 8) return;
  let toks = tokens(cs);
  let bad = lone(el, toks);
  if (!bad.length) return;
  const widths = chain(el);
  const tried = new Set<number>();
  for (let round = 0; bad.length && round < 8; round++) {
    const k = bad.find((x) => !tried.has(x));
    if (k === undefined) break;
    tried.add(k);
    // Join the lone word to the word before it. If that leaves the word before alone one line up, also join that word
    // to the one before it, or join three words. A lone first word joins the word after it.
    const sp = (j: number) => (j > 0 && toks[j] ? toks[j].start - 1 : -1);
    const tries = k > 0 ? [[sp(k)], [sp(k), sp(k - 2)], [sp(k), sp(k - 2), sp(k - 4)], [sp(k), sp(k - 1)]] : [[toks[0].end]];
    for (const at of tries) {
      if (at.some((x) => x < 0 || !cs[x])) continue;
      at.forEach((x) => setChar(cs[x], NBSP));
      const nt = tokens(cs), nb = lone(el, nt);
      // Keep the change only when it leaves fewer lone lines, splits no word that was whole and runs past no edge.
      const split = nt.some((t) => Math.abs(t.top - t.endTop) >= 4 && !toks.some((o) => o.start <= t.start && o.end >= t.end && Math.abs(o.top - o.endTop) >= 4));
      if (nb.length < bad.length && !split && !overflows(el, widths)) { toks = nt; bad = nb; tried.clear(); break; }
      at.forEach((x) => setChar(cs[x], ' '));
    }
  }
}

function run() {
  for (const el of document.querySelectorAll(SEL)) fix(el);
  // Tests wait for this before they measure a new width.
  document.documentElement.dataset.tails = String(window.innerWidth);
}

let w = window.innerWidth;
export function initTails() {
  run();
  document.fonts?.ready.then(() => { restore(); run(); });
  // Opening a list of sources lays out new text, so it is checked when it first shows.
  document.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => { if (d.open) for (const el of d.querySelectorAll(SEL)) fix(el); }));
  let t = 0;
  window.addEventListener('resize', () => {
    if (window.innerWidth === w) return;
    w = window.innerWidth;
    clearTimeout(t);
    t = window.setTimeout(() => { restore(); run(); }, 120);
  });
}

function restore() {
  for (const [n, d] of original) n.data = d;
  original.clear();
}
