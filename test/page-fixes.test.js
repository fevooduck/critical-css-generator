import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPageFixes, appendPageFixes } from '../lib/page-fixes.js';

test('GPT top anchor uses the site breakpoint', () => {
  const html = '<script>var f = document.body.clientWidth <= 500 ? googletag.enums.OutOfPageFormat.TOP_ANCHOR : googletag.enums.OutOfPageFormat.BOTTOM_ANCHOR;</script>';
  const [fix] = detectPageFixes(html);
  assert.equal(fix.id, 'gpt-top-anchor');
  assert.equal(fix.css, '@media (max-width:500px){body{padding-top:155px!important}}');
});

test('GPT top anchor with an unreadable condition reserves nothing', () => {
  const html = '<script>var f = isSmall() ? googletag.enums.OutOfPageFormat.TOP_ANCHOR : x;</script>';
  const [fix] = detectPageFixes(html);
  assert.equal(fix.css, '');
});

test('GPT top anchor reuses the padding captured on <body>', () => {
  const html = '<body style="padding-top: 140px"><script>OutOfPageFormat.TOP_ANCHOR</script>';
  assert.equal(detectPageFixes(html)[0].css, 'body{padding-top:140px!important}');
});

test('OneTrust fix only when the page loads OneTrust', () => {
  assert.deepEqual(detectPageFixes('<p>nothing</p>'), []);
  const [fix] = detectPageFixes('<script src="https://cdn.cookielaw.org/scripttemplates/otSDKStub.js"></script>');
  assert.equal(fix.id, 'onetrust-banner');
  assert.match(fix.css, /#onetrust-banner-sdk\.otFlat:not\(\.top\)\{bottom:0!important\}/);
});

test('appendPageFixes skips fixes without CSS', () => {
  assert.equal(appendPageFixes('a{b:c}', [{ css: '' }, { css: 'x{y:z}' }]), 'a{b:c}\nx{y:z}');
  assert.equal(appendPageFixes('a{b:c}', []), 'a{b:c}');
});
