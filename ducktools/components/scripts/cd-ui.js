/* codeduck — comportamento dos componentes (tema e menu mobile). Sem dependências.
   No Astro: importe uma vez no layout, num script com import '../scripts/cd-ui.js'.
   Funciona com ou sem <ClientRouter /> (View Transitions): reaplica tudo em astro:page-load. */
(function () {
  var root = document.documentElement;
  var KEY = 'cd-theme';
  var mq = window.matchMedia('(prefers-color-scheme: light)');

  /* ---------- Tema ---------- */
  function stored() { try { return localStorage.getItem(KEY) || 'dark'; } catch (e) { return 'dark'; } }
  function resolve(pref) { return pref === 'system' ? (mq.matches ? 'light' : 'dark') : pref; }
  function syncTheme() {
    var pref = root.getAttribute('data-theme-pref') || stored();
    var theme = root.getAttribute('data-theme');
    document.querySelectorAll('[data-cd-theme-set]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-cd-theme-set') === pref ? 'true' : 'false');
    });
    document.querySelectorAll('[data-cd-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro');
    });
  }
  function applyTheme(pref, animate) {
    if (animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('cd-theme-anim');
      setTimeout(function () { root.classList.remove('cd-theme-anim'); }, 350);
    }
    root.setAttribute('data-theme', resolve(pref));
    root.setAttribute('data-theme-pref', pref);
    try { localStorage.setItem(KEY, pref); } catch (e) {}
    syncTheme();
  }

  /* ---------- Menu mobile (gaveta) ---------- */
  var FOCUSABLE = 'a[href], button:not([disabled]), summary, input, select, textarea, [tabindex]:not([tabindex="-1"])';
  var openDrawer = null;

  function visible(el) { return el.offsetParent !== null || el === document.activeElement; }
  function drawerOf(btn) { return document.getElementById(btn.getAttribute('aria-controls')); }
  function triggerOf(drawer) { return document.querySelector('[data-cd-drawer-open][aria-controls="' + drawer.id + '"]'); }

  function open(drawer, trigger) {
    if (openDrawer) close(openDrawer);
    drawer._return = trigger || document.activeElement;
    drawer.removeAttribute('inert');
    drawer.classList.add('is-open');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
    root.classList.add('cd-scroll-lock');
    openDrawer = drawer;
    setTimeout(function () {
      var c = drawer.querySelector('[data-cd-drawer-close]') || drawer.querySelector(FOCUSABLE);
      if (c) c.focus();
    }, 80);
  }
  function close(drawer, restoreFocus) {
    drawer.classList.remove('is-open');
    drawer.setAttribute('inert', '');
    var t = triggerOf(drawer);
    if (t) t.setAttribute('aria-expanded', 'false');
    root.classList.remove('cd-scroll-lock');
    openDrawer = null;
    var back = drawer._return || t;
    if (restoreFocus !== false && back && back.focus) back.focus();
    drawer._return = null;
  }

  /* Delegação: funciona em páginas trocadas por View Transitions sem rebind. */
  document.addEventListener('click', function (e) {
    var set = e.target.closest('[data-cd-theme-set]');
    if (set) { applyTheme(set.getAttribute('data-cd-theme-set'), true); return; }
    var tog = e.target.closest('[data-cd-theme-toggle]');
    if (tog) { applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true); return; }
    var op = e.target.closest('[data-cd-drawer-open]');
    if (op) { var d = drawerOf(op); if (d) open(d, op); return; }
    var cl = e.target.closest('[data-cd-drawer-close]');
    if (cl && openDrawer) { close(openDrawer); return; }
    var link = e.target.closest('.cd-drawer a[href]');
    if (link && openDrawer) { close(openDrawer, false); /* navegou: não devolve o foco ao botão */ }

    /* Chips de filtro e seletor segmentado: um ativo por grupo.
       Dispara "cd:select" no grupo com detail = { value } para a página filtrar. */
    var pick = e.target.closest('.cd-chips[role="group"] .cd-chip, .cd-segmented .cd-segmented__opt');
    if (pick) {
      var group = pick.closest('[role="group"], .cd-segmented');
      group.querySelectorAll('.cd-chip, .cd-segmented__opt').forEach(function (x) {
        x.setAttribute('aria-pressed', x === pick ? 'true' : 'false');
      });
      group.dispatchEvent(new CustomEvent('cd:select', { bubbles: true, detail: { value: pick.value || pick.getAttribute('data-value') || pick.textContent.trim() } }));
      return;
    }

    /* Carrossel: botões com data-cd-scroll="prev|next" e aria-controls apontando para a trilha. */
    var sc = e.target.closest('[data-cd-scroll]');
    if (sc) {
      var track = document.getElementById(sc.getAttribute('aria-controls'));
      if (track) {
        var card = track.firstElementChild;
        var step = card ? card.getBoundingClientRect().width + 28 : 400;
        track.scrollBy({ left: sc.getAttribute('data-cd-scroll') === 'prev' ? -step : step, behavior: 'smooth' });
      }
      return;
    }

    /* Copiar código */
    var cp = e.target.closest('.cd-code__copy');
    if (cp) {
      var pre = cp.closest('.cd-code').querySelector('pre');
      var done = function () { cp.textContent = 'Copiado'; setTimeout(function () { cp.textContent = 'Copiar'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(pre.innerText).then(done, function () {});
      return;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (!openDrawer) return;
    if (e.key === 'Escape') { e.preventDefault(); close(openDrawer); return; }
    if (e.key !== 'Tab') return;
    var f = Array.prototype.filter.call(openDrawer.querySelectorAll(FOCUSABLE), visible);
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  window.matchMedia('(min-width: 992px)').addEventListener('change', function (e) {
    if (e.matches && openDrawer) close(openDrawer, false);
  });
  mq.addEventListener('change', function () {
    if ((root.getAttribute('data-theme-pref') || stored()) === 'system') applyTheme('system');
  });

  function init() {
    root.setAttribute('data-theme-pref', stored());
    syncTheme();
    root.classList.remove('cd-scroll-lock');
    openDrawer = document.querySelector('.cd-drawer.is-open');
  }
  init();
  document.addEventListener('astro:page-load', init);
  /* Com View Transitions o <html> novo chega sem data-theme: reaplica antes da troca. */
  document.addEventListener('astro:before-swap', function (ev) {
    ev.newDocument.documentElement.setAttribute('data-theme', root.getAttribute('data-theme'));
  });
})();
