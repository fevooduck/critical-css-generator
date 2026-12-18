// Design system ducktools: tokens (gerados de ducktools/tokens.json), o
// bundle de componentes e os scripts sem dependências (tema, abas, barra
// lateral, copiar, área de upload), todos por delegação de eventos, então
// sobrevivem aos re-renders do innerHTML.
import "./styles/tokens.css";
import "./ducktools/components/bundle.css";
import "./styles/app.css";
import "./ducktools/components/scripts/cd-ui.js";
import "./ducktools/components/scripts/cd-dash.js";
import "./ducktools/components/scripts/cd-tools.js";
import logoDark from "./ducktools/assets/Logos/ducktools-logo-escuro.svg";
import logoLight from "./ducktools/assets/Logos/ducktools-logo-claro.svg";
import logoMark from "./ducktools/assets/Logos/ducktools-simbolo.svg";
import { icon } from "./ui/icons.js";

// Configuration presets — standardized on first-fold desktop + mobile only,
// so critical CSS output stays consistent and predictably sized across
// projects (more combined viewports means a larger unioned critical CSS).
const presetConfigs = {
  "desktop-1920": {
    width: 1920,
    height: 1080,
    device: "desktop",
    name: "Desktop 1920x1080",
  },
  "mobile-393": {
    width: 393,
    height: 852,
    device: "mobile",
    name: "iPhone 16 (393x852)",
  },
};

// Seletores excluídos por padrão: vêm da central de configurações
// (GET /api/settings) assim que ela carrega; esta lista é só o ponto de partida.
let defaultExcludedSelectors = [
  ".modal",
  "#onetrust-banner-sdk",
  ".dropdown-content",
];

const TAB_HASHES = {
  validate: "#validacao",
  captures: "#capturas",
  settings: "#configuracoes",
};

function tabFromHash() {
  const entry = Object.entries(TAB_HASHES).find(([, hash]) => hash === location.hash);
  return entry ? entry[0] : "generate";
}

// State management
const state = {
  urls: [""],
  results: [],
  optimizedCSS: null,
  isLoading: false,
  error: "",
  combineDimensions: false,
  // Um bloco só para todas as URLs (mesmo template com variações).
  mergeUrls: false,
  // Resultado da união (null quando a opção está desligada).
  merged: null,
  aggressivePruning: true,
  isolateFirstFold: true,
  ignoreHeadInlineStyles: true,
  reserveTopAnchorAd: true,
  batchProgress: null,
  currentJobId: null,
  lastJobId: null,
  captures: [],
  excludedSelectors: [...defaultExcludedSelectors],
  showBatchPaste: false,
  // Versão em uso e a última release no GitHub (GET /api/version).
  version: { current: __APP_VERSION__, latest: null, newer: false, url: null },
  // Aba aberta no resultado de cada URL ("block" | "mobile" | "desktop").
  resultTabs: {},
  tab: tabFromHash(),
  settings: {
    loaded: false,
    file: "",
    exists: false,
    form: null,
    defaults: null,
    isSaving: false,
    error: "",
    message: "",
  },
  validation: {
    url: "",
    blockHtml: "",
    position: "body-start",
    isRunning: false,
    step: "",
    report: null,
    error: "",
  },
};

// Toast do DS: confirmação passageira (copiado, baixado, concluído). Erros
// também aparecem aqui, além do Alert na própria tela.
const TOAST_ICONS = { success: "check", error: "alert", info: "clock" };

function showToast(message, type = "success") {
  const host = document.getElementById("toasts");
  if (!host) return;
  const toast = document.createElement("div");
  toast.className = "cd-toast";
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.innerHTML = `${icon(TOAST_ICONS[type] || "check")}<span class="cd-toast__text">${escapeHtml(message)}</span><button class="cd-icon-btn" type="button" data-cd-dismiss aria-label="Fechar">${icon("close")}</button>`;
  host.appendChild(toast);
  while (host.children.length > 3) host.firstElementChild.remove();
  setTimeout(() => toast.remove(), type === "error" ? 8000 : 4000);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const kbFormat = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatFileSize(bytes) {
  if (bytes === undefined || bytes === null || isNaN(bytes)) return "0 KB";
  return `${kbFormat.format(bytes / 1024)} KB`;
}

// Orçamento do primeiro pacote (initcwnd): ideal até 10 KB gzip, limite 14,6 KB.
const BUDGET_STATUS = {
  optimal: { tone: "good", label: "ideal (≤ 10 KB)" },
  warning: { tone: "warning", label: "no limite (10–14,6 KB)" },
};

function renderBudgetBadge(budget) {
  if (!budget) return "";
  const s = BUDGET_STATUS[budget.status] || { tone: "critical", label: "acima de 14,6 KB" };
  return `<span class="cd-status cd-status--${s.tone}" title="${escapeHtml(budget.message || "")}"><span class="cd-status__dot" aria-hidden="true"></span>${s.label}</span>`;
}

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

// URL management
function addUrl() {
  state.urls.push("");
  render();
  setTimeout(() => {
    const inputs = document.querySelectorAll(".url-input");
    if (inputs.length > 0) {
      inputs[inputs.length - 1].focus();
    }
  }, 50);
}

function removeUrl(index) {
  if (state.urls.length > 1) {
    state.urls.splice(index, 1);
    render();
  }
}

function updateUrl(index, value) {
  state.urls[index] = value;
  const validCount = state.urls.map((u) => u.trim()).filter((u) => u !== "").length;
  const countEl = document.getElementById("valid-urls-count");
  if (countEl) {
    countEl.textContent = `${validCount} URL${validCount === 1 ? "" : "s"} válida${validCount === 1 ? "" : "s"} para processamento`;
  }
  // Sem re-render (o campo perderia o foco): só os botões que dependem da contagem.
  document.querySelectorAll("[data-needs-urls]").forEach((btn) => {
    btn.disabled = state.isLoading || validCount === 0;
  });
  const label = document.getElementById("generate-label");
  if (label && !state.isLoading) label.textContent = generateLabel(validCount);
}

function generateLabel(validCount) {
  return `Gerar CSS crítico${validCount > 1 ? ` para ${validCount} URLs` : ""}`;
}

function clearUrls() {
  state.urls = [""];
  state.results = [];
  render();
  showToast("Lista limpa", "info");
}

function toggleBatchPaste() {
  state.showBatchPaste = !state.showBatchPaste;
  render();
  if (state.showBatchPaste) {
    setTimeout(() => {
      const textarea = document.getElementById("batch-paste-textarea");
      if (textarea) textarea.focus();
    }, 50);
  }
}

function applyBatchUrls(text) {
  const lines = text
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (lines.length > 0) {
    state.urls = lines;
    state.showBatchPaste = false;
    render();
    showToast(`${lines.length} URL${lines.length === 1 ? "" : "s"} carregada${lines.length === 1 ? "" : "s"} na lista.`);
  } else {
    showToast("Nenhuma URL identificada no texto.", "error");
  }
}

function handlePasteUrls(e, index) {
  const pasteData = (e.clipboardData || window.clipboardData)?.getData("text");
  if (pasteData && (pasteData.includes("\n") || pasteData.includes("\r"))) {
    e.preventDefault();
    const lines = pasteData
      .split(/[\r\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (lines.length > 0) {
      const before = state.urls.slice(0, index);
      const after = state.urls.slice(index + 1);
      state.urls = [...before, ...lines, ...after];
      render();
      showToast(`${lines.length} URLs adicionadas com sucesso.`);
    }
  }
}

// API helpers
const JOB_POLL_INTERVAL_MS = 2000;
const MAX_CONSECUTIVE_POLL_FAILURES = 15; // ~30s of backend unreachable

// The Vite dev proxy answers an empty 500 when the backend (port 9001) is
// down, which response.json() reports as "Unexpected end of JSON input".
async function fetchJson(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error(
      "Não foi possível falar com o servidor. Verifique se ele está rodando (npm start ou npm run dev).",
    );
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // non-JSON body (proxy error page, HTML fallback)
  }

  if (!data) {
    throw new Error(
      `O servidor não respondeu corretamente (HTTP ${response.status}). Verifique se ele está rodando: veja o terminal do npm start / npm run dev.`,
    );
  }
  if (!response.ok) {
    throw new Error(data.error || `Erro HTTP ${response.status}`);
  }
  return data;
}

// Polls a batch job until it finishes, updating the progress bar on the way.
// Tolerates short backend outages (e.g. nodemon restarting) instead of
// failing on the first missed poll.
async function waitForJob(jobId) {
  let failures = 0;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));
    let job;
    try {
      job = await fetchJson(`/api/critical/batch/${jobId}`);
      failures = 0;
    } catch (err) {
      failures++;
      if (failures >= MAX_CONSECUTIVE_POLL_FAILURES) throw err;
      continue;
    }

    state.batchProgress = {
      completed: job.progress.completed,
      total: job.progress.total,
    };
    renderProgress();

    if (job.status === "completed") return job;
    if (job.status === "failed") {
      throw new Error(job.error || "Falha ao gerar o CSS crítico");
    }
    if (job.status === "interrupted") {
      throw new Error(
        "O servidor foi reiniciado durante o processamento. Gere novamente.",
      );
    }
  }
}

// Updates only the progress bar, so polling doesn't re-render the page (and
// wipe text the user may be selecting) every two seconds.
function renderProgress() {
  const { completed, total } = state.batchProgress || {};
  const label = document.getElementById("batch-progress-label");
  const bar = document.getElementById("batch-progress-bar");
  if (!label || !bar || !total) return render();
  label.textContent = `${completed} / ${total}`;
  bar.style.width = `${(completed / total) * 100}%`;
  bar.parentElement.setAttribute("aria-valuenow", String(completed));
}

// Batch processing
async function handleBatchGenerate() {
  const validUrls = state.urls.map((u) => u.trim()).filter((u) => u !== "");

  if (validUrls.length === 0) {
    state.error = "Por favor, insira pelo menos uma URL válida.";
    render();
    return;
  }

  state.isLoading = true;
  state.error = "";
  state.results = [];
  state.merged = null;
  state.optimizedCSS = [];
  state.batchProgress = { completed: 0, total: validUrls.length };
  render();

  try {
    const configs = Object.values(presetConfigs);
    const jobId = `batch_${Date.now()}_${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    state.currentJobId = jobId;

    showToast(
      `Iniciando extração de CSS para ${validUrls.length} URLs...`,
      "info",
    );

    await fetchJson("/api/critical/batch", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        urls: validUrls,
        configs,
        combineDimensions: state.combineDimensions,
        mergeUrls: state.mergeUrls && validUrls.length > 1,
        batchId: jobId,
        excludedSelectors: state.excludedSelectors,
        aggressivePruning: state.aggressivePruning,
        isolateFirstFold: state.isolateFirstFold,
        ignoreHeadInlineStyles: state.ignoreHeadInlineStyles,
        reserveTopAnchorAd: state.reserveTopAnchorAd,
        async: true,
      }),
    });

    const data = await waitForJob(jobId);

    // Results arrive in completion order; keep the order the URLs were typed.
    state.results = [...data.results].sort((a, b) => a.urlIndex - b.urlIndex);
    state.merged = data.merged || null;
    state.batchProgress = null;
    state.lastJobId = data.jobId;

    const { summary } = data;
    showToast(
      `Concluído! ${summary.successfulUrls}/${summary.totalUrls} URLs processadas com sucesso.`,
    );
  } catch (err) {
    state.error = err.message;
    state.batchProgress = null;
    showToast(err.message, "error");
  } finally {
    state.isLoading = false;
    state.currentJobId = null;
    render();
  }
}

// Export functions
function buildHtmlMediaBlock(urlResult) {
  if (!urlResult || !urlResult.configs) return "";

  const mobileConfig = urlResult.configs.find(
    (c) =>
      c.success &&
      (c.config?.device === "mobile" ||
        (c.config?.width && c.config.width < 768)),
  );
  const desktopConfig = urlResult.configs.find(
    (c) =>
      c.success &&
      (c.config?.device === "desktop" ||
        (c.config?.width && c.config.width >= 768)),
  );

  if (mobileConfig && desktopConfig) {
    return `<!-- ======================================================== -->\n<!-- 1. CSS Crítico Mobile (≤991.98px) • ${formatFileSize(
      mobileConfig.gzipSize,
    )} gzip -->\n<!-- ======================================================== -->\n<style media="(max-width: 991.98px)">\n${
      mobileConfig.css
    }\n</style>\n\n<!-- ======================================================== -->\n<!-- 2. CSS Crítico Desktop (≥992px) • ${formatFileSize(
      desktopConfig.gzipSize,
    )} gzip -->\n<!-- ======================================================== -->\n<style media="(min-width: 992px)">\n${
      desktopConfig.css
    }\n</style>`;
  }

  const single = urlResult.configs.find((c) => c.success);
  if (single) {
    return `<style>\n${single.css}\n</style>`;
  }
  return "";
}

async function handleCopyHtmlBlock(urlResult, btn) {
  const block = buildHtmlMediaBlock(urlResult);
  if (!block) return;
  try {
    await navigator.clipboard.writeText(block);
    showToast("Bloco do CSS crítico copiado.");
    if (btn) {
      const origHtml = btn.innerHTML;
      btn.innerHTML = `${icon("check")}<span>Copiado</span>`;
      setTimeout(() => {
        btn.innerHTML = origHtml;
      }, 2000);
    }
  } catch (err) {
    showToast("Falha ao copiar bloco HTML", "error");
  }
}

function handleDownloadHtmlBlock(urlResult) {
  const block = buildHtmlMediaBlock(urlResult);
  if (!block) return;
  const parsedUrl = new URL(urlResult.url);
  const hostname = parsedUrl.hostname.replace(/\./g, "-");
  const pathname = parsedUrl.pathname
    .replace(/[^a-zA-Z0-9]/g, "-")
    .replace(/^-+|-+$/g, "");
  const suffix = urlResult.urls ? "-uniao" : pathname ? `-${pathname}` : "";
  const filename = `critical-block-${hostname}${suffix}.html`;

  const blob = new Blob([block], { type: "text/html" });
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(downloadUrl);
  showToast(`Bloco HTML baixado: ${filename}`);
}

function handleDownloadAll() {
  let downloadCount = 0;
  if (state.merged?.success) {
    handleDownloadHtmlBlock(state.merged);
    downloadCount++;
  }
  state.results.forEach((urlResult) => {
    if (urlResult.success) {
      handleDownloadHtmlBlock(urlResult);
      downloadCount++;
    }
  });

  if (downloadCount > 0) {
    showToast(`${downloadCount} bloco${downloadCount === 1 ? "" : "s"} baixado${downloadCount === 1 ? "" : "s"} (.html)`);
  }
}

function exportBatchResults() {
  const exportData = {
    timestamp: new Date().toISOString(),
    summary: {
      totalUrls: state.results.length,
      successfulUrls: state.results.filter((r) => r.success).length,
      totalConfigs: state.results.reduce((sum, r) => sum + r.configs.length, 0),
      successfulConfigs: state.results.reduce(
        (sum, r) => sum + r.configs.filter((c) => c.success).length,
        0,
      ),
    },
    merged: state.merged,
    results: state.results.map((urlResult) => ({
      url: urlResult.url,
      success: urlResult.success,
      error: urlResult.error,
      processingTime: urlResult.processingTime,
      configs: urlResult.configs.map((configResult) => ({
        name: configResult.config.name,
        device: configResult.config.device,
        width: configResult.config.width,
        height: configResult.config.height,
        success: configResult.success,
        error: configResult.error,
        cssSize: configResult.css.length,
        css: configResult.css,
      })),
    })),
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `critical-css-batch-${
    new Date().toISOString().split("T")[0]
  }.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast("Resultados exportados em JSON");
}

async function handleRetryFailed() {
  if (!state.lastJobId) return;

  state.isLoading = true;
  render();

  try {
    const { jobId } = await fetchJson(
      `/api/critical/batch/${state.lastJobId}/retry`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ async: true }),
      },
    );
    const data = await waitForJob(jobId);
    state.batchProgress = null;

    const retriedByUrl = new Map(data.results.map((r) => [r.url, r]));
    state.results = state.results.map((r) => retriedByUrl.get(r.url) || r);
    state.lastJobId = data.jobId;

    showToast(
      `Reprocessamento: ${data.summary.successfulUrls}/${data.summary.totalUrls} executadas.`,
    );
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    state.isLoading = false;
    render();
  }
}

// Manual capture bookmarklet
// Runs in the user's own browser on the blocked page. Sends the rendered DOM
// plus every stylesheet as a separate entry (so the "ignore <head> <style>"
// option can still be applied server-side), skipping the critical blocks a
// previous run of this tool generated. Tries to POST straight to the local
// backend; when the page's CSP or Chrome's local-network protection blocks
// that, it downloads the capture as a .json file to import in this UI.
function buildBookmarklet() {
  const apiOrigin = `${location.protocol}//${location.hostname}:9001`;
  const code = `
    (function(){
      try {
        var sheets=[]; var skipped=0;
        var generatedMedia={'(max-width:991.98px)':1,'(min-width:992px)':1};
        var rebase=function(css, base){
          if(!base) return css;
          return css.replace(/url\\(\\s*(['"]?)([^'")]+?)\\1\\s*\\)/gi,function(m,q,ref){
            if(/^(data:|blob:|#|[a-z][a-z0-9+.-]*:)/i.test(ref)) return m;
            try{ var r=new URL(ref,base); return 'url('+q+(r.origin===location.origin?r.pathname+r.search+r.hash:r.href)+q+')'; }catch(e){ return m; }
          });
        };
        for (var i=0;i<document.styleSheets.length;i++){
          var sheet=document.styleSheets[i]; var owner=sheet.ownerNode;
          if (owner && owner.tagName==='STYLE' && generatedMedia[(owner.getAttribute('media')||'').replace(/\\s+/g,'').toLowerCase()]) continue;
          try{
            var rules=sheet.cssRules; var t='';
            for (var j=0;j<rules.length;j++) t+=rules[j].cssText+'\\n';
            var media=sheet.media&&sheet.media.mediaText;
            if (media && media!=='all') t='@media '+media+'{'+t+'}';
            sheets.push({css:rebase(t,sheet.href),href:sheet.href||null,inHead:!!(owner&&owner.tagName==='STYLE'&&owner.closest('head'))});
          }catch(e){ skipped++; }
        }
        var clone=document.documentElement.cloneNode(true);
        clone.querySelectorAll('link[rel=stylesheet], style, script').forEach(function(el){el.remove();});
        var capture={url:location.href.split('#')[0],html:'<!DOCTYPE html>'+clone.outerHTML,sheets:sheets,skippedSheets:skipped,capturedAt:new Date().toISOString()};
        var note=skipped?' Atencao: '+skipped+' folha(s) de CSS de outro dominio nao puderam ser lidas.':'';
        var download=function(){
          var a=document.createElement('a');
          a.href=URL.createObjectURL(new Blob([JSON.stringify(capture)],{type:'application/json'}));
          a.download='captura-'+location.hostname+(location.pathname.replace(/[^a-z0-9]+/gi,'-').replace(/-+$/,''))+'.json';
          document.body.appendChild(a); a.click(); a.remove();
          alert('O site bloqueou o envio direto, entao a captura foi BAIXADA como arquivo .json. No ducktools, abra Capturas manuais e solte o arquivo .json.'+note);
        };
        fetch('${apiOrigin}/api/capture',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(capture)})
          .then(function(r){ if(!r.ok) throw new Error('HTTP '+r.status); alert('Pagina capturada e enviada! Volte ao ducktools e gere ou reprocesse esta URL.'+note); })
          .catch(download);
      } catch(e) { alert('Erro ao capturar: '+e.message); }
    })();
  `;
  return "javascript:" + encodeURIComponent(code.replace(/\s+/g, " ").trim());
}

// Imports capture files downloaded by the bookmarklet (fallback path).
async function handleImportCaptures(input) {
  const files = [...(input.files || [])];
  input.value = "";
  let imported = 0;
  for (const file of files) {
    try {
      const capture = JSON.parse(await file.text());
      await fetchJson("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(capture),
      });
      imported++;
    } catch (err) {
      showToast(`Falha ao importar ${file.name}: ${err.message}`, "error");
    }
  }
  if (imported > 0) {
    showToast(`${imported} captura${imported === 1 ? "" : "s"} importada${imported === 1 ? "" : "s"}.`);
    await loadCaptures();
  }
}

async function loadCaptures() {
  try {
    const res = await fetch("/api/capture");
    const data = await res.json();
    state.captures = data.captures || [];
    render();
  } catch (err) {
    console.error("Failed to load captures", err);
  }
}

async function handleDeleteCapture(url) {
  try {
    await fetch("/api/capture", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    await loadCaptures();
    showToast("Captura manual removida");
  } catch (err) {
    showToast("Falha ao remover captura", "error");
  }
}

// -------------------------------------------------------------
// Visual validation (#validacao)
// -------------------------------------------------------------

const BLOCK_POSITIONS = {
  "body-start": "Início do <body> (região de bloco do Drupal)",
  "head-start": "Início do <head>",
  "head-end": "Fim do <head>",
};

const VERDICTS = {
  breaks: {
    label: "Quebra em produção",
    tone: "critical",
    text: "Com o bloco nesta posição, a página final fica diferente da original mesmo depois do CSS completo carregar.",
  },
  shift: {
    label: "Layout shift na 1ª pintura",
    tone: "serious",
    text: "A página final fica igual, mas antes do CSS completo chegar há elementos com tamanho/posição diferentes (CLS).",
  },
  visual: {
    label: "Diferenças visuais na 1ª pintura",
    tone: "warning",
    text: "A página final fica igual e o layout não se mexe; só cores/detalhes mudam até o CSS completo chegar.",
  },
  ok: {
    label: "OK",
    tone: "good",
    text: "Nenhuma diferença na página final nem na primeira dobra.",
  },
  error: { label: "Erro", tone: "critical", text: "" },
};

function setTab(tab) {
  state.tab = tab;
  const hash = TAB_HASHES[tab] || "";
  if (location.hash !== hash) {
    history.replaceState(null, "", hash || location.pathname);
  }
  // No mobile a barra lateral é uma gaveta: fecha ao navegar.
  document.getElementById("app")?.classList.remove("is-side-open");
  render();
  window.scrollTo(0, 0);
}

function openValidation(urlResult, url) {
  if (!urlResult) return;
  state.validation.url = url || urlResult.url;
  state.validation.blockHtml = buildHtmlMediaBlock(urlResult);
  state.validation.report = null;
  state.validation.error = "";
  setTab("validate");
  runValidation();
}

async function runValidation() {
  const v = state.validation;
  if (v.isRunning) return;
  v.url = v.url.trim();
  v.isRunning = true;
  v.error = "";
  v.report = null;
  v.step = "Iniciando...";
  render();

  try {
    const { jobId } = await fetchJson("/api/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: v.url,
        blockHtml: v.blockHtml,
        position: v.position,
      }),
    });

    let failures = 0;
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));
      let job;
      try {
        job = await fetchJson(`/api/validate/${jobId}`);
        failures = 0;
      } catch (err) {
        if (++failures >= MAX_CONSECUTIVE_POLL_FAILURES) throw err;
        continue;
      }
      if (job.status === "completed") {
        v.report = job.report;
        break;
      }
      if (job.status === "failed") throw new Error(job.error);
      v.step = job.step;
      const stepEl = document.getElementById("validation-step");
      if (stepEl) stepEl.textContent = job.step;
    }
    showToast("Validação visual concluída.");
  } catch (err) {
    v.error = err.message;
    showToast(err.message, "error");
  } finally {
    v.isRunning = false;
    render();
  }
}

function downloadValidationReport() {
  const report = state.validation.report;
  if (!report) return;
  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `validacao-${new URL(report.url).hostname}-${new Date()
    .toISOString()
    .slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}


// -------------------------------------------------------------
// Central de configurações (critical.config.json via /api/settings)
// -------------------------------------------------------------

const BROWSER_CHANNELS = [
  ["", "Headless shell do Playwright (padrão, um download só)"],
  ["chromium", "Chromium completo (npx playwright install chromium)"],
  ["chrome", "Google Chrome instalado no sistema"],
  ["msedge", "Microsoft Edge instalado no sistema"],
];

const lines = (list) => (list || []).join("\n");
const fromLines = (text) =>
  String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

function urlPlaceholder() {
  return state.settings.form?.urlPlaceholder || "https://www.example.com/";
}

// Settings values (arrays/objects) -> plain strings the form edits.
function toSettingsForm(values) {
  return {
    ignoredStylesheets: lines(values.ignoredStylesheets),
    ignoredSelectorPatterns: lines(values.ignoredSelectorPatterns),
    defaultExcludedSelectors: lines(values.defaultExcludedSelectors),
    acceptLanguage: values.acceptLanguage || "",
    urlPlaceholder: values.urlPlaceholder || "",
    proxies: Object.entries(values.proxies || {})
      .map(([host, url]) => `${host} = ${url}`)
      .join("\n"),
    browserChannel: values.browser?.channel || "",
    browserLaunchArgs: lines(values.browser?.launchArgs),
    hooksFile: values.hooksFile || "",
  };
}

function fromSettingsForm(form) {
  const proxies = {};
  for (const line of fromLines(form.proxies)) {
    const at = line.indexOf("=");
    if (at === -1) throw new Error(`Proxy sem "=": ${line}`);
    proxies[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return {
    ignoredStylesheets: fromLines(form.ignoredStylesheets),
    ignoredSelectorPatterns: fromLines(form.ignoredSelectorPatterns),
    defaultExcludedSelectors: fromLines(form.defaultExcludedSelectors),
    acceptLanguage: form.acceptLanguage.trim(),
    urlPlaceholder: form.urlPlaceholder.trim(),
    proxies,
    browser: {
      channel: form.browserChannel,
      launchArgs: fromLines(form.browserLaunchArgs),
    },
    hooksFile: form.hooksFile.trim(),
  };
}

function applySettings(data) {
  const previousDefaults = [...defaultExcludedSelectors];
  defaultExcludedSelectors = [...data.values.defaultExcludedSelectors];
  // Only follow the new defaults if the user hasn't edited the list yet.
  if (lines(state.excludedSelectors) === lines(previousDefaults)) {
    state.excludedSelectors = [...defaultExcludedSelectors];
  }
  Object.assign(state.settings, {
    loaded: true,
    file: data.file,
    exists: data.exists,
    defaults: data.defaults,
    form: toSettingsForm(data.values),
  });
}

// Só informativo: sem rede ou sem release, a barra lateral mostra a versão
// em uso e nada mais.
async function loadVersion() {
  try {
    const info = await fetchJson("/api/version");
    state.version = { ...state.version, ...info, current: state.version.current };
    if (state.version.newer) render();
  } catch {
    // sem aviso de versão
  }
}

async function loadSettings() {
  try {
    applySettings(await fetchJson("/api/settings"));
  } catch (error) {
    state.settings.error = `Não foi possível carregar as configurações: ${error.message}`;
  }
  render();
}

function updateSettingsField(field, value) {
  state.settings.form[field] = value;
  state.settings.message = "";
}

function resetSettingsForm() {
  if (!state.settings.defaults) return;
  state.settings.form = toSettingsForm(state.settings.defaults);
  state.settings.message = "Padrões carregados no formulário. Salve para aplicar.";
  state.settings.error = "";
  render();
}

async function saveSettings() {
  const st = state.settings;
  if (st.isSaving || !st.form) return;
  st.isSaving = true;
  st.error = "";
  st.message = "";
  render();
  try {
    const values = fromSettingsForm(st.form);
    const data = await fetchJson("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values }),
    });
    applySettings(data);
    st.message = data.browserRestarted
      ? "Configurações salvas. O navegador será reaberto na próxima captura."
      : "Configurações salvas.";
    showToast("Configurações salvas.");
  } catch (error) {
    st.error = error.message;
  } finally {
    st.isSaving = false;
    render();
  }
}


// -------------------------------------------------------------
// Render: design system ducktools (AppShell, PageHeader, Options,
// CriticalCSS, Tabs, Alert, Toast, Dropzone, EmptyState, Skeleton)
// -------------------------------------------------------------

const NAV = [
  {
    label: "// ferramentas",
    aria: "Ferramentas",
    items: [
      ["generate", "CSS crítico", "code"],
      ["validate", "Validação visual", "split"],
    ],
  },
  {
    label: "// registro",
    aria: "Registro",
    items: [["captures", "Capturas manuais", "history"]],
  },
];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function setExcludedSelectors(text) {
  state.excludedSelectors = fromLines(text);
}

function setCombine(value) {
  state.combineDimensions = value;
  render();
}

function startGenerate() {
  if (state.tab !== "generate") setTab("generate");
  handleBatchGenerate();
}

// ---------- Destaque de sintaxe (só envolve o texto em spans: o que o
// "Copiar" do DS lê com innerText continua idêntico ao gerado) ----------

function highlightCss(css) {
  let out = "";
  let buffer = "";
  const flush = (delimiter) => {
    const text = buffer;
    buffer = "";
    if (!text.trim()) return escapeHtml(text);
    if (delimiter === "{") {
      const cls = text.trim().startsWith("@") ? "tk-key" : "tk-sel";
      return `<span class="${cls}">${escapeHtml(text)}</span>`;
    }
    const colon = text.indexOf(":");
    if (colon === -1) return escapeHtml(text);
    return `<span class="tk-prop">${escapeHtml(text.slice(0, colon))}</span>${escapeHtml(text.slice(colon))}`;
  };
  for (const char of css) {
    if (char === "{" || char === "}" || char === ";") {
      out += flush(char) + char;
    } else {
      buffer += char;
    }
  }
  return out + escapeHtml(buffer);
}

function highlightBlock(html) {
  return html
    .split(/(<!--[\s\S]*?-->|<\/?style[^>]*>)/)
    .map((part) => {
      if (part.startsWith("<!--")) return `<span class="tk-com">${escapeHtml(part)}</span>`;
      if (/^<\/?style/.test(part)) return `<span class="tk-key">${escapeHtml(part)}</span>`;
      return highlightCss(part);
    })
    .join("");
}

// ---------- Casca ----------

function renderSidebar() {
  const link = ([tab, label, iconName]) => {
    const count =
      tab === "captures" && state.captures.length
        ? `<span class="cd-side__count" aria-label="${plural(state.captures.length, "captura", "capturas")}">${state.captures.length}</span>`
        : tab === "validate" && state.validation.isRunning
          ? '<span class="cd-side__count" aria-label="Validação em andamento">…</span>'
          : "";
    return `<a class="cd-side__link" href="${TAB_HASHES[tab] || "#"}" data-action="setTab" data-arg="${tab}"${state.tab === tab ? ' aria-current="page"' : ""}>${icon(iconName)}<span class="cd-side__text">${label}</span>${count}</a>`;
  };

  return `
    <aside class="cd-side" aria-label="Navegação">
      <div class="cd-side__brand">
        <img class="cd-logo-dark" src="${logoDark}" alt="ducktools">
        <img class="cd-logo-light" src="${logoLight}" alt="ducktools">
        <img class="cd-side__brand-mark" src="${logoMark}" alt="ducktools">
      </div>
      ${NAV.map(
        (group) => `
        <nav class="cd-side__group" aria-label="${group.aria}">
          <p class="cd-side__label">${group.label}</p>
          ${group.items.map(link).join("")}
        </nav>`,
      ).join("")}
      <div class="cd-side__foot">
        ${link(["settings", "Configurações", "settings"])}
        ${renderVersion()}
      </div>
    </aside>`;
}

function renderVersion() {
  const v = state.version;
  const update = v.newer
    ? `<a class="dt-version__update" href="${escapeHtml(v.url)}" target="_blank" rel="noopener" title="Veja o que mudou e como atualizar">v${escapeHtml(v.latest)} disponível</a>`
    : "";
  return `<p class="dt-version cd-side__text"><span>v${escapeHtml(v.current)}</span>${update}</p>`;
}

function renderTopbar() {
  const app = document.getElementById("app");
  const expanded = app
    ? !app.classList.contains("is-collapsed") || app.classList.contains("is-side-open")
    : true;
  const theme = document.documentElement.getAttribute("data-theme");
  const validCount = state.urls.filter((u) => u.trim() !== "").length;

  return `
    <header class="cd-top">
      <button class="cd-icon-btn" type="button" data-cd-sidebar-toggle aria-expanded="${expanded}" aria-label="Alternar barra lateral">${icon("sidebar")}</button>
      <span class="dt-crumb"><span class="dt-crumb__root">ducktools</span><span aria-hidden="true">/</span>${PAGE_TITLES[state.tab] || "CSS crítico"}</span>
      <span class="cd-top__spacer"></span>
      <button class="cd-round-btn cd-theme-toggle dt-theme-btn" type="button" data-cd-theme-toggle aria-label="${theme === "light" ? "Usar tema escuro" : "Usar tema claro"}">${icon("sun", "cd-i-sun")}${icon("moon", "cd-i-moon")}</button>
      <button class="cd-btn cd-btn--primary cd-btn--sm" type="button" data-action="startGenerate" ${state.tab === "generate" ? "data-needs-urls" : ""} ${state.isLoading || (state.tab === "generate" && validCount === 0) ? "disabled" : ""}>
        ${icon(state.isLoading ? "clock" : "code")}${state.isLoading ? "Gerando…" : "Gerar"}
      </button>
    </header>`;
}

function renderPageHead({ title, meta = [], actions = "" }) {
  return `
    <div class="cd-page-head">
      <div class="cd-page-head__text">
        <h1 class="cd-page-head__title">${title}</h1>
        ${meta.length ? `<p class="cd-page-head__meta">${meta.map((m) => `<span>${m}</span>`).join("")}</p>` : ""}
      </div>
      ${actions ? `<div class="cd-page-head__actions">${actions}</div>` : ""}
    </div>`;
}

function renderAlert({ tone = "critical", title, text = "", actions = "" }) {
  const iconName = tone === "good" ? "check" : tone === "info" ? "clock" : "alert";
  return `
    <div class="cd-alert cd-alert--${tone}"${tone === "critical" ? ' role="alert"' : ""}>
      <span class="cd-alert__icon">${icon(iconName)}</span>
      <div class="cd-alert__body">
        <p class="cd-alert__title">${title}</p>
        ${text ? `<p class="cd-alert__text">${text}</p>` : ""}
      </div>
      ${actions ? `<div class="cd-alert__actions">${actions}</div>` : ""}
    </div>`;
}

function renderStatus(tone, label) {
  return `<span class="cd-status cd-status--${tone}"><span class="cd-status__dot" aria-hidden="true"></span>${label}</span>`;
}

function renderEmpty({ iconName, title, text, action = "" }) {
  return `
    <div class="cd-empty">
      <span class="cd-empty__art">${icon(iconName)}</span>
      <p class="cd-empty__title">${title}</p>
      <p class="cd-empty__text">${text}</p>
      ${action}
    </div>`;
}

// ---------- CSS crítico (gerar) ----------

function renderUrlsCard() {
  const validCount = state.urls.filter((u) => u.trim() !== "").length;
  const progress = state.batchProgress;

  const list = state.showBatchPaste
    ? `
      <div class="cd-field">
        <label class="cd-field__label" for="batch-paste-textarea">Uma URL por linha</label>
        <textarea id="batch-paste-textarea" class="cd-textarea dt-mono" rows="7" spellcheck="false"
          placeholder="https://www.example.com/pagina-1&#10;https://www.example.com/pagina-2">${escapeHtml(state.urls.filter((u) => u.trim()).join("\n"))}</textarea>
        <p class="cd-field__hint">Linhas vazias são ignoradas. Colar várias linhas num campo também separa as URLs.</p>
      </div>
      <div class="dt-actions">
        <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="toggleBatchPaste">Cancelar</button>
        <button class="cd-btn cd-btn--ink cd-btn--sm" type="button" data-action="applyBatchUrls">${icon("check")}Usar estas URLs</button>
      </div>`
    : `
      <ol class="dt-urls">
        ${state.urls
          .map(
            (url, index) => `
          <li class="dt-url">
            <span class="dt-url__n" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
            <input class="cd-input url-input" type="url" value="${escapeHtml(url)}"
              aria-label="URL ${index + 1}" placeholder="${escapeHtml(urlPlaceholder())}"
              data-bind="url" data-index="${index}" />
            ${
              state.urls.length > 1
                ? `<button class="cd-icon-btn" type="button" data-action="removeUrl" data-arg="${index}" aria-label="Remover URL ${index + 1}">${icon("close")}</button>`
                : '<span class="dt-url__spacer"></span>'
            }
          </li>`,
          )
          .join("")}
      </ol>
      <div class="dt-actions dt-actions--between">
        <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="addUrl">${icon("plus")}Adicionar URL</button>
        ${
          validCount > 0 || state.urls.length > 1
            ? `<button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="clearUrls">${icon("close")}Limpar lista</button>`
            : ""
        }
      </div>`;

  return `
    <section class="cd-card" aria-labelledby="urls-title">
      <div class="cd-card__head">
        <div>
          <h2 class="cd-card__title" id="urls-title">URLs</h2>
          <p class="cd-card__sub" id="valid-urls-count">${validCount} URL${validCount === 1 ? "" : "s"} válida${validCount === 1 ? "" : "s"} para processamento</p>
        </div>
        <div class="cd-card__actions">
          <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="toggleBatchPaste" aria-pressed="${state.showBatchPaste}">
            ${icon(state.showBatchPaste ? "menu" : "plus")}${state.showBatchPaste ? "Uma por campo" : "Colar em lote"}
          </button>
        </div>
      </div>

      ${list}

      ${
        progress
          ? `
        <div class="dt-progress">
          <div class="dt-progress__row">
            <span>Processando com o navegador automatizado…</span>
            <span id="batch-progress-label" class="dt-mono">${progress.completed} / ${progress.total}</span>
          </div>
          <div class="cd-queue__bar dt-progress__bar" role="progressbar" aria-label="Progresso do lote"
            aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.completed}">
            <span id="batch-progress-bar" style="width:${(progress.completed / progress.total) * 100}%"></span>
          </div>
        </div>`
          : ""
      }

      ${state.error ? renderAlert({ title: "Não foi possível gerar", text: escapeHtml(state.error) }) : ""}

      <div class="cd-card__foot">
        <span>Até 3 URLs em paralelo, nunca duas do mesmo domínio.</span>
        <button class="cd-btn cd-btn--primary" type="button" data-action="handleBatchGenerate" data-needs-urls ${state.isLoading || validCount === 0 ? "disabled" : ""}>
          ${
            state.isLoading
              ? `${icon("clock")}Processando ${plural(validCount, "URL", "URLs")}…`
              : `${icon("code")}<span id="generate-label">${generateLabel(validCount)}</span>`
          }
        </button>
      </div>
    </section>`;
}

function renderOptionsCard() {
  const toggle = (key, label, help) => `
    <div class="cd-opts__row">
      <label class="cd-toggle">${label}<input type="checkbox" ${state[key] ? "checked" : ""} data-bind="option" data-field="${key}" /></label>
      <p class="cd-opts__help">${help}</p>
    </div>`;

  return `
    <section class="cd-card" aria-labelledby="opts-title">
      <h2 class="cd-card__title" id="opts-title">Opções</h2>
      <div class="cd-opts">
        <div class="cd-opts__row">
          <span class="cd-opts__label" id="output-mode">Saída</span>
          <div class="cd-segmented" role="group" aria-labelledby="output-mode">
            <button class="cd-segmented__opt" type="button" aria-pressed="${!state.combineDimensions}" data-action="setCombine" data-arg="false">Mobile + desktop</button>
            <button class="cd-segmented__opt" type="button" aria-pressed="${state.combineDimensions}" data-action="setCombine" data-arg="true">Arquivo único</button>
          </div>
          <p class="cd-opts__help">Dois blocos <code>&lt;style media&gt;</code> (recomendado no Drupal) ou uma folha só com a união das viewports, que pesa mais.</p>
        </div>

        <div class="cd-opts__row">
          <span class="cd-opts__label">Viewports da primeira dobra</span>
          <dl class="cd-kv dt-kv">
            ${Object.values(presetConfigs)
              .map(
                (c) => `<dt>${c.device === "mobile" ? "Mobile" : "Desktop"}</dt><dd class="dt-mono">${c.width} × ${c.height} · ${c.device === "mobile" ? "≤ 991,98 px" : "≥ 992 px"}</dd>`,
              )
              .join("")}
          </dl>
          <p class="cd-opts__help">Fixas: viewports intermediárias só incham o bloco.</p>
        </div>

        ${toggle(
          "mergeUrls",
          "Unir as URLs num bloco único",
          "Para páginas do mesmo template com variações (ex.: receita com e sem galeria): junta o crítico de todas num bloco só. Regras que vazariam para outra página saem restritas à página de origem.",
        )}
        ${toggle(
          "aggressivePruning",
          "Poda agressiva de regras",
          "Tira :hover/:active, @media print e variáveis :root sem uso na dobra. Até 60% menos peso.",
        )}
        ${toggle(
          "isolateFirstFold",
          "Isolar a primeira dobra",
          "Não rola a página antes da captura: carrosséis, modais e lazy load de baixo ficam fora do CSS.",
        )}
        ${toggle(
          "ignoreHeadInlineStyles",
          "Ignorar &lt;style&gt; do &lt;head&gt;",
          "Descarta o CSS inline do &lt;head&gt; (ex.: um crítico antigo). Desligue em sites com CSS-in-JS.",
        )}
        ${toggle(
          "reserveTopAnchorAd",
          "Reservar espaço do anúncio do topo",
          "Em páginas com o anúncio âncora do topo do GPT (TOP_ANCHOR), adiciona o padding-top que ele aplica no &lt;body&gt;. Evita CLS; desligue para não reservar o espaço.",
        )}

        <div class="cd-opts__row">
          <label class="cd-opts__label" for="excluded-selectors">Seletores excluídos</label>
          <textarea id="excluded-selectors" class="cd-textarea dt-mono dt-textarea--sm" rows="3" spellcheck="false"
            data-bind="excluded">${escapeHtml(lines(state.excludedSelectors))}</textarea>
          <p class="cd-opts__help">Um por linha. Saem do snapshot e do resultado. O padrão vem das Configurações.</p>
        </div>
      </div>
    </section>`;
}

function renderResultViews(urlResult, urlIndex) {
  const ok = (urlResult.configs || []).filter((c) => c.success);
  const views = [
    {
      key: "block",
      label: "Bloco HTML",
      file: "critical-block.html",
      code: highlightBlock(buildHtmlMediaBlock(urlResult)),
    },
    ...ok.map((c) => {
      const device = c.config?.device || c.config?.name || "css";
      const label = ok.length === 1 ? "Combinado" : device === "mobile" ? "Mobile" : device === "desktop" ? "Desktop" : c.config?.name;
      return {
        key: device,
        label,
        file: `critical-${String(label).toLowerCase()}.css`,
        code: highlightCss(c.css || ""),
      };
    }),
  ];
  const active = views.some((v) => v.key === state.resultTabs[urlIndex])
    ? state.resultTabs[urlIndex]
    : "block";
  const id = (key) => `r${urlIndex}-${key}`;

  return `
    <div class="cd-tabs" role="tablist" aria-label="Saída de ${escapeHtml(urlResult.url)}">
      ${views
        .map(
          (v) => `<button class="cd-tab" role="tab" type="button" id="${id(v.key)}" aria-controls="${id(v.key)}-panel"
            aria-selected="${v.key === active}" ${v.key === active ? "" : 'tabindex="-1"'}
            data-result-tab="${urlIndex}" data-view="${v.key}">${v.label}</button>`,
        )
        .join("")}
    </div>
    ${views
      .map(
        (v) => `
      <div class="cd-tabpanel" role="tabpanel" id="${id(v.key)}-panel" aria-labelledby="${id(v.key)}" tabindex="0" ${v.key === active ? "" : "hidden"}>
        <figure class="cd-code cd-code--out dt-code">
          <div class="cd-code__head">
            <span class="cd-code__lang">${v.file}</span>
            <button class="cd-code__copy" type="button">Copiar</button>
          </div>
          <pre><code>${v.code}</code></pre>
        </figure>
      </div>`,
      )
      .join("")}`;
}

// The page already serves a block from an earlier run that lacks rules the
// new one has: those first-fold elements only get styled when the full CSS
// arrives, which shows up as CLS.
function renderStalePublishedAlert(published) {
  const counts = published.viewports
    .filter((v) => v.missingCount > 0)
    .map((v) => `${escapeHtml(v.label)}: ${v.hasBlock ? `${v.missingCount} de ${v.total}` : "sem bloco"}`)
    .join(" · ");
  const sample = [...new Set(published.viewports.flatMap((v) => v.sample))];
  const examples = sample.length
    ? `<br>Ex.: ${sample.map((sel) => `<code>${escapeHtml(sel)}</code>`).join(", ")}`
    : "";
  return renderAlert({
    tone: "warning",
    title: "Crítico publicado desatualizado",
    text: `O bloco que a página serve hoje não tem seletores da primeira dobra que o novo tem (${counts}). Esses elementos só ganham estilo quando o CSS completo chega e causam CLS. Republique o bloco abaixo.${examples}`,
  });
}

function renderResult(urlResult, urlIndex) {
  const ok = (urlResult.configs || []).filter((c) => c.success);
  let host = urlResult.url;
  try {
    host = new URL(urlResult.url).hostname;
  } catch {}

  const status = urlResult.success
    ? renderStatus("good", "Pronto")
    : urlResult.blocked
      ? renderStatus("serious", "Bloqueado")
      : renderStatus("critical", "Erro");

  const meta = [
    urlResult.processingTime ? formatTime(urlResult.processingTime) : "",
    urlResult.strategy === "manual-capture" ? "via captura manual" : "",
  ].filter(Boolean);

  const sizes = ok
    .map((c) => {
      const device = c.config?.device;
      const label = ok.length === 1 ? "Combinado" : device === "mobile" ? "Mobile" : "Desktop";
      return `<span class="dt-size"><span class="cd-badge cd-badge--mono">${label} · ${formatFileSize(c.gzipSize)} gzip</span>${renderBudgetBadge(c.budget)}</span>`;
    })
    .join("");

  const fixes = (urlResult.pageFixes || [])
    .map(
      (fix) =>
        `<span class="cd-badge ${fix.applied ? "" : "cd-badge--regressed"}" title="${escapeHtml(fix.label)}">${icon(fix.applied ? "wrench" : "alert")}${escapeHtml(fix.id)}</span>`,
    )
    .join("");

  const published = urlResult.published;
  const publishedBadge = !published
    ? ""
    : published.stale
      ? `<span class="cd-badge cd-badge--regressed" title="O bloco publicado na página não tem regras que o novo tem">${icon("history")}publicado desatualizado</span>`
      : `<span class="cd-badge" title="O bloco publicado na página já tem todos os seletores do novo">${icon("check")}publicado em dia</span>`;

  return `
    <article class="dt-result">
      <header class="dt-result__head">
        <div class="dt-result__id">
          <p class="dt-result__host">${escapeHtml(host)}</p>
          <span class="cd-url" title="${escapeHtml(urlResult.url)}">${escapeHtml(urlResult.url)}</span>
          ${meta.length ? `<p class="dt-result__meta">${meta.join(" · ")}</p>` : ""}
        </div>
        ${status}
      </header>

      ${sizes || fixes || publishedBadge ? `<div class="cd-out-meta">${sizes}${fixes}${publishedBadge}</div>` : ""}

      ${published?.stale ? renderStalePublishedAlert(published) : ""}

      ${
        urlResult.error
          ? renderAlert({
              tone: urlResult.blocked ? "warning" : "critical",
              title: urlResult.blocked ? "Página bloqueada" : "Falha ao gerar",
              text: escapeHtml(urlResult.error),
              actions: urlResult.blocked
                ? `<button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="setTab" data-arg="captures">Captura manual</button>`
                : "",
            })
          : ""
      }

      ${
        urlResult.success
          ? `
        ${renderResultViews(urlResult, urlIndex)}
        <div class="dt-actions">
          <button class="cd-btn cd-btn--ink cd-btn--sm copy-html-block-btn" type="button" data-url-index="${urlIndex}">${icon("code")}<span>Copiar bloco</span></button>
          <button class="cd-btn cd-btn--outline cd-btn--sm download-html-block-btn" type="button" data-url-index="${urlIndex}">${icon("download")}Baixar .html</button>
          <button class="cd-btn cd-btn--outline cd-btn--sm validate-block-btn" type="button" data-url-index="${urlIndex}">${icon("split")}Validar visual</button>
        </div>`
          : ""
      }
    </article>`;
}

const urlPath = (url) => {
  try {
    const { pathname } = new URL(url);
    return pathname === "/" ? url : pathname;
  } catch {
    return url;
  }
};

// Seletores restritos ou descartados pela união, iguais nas viewports:
// listados uma vez só.
function mergeChanges(merged, key) {
  const seen = new Map();
  for (const c of merged.configs || []) {
    for (const item of c.merge?.[key] || []) {
      const id = `${item.selector}|${item.scoped || ""}`;
      if (!seen.has(id)) seen.set(id, item);
    }
  }
  return [...seen.values()];
}

function renderMergeAlerts(merged) {
  const scoped = mergeChanges(merged, "scoped");
  const dropped = mergeChanges(merged, "dropped");
  const alerts = [];
  if (scoped.length) {
    const markers = [...new Set(scoped.map((s) => s.marker))];
    alerts.push(
      renderAlert({
        tone: "info",
        title: `${plural(scoped.length, "seletor restrito", "seletores restritos")} à página de origem`,
        text: `Essas regras casariam com elementos de outra página que o CSS dela não estiliza, e ficariam valendo depois do carregamento. Saem condicionadas a ${markers.map((m) => `<code>${escapeHtml(m)}</code>`).join(", ")}.<br>Ex.: ${scoped
          .slice(0, 4)
          .map((s) => `<code>${escapeHtml(s.selector)}</code>`)
          .join(", ")}`,
      }),
    );
  }
  if (dropped.length) {
    alerts.push(
      renderAlert({
        tone: "warning",
        title: `${plural(dropped.length, "seletor descartado", "seletores descartados")}`,
        text: `Vazariam para outra página e nenhuma classe separa as páginas perto do elemento. Sem eles, a página de origem pode ter CLS nesses elementos: valide antes de publicar.<br>${dropped
          .slice(0, 8)
          .map((d) => `<code>${escapeHtml(d.selector)}</code> (vazaria em ${d.pages.map((u) => escapeHtml(urlPath(u))).join(", ")})`)
          .join("<br>")}`,
      }),
    );
  }
  return alerts.join("");
}

function renderMergedResult(merged) {
  const ok = (merged.configs || []).filter((c) => c.success);
  const urls = merged.urls || [];
  const sizes = ok
    .map((c) => {
      const label = ok.length === 1 ? "Combinado" : c.config?.device === "mobile" ? "Mobile" : "Desktop";
      return `<span class="dt-size"><span class="cd-badge cd-badge--mono">${label} · ${formatFileSize(c.gzipSize)} gzip</span>${renderBudgetBadge(c.budget)}</span>`;
    })
    .join("");
  const failure = !merged.success
    ? merged.error || (merged.configs || []).find((c) => c.error)?.error || "Falha ao unir as URLs"
    : (merged.configs || []).find((c) => !c.success)?.error;

  return `
    <article class="dt-result dt-result--merged">
      <header class="dt-result__head">
        <div class="dt-result__id">
          <p class="dt-result__host">${icon("split")}União de ${plural(urls.length, "URL", "URLs")}</p>
          <ul class="dt-merge-urls">
            ${urls.map((u) => `<li><span class="cd-url" title="${escapeHtml(u)}">${escapeHtml(u)}</span></li>`).join("")}
          </ul>
          ${merged.skipped?.length ? `<p class="dt-result__meta">Fora da união (falharam): ${merged.skipped.map((u) => escapeHtml(urlPath(u))).join(", ")}</p>` : ""}
        </div>
        ${merged.success ? renderStatus("good", "Pronto") : renderStatus("critical", "Erro")}
      </header>

      ${sizes ? `<div class="cd-out-meta">${sizes}</div>` : ""}
      ${failure ? renderAlert({ tone: merged.success ? "warning" : "critical", title: "Falha na união", text: escapeHtml(failure) }) : ""}
      ${merged.success ? renderMergeAlerts(merged) : ""}

      ${
        merged.success
          ? `
        ${renderResultViews(merged, "merged")}
        <div class="dt-actions">
          <button class="cd-btn cd-btn--ink cd-btn--sm copy-html-block-btn" type="button" data-url-index="merged">${icon("code")}<span>Copiar bloco</span></button>
          <button class="cd-btn cd-btn--outline cd-btn--sm download-html-block-btn" type="button" data-url-index="merged">${icon("download")}Baixar .html</button>
          ${urls
            .map(
              (u) => `<button class="cd-btn cd-btn--outline cd-btn--sm validate-block-btn" type="button" data-url-index="merged" data-validate-url="${escapeHtml(u)}" title="Validar o bloco único em ${escapeHtml(u)}">${icon("split")}Validar em ${escapeHtml(urlPath(u))}</button>`,
            )
            .join("")}
        </div>`
          : ""
      }
    </article>`;
}

function renderResults() {
  if (state.results.length === 0) {
    if (state.isLoading) {
      return `
        <section class="cd-card" aria-busy="true" aria-label="Carregando resultado">
          <span class="cd-skel" style="height:14px;width:30%"></span>
          <span class="cd-skel" style="height:24px;width:55%"></span>
          <span class="cd-skel" style="height:180px"></span>
        </section>`;
    }
    return `
      <section class="cd-card">
        ${renderEmpty({
          iconName: "code",
          title: "Nenhum CSS crítico gerado ainda",
          text: "Informe as URLs e clique em Gerar. Cada página sai com um bloco mobile e um desktop, prontos para colar no Drupal.",
        })}
      </section>`;
  }

  const successfulUrls = state.results.filter((r) => r.success).length;
  const failed = state.results.length - successfulUrls;

  return `
    <section class="cd-card" id="results-section" aria-labelledby="results-title">
      <div class="cd-card__head">
        <div>
          <h2 class="cd-card__title" id="results-title">Resultado</h2>
          <p class="cd-card__sub">${successfulUrls} de ${plural(state.results.length, "URL processada", "URLs processadas")}${failed ? ` · ${plural(failed, "falha", "falhas")}` : ""}</p>
        </div>
        <div class="cd-card__actions">
          ${
            failed && state.lastJobId
              ? `<button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="handleRetryFailed" ${state.isLoading ? "disabled" : ""}>${icon("refresh")}Reprocessar falhas</button>`
              : ""
          }
          <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="exportBatchResults">${icon("download")}JSON</button>
          <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="handleDownloadAll" ${successfulUrls === 0 ? "disabled" : ""}>${icon("download")}Baixar todos (.html)</button>
        </div>
      </div>
      <div class="dt-results">
        ${state.merged ? renderMergedResult(state.merged) : ""}
        ${state.results.map(renderResult).join("")}
      </div>
    </section>

    <section class="cd-card" aria-labelledby="howto-title">
      <h2 class="cd-card__title" id="howto-title">Como aplicar no Drupal</h2>
      <ol class="dt-steps">
        <li>Crie ou edite um bloco personalizado (ex.: <em>CSS crítico</em>).</li>
        <li>Use o formato de texto <strong>Full HTML</strong>, para aceitar <code>&lt;style&gt;</code>.</li>
        <li>Cole o bloco e posicione no topo da página. Confira antes na <a href="#validacao" data-action="setTab" data-arg="validate">Validação visual</a>.</li>
        <li>Carregue o CSS completo de forma assíncrona (<code>rel="preload"</code> + <code>onload</code>): o bloco segura a primeira pintura sem layout shift.</li>
      </ol>
    </section>`;
}

function renderGeneratePage() {
  return `
    ${renderPageHead({
      title: "CSS crítico",
      meta: [
        `${icon("monitor")}Mobile 393 × 852 · Desktop 1920 × 1080`,
        `Teto de 14,6 KB gzip por viewport`,
        state.combineDimensions ? "Arquivo único" : "Blocos <code>&lt;style media&gt;</code>",
        ...(state.mergeUrls ? ["União das URLs"] : []),
      ],
    })}
    <div class="cd-grid cd-grid--main">
      ${renderUrlsCard()}
      ${renderOptionsCard()}
    </div>
    ${renderResults()}`;
}

// ---------- Validação visual ----------

function renderVerdictBadge(verdict) {
  const v = VERDICTS[verdict] || VERDICTS.error;
  return renderStatus(v.tone, v.label);
}

function renderDiffGroups(groups, emptyText) {
  if (!groups || groups.length === 0) {
    return emptyText ? `<p class="dt-help">${emptyText}</p>` : "";
  }
  return `
    <div class="cd-table-wrap">
      <table class="cd-table dt-diff">
        <caption class="cd-sr">Diferenças de estilo computado</caption>
        <thead>
          <tr>
            <th scope="col" class="is-num">Qtd.</th>
            <th scope="col">Elemento</th>
            <th scope="col">Propriedade</th>
            <th scope="col">Original</th>
            <th scope="col">Com o bloco</th>
          </tr>
        </thead>
        <tbody>
          ${groups
            .map(
              (g) => `
            <tr>
              <td class="is-num">${g.count}×</td>
              <td class="dt-mono" title="${escapeHtml(g.path)}">${escapeHtml(g.element)}</td>
              <td class="dt-mono">${escapeHtml(g.prop)}${g.kind === "layout" ? ' <span class="cd-badge">layout</span>' : ""}</td>
              <td class="dt-mono dt-before">${escapeHtml(g.before)}</td>
              <td class="dt-mono dt-after">${escapeHtml(g.after)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
}

function renderViewportReport(result, productionPosition) {
  const { viewport } = result;
  const head = `
    <header class="dt-result__head">
      <div class="dt-result__id">
        <p class="dt-result__host">${icon("monitor")}${viewport.name === "mobile" ? "Mobile" : viewport.name === "desktop" ? "Desktop" : escapeHtml(viewport.name)}</p>
        <p class="dt-result__meta dt-mono">${viewport.width} × ${viewport.height}</p>
      </div>
      ${renderVerdictBadge(result.verdict)}
    </header>`;

  if (result.verdict === "error") {
    return `<article class="dt-result">${head}${renderAlert({ title: "Não foi possível validar", text: escapeHtml(result.error) })}</article>`;
  }

  const fc = result.finalCascade;
  const fp = result.firstPaint;
  const safePositions = Object.keys(BLOCK_POSITIONS).filter((p) => fc[p]?.diffCount === 0);
  const prodBreaks = fc[productionPosition].diffCount > 0;

  return `
    <article class="dt-result">
      ${head}
      <p class="dt-help">${VERDICTS[result.verdict].text}${
        result.removedOldBlocks
          ? ` ${plural(result.removedOldBlocks, "bloco crítico antigo da página foi removido", "blocos críticos antigos da página foram removidos")} para o teste.`
          : ""
      }</p>

      <div class="dt-test">
        <h3 class="dt-h3">Teste B · Página final, depois de todo o CSS</h3>
        <p class="dt-help">O bloco fica no HTML para sempre. Se vier depois das folhas completas no cascade, pode sobrescrever regras e quebrar a página.</p>
        <ul class="dt-positions">
          ${Object.entries(BLOCK_POSITIONS)
            .map(([pos, label]) => {
              const n = fc[pos].diffCount;
              return `
            <li class="dt-pos"${pos === productionPosition ? ' aria-current="true"' : ""}>
              ${n === 0 ? renderStatus("good", "Seguro") : renderStatus("critical", plural(n, "diferença", "diferenças"))}
              <span class="dt-pos__label">${escapeHtml(label)}</span>
              ${pos === productionPosition ? '<span class="dt-pos__chosen">posição escolhida</span>' : ""}
            </li>`;
            })
            .join("")}
        </ul>
        ${
          prodBreaks && safePositions.length > 0
            ? renderAlert({
                tone: "warning",
                title: "Quebra só na posição escolhida",
                text: `Em <strong>${safePositions.map((p) => escapeHtml(BLOCK_POSITIONS[p])).join(" / ")}</strong> o bloco não altera a página. Mude onde ele é impresso no Drupal, ou remova o bloco depois que o CSS completo carregar.`,
              })
            : prodBreaks
              ? renderAlert({
                  title: "Quebra em qualquer posição",
                  text: "Alguma regra do CSS crítico tem prioridade (especificidade ou <code>!important</code>) sobre a original. Ajuste os seletores excluídos ou remova o bloco depois que o CSS completo carregar.",
                })
              : ""
        }
        ${prodBreaks ? renderDiffGroups(fc[productionPosition].groups, "") : ""}
      </div>

      <div class="dt-test">
        <h3 class="dt-h3">Teste A · Primeira pintura, só com o CSS crítico</h3>
        <p class="dt-help">O que o visitante vê antes das folhas completas chegarem.</p>
        <div class="cd-out-meta">
          <span class="cd-badge cd-badge--mono">${fp.counts.layout} de layout</span>
          <span class="cd-badge cd-badge--mono">${plural(fp.movedCount, "elemento muda", "elementos mudam")} de lugar</span>
          <span class="cd-badge cd-badge--mono">${fp.counts.visual} visuais</span>
          <span class="cd-badge cd-badge--mono" title="Fundos SVG/data URI removidos de propósito pelo gerador; chegam com o CSS completo">${fp.counts.expected} esperadas</span>
          <span class="cd-badge cd-badge--mono">${fp.pixelDiff.percent}% dos pixels</span>
        </div>
        ${renderDiffGroups(fp.groups, "Nenhuma diferença de estilo na primeira dobra.")}
        <div class="dt-shots">
          ${[
            ["Original (CSS completo)", result.screenshots.original],
            ["1ª pintura (só o crítico)", result.screenshots.firstPaint],
            [`Diferença · ${fp.pixelDiff.percent}%`, result.screenshots.diff],
          ]
            .map(
              ([label, b64]) => `
            <figure class="dt-shot">
              <img src="data:image/jpeg;base64,${b64}" alt="${label}" loading="lazy" />
              <figcaption>${label}</figcaption>
            </figure>`,
            )
            .join("")}
        </div>
        <p class="dt-help">Fontes web também chegam com o CSS completo, então diferenças de texto nas imagens são normais. A tabela compara estilos computados e é a referência mais precisa.</p>
      </div>
    </article>`;
}

function renderValidationTab() {
  const v = state.validation;
  return `
    ${renderPageHead({
      title: "Validação visual",
      meta: [`${icon("monitor")}Mobile e desktop`, "3 posições do bloco testadas", "Estilo computado + pixels"],
    })}

    <section class="cd-card" aria-labelledby="validate-title">
      <div class="cd-card__head">
        <div>
          <h2 class="cd-card__title" id="validate-title">Bloco a validar</h2>
          <p class="cd-card__sub">Injeta o bloco na página real e compara cada elemento com a original. Se a página final mudar, o bloco quebra o site.</p>
        </div>
      </div>
      <div class="cd-form">
        <div class="cd-field">
          <label class="cd-field__label" for="v-url">URL da página</label>
          <input class="cd-input" id="v-url" type="url" value="${escapeHtml(v.url)}" data-bind="validation" data-field="url"
            placeholder="${escapeHtml(urlPlaceholder())}" />
          <p class="cd-field__hint">Domínio atrás de WAF/anti-bot? Valide pela homologação/staging sem WAF.</p>
        </div>
        <div class="cd-field">
          <label class="cd-field__label" for="v-block">Bloco HTML do CSS crítico</label>
          <textarea class="cd-textarea dt-mono" id="v-block" rows="8" spellcheck="false" data-bind="validation" data-field="blockHtml"
            placeholder='<style media="(max-width: 991.98px)">…</style>'>${escapeHtml(v.blockHtml)}</textarea>
          <p class="cd-field__hint">Vem preenchido pelo "Validar visual" de cada resultado, ou cole um bloco já publicado.</p>
        </div>
        <div class="cd-field">
          <label class="cd-field__label" for="v-pos">Onde o bloco fica em produção</label>
          <select class="cd-select dt-select" id="v-pos" data-bind="validation" data-field="position">
            ${Object.entries(BLOCK_POSITIONS)
              .map(([pos, label]) => `<option value="${pos}" ${v.position === pos ? "selected" : ""}>${escapeHtml(label)}</option>`)
              .join("")}
          </select>
          <p class="cd-field__hint">As três posições são testadas; esta define o veredito e o Teste A.</p>
        </div>
        <div class="dt-actions">
          <button class="cd-btn cd-btn--primary" type="button" data-action="runValidation" ${v.isRunning ? "disabled" : ""}>
            ${icon(v.isRunning ? "clock" : "split")}${v.isRunning ? "Validando…" : "Validar bloco"}
          </button>
          ${v.isRunning ? `<span class="dt-step" role="status" id="validation-step">${escapeHtml(v.step)}</span>` : ""}
        </div>
        ${v.error ? renderAlert({ title: "A validação falhou", text: escapeHtml(v.error) }) : ""}
      </div>
    </section>

    ${
      v.report
        ? `
      <section class="cd-card" aria-labelledby="report-title">
        <div class="cd-card__head">
          <div>
            <h2 class="cd-card__title" id="report-title">Resultado</h2>
            <p class="cd-card__sub"><span class="cd-url">${escapeHtml(v.report.url)}</span></p>
          </div>
          <div class="cd-card__actions">
            <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-action="downloadValidationReport">${icon("download")}Relatório (.json)</button>
          </div>
        </div>
        <div class="dt-results">
          ${v.report.results.map((r) => renderViewportReport(r, v.report.position)).join("")}
        </div>
      </section>`
        : v.isRunning
          ? `<section class="cd-card" aria-busy="true" aria-label="Validando"><span class="cd-skel" style="height:14px;width:30%"></span><span class="cd-skel" style="height:120px"></span><span class="cd-skel" style="height:220px"></span></section>`
          : ""
    }`;
}

// ---------- Capturas manuais ----------

function renderCapturesTab() {
  const captures = state.captures;
  return `
    ${renderPageHead({
      title: "Capturas manuais",
      meta: ["Para páginas atrás de WAF / anti-bot (Akamai, Cloudflare, Datadome)"],
    })}

    <div class="cd-grid cd-grid--main">
      <section class="cd-card" aria-labelledby="bookmarklet-title">
        <h2 class="cd-card__title" id="bookmarklet-title">Capturar pelo seu navegador</h2>
        <ol class="dt-steps">
          <li>Arraste o botão abaixo para a barra de favoritos.</li>
          <li>Abra a página bloqueada no seu navegador de sempre e clique no favorito.</li>
          <li>A captura chega aqui sozinha. Se o site barrar o envio, ela é baixada como <code>.json</code>: solte o arquivo ao lado.</li>
          <li>Na próxima geração, se o acesso automático àquela URL for bloqueado, a captura é usada no lugar.</li>
        </ol>
        <div class="dt-actions">
          <a class="cd-btn cd-btn--outline cd-btn--sm dt-bookmarklet" href="${buildBookmarklet()}" data-action="noop" title="Arraste para a barra de favoritos">${icon("download")}Capturar página crítica</a>
        </div>
        <p class="dt-help">Melhor ainda, quando existir: gere a partir de um ambiente sem WAF (homologação/staging). Os caminhos de imagens do próprio site saem relativos (<code>/themes/…</code>), então o bloco funciona em produção.</p>
      </section>

      <div class="cd-drop" id="capture-drop">
        <span class="cd-drop__icon">${icon("upload")}</span>
        <p class="cd-drop__title">Solte capturas .json aqui</p>
        <p class="cd-drop__hint">Arquivos baixados pelo favorito · vários de uma vez</p>
        <button class="cd-btn cd-btn--outline cd-btn--sm" type="button" data-cd-pick>Escolher arquivos</button>
        <label class="cd-sr" for="capture-files">Capturas (.json)</label>
        <input id="capture-files" type="file" accept=".json,application/json" multiple>
      </div>
    </div>

    <section class="cd-card" aria-labelledby="captures-title">
      <div class="cd-card__head">
        <div>
          <h2 class="cd-card__title" id="captures-title">Páginas capturadas</h2>
          <p class="cd-card__sub">${captures.length ? plural(captures.length, "captura salva", "capturas salvas") : "Nenhuma captura salva"}</p>
        </div>
      </div>
      ${
        captures.length
          ? `
        <ul class="cd-queue">
          ${captures
            .map(
              (capture) => `
            <li class="cd-queue__item">
              <span class="cd-queue__type" aria-hidden="true">json</span>
              <div style="min-width:0">
                <p class="cd-queue__name" title="${escapeHtml(capture.url)}">${escapeHtml(capture.url)}</p>
                <p class="cd-queue__sizes">${capture.capturedAt ? `capturada em ${new Date(capture.capturedAt).toLocaleString("pt-BR")}` : "data desconhecida"}</p>
              </div>
              <span class="cd-badge cd-badge--mono">${formatFileSize(capture.size)}</span>
              <button class="cd-icon-btn delete-capture-btn" type="button" data-url="${escapeHtml(capture.url)}" aria-label="Excluir captura de ${escapeHtml(capture.url)}">${icon("close")}</button>
            </li>`,
            )
            .join("")}
        </ul>`
          : renderEmpty({
              iconName: "history",
              title: "Nada capturado ainda",
              text: "As páginas que você capturar pelo favorito aparecem aqui e entram na geração quando o acesso automático for bloqueado.",
            })
      }
    </section>`;
}

// ---------- Configurações ----------

function renderSettingsField({ field, label, help, rows = 0, placeholder = "", mono = true }) {
  const value = escapeHtml(state.settings.form[field]);
  const id = `set-${field}`;
  const common = `id="${id}" data-bind="setting" data-field="${field}" spellcheck="false" placeholder="${escapeHtml(placeholder)}"`;
  const input = rows
    ? `<textarea class="cd-textarea dt-textarea--sm ${mono ? "dt-mono" : ""}" rows="${rows}" ${common}>${value}</textarea>`
    : `<input class="cd-input ${mono ? "dt-mono" : ""}" type="text" value="${value}" ${common} />`;
  return `
    <div class="cd-field">
      <label class="cd-field__label" for="${id}">${label}</label>
      ${input}
      <p class="cd-field__hint">${help}</p>
    </div>`;
}

function renderSettingsGroup(title, description, fields) {
  return `
    <section class="cd-card">
      <div class="cd-card__head">
        <div>
          <h2 class="cd-card__title">${title}</h2>
          <p class="cd-card__sub">${description}</p>
        </div>
      </div>
      <div class="cd-form">${fields}</div>
    </section>`;
}

function renderSettingsTab() {
  const st = state.settings;
  const head = renderPageHead({
    title: "Configurações",
    meta: [
      `${icon("settings")}<span class="dt-mono">${escapeHtml(st.file || "critical.config.json")}</span>`,
      "Fora do git",
      "Vale a partir da próxima geração",
    ],
  });

  if (!st.form) {
    return `${head}
      ${
        st.error
          ? renderAlert({ title: "Configurações indisponíveis", text: escapeHtml(st.error) })
          : `<section class="cd-card" aria-busy="true" aria-label="Carregando"><span class="cd-skel" style="height:14px;width:30%"></span><span class="cd-skel" style="height:48px"></span><span class="cd-skel" style="height:48px"></span></section>`
      }`;
  }

  const channelOptions = BROWSER_CHANNELS.map(
    ([value, label]) =>
      `<option value="${value}" ${st.form.browserChannel === value ? "selected" : ""}>${escapeHtml(label)}</option>`,
  ).join("");

  return `
    ${head}
    ${
      st.loaded && !st.exists
        ? renderAlert({
            tone: "info",
            title: "Nenhum arquivo salvo ainda",
            text: "Os valores abaixo são os padrões. Salve para criar o arquivo.",
          })
        : ""
    }

    <div class="cd-grid cd-grid--2 dt-settings">
      ${renderSettingsGroup(
        "Filtros do CSS crítico",
        "O que nunca deve entrar no bloco gerado.",
        [
          renderSettingsField({
            field: "ignoredStylesheets",
            label: "Folhas de estilo ignoradas",
            help: "Um trecho de URL por linha. Folhas cuja URL contém o trecho ficam fora (print, widgets de terceiros). Não ignore bibliotecas de ícones: elas definem o tamanho dos ícones, e as referências a SVG já saem do resultado.",
            rows: 5,
            placeholder: "print.css\nchat-widget.css",
          }),
          renderSettingsField({
            field: "ignoredSelectorPatterns",
            label: "Padrões de seletores ignorados (RegExp)",
            help: "Uma expressão regular por linha, sem diferenciar maiúsculas. Todo seletor do resultado que casar sai.",
            rows: 4,
            placeholder: "^\\.social-feed\n#chat-widget",
          }),
          renderSettingsField({
            field: "defaultExcludedSelectors",
            label: "Seletores excluídos por padrão",
            help: "Um por linha. Pré-preenchem as Opções do CSS crítico: os elementos saem do snapshot e as regras deles do resultado.",
            rows: 4,
            placeholder: ".modal\n#cookie-banner",
          }),
        ].join(""),
      )}

      <div class="dt-stack">
        ${renderSettingsGroup(
          "Acesso às páginas",
          "Como o navegador visita os sites.",
          [
            renderSettingsField({
              field: "acceptLanguage",
              label: "Accept-Language",
              help: "Enviado em todas as visitas. Use o idioma do mercado do site. Vazio usa o padrão do navegador.",
              placeholder: "pt-BR,pt;q=0.9,en;q=0.8",
            }),
            renderSettingsField({
              field: "proxies",
              label: "Proxies por domínio",
              help: "Uma linha por domínio: <code>hostname = http://usuario:senha@host:porta</code>. Usados quando o acesso direto é bloqueado. Senhas aparecem mascaradas; mantenha <code>********</code> para não alterar.",
              rows: 3,
              placeholder: "www.example.com = http://user:pass@proxy-host:8080",
            }),
            renderSettingsField({
              field: "urlPlaceholder",
              label: "URL de exemplo",
              help: "Texto de exemplo dos campos de URL.",
              placeholder: "https://www.example.com/",
            }),
          ].join(""),
        )}

        ${renderSettingsGroup(
          "Navegador",
          "Mudanças aqui reabrem o navegador na próxima captura.",
          `
            <div class="cd-field">
              <label class="cd-field__label" for="set-browserChannel">Navegador das capturas</label>
              <select class="cd-select" id="set-browserChannel" data-bind="setting" data-field="browserChannel">${channelOptions}</select>
              <p class="cd-field__hint">O padrão é o mesmo navegador que o critical usa para renderizar: um download só.</p>
            </div>
            ${renderSettingsField({
              field: "browserLaunchArgs",
              label: "Flags extras do Chromium",
              help: "Uma flag por linha, ex.: <code>--lang=pt-BR</code>.",
              rows: 3,
            })}
            ${renderSettingsField({
              field: "hooksFile",
              label: "Arquivo de hooks do navegador",
              help: "Módulo ES opcional, relativo à raiz do projeto (ver README). Arquivo ausente = sem hooks. A pasta <code>local/</code> fica fora do git.",
              placeholder: "local/browser-hooks.js",
            })}
          `,
        )}
      </div>
    </div>

    ${st.error ? renderAlert({ title: "Não foi possível salvar", text: escapeHtml(st.error) }) : ""}

    <div class="dt-actions dt-actions--bar">
      <button class="cd-btn cd-btn--primary" type="button" data-action="saveSettings" ${st.isSaving ? "disabled" : ""}>
        ${icon(st.isSaving ? "clock" : "check")}${st.isSaving ? "Salvando…" : "Salvar configurações"}
      </button>
      <button class="cd-btn cd-btn--outline" type="button" data-action="resetSettingsForm">${icon("refresh")}Restaurar padrões</button>
      ${st.message ? `<span role="status">${renderStatus("good", escapeHtml(st.message))}</span>` : ""}
    </div>`;
}

// ---------- Página ----------

const PAGE_TITLES = {
  generate: "CSS crítico",
  validate: "Validação visual",
  captures: "Capturas manuais",
  settings: "Configurações",
};

function renderPage() {
  switch (state.tab) {
    case "validate":
      return renderValidationTab();
    case "captures":
      return renderCapturesTab();
    case "settings":
      return renderSettingsTab();
    default:
      return renderGeneratePage();
  }
}

function render() {
  const app = document.getElementById("app");
  if (!app) return;
  app.innerHTML = `
    ${renderSidebar()}
    ${renderTopbar()}
    <main class="cd-main" id="conteudo" tabindex="-1">${renderPage()}</main>`;
  document.title = `${PAGE_TITLES[state.tab] || "CSS crítico"} · ducktools`;
}

// Eventos por delegação, sem handlers inline: a CSP do helmet
// (script-src-attr 'none') os bloquearia quando a UI é servida pelo Express.
// Botões declaram data-action (+ data-arg); campos declaram data-bind.
const ACTIONS = {
  addUrl,
  clearUrls,
  toggleBatchPaste,
  applyBatchUrls: () =>
    applyBatchUrls(document.getElementById("batch-paste-textarea")?.value || ""),
  removeUrl: (arg) => removeUrl(Number(arg)),
  startGenerate,
  handleBatchGenerate,
  handleRetryFailed,
  handleDownloadAll,
  exportBatchResults,
  setTab: (arg) => setTab(arg),
  setCombine: (arg) => setCombine(arg === "true"),
  runValidation,
  downloadValidationReport,
  saveSettings,
  resetSettingsForm,
  noop: () => {},
};

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || el.disabled) return;
  const action = ACTIONS[el.dataset.action];
  if (!action) return;
  if (el.tagName === "A") event.preventDefault();
  action(el.dataset.arg);
});

function bindValue(el) {
  switch (el.dataset.bind) {
    case "url":
      return updateUrl(Number(el.dataset.index), el.value);
    case "excluded":
      return setExcludedSelectors(el.value);
    case "option":
      state[el.dataset.field] = el.checked;
      return;
    case "validation":
      state.validation[el.dataset.field] = el.value;
      return;
    case "setting":
      return updateSettingsField(el.dataset.field, el.value);
  }
}

document.addEventListener("input", (event) => {
  if (event.target.dataset?.bind) bindValue(event.target);
});
document.addEventListener("change", (event) => {
  if (event.target.dataset?.bind) bindValue(event.target);
});

// Campos de URL: Enter adiciona outra; colar várias linhas separa as URLs.
document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.dataset?.bind === "url") {
    event.preventDefault();
    addUrl();
  }
});
document.addEventListener("paste", (event) => {
  if (event.target.dataset?.bind === "url") {
    handlePasteUrls(event, Number(event.target.dataset.index));
  }
});

// Ações dos resultados e das capturas por delegação: os botões são recriados
// a cada render.
document.addEventListener("click", (event) => {
  const target = event.target;
  const byIndex = (selector) => {
    const btn = target.closest(selector);
    if (!btn) return null;
    const index = btn.dataset.urlIndex;
    return [btn, index === "merged" ? state.merged : state.results[index]];
  };

  let hit = byIndex(".copy-html-block-btn");
  if (hit) return handleCopyHtmlBlock(hit[1], hit[0]);
  hit = byIndex(".download-html-block-btn");
  if (hit) return handleDownloadHtmlBlock(hit[1]);
  hit = byIndex(".validate-block-btn");
  if (hit) return openValidation(hit[1], hit[0].dataset.validateUrl);

  const del = target.closest(".delete-capture-btn");
  if (del) return handleDeleteCapture(del.dataset.url);

  // O cd-ui.js copia o <pre>; aqui só o aviso.
  if (target.closest(".cd-code__copy")) return showToast("Código copiado.");

  // O cd-dash.js troca a aba; guardamos qual, para sobreviver ao próximo render.
  const tab = target.closest("[data-result-tab]");
  if (tab) state.resultTabs[tab.dataset.resultTab] = tab.dataset.view;
});

document.addEventListener("keydown", (event) => {
  const tab = event.target.closest?.("[data-result-tab]");
  if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  // cd-dash.js move o foco para a nova aba; registramos depois dele.
  setTimeout(() => {
    const current = document.activeElement?.closest?.("[data-result-tab]");
    if (current) state.resultTabs[current.dataset.resultTab] = current.dataset.view;
  });
});

// Área de upload do DS (cd-tools.js): soltar ou escolher arquivos dispara cd:files.
document.addEventListener("cd:files", (event) => {
  if (event.target.closest?.("#capture-drop")) {
    handleImportCaptures({ files: event.detail.files });
  }
});

// Initialization
render();
loadCaptures();
loadSettings();
loadVersion();

// Para depurar no console do navegador.
Object.assign(window, { state, render });

window.addEventListener("hashchange", () => {
  const tab = tabFromHash();
  if (tab !== state.tab) {
    state.tab = tab;
    render();
  }
});
