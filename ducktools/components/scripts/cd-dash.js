/* codeduck dashboard — comportamento dos componentes de painel. Sem dependências.
   Requer o cd-ui.js do núcleo (tema). Use junto: import './cd-ui.js'; import './cd-dash.js';
   Funciona com HTML estático, React (chame CodeduckDash.mount(el) depois de renderizar) e
   View Transitions do Astro (reinicia em astro:page-load). */
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var nf = new Intl.NumberFormat('pt-BR');
  var nfc = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

  function svg(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function cssVar(el, name) { return getComputedStyle(el).getPropertyValue(name).trim(); }
  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function fmt(v, cfg) {
    if (v == null || isNaN(v)) return '—';
    var unit = cfg.unit || '';
    var dec = cfg.decimals != null ? cfg.decimals : (Math.abs(v) < 10 && v % 1 !== 0 ? 1 : 0);
    var s = Math.abs(v) >= 10000 ? nfc.format(v) : v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return s + (unit ? (unit === '%' ? '%' : ' ' + unit) : '');
  }

  /* ---------------- Gráfico de linha ----------------
     <figure class="cd-chart" data-cd-chart='{"type":"line","x":["01/11",…],"series":[{"name":"LCP","values":[…],"slot":1}],"unit":"s","yMin":0}'>
       <figcaption …>título</figcaption>
     </figure> */
  function renderLine(fig) {
    var cfg;
    try { cfg = JSON.parse(fig.getAttribute('data-cd-chart')); } catch (e) { return; }
    var plot = fig.querySelector('.cd-chart__plot');
    if (!plot) { plot = document.createElement('div'); plot.className = 'cd-chart__plot'; fig.appendChild(plot); }
    plot.textContent = '';
    plot.setAttribute('tabindex', '0');
    plot.setAttribute('role', 'img');
    var title = (fig.querySelector('figcaption') || {}).textContent || 'Gráfico';
    plot.setAttribute('aria-label', title + '. Use as setas para percorrer os pontos; a tabela tem todos os valores.');

    var W = Math.max(280, plot.clientWidth || fig.clientWidth || 600);
    var H = cfg.height || 240;
    var m = { t: 12, r: cfg.series.length > 1 ? 72 : 24, b: 28, l: 44 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var all = [];
    cfg.series.forEach(function (s) { s.values.forEach(function (v) { if (v != null) all.push(v); }); });
    var yMin = cfg.yMin != null ? cfg.yMin : 0;
    /* eixo com números redondos: passo 1/2/2,5/5 × 10^k, máximo múltiplo do passo */
    var rawMax = cfg.yMax != null ? cfg.yMax : Math.max.apply(null, all) * 1.05;
    var step = niceMax((rawMax - yMin) / 4);
    var ticks = Math.max(2, Math.ceil((rawMax - yMin) / step));
    var yMax = cfg.yMax != null ? cfg.yMax : yMin + ticks * step;
    var stepDec = step % 1 === 0 ? 0 : (String(step).split('.')[1] || '').length;
    var n = cfg.x.length;
    var X = function (i) { return m.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1)); };
    var Y = function (v) { return m.t + ih - ((v - yMin) / (yMax - yMin)) * ih; };

    var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, 'aria-hidden': 'true' }, plot);
    for (var t = 0; t <= ticks; t++) {
      var v = yMin + step * t, y = Math.round(Y(v)) + 0.5;
      svg('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: t === 0 ? 'cd-axis-line' : 'cd-grid-line' }, root);
      svg('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end', class: 'cd-tick' }, root).textContent = fmt(v, { unit: cfg.unit === '%' ? '%' : '', decimals: stepDec });
    }
    var every = Math.max(1, Math.ceil(n / Math.floor(iw / 64)));
    cfg.x.forEach(function (lab, i) {
      if (i % every !== 0 && i !== n - 1) return;
      svg('text', { x: X(i), y: H - 8, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle', class: 'cd-tick' }, root).textContent = lab;
    });

    var showEnd = cfg.series.length > 1 && cfg.series.length <= 4;
    cfg.series.forEach(function (s, si) {
      var color = 'var(--series-' + (s.slot || si + 1) + ')';
      var d = '', started = false;
      s.values.forEach(function (v, i) {
        if (v == null) { started = false; return; }
        d += (started ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1);
        started = true;
      });
      if (cfg.area && cfg.series.length === 1) {
        var a = d + 'L' + X(n - 1) + ' ' + Y(yMin) + 'L' + X(0) + ' ' + Y(yMin) + 'Z';
        svg('path', { d: a, style: 'fill:' + color, class: 'cd-series-area' }, root);
      }
      svg('path', { d: d, style: 'stroke:' + color, class: 'cd-series-line' }, root);
      var li = s.values.length - 1;
      while (li >= 0 && s.values[li] == null) li--;
      if (li >= 0) {
        svg('circle', { cx: X(li), cy: Y(s.values[li]), r: 4, style: 'fill:' + color, class: 'cd-series-dot' }, root);
        if (showEnd) svg('text', { x: X(li) + 10, y: Y(s.values[li]) + 4, class: 'cd-end-label' }, root).textContent = s.name;
      }
    });

    /* camada de hover: mira + um tooltip com todas as séries */
    var cross = svg('line', { y1: m.t, y2: m.t + ih, class: 'cd-crosshair', visibility: 'hidden' }, root);
    var dots = cfg.series.map(function (s, si) {
      return svg('circle', { r: 4, style: 'fill:var(--series-' + (s.slot || si + 1) + ')', class: 'cd-series-dot', visibility: 'hidden' }, root);
    });
    var tip = fig.querySelector('.cd-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'cd-tip'; tip.hidden = true; fig.appendChild(tip); }
    var idx = -1;
    function show(i) {
      idx = Math.max(0, Math.min(n - 1, i));
      var x = X(idx);
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
      tip.textContent = '';
      var h = document.createElement('p'); h.className = 'cd-tip__title'; h.textContent = cfg.x[idx]; tip.appendChild(h);
      cfg.series.forEach(function (s, si) {
        var v = s.values[idx];
        if (v == null) { dots[si].setAttribute('visibility', 'hidden'); }
        else { dots[si].setAttribute('cx', x); dots[si].setAttribute('cy', Y(v)); dots[si].setAttribute('visibility', 'visible'); }
        var row = document.createElement('div'); row.className = 'cd-tip__row';
        var key = document.createElement('span'); key.className = 'cd-key-line'; key.style.color = 'var(--series-' + (s.slot || si + 1) + ')';
        var val = document.createElement('span'); val.className = 'cd-tip__val'; val.textContent = fmt(v, cfg);
        var nm = document.createElement('span'); nm.className = 'cd-tip__name'; nm.textContent = s.name;
        row.appendChild(key); row.appendChild(val); row.appendChild(nm); tip.appendChild(row);
      });
      var scale = plot.clientWidth / W;
      var left = Math.min(Math.max(x * scale, 90), plot.clientWidth - 90);
      tip.style.left = left + 'px';
      tip.style.top = (plot.offsetTop + m.t * scale + 8) + 'px';
      tip.style.transform = 'translate(-50%, 0)';
      tip.hidden = false;
    }
    function hide() { cross.setAttribute('visibility', 'hidden'); dots.forEach(function (d) { d.setAttribute('visibility', 'hidden'); }); tip.hidden = true; }
    plot.onpointermove = function (e) {
      var r = plot.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
      show(Math.round(((px - m.l) / iw) * (n - 1)));
    };
    plot.onpointerleave = hide;
    plot.onfocus = function () { show(idx < 0 ? n - 1 : idx); };
    plot.onblur = hide;
    plot.onkeydown = function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); show(idx + 1); }
      else if (e.key === 'Home') { e.preventDefault(); show(0); }
      else if (e.key === 'End') { e.preventDefault(); show(n - 1); }
      else if (e.key === 'Escape') hide();
    };

    /* legenda (2+ séries) e tabela equivalente */
    var leg = fig.querySelector('.cd-chart__legend');
    if (cfg.series.length > 1 && !leg) {
      leg = document.createElement('ul'); leg.className = 'cd-chart__legend';
      cfg.series.forEach(function (s, si) {
        var li = document.createElement('li');
        var k = document.createElement('span'); k.className = 'cd-key-line'; k.style.color = 'var(--series-' + (s.slot || si + 1) + ')';
        li.appendChild(k); li.appendChild(document.createTextNode(s.name)); leg.appendChild(li);
      });
      fig.insertBefore(leg, plot);
    }
    buildTable(fig, cfg);
  }

  function buildTable(fig, cfg) {
    var wrap = fig.querySelector('.cd-chart__tablewrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'cd-chart__tablewrap cd-table-wrap'; wrap.hidden = true; fig.appendChild(wrap); }
    wrap.textContent = '';
    var tb = document.createElement('table'); tb.className = 'cd-chart__table';
    var cap = document.createElement('caption'); cap.className = 'cd-sr'; cap.textContent = (fig.querySelector('figcaption') || {}).textContent || 'Dados do gráfico'; tb.appendChild(cap);
    var thead = document.createElement('thead'), hr = document.createElement('tr');
    var th0 = document.createElement('th'); th0.scope = 'col'; th0.textContent = cfg.xLabel || 'Data'; hr.appendChild(th0);
    cfg.series.forEach(function (s) { var th = document.createElement('th'); th.scope = 'col'; th.textContent = s.name; hr.appendChild(th); });
    thead.appendChild(hr); tb.appendChild(thead);
    var tbody = document.createElement('tbody');
    cfg.x.forEach(function (x, i) {
      var tr = document.createElement('tr');
      var th = document.createElement('th'); th.scope = 'row'; th.textContent = x; tr.appendChild(th);
      cfg.series.forEach(function (s) { var td = document.createElement('td'); td.textContent = fmt(s.values[i], cfg); tr.appendChild(td); });
      tbody.appendChild(tr);
    });
    tb.appendChild(tbody); wrap.appendChild(tb);
  }

  /* ---------------- Sparkline ----------------
     <svg class="cd-spark" data-cd-spark="12,14,13,18,…" viewBox="0 0 96 32"></svg>
     A série inteira em cinza de apoio; o último trecho e o ponto atual em ciano. */
  function renderSpark(el) {
    var vals = el.getAttribute('data-cd-spark').split(',').map(Number);
    var W = 96, H = 32, p = 4, n = vals.length;
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rg = mx - mn || 1;
    var X = function (i) { return p + (i * (W - 2 * p)) / (n - 1); };
    var Y = function (v) { return H - p - ((v - mn) / rg) * (H - 2 * p); };
    el.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    el.setAttribute('aria-hidden', 'true');
    el.textContent = '';
    var d = vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join('');
    svg('path', { d: d, class: 'cd-spark__line' }, el);
    svg('path', { d: 'M' + X(n - 2) + ' ' + Y(vals[n - 2]) + 'L' + X(n - 1) + ' ' + Y(vals[n - 1]), class: 'cd-spark__now' }, el);
    svg('circle', { cx: X(n - 1), cy: Y(vals[n - 1]), r: 3 }, el);
  }

  /* ---------------- Ordenação de tabela ----------------
     <th aria-sort="none"><button class="cd-table__sort" data-cd-sort="number|text">Nome …</button></th>
     Cada <td> pode ter data-value para ordenar por um valor diferente do texto. */
  function sortTable(btn) {
    var th = btn.closest('th'), table = th.closest('table'), tbody = table.tBodies[0];
    var col = Array.prototype.indexOf.call(th.parentNode.children, th);
    var dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : 'descending';
    table.querySelectorAll('th[aria-sort]').forEach(function (h) { h.setAttribute('aria-sort', 'none'); });
    th.setAttribute('aria-sort', dir);
    var type = btn.getAttribute('data-cd-sort') || 'text';
    var rows = Array.prototype.slice.call(tbody.rows);
    var val = function (r) { var c = r.cells[col]; var v = c.getAttribute('data-value') || c.textContent.trim(); return type === 'number' ? parseFloat(v) || 0 : v.toLowerCase(); };
    rows.sort(function (a, b) { var x = val(a), y = val(b); var c = x > y ? 1 : x < y ? -1 : 0; return dir === 'ascending' ? c : -c; });
    rows.forEach(function (r) { tbody.appendChild(r); });
  }

  /* ---------------- Abas ---------------- */
  function selectTab(tab, focus) {
    var list = tab.closest('[role="tablist"]');
    list.querySelectorAll('[role="tab"]').forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var p = document.getElementById(t.getAttribute('aria-controls'));
      if (p) p.hidden = !on;
    });
    if (focus) tab.focus();
    var p2 = document.getElementById(tab.getAttribute('aria-controls'));
    if (p2) p2.querySelectorAll('[data-cd-chart]').forEach(renderLine);
  }

  /* ---------------- Menu (período e outros) ---------------- */
  var openMenu = null;
  function closeMenu(restore) {
    if (!openMenu) return;
    openMenu.list.hidden = true;
    openMenu.btn.setAttribute('aria-expanded', 'false');
    if (restore) openMenu.btn.focus();
    openMenu = null;
  }

  /* ---------------- Painel lateral ---------------- */
  var openSheet = null;
  function sheetOpen(sheet, from) {
    sheet._return = from;
    sheet.removeAttribute('inert');
    sheet.classList.add('is-open');
    openSheet = sheet;
    setTimeout(function () { var c = sheet.querySelector('[data-cd-sheet-close]'); if (c) c.focus(); }, 60);
  }
  function sheetClose() {
    if (!openSheet) return;
    var s = openSheet;
    s.classList.remove('is-open');
    s.setAttribute('inert', '');
    openSheet = null;
    if (s._return && s._return.focus) s._return.focus();
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var sortBtn = t.closest('.cd-table__sort');
    if (sortBtn) { sortTable(sortBtn); return; }
    var tab = t.closest('[role="tab"]');
    if (tab && tab.closest('.cd-tabs')) { selectTab(tab); return; }

    var mb = t.closest('.cd-menu__btn');
    if (mb) {
      var list = mb.parentNode.querySelector('.cd-menu__list');
      if (openMenu && openMenu.btn === mb) { closeMenu(); return; }
      closeMenu();
      list.hidden = false; mb.setAttribute('aria-expanded', 'true');
      openMenu = { btn: mb, list: list };
      var cur = list.querySelector('[aria-checked="true"]') || list.querySelector('.cd-menu__opt');
      if (cur) cur.focus();
      return;
    }
    var opt = t.closest('.cd-menu__opt');
    if (opt && openMenu) {
      openMenu.list.querySelectorAll('.cd-menu__opt[role="menuitemradio"]').forEach(function (o) { o.setAttribute('aria-checked', o === opt ? 'true' : 'false'); });
      var label = openMenu.btn.querySelector('.cd-menu__value');
      if (label && opt.getAttribute('role') === 'menuitemradio') label.textContent = opt.textContent.trim();
      openMenu.btn.dispatchEvent(new CustomEvent('cd:select', { bubbles: true, detail: { value: opt.value || opt.getAttribute('data-value') } }));
      closeMenu(true);
      return;
    }
    if (openMenu && !t.closest('.cd-menu')) closeMenu();

    var so = t.closest('[data-cd-sheet-open]');
    if (so) { var sh = document.getElementById(so.getAttribute('data-cd-sheet-open')); if (sh) sheetOpen(sh, so); return; }
    if (t.closest('[data-cd-sheet-close]') || t.classList.contains('cd-sheet__scrim')) { sheetClose(); return; }

    var tg = t.closest('[data-cd-sidebar-toggle]');
    if (tg) {
      var app = tg.closest('.cd-app') || document.querySelector('.cd-app');
      if (!app) return;
      if (window.matchMedia('(max-width: 960px)').matches) app.classList.toggle('is-side-open');
      else app.classList.toggle('is-collapsed');
      tg.setAttribute('aria-expanded', String(app.classList.contains('is-side-open') || !app.classList.contains('is-collapsed')));
      return;
    }
    var tv = t.closest('[data-cd-table-toggle]');
    if (tv) {
      var fig = document.getElementById(tv.getAttribute('aria-controls'));
      if (!fig) return;
      var w = fig.querySelector('.cd-chart__tablewrap'), p = fig.querySelector('.cd-chart__plot'), lg = fig.querySelector('.cd-chart__legend');
      var showTable = w.hidden;
      w.hidden = !showTable; p.hidden = showTable; if (lg) lg.hidden = showTable;
      tv.setAttribute('aria-pressed', String(showTable));
      tv.textContent = showTable ? 'Ver gráfico' : 'Ver tabela';
      if (!showTable) renderLine(fig);
      return;
    }
    var dismiss = t.closest('[data-cd-dismiss]');
    if (dismiss) { var box = dismiss.closest('.cd-toast, .cd-alert'); if (box) box.remove(); }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (openMenu) { closeMenu(true); return; } if (openSheet) { sheetClose(); return; } }
    var tab = e.target.closest && e.target.closest('.cd-tabs [role="tab"]');
    if (tab && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End')) {
      var tabs = Array.prototype.slice.call(tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]'));
      var i = tabs.indexOf(tab);
      var next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      e.preventDefault(); selectTab(tabs[next], true);
    }
    if (openMenu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      var opts = Array.prototype.slice.call(openMenu.list.querySelectorAll('.cd-menu__opt'));
      var j = opts.indexOf(document.activeElement);
      e.preventDefault(); opts[(j + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus();
    }
    if (openSheet && e.key === 'Tab') {
      var f = Array.prototype.filter.call(openSheet.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (x) { return x.offsetParent !== null; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  function mount(root) {
    root = root || document;
    root.querySelectorAll('[data-cd-chart]').forEach(function (f) { if (f.offsetParent !== null || f.closest('[hidden]') === null) renderLine(f); });
    root.querySelectorAll('[data-cd-spark]').forEach(renderSpark);
    root.querySelectorAll('.cd-sheet').forEach(function (s) {
      if (s.classList.contains('is-open')) { openSheet = s; s.removeAttribute('inert'); }
      else s.setAttribute('inert', '');
    });
  }
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { document.querySelectorAll('[data-cd-chart]').forEach(renderLine); }, 150); });
  window.CodeduckDash = { mount: mount, renderLine: renderLine, renderSpark: renderSpark };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(); });
  else mount();
  document.addEventListener('astro:page-load', function () { mount(); });
})();
