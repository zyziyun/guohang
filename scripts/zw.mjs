// Core text marks break rules with zero-width characters: U+200B where a keep-all line may break, U+2060 where it
// must not. Left in the page, they travel into copied text, WeChat posts and exact-match searches. After the build,
// every page swaps them for markup that lays out the same: <wbr> for a break point and a no-wrap span for joined
// characters. Attributes, titles and JSON-LD only lose the characters, and other scripts and styles are left alone.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const ZW = /[\u200b\u2060\u200c\u200d\ufeff]/g;
/** Elements whose text is not markup. Titles and JSON-LD only lose the characters; scripts, styles and fields stay as they are. */
const RAW = /^<(script|style|textarea|title)\b/i;

/** Characters joined by U+2060, one code point each side, never whitespace. */
const JOINED = /[^\s\u200b\u2060](?:\u2060[^\s\u200b\u2060])+/gu;

function text(t) {
  return t
    .replace(JOINED, (run) => `<span class="nw">${run.replace(/\u2060/g, '')}</span>`)
    .replace(/\u200b/g, '<wbr>')
    .replace(ZW, '');
}

/** The page with no zero-width characters left, laid out the same. */
export function cleanZeroWidth(html) {
  const parts = html.split(/(<[^>]*>)/);
  // Inside a raw element: its closing tag name, and whether its text is only stripped.
  let raw = null, strip = false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (i % 2 === 1) {
      if (raw) { if (p.toLowerCase().startsWith(`</${raw}`)) raw = null; continue; }
      parts[i] = p.replace(ZW, '');
      const m = p.match(RAW);
      if (m) { raw = m[1].toLowerCase(); strip = raw === 'title' || /application\/ld\+json/.test(p); }
      continue;
    }
    parts[i] = raw ? (strip ? p.replace(ZW, '') : p) : text(p);
  }
  return parts.join('');
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.html')) out.push(p);
  }
  return out;
}

/** Astro integration: clean every built page. */
export default function zeroWidth() {
  return {
    name: 'zero-width',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const root = dir instanceof URL ? dir.pathname : String(dir);
        let n = 0;
        for (const f of walk(root)) {
          const s = readFileSync(f, 'utf8');
          const c = cleanZeroWidth(s);
          if (c !== s) { writeFileSync(f, c); n++; }
        }
        console.log(`zero-width: cleaned ${n} pages`);
      },
    },
  };
}
