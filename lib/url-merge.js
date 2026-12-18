import * as cheerio from 'cheerio';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { CRITICAL_CASCADE_LAYER } from './css-optimizer.js';

// Merges the critical CSS of several pages that share one template (e.g. a
// recipe with and without a gallery) into a single block that serves all of
// them.
//
// A plain union is not enough. The block lives in `@layer critical`, so a
// layered declaration stays in effect after the full CSS loads for every
// property the page's own (unlayered) CSS never sets on that element. Pages
// of one template can load slightly different stylesheets (Drupal attaches
// libraries per component), so a rule taken from page B may hit an element
// of page A that A's own CSS leaves alone: that changes A's final layout, not
// just its first paint. For each such rule the merge looks for a class that
// tells the pages apart near the matched element and scopes the selector with
// `:where(:has(.x))` / `:where(:not(:has(.x)))` (zero specificity, forgiving
// in browsers without :has). A selector that can't be scoped is dropped from
// the block and reported.

const MAX_MARKER_DEPTH = 6;
const MAX_MARKER_TRIES = 8;
const SAFE_CLASS = /^-?[_a-zA-Z][\w-]*$/;

// Pseudo-classes css-select (cheerio) understands. Anything else (pseudo
// elements, :hover, vendor pseudos) is dropped before matching, which only
// widens the match: a rule is never wrongly considered harmless.
const DOM_PSEUDOS = new Set([
  ':not', ':is', ':where', ':has', ':root', ':empty', ':checked', ':disabled', ':enabled',
  ':first-child', ':last-child', ':only-child', ':first-of-type', ':last-of-type', ':only-of-type',
  ':nth-child', ':nth-last-child', ':nth-of-type', ':nth-last-of-type',
]);

// Longhands of a shorthand compare as one family: cssnano turns
// margin-left + margin-right into `margin`, the page's CSS may keep them apart.
const PROP_FAMILIES = [
  'margin', 'padding', 'border-radius', 'border', 'inset', 'flex', 'grid', 'font', 'background',
  'overflow', 'gap', 'text-decoration', 'list-style', 'outline', 'transition', 'animation',
  'columns', 'place', 'mask', 'scroll-margin', 'scroll-padding', 'transform',
];
const INSET_PROPS = new Set(['top', 'right', 'bottom', 'left']);

function propFamily(prop) {
  const p = prop.toLowerCase().replace(/^-(webkit|moz|ms|o)-/, '');
  if (INSET_PROPS.has(p)) return 'inset';
  if (p === 'row-gap' || p === 'column-gap') return 'gap';
  return PROP_FAMILIES.find((f) => p === f || p.startsWith(`${f}-`)) || p;
}

export function normalizeMedia(params) {
  return params
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\((min|max)-(width|height):([^)]+)\)/g, (_, m, dim, v) => `(${dim}${m === 'min' ? '>=' : '<='}${v})`);
}

// Close to what cssnano's selector minification produces, so a selector of
// the critical output can be looked up in the page's raw CSS.
export function normalizeSelector(selector) {
  return selector
    .replace(/\s+/g, ' ')
    .replace(/\s*([>+~,])\s*/g, '$1')
    .replace(/::(before|after|first-line|first-letter)\b/gi, ':$1')
    .replace(/\[\s*([^\]~|^$*=\s]+)\s*([~|^$*]?=)\s*(["'])([^"']*)\3\s*(i|s)?\s*\]/g, (m, attr, op, q, value, flag) => {
      const v = /^-?[_a-zA-Z][\w-]*$/.test(value) ? value : `"${value}"`;
      return `[${attr}${op}${v}${flag ? ` ${flag}` : ''}]`;
    })
    .trim();
}

function contextOf(node) {
  const chain = [];
  for (let p = node.parent; p && p.type !== 'root'; p = p.parent) {
    if (p.type === 'atrule') chain.unshift(`@${p.name.toLowerCase()} ${p.name === 'media' ? normalizeMedia(p.params) : p.params.replace(/\s+/g, ' ').trim()}`);
  }
  return chain;
}

// The block as generated: `@layer critical{…}` around the rules.
function unwrapLayer(css) {
  const root = postcss.parse(css || '');
  const only = root.nodes.filter((n) => n.type !== 'comment');
  if (only.length === 1 && only[0].type === 'atrule' && only[0].name === 'layer' && only[0].params.trim() === CRITICAL_CASCADE_LAYER) {
    return postcss.root({ nodes: only[0].nodes.map((n) => n.clone()) });
  }
  return root;
}

// Flat, ordered list of the leaf nodes (rules and childless at-rules) with
// the at-rules around them.
function flatten(root) {
  const items = [];
  const visit = (container) => {
    container.each((node) => {
      if (node.type === 'rule') {
        items.push({ node, context: contextOf(node) });
      } else if (node.type === 'atrule') {
        const hasRules = node.nodes?.some((n) => n.type === 'rule' || n.type === 'atrule');
        if (hasRules && !/keyframes$/i.test(node.name)) visit(node);
        else items.push({ node, context: contextOf(node) });
      }
    });
  };
  visit(root);
  return items.map((item) => ({
    ...item,
    key: `${item.context.join('|')}||${item.node.toString().replace(/\s+/g, '')}`,
  }));
}

// For each (context, selector): which property families the page's own CSS
// sets. A layered declaration loses to those, so it can't leak there.
function indexPageCss(css) {
  const index = new Map();
  let root;
  try {
    root = postcss.parse(css || '');
  } catch {
    return index;
  }
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
    const ctx = contextOf(rule).join('|');
    const families = new Set();
    rule.each((d) => {
      if (d.type === 'decl') families.add(propFamily(d.prop));
    });
    if (families.size === 0) return;
    for (const sel of rule.selectors || []) {
      const key = `${ctx}||${normalizeSelector(sel)}`;
      const set = index.get(key) || new Set();
      families.forEach((f) => set.add(f));
      index.set(key, set);
    }
  });
  return index;
}

function familiesSetBy(index, context, selector) {
  const sel = normalizeSelector(selector);
  const set = new Set();
  // A rule of the page applies in the same context or with no context at all.
  for (const ctx of [context.join('|'), '']) {
    index.get(`${ctx}||${sel}`)?.forEach((f) => set.add(f));
  }
  return set;
}

function loadDom(html) {
  const $ = cheerio.load(html || '', { decodeEntities: false });
  // <template> contents are never rendered; style/script only weigh.
  $('template, script, style, noscript, link').remove();
  return $;
}

function hasUnsupportedPseudo(node) {
  let bad = false;
  node.walkPseudos((p) => {
    if (!DOM_PSEUDOS.has(p.value.toLowerCase())) bad = true;
  });
  return bad;
}

// Turns a CSS selector into one css-select can run, widening it when needed.
function domSelector(selector) {
  return selectorParser((root) => {
    root.each((sel) => {
      // Top-level pseudos only: a supported functional pseudo (:not, :has…)
      // with an unsupported one inside goes as a whole.
      for (const node of [...sel.nodes]) {
        if (node.type !== 'pseudo') continue;
        const name = node.value.toLowerCase();
        if (!DOM_PSEUDOS.has(name) || hasUnsupportedPseudo(node)) node.remove();
      }
      // A compound left empty (`a > ::before`) matches anything.
      const { compounds, combinators } = compoundsOf(sel);
      compounds.forEach((compound, i) => {
        if (compound.length > 0) return;
        if (i < combinators.length) sel.insertBefore(combinators[i], selectorParser.universal());
        else sel.append(selectorParser.universal());
      });
    });
  }).processSync(selector, { lossless: false });
}

function countMatches(page, selector) {
  const cache = page.matchCache;
  if (cache.has(selector)) return cache.get(selector);
  let count;
  try {
    count = page.$(domSelector(selector)).length;
  } catch {
    count = Infinity; // unparsable: assume it matches (conservative)
  }
  cache.set(selector, count);
  return count;
}

// Splits a parsed selector into compounds; combinators between them.
function compoundsOf(sel) {
  const compounds = [[]];
  const combinators = [];
  for (const node of sel.nodes) {
    if (node.type === 'combinator') {
      combinators.push(node);
      compounds.push([]);
    } else {
      compounds[compounds.length - 1].push(node);
    }
  }
  return { compounds, combinators };
}

// Class -> shallowest depth at which it shows up under the anchors.
function descendantClasses(page, anchorSelector) {
  const result = new Map();
  let anchors;
  try {
    anchors = page.$(domSelector(anchorSelector));
  } catch {
    return null;
  }
  if (anchors.length === 0) return null;
  const visit = (el, depth) => {
    if (depth > MAX_MARKER_DEPTH) return;
    for (const child of el.children || []) {
      if (child.type !== 'tag') continue;
      for (const cls of (child.attribs?.class || '').split(/\s+/)) {
        if (!cls || !SAFE_CLASS.test(cls)) continue;
        if (!result.has(cls) || result.get(cls) > depth) result.set(cls, depth);
      }
      visit(child, depth + 1);
    }
  };
  anchors.each((_, el) => visit(el, 1));
  return result;
}

// `selector` with `extra` (a pseudo-class) added to its k-th compound,
// before any pseudo-element of that compound.
function withPseudoAt(selector, k, extra) {
  return selectorParser((root) => {
    const sel = root.first;
    const { compounds } = compoundsOf(sel);
    const compound = compounds[k];
    const pseudoElement = compound.find((n) => n.type === 'pseudo' && selectorParser.isPseudoElement(n));
    const node = selectorParser.pseudo({ value: extra });
    if (pseudoElement) sel.insertBefore(pseudoElement, node);
    else sel.insertAfter(compound[compound.length - 1], node);
  }).processSync(selector, { lossless: false });
}

function prefixUpTo(selector, k) {
  return selectorParser((root) => {
    const sel = root.first;
    let compound = 0;
    for (const node of [...sel.nodes]) {
      if (node.type === 'combinator') compound++;
      if (compound > k) node.remove();
    }
  }).processSync(selector, { lossless: false });
}

/**
 * Finds a scoped form of `selector` that matches nothing in the `leaks` pages
 * and the same elements as before in the `owners` pages.
 */
function scopeSelector(selector, owners, leaks) {
  let parsed;
  try {
    parsed = selectorParser().astSync(selector).first;
  } catch {
    return null;
  }
  const { compounds } = compoundsOf(parsed);
  const ownerCounts = owners.map((p) => countMatches(p, selector));

  for (let k = 0; k < compounds.length; k++) {
    const prefix = prefixUpTo(selector, k);
    const leakClasses = leaks.map((p) => descendantClasses(p, prefix));
    const ownerClasses = owners.map((p) => descendantClasses(p, prefix));
    if (leakClasses.includes(null) || ownerClasses.includes(null)) continue;

    const candidates = [];
    const consider = (shared, excluded, form) => {
      for (const [cls, depth] of shared[0]) {
        if (!shared.every((m) => m.has(cls)) || excluded.some((m) => m.has(cls))) continue;
        candidates.push({ cls, depth: Math.max(...shared.map((m) => m.get(cls))), form });
      }
    };
    // Present around the leaking element only, or around the owner's only.
    consider(leakClasses, ownerClasses, 'not');
    consider(ownerClasses, leakClasses, 'has');
    // Closest to the anchor first: a class far down the tree is more likely
    // an accident of these particular pages than the structural difference.
    candidates.sort(
      (a, b) =>
        a.depth - b.depth ||
        (a.form === b.form ? 0 : a.form === 'not' ? -1 : 1) ||
        a.cls.localeCompare(b.cls),
    );

    for (const { cls, form } of candidates.slice(0, MAX_MARKER_TRIES)) {
      const extra = form === 'not' ? `:where(:not(:has(.${cls})))` : `:where(:has(.${cls}))`;
      const scoped = withPseudoAt(selector, k, extra);
      const clean = leaks.every((p) => countMatches(p, scoped) === 0);
      const kept = owners.every((p, i) => countMatches(p, scoped) === ownerCounts[i]);
      if (clean && kept) return { selector: scoped, marker: `.${cls}`, form };
    }
  }
  return null;
}

/**
 * Merges the critical CSS of several pages (one viewport) into one sheet.
 *
 * @param {Array<{url: string, css: string, html: string, fullCss: string}>} pages
 *   css: the page's generated block; html: its snapshot (after the carousel
 *   reset and the excluded selectors); fullCss: all the CSS the page loads
 * @returns {{ css: string, rules: number, perPage: Array<{url: string, rules: number, added: number}>,
 *   scoped: Array<{selector: string, scoped: string, marker: string, pages: string[]}>,
 *   dropped: Array<{selector: string, pages: string[]}> }}
 */
export function mergeCriticalCss(pages) {
  const prepared = pages.map((page) => ({
    url: page.url,
    items: flatten(unwrapLayer(page.css)),
    get $() {
      if (!this._dom) this._dom = loadDom(page.html);
      return this._dom;
    },
    get index() {
      if (!this._index) this._index = indexPageCss(page.fullCss);
      return this._index;
    },
    matchCache: new Map(),
  }));

  // Ordered union: an item missing from what's merged so far goes right
  // after the last item it follows in its own page, so it keeps its place
  // in the cascade.
  const merged = [];
  const byKey = new Map();
  const perPage = prepared.map((page, pageIndex) => {
    let cursor = -1;
    let added = 0;
    for (const item of page.items) {
      const existing = byKey.get(item.key);
      if (existing) {
        existing.owners.add(pageIndex);
        cursor = merged.indexOf(existing);
        continue;
      }
      const entry = { ...item, owners: new Set([pageIndex]) };
      merged.splice(cursor + 1, 0, entry);
      byKey.set(item.key, entry);
      cursor++;
      added++;
    }
    return { url: page.url, rules: page.items.length, added: pageIndex === 0 ? 0 : added };
  });

  const scoped = [];
  const dropped = [];
  for (const entry of merged) {
    if (entry.owners.size === prepared.length || entry.node.type !== 'rule') continue;
    const owners = [...entry.owners].map((i) => prepared[i]);
    const others = prepared.filter((_, i) => !entry.owners.has(i));
    const families = new Set();
    entry.node.each((d) => {
      if (d.type === 'decl' && !d.prop.startsWith('--')) families.add(propFamily(d.prop));
    });
    if (families.size === 0) continue; // custom properties only: inert unless referenced

    const nextSelectors = [];
    for (const selector of entry.node.selectors) {
      const leaks = others.filter((page) => {
        const setByPage = familiesSetBy(page.index, entry.context, selector);
        if ([...families].every((f) => setByPage.has(f))) return false;
        return countMatches(page, selector) > 0;
      });
      if (leaks.length === 0) {
        nextSelectors.push(selector);
        continue;
      }
      const fix = scopeSelector(selector, owners, leaks);
      if (fix) {
        nextSelectors.push(fix.selector);
        scoped.push({ selector, scoped: fix.selector, marker: fix.marker, pages: leaks.map((p) => p.url) });
      } else {
        dropped.push({ selector, pages: leaks.map((p) => p.url) });
      }
    }
    if (nextSelectors.length === 0) entry.removed = true;
    else entry.node.selectors = nextSelectors;
  }

  // Back to a sheet, consecutive items of the same context in one at-rule.
  let css = '';
  let open = [];
  for (const entry of merged) {
    if (entry.removed) continue;
    const ctx = entry.context;
    const nodeContext = [];
    for (let p = entry.node.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule') nodeContext.unshift(`@${p.name} ${p.params}`);
    }
    let same = 0;
    while (same < open.length && same < ctx.length && open[same].key === ctx[same]) same++;
    css += '}'.repeat(open.length - same);
    open = open.slice(0, same);
    for (let i = same; i < ctx.length; i++) {
      css += `${nodeContext[i]}{`;
      open.push({ key: ctx[i] });
    }
    css += entry.node.toString();
  }
  css += '}'.repeat(open.length);

  return {
    css,
    rules: merged.filter((e) => !e.removed).length,
    perPage,
    scoped,
    dropped,
  };
}
