// One definition of what counts as a cited source, shared by the data build, the pages, the OG cards and the docs.
// Plain JavaScript with JSDoc types, so Node scripts and the TypeScript core import the same file.

/**
 * @typedef {{ url: string, date?: string | null, accessed?: string | null, context?: boolean }} CountSource
 * @typedef {{ status: string, last_date?: string | null, checked?: string | null, inferred?: boolean, inferred_basis?: string | null, sources: CountSource[] }} CountRow
 */

/**
 * The sources that back a row. A source the page labels as background, such as the FCC Covered List on a row
 * about a device that is not on it, is shown but never counted, so it adds nothing to any count or date.
 * @template {CountSource} S
 * @param {{ sources: S[] }} row
 * @returns {S[]}
 */
export const counted = (row) => row.sources.filter((s) => !s.context);

/**
 * Every count the site prints, from the rows of all products.
 * dated: rows with at least one dated counted source. undated: rows whose counted sources are all undated pages.
 * none: rows with no counted source. sources: distinct URLs among counted sources.
 * @param {{ rows: CountRow[] }[]} products
 */
export function siteCounts(products) {
  const rows = products.flatMap((p) => p.rows);
  const dated = rows.filter((r) => counted(r).some((s) => s.date)).length;
  const undated = rows.filter((r) => counted(r).length > 0 && !counted(r).some((s) => s.date)).length;
  const inferred = rows.filter((r) => r.inferred);
  const basis = (b) => inferred.filter((r) => r.inferred_basis === b).length;
  return {
    products: products.length,
    rows: rows.length,
    sources: new Set(rows.flatMap((r) => counted(r).map((s) => s.url))).size,
    sourced: dated + undated,
    dated,
    undated,
    none: rows.length - dated - undated,
    unknown: rows.filter((r) => r.status === 'unknown').length,
    inferred: inferred.length,
    spec: basis('spec'),
    global: basis('global_unit'),
    media: basis('media'),
  };
}
