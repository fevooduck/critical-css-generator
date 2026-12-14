import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripGeneratedBlocks,
  insertBlock,
  blockingStylesheetUrls,
  summarizeShifts,
  clsRating,
} from '../lib/cls-meter.js';

test('strips only the blocks this tool generates', () => {
  const html = '<head><style media="(max-width: 991.98px)">a{}</style><style media="(min-width:992px)">b{}</style><style media="print">c{}</style></head>';
  const out = stripGeneratedBlocks(html);
  assert.equal(out.removed, 2);
  assert.equal(out.html, '<head><style media="print">c{}</style></head>');
});

test('inserts the block at the production position', () => {
  const html = '<html><head><title>t</title></head><body class="x"><p>a</p></body></html>';
  assert.match(insertBlock(html, '<style>B</style>', 'head-start'), /<head><style>B<\/style><title>/);
  assert.match(insertBlock(html, '<style>B</style>', 'head-end'), /<\/title><style>B<\/style><\/head>/);
  assert.match(insertBlock(html, '<style>B</style>', 'body-start'), /<body class="x"><style>B<\/style><p>/);
});

test('render-blocking sheets are told apart from async ones', () => {
  const html = `
    <link rel="preload" as="style" href="/async.css" onload="this.rel='stylesheet'">
    <link rel="stylesheet" href="https://fonts.example/f.css">
    <link rel="stylesheet" href="/print.css" media="print">
    <link rel="alternate stylesheet" href="/alt.css">
    <link rel="stylesheet" href="/main.css?v=1&amp;x=2" media="all">`;
  const urls = blockingStylesheetUrls(html, 'https://site.example/page');
  assert.deepEqual([...urls].sort(), ['https://fonts.example/f.css', 'https://site.example/main.css?v=1&x=2']);
});

test('CLS is the worst session window, not the sum of all shifts', () => {
  const shifts = [
    { value: 0.05, time: 100, sources: ['a'] },
    { value: 0.05, time: 600, sources: ['a', 'b'] },
    // > 1s gap: new window
    { value: 0.08, time: 3000, sources: ['c'] },
  ];
  const s = summarizeShifts(shifts);
  assert.equal(s.value, 0.1);
  assert.equal(s.shiftCount, 3);
  assert.deepEqual(s.sources[0], { element: 'a', value: 0.1 });
});

test('ratings follow Core Web Vitals thresholds', () => {
  assert.equal(clsRating(0.1), 'good');
  assert.equal(clsRating(0.2), 'needs-improvement');
  assert.equal(clsRating(0.3), 'poor');
});
