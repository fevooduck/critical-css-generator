// Tema antes da primeira pintura (mesma chave do cd-ui.js): escuro por padrão.
// Arquivo externo, e não inline, para valer também sob a CSP do helmet.
(function () {
  var pref = 'dark';
  try { pref = localStorage.getItem('cd-theme') || 'dark'; } catch (e) {}
  if (pref === 'system') pref = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', pref);
})();
