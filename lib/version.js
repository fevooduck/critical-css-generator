import { readFileSync } from 'fs';
import path from 'path';
import { PROJECT_ROOT } from './app-config.js';

// The running version, and whether a newer release is out on GitHub (shown
// in the UI so whoever runs the tool knows when to update, see README).

const pkg = JSON.parse(readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf-8'));

export const APP_VERSION = pkg.version;

// "git+https://github.com/owner/repo.git" -> "owner/repo"
const REPO = (pkg.repository?.url || pkg.repository || '').match(/github\.com[/:]([^/]+\/[^/.]+)/)?.[1] || null;

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FAILED_RETRY_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;

// CRITICAL_CSS_UPDATE_CHECK=off turns the GitHub check off (offline setups).
const checkEnabled = !/^(0|off|false|no)$/i.test(process.env.CRITICAL_CSS_UPDATE_CHECK || '');

let latest = null;
let nextCheckAt = 0;
let pending = null;

/** -1, 0 or 1, comparing "1.2.3" style versions (a leading "v" is ignored). */
export function compareVersions(a, b) {
  const parse = (v) => String(v).replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((n) => Number.parseInt(n, 10) || 0);
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  }
  return 0;
}

async function fetchLatestRelease() {
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'critical-css-generator' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  // 404: no release published yet.
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub respondeu ${response.status}`);
  const release = await response.json();
  return { version: release.tag_name.replace(/^v/i, ''), url: release.html_url };
}

/**
 * @returns {Promise<{ current: string, latest: string|null, newer: boolean, url: string|null, checked: boolean }>}
 */
export async function getVersionInfo() {
  if (checkEnabled && REPO && Date.now() >= nextCheckAt) {
    pending ||= fetchLatestRelease()
      .then((release) => {
        latest = release;
        nextCheckAt = Date.now() + CHECK_INTERVAL_MS;
      })
      .catch((error) => {
        console.warn(`  ⚠️ Não foi possível verificar novas versões: ${error.message}`);
        nextCheckAt = Date.now() + FAILED_RETRY_MS;
      })
      .finally(() => {
        pending = null;
      });
    await pending;
  }
  return {
    current: APP_VERSION,
    latest: latest?.version || null,
    newer: Boolean(latest && compareVersions(latest.version, APP_VERSION) > 0),
    url: latest?.url || null,
    checked: checkEnabled && Boolean(REPO),
  };
}
