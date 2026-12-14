import { CONFIG_FILE } from './helpers/isolated-config.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { saveSettings, getSettings, config } from '../lib/app-config.js';

const read = () => JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));

test('from the network, launch flags and hooks file keep their value', async () => {
  const { privilegedKept } = await saveSettings({
    acceptLanguage: 'es-ES',
    browser: { channel: '', launchArgs: ['--renderer-cmd-prefix=touch /tmp/pwned'] },
    hooksFile: 'local/evil.js',
  });
  assert.equal(privilegedKept, true);
  assert.deepEqual(read().browser.launchArgs, []);
  assert.equal(read().hooksFile, 'local/browser-hooks.js');
  assert.equal(read().acceptLanguage, 'es-ES');
  assert.deepEqual(config.browser.launchArgs, []);
});

test('from the server machine they can change', async () => {
  const { privilegedKept } = await saveSettings(
    { browser: { channel: 'chromium', launchArgs: ['--lang=pt-BR'] }, hooksFile: 'local/other.js' },
    { allowPrivileged: true },
  );
  assert.equal(privilegedKept, false);
  assert.deepEqual(getSettings().values.browser.launchArgs, ['--lang=pt-BR']);
});

test('hooks file must stay inside the project', async () => {
  await assert.rejects(
    saveSettings({ hooksFile: '../../etc/hooks.js' }, { allowPrivileged: true }),
    /dentro da pasta do projeto/,
  );
});

test('unknown browser channels are refused', async () => {
  await assert.rejects(saveSettings({ browser: { channel: '/bin/sh', launchArgs: [] } }), /browser\.channel/);
});
