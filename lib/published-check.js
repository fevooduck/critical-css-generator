// Compara o crítico já publicado na página (os blocos <style media> que esta
// ferramenta gera, ver GENERATED_BLOCK_MEDIA) com o recém-gerado.
//
// Um bloco publicado fica desatualizado quando a página muda (componente novo
// na primeira dobra, marcação nova num componente) ou quando a ferramenta
// passa a incluir algo (correções de lib/page-fixes.js). Nos dois casos o
// bloco publicado não tem regras para elementos que pintam na primeira dobra,
// e eles só ganham estilo quando o CSS completo chega: CLS.
//
// A comparação é por seletor, não por declaração: valores mudam por
// minificação e ordem, e o que causa shift é a regra inteira faltar.

import postcss from 'postcss';

// Quantos seletores faltando vão de exemplo para a interface.
const SAMPLE_SIZE = 8;

// Mesmo corte dos blocos gerados: (max-width: 991.98px) / (min-width: 992px).
const MOBILE_MAX_WIDTH = 991.98;

/**
 * Deixa iguais grafias equivalentes do mesmo seletor: espaços e combinadores,
 * aspas em atributos e `::before`/`:before` (o cssnano troca um pelo outro).
 */
function normalizeSelector(selector) {
  return selector
    .replace(/\s+/g, ' ')
    .replace(/\s*([>+~,])\s*/g, '$1')
    .replace(/\[\s*([^\]=~|^$*\s]+)\s*([~|^$*]?=)\s*(["'])(.*?)\3\s*\]/g, '[$1$2$4]')
    .replace(/::(before|after|first-line|first-letter)\b/gi, ':$1')
    .trim();
}

/** Seletores de todas as regras do CSS (incluindo dentro de @media etc.). */
export function collectSelectors(css) {
  const selectors = new Set();
  if (!css) return selectors;
  let root;
  try {
    root = postcss.parse(css);
  } catch {
    return selectors;
  }
  root.walkRules((rule) => {
    // Regras de @keyframes (from/to/50%) não são seletores.
    if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
    for (const sel of rule.selectors || [rule.selector]) {
      const normalized = normalizeSelector(sel);
      if (normalized) selectors.add(normalized);
    }
  });
  return selectors;
}

/**
 * Qual bloco publicado corresponde a um viewport gerado.
 *
 * @param {Array<{ media: string, css: string }>} blocks
 * @param {number} width
 */
function publishedCssForWidth(blocks, width) {
  const wantMobile = width <= MOBILE_MAX_WIDTH;
  return blocks
    .filter(({ media }) => /max-width/i.test(media) === wantMobile)
    .map(({ css }) => css)
    .join('\n');
}

/**
 * @param {Array<{ media: string, css: string }>} publishedBlocks - Blocos
 *   encontrados na página (visitUrl → publishedBlocks)
 * @param {Array<{ label: string, css: string, widths: number[] }>} generated -
 *   Um item por CSS gerado; `widths` diz a que viewports ele serve (o
 *   combinado serve a todos e é comparado com a união dos blocos)
 * @returns {null | {
 *   stale: boolean,
 *   viewports: Array<{ label: string, missingCount: number, total: number, sample: string[] }>
 * }} null quando a página não tem bloco publicado
 */
export function comparePublishedCritical(publishedBlocks, generated) {
  if (!Array.isArray(publishedBlocks) || publishedBlocks.length === 0) return null;

  const viewports = generated
    .filter((g) => g.css)
    .map(({ label, css, widths }) => {
      const published = collectSelectors(
        [...new Set(widths.map((w) => publishedCssForWidth(publishedBlocks, w)))].join('\n'),
      );
      const fresh = collectSelectors(css);
      const missing = [...fresh].filter((sel) => !published.has(sel));
      return {
        label,
        // Sem bloco para este viewport, tudo falta: também é desatualizado.
        hasBlock: published.size > 0,
        missingCount: missing.length,
        total: fresh.size,
        sample: missing.slice(0, SAMPLE_SIZE),
      };
    });

  return {
    stale: viewports.some((v) => v.missingCount > 0),
    viewports,
  };
}
