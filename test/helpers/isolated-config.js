// Imported first by every test file: points the settings at a throwaway file
// so tests run on DEFAULTS, never on the developer's critical.config.json.
import os from 'os';
import path from 'path';
import fs from 'fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'critical-test-'));
process.env.CRITICAL_CSS_CONFIG = path.join(dir, 'critical.config.json');

export const CONFIG_FILE = process.env.CRITICAL_CSS_CONFIG;
