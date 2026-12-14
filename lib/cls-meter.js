// Teste C da validação visual: CLS medido de verdade.
//
// Os testes A e B comparam estilos; este carrega a página como um visitante
// numa rede lenta: o HTML chega, as folhas de estilo externas demoram
// CSS_DELAY_MS e o PerformanceObserver soma os layout shifts. Mede duas
// versões da mesma página:
//   - publicado: o HTML como o servidor entrega hoje (com o bloco crítico
//     que já estiver lá, ou sem nenhum);
//   - candidato: o mesmo HTML com os blocos gerados antes trocados pelo bloco
//     em validação, na posição escolhida.
// A diferença entre os dois é o que republicar o bloco muda no CLS.

import * as cheerio from 'cheerio';
import { createIsolatedContext, preparePageWithHooks } from './browser-manager.js';
import { detectBlock } from './block-detector.js';

// Atraso das folhas assíncronas (preload + onload, media=print trocado por
// JS, inseridas por script): tempo para a primeira pintura acontecer só com o
// crítico, como numa conexão móvel lenta. Folhas que bloqueiam a renderização
// não atrasam: atrasá-las só adiaria a primeira pintura até todo o CSS
// chegar, e o crítico não faria diferença nenhuma.
export const CSS_DELAY_MS = 2500;
// Depois do load: o CSS atrasado chega, imagens/fontes assentam, banners
// entram.
const AFTER_LOAD_MS = 5000;
const MAX_SOURCES = 6;

// Mesmo corte de GENERATED_BLOCK_MEDIA (browser-manager.js), aqui como
// RegExp sobre o HTML cru.
const GENERATED_BLOCK_RE =
  /<style\b[^>]*\bmedia\s*=\s*["']\s*\(\s*(?:max-width\s*:\s*991\.98px|min-width\s*:\s*992px)\s*\)\s*["'][^>]*>[\s\S]*?<\/style\s*>/gi;

/** Remove do HTML os blocos <style media> gerados por esta ferramenta. */
export function stripGeneratedBlocks(html) {
  let removed = 0;
  const out = html.replace(GENERATED_BLOCK_RE, () => {
    removed++;
    return '';
  });
  return { html: out, removed };
}

/**
 * Insere o bloco no HTML cru na posição de produção (ver BLOCK_POSITIONS).
 * Sem a tag âncora, cai no início do documento.
 */
export function insertBlock(html, blockHtml, position) {
  const anchors = {
    'head-start': { re: /<head\b[^>]*>/i, after: true },
    'head-end': { re: /<\/head\s*>/i, after: false },
    'body-start': { re: /<body\b[^>]*>/i, after: true },
  };
  const { re, after } = anchors[position] || anchors['body-start'];
  const match = re.exec(html);
  if (!match) return blockHtml + html;
  const at = after ? match.index + match[0].length : match.index;
  return html.slice(0, at) + blockHtml + html.slice(at);
}

/**
 * URLs das folhas que bloqueiam a renderização no HTML cru:
 * `<link rel="stylesheet">` sem `media="print"`/`not all` e sem `disabled`.
 *
 * @param {string} html
 * @param {string} baseUrl
 * @returns {Set<string>}
 */
export function blockingStylesheetUrls(html, baseUrl) {
  const $ = cheerio.load(html);
  const urls = new Set();
  $('link[href]').each((_, el) => {
    const rel = ($(el).attr('rel') || '').toLowerCase().split(/\s+/);
    if (!rel.includes('stylesheet') || rel.includes('alternate')) return;
    if ($(el).is('[disabled]')) return;
    const media = ($(el).attr('media') || '').trim().toLowerCase();
    if (media === 'print' || media.startsWith('not all')) return;
    try {
      urls.add(new URL($(el).attr('href'), baseUrl).href);
    } catch {
      // invalid href: the browser ignores it too
    }
  });
  return urls;
}

/** Faixas do Core Web Vitals para CLS. */
export function clsRating(value) {
  if (value <= 0.1) return 'good';
  if (value <= 0.25) return 'needs-improvement';
  return 'poor';
}

function observeLayoutShifts() {
  window.__ccvShifts = [];
  const describe = (node) => {
    if (!node) return 'desconhecido';
    if (node.nodeType !== 1) return `texto em <${node.parentElement?.tagName.toLowerCase() || '?'}>`;
    if (node.id) return `${node.tagName.toLowerCase()}#${node.id}`;
    const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean) : [];
    return node.tagName.toLowerCase() + cls.slice(0, 2).map((c) => `.${c}`).join('');
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      window.__ccvShifts.push({
        value: entry.value,
        time: entry.startTime,
        sources: entry.sources.map((s) => describe(s.node)),
      });
    }
  }).observe({ type: 'layout-shift', buffered: true });
}

// CLS oficial: a maior "janela de sessão" (shifts a menos de 1s um do outro,
// janela de no máximo 5s). Os shifts são atribuídos por inteiro a cada fonte.
export function summarizeShifts(shifts) {
  let best = 0;
  let current = 0;
  let start = 0;
  let last = -Infinity;
  for (const s of [...shifts].sort((a, b) => a.time - b.time)) {
    if (s.time - last > 1000 || s.time - start > 5000) {
      current = 0;
      start = s.time;
    }
    current += s.value;
    last = s.time;
    best = Math.max(best, current);
  }
  const bySource = new Map();
  for (const s of shifts) {
    for (const src of new Set(s.sources)) {
      bySource.set(src, (bySource.get(src) || 0) + s.value);
    }
  }
  const round = (v) => Math.round(v * 1000) / 1000;
  return {
    value: round(best),
    rating: clsRating(best),
    shiftCount: shifts.length,
    sources: [...bySource.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_SOURCES)
      .map(([element, value]) => ({ element, value: round(value) })),
  };
}

// Each load gets its own clean context, like a first visit: cookies from
// earlier loads (consent, visit counters, A/B buckets) change what the page
// shows and made two loads of the same HTML differ by 0.1+.
async function loadAndMeasure(url, viewport, transformHtml) {
  const context = await createIsolatedContext();
  const page = await context.newPage();
  const info = { removedBlocks: 0 };
  try {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await preparePageWithHooks(page, context);
    await page.addInitScript(observeLayoutShifts);

    let blocking = new Set();
    await page.route('**/*', async (route) => {
      const request = route.request();
      const type = request.resourceType();
      if (type === 'document' && request.frame() === page.mainFrame()) {
        const response = await route.fetch();
        const body = await response.text();
        const block = detectBlock({
          status: response.status(),
          headers: response.headers(),
          html: body,
          title: '',
        });
        if (block.blocked) {
          info.blocked = block.reason;
          return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>blocked</title>' });
        }
        blocking = blockingStylesheetUrls(body, request.url());
        const out = transformHtml ? transformHtml(body, info) : body;
        // The body is already decoded and may have changed size.
        const headers = { ...response.headers() };
        delete headers['content-encoding'];
        delete headers['content-length'];
        return route.fulfill({ status: response.status(), headers, body: out });
      }
      if (type === 'stylesheet' && !blocking.has(request.url())) {
        await new Promise((resolve) => setTimeout(resolve, CSS_DELAY_MS));
      }
      return route.continue().catch(() => {});
    });

    await page.goto(url, { waitUntil: 'load', timeout: 90000 });
    if (info.blocked) {
      throw new Error(`${info.blocked} (visita sem cookies). CLS não medido.`);
    }
    await new Promise((resolve) => setTimeout(resolve, AFTER_LOAD_MS));
    const shifts = await page.evaluate(() => window.__ccvShifts || []);
    return { ...summarizeShifts(shifts), ...info };
  } finally {
    await context.close().catch(() => {});
  }
}

/**
 * @param {string} url
 * @param {string} blockHtml - bloco em validação
 * @param {{ width: number, height: number }} viewport
 * @param {string} position - posição de produção (BLOCK_POSITIONS)
 */
export async function measureCls(url, blockHtml, viewport, position) {
  const published = await loadAndMeasure(url, viewport, (html, info) => {
    info.hadBlock = stripGeneratedBlocks(html).removed > 0;
    return html;
  });
  const candidate = await loadAndMeasure(url, viewport, (html, info) => {
    const stripped = stripGeneratedBlocks(html);
    info.removedBlocks = stripped.removed;
    return insertBlock(stripped.html, blockHtml, position);
  });
  return { delayMs: CSS_DELAY_MS, published, candidate };
}
