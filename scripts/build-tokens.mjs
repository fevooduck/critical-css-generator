// Gera styles/tokens.css a partir de ducktools/tokens.json (design system).
// O bundle.css do DS usa só var(--…); os valores vêm daqui.
// Uso: npm run tokens (rode de novo sempre que o DS for atualizado).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(fs.readFileSync(path.join(root, 'ducktools/tokens.json'), 'utf-8'));

const shared = [];
const dark = [];
const light = [];

function add(name, value) {
  if (value && typeof value === 'object') {
    dark.push(`  --${name}: ${value.dark};`);
    light.push(`  --${name}: ${value.light};`);
  } else {
    shared.push(`  --${name}: ${value};`);
  }
}

for (const token of tokens.color.tokens) add(token.name, token.value);
for (const section of ['spacing', 'radius', 'shadow', 'size']) {
  for (const token of tokens[section].tokens) add(token.name, token.value);
}
for (const [family, stack] of Object.entries(tokens.type.families)) {
  shared.push(`  --font-${family}: ${stack};`);
}

const css = `/* Gerado por scripts/build-tokens.mjs a partir de ducktools/tokens.json. Não edite à mão. */
:root {
${shared.join('\n')}
}

/* Stealth (escuro) é o padrão. */
:root,
[data-theme="dark"] {
${dark.join('\n')}
}

/* Ice (claro). */
[data-theme="light"] {
${light.join('\n')}
}
`;

const out = path.join(root, 'styles/tokens.css');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, css);
console.log(`tokens: ${path.relative(root, out)} (${shared.length + dark.length} variáveis)`);
