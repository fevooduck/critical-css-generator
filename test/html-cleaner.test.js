import './helpers/isolated-config.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resetCarouselState,
  removeExcludedElements,
  buildCssIgnoreRules,
  filterCssByExcludedRules,
} from '../lib/html-cleaner.js';

test('resetCarouselState drops clones and inline carousel sizes', () => {
  const html = `<div class="glide__track" style="width:1278px"><ul class="glide__slides" style="transform:translate3d(-1278px,0,0)">
    <li class="glide__slide glide__slide--clone">c</li><li class="glide__slide" style="width:1278px">a</li></ul></div>`;
  const out = resetCarouselState(html);
  assert.equal(out.clones, 1);
  assert.equal(out.styles, 3);
  assert.doesNotMatch(out.html, /style=|--clone/);
});

test('resetCarouselState leaves pages without carousels untouched', () => {
  const html = '<p style="color:red">x</p>';
  assert.deepEqual(resetCarouselState(html), { html, clones: 0, styles: 0 });
});

test('removeExcludedElements counts per selector and skips invalid ones', () => {
  const out = removeExcludedElements('<div class="modal">m</div><p>ok</p>', ['.modal', ':::bad']);
  assert.equal(out.removedCount, 1);
  assert.deepEqual(out.removedDetails, [{ selector: '.modal', count: 1 }]);
  assert.doesNotMatch(out.html, /modal/);
});

test('ignore rules drop excluded selectors and their descendants, plus OneTrust', () => {
  const rules = buildCssIgnoreRules(['.modal', '#header', 'footer']);
  const css = [
    '.modal{a:1}', '.modal-dialog{a:1}', '.modalidade x{a:1}',
    '#header>a{a:1}', 'footer.x{a:1}', '.footer-like{a:1}',
    '#onetrust-banner-sdk{a:1}', '.keep,.modal .x{a:1}',
  ].join('');
  const out = filterCssByExcludedRules(css, rules);
  assert.doesNotMatch(out, /\.modal\b|#header|footer\.x|onetrust/);
  assert.match(out, /\.footer-like/);
  assert.match(out, /^.*\.keep\{a:1\}/m);
});
