import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePublishedCritical, collectSelectors } from '../lib/published-check.js';

const MOBILE = '(max-width: 991.98px)';
const DESKTOP = '(min-width: 992px)';

test('no published block: nothing to compare', () => {
  assert.equal(comparePublishedCritical([], [{ label: 'Mobile', css: 'a{}', widths: [393] }]), null);
  assert.equal(comparePublishedCritical(undefined, []), null);
});

test('flags selectors missing from the matching viewport block', () => {
  const res = comparePublishedCritical(
    [
      { media: MOBILE, css: '.a{x:1}.b{x:1}' },
      { media: DESKTOP, css: '.a{x:1}' },
    ],
    [
      { label: 'Mobile', css: '@layer critical{.a{x:2}.b{x:2}}', widths: [393] },
      { label: 'Desktop', css: '@layer critical{.a{x:2}.pic img{x:1}}', widths: [1920] },
    ],
  );
  assert.equal(res.stale, true);
  assert.deepEqual(res.viewports.map((v) => v.missingCount), [0, 1]);
  assert.deepEqual(res.viewports[1].sample, ['.pic img']);
});

test('combined output is compared with the union of the published blocks', () => {
  const res = comparePublishedCritical(
    [
      { media: MOBILE, css: '.m{x:1}' },
      { media: DESKTOP, css: '.d{x:1}' },
    ],
    [{ label: 'Combinado', css: '.m{x:1}.d{x:1}', widths: [393, 1920] }],
  );
  assert.equal(res.stale, false);
});

test('a viewport with no published block is reported as such', () => {
  const res = comparePublishedCritical(
    [{ media: DESKTOP, css: '.d{x:1}' }],
    [{ label: 'Mobile', css: '.m{x:1}', widths: [393] }],
  );
  assert.equal(res.viewports[0].hasBlock, false);
  assert.equal(res.stale, true);
});

test('equivalent spellings of a selector are the same selector', () => {
  const a = collectSelectors('a  >  b::before, [for="x"] , c ~ d{x:1}');
  const b = collectSelectors('a>b:before,[for=x],c~d{x:1}');
  assert.deepEqual([...a].sort(), [...b].sort());
});

test('keyframe steps are not selectors', () => {
  assert.deepEqual([...collectSelectors('@keyframes k{from{a:1}to{a:2}}.x{a:1}')], ['.x']);
});
