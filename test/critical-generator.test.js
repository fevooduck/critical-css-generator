// Regression test with the real `critical` render engine (launches the
// Playwright headless shell installed by `npm run browsers`).
import './helpers/isolated-config.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'fs/promises';
import { generateCriticalCss, prepareSnapshot } from '../lib/critical-generator.js';
import { optimizeCriticalCSS } from '../lib/css-optimizer.js';

const fixture = await readFile(new URL('./fixtures/flex-picture-banner.html', import.meta.url), 'utf8');
const PAGE_URL = 'https://site.example/marcas/x';

test('prepareSnapshot moves <style> out, keeps media and adds <base>', () => {
  const { html, css } = prepareSnapshot(
    '<html><head><style media="(min-width: 992px)">a{b:c}</style></head><body onload="x()"><script>1</script></body></html>',
    PAGE_URL,
  );
  assert.equal(css, '@media (min-width: 992px){a{b:c}}');
  assert.doesNotMatch(html, /<style|<script|onload/);
  assert.match(html, /<base href="https:\/\/site\.example\/marcas\/x">/);
});

for (const [name, dimensions] of [
  ['desktop', { width: 1920, height: 1080 }],
  ['mobile', { width: 393, height: 852 }],
]) {
  test(`first-fold banner keeps the <picture> width rule (${name})`, { timeout: 120000 }, async () => {
    const raw = await generateCriticalCss({ html: fixture, pageUrl: PAGE_URL, dimensions: [dimensions] });
    const { css } = await optimizeCriticalCSS(raw);
    assert.match(css, /\.single-image__picture\{[^}]*width:100%/, 'picture width rule');
    assert.match(css, /\.single-image \.container\{[^}]*display:flex/);
    assert.match(css, /\.section-title h1\{/);
    assert.doesNotMatch(css, /only-here/, 'below-the-fold rule');
    assert.doesNotMatch(css, /:hover/, 'interaction state');
  });
}
