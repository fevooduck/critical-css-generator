import { test } from 'node:test';
import assert from 'node:assert/strict';
import postcss from 'postcss';
import { pruneNonCriticalPlugin, wrapInCascadeLayer, optimizeCriticalCSS, auditCssBudget } from '../lib/css-optimizer.js';

const prune = async (css) => (await postcss([pruneNonCriticalPlugin()]).process(css, { from: undefined })).css;

test('drops interaction states but keeps the rest of the selector list', async () => {
  const out = await prune('a:hover,a.x{c:1}b:focus-visible{c:1}');
  assert.equal(out, 'a.x{c:1}');
});

test('removes print media and big data URI backgrounds', async () => {
  const big = `url(data:image/png;base64,${'A'.repeat(400)})`;
  const out = await prune(`@media print{a{c:1}}.b{background:${big};color:red}`);
  assert.equal(out, '.b{color:red}');
});

test('tree-shakes unused custom properties, following var() chains', async () => {
  const out = await prune(':root{--used:1px;--chained:var(--deep);--deep:2px;--unused:3px}.a{margin:var(--used) var(--chained)}');
  assert.match(out, /--used/);
  assert.match(out, /--chained/);
  assert.match(out, /--deep/);
  assert.doesNotMatch(out, /--unused/);
});

test('wraps in the critical layer and drops @charset', () => {
  assert.equal(wrapInCascadeLayer('@charset "utf-8";a{b:c}'), '@layer critical{a{b:c}}');
  assert.equal(wrapInCascadeLayer('  '), '');
});

test('optimizeCriticalCSS minifies, layers and audits', async () => {
  const { css, audit } = await optimizeCriticalCSS('.a { color: #ff0000; }\n.a { margin: 0 }');
  assert.match(css, /^@layer critical\{\.a\{/);
  assert.equal(audit.status, 'optimal');
});

test('budget status follows the gzip thresholds', () => {
  assert.equal(auditCssBudget('a{}', 100, 50).status, 'optimal');
});

test('!important stays outside the layer (a layered !important would win forever)', () => {
  const out = wrapInCascadeLayer('.a{color:red;z-index:9!important}@media (min-width:1px){.b{top:0!important}.c{left:0}}@font-face{font-family:x;src:url(x.woff)}');
  assert.equal(
    out,
    '@layer critical{.a{color:red}@media (min-width:1px){.c{left:0}}@font-face{font-family:x;src:url(x.woff)}}.a{z-index:9!important}@media (min-width:1px){.b{top:0!important}}',
  );
});

test('only !important declarations: no empty layer', () => {
  assert.equal(wrapInCascadeLayer('.a{top:0!important}'), '.a{top:0!important}');
});
