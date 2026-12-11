/* codeduck · ducktools — antes/depois e área de upload. Sem dependências. */
(function () {
  function setPos(r) { var ba = r.closest('.cd-ba'); if (ba) ba.style.setProperty('--pos', r.value + '%'); }
  document.addEventListener('input', function (e) {
    if (e.target.matches && e.target.matches('.cd-ba__range')) setPos(e.target);
    if (e.target.matches && e.target.matches('.cd-range[data-cd-out]')) {
      var o = document.getElementById(e.target.getAttribute('data-cd-out'));
      if (o) o.textContent = e.target.value + (e.target.getAttribute('data-unit') || '');
    }
  });
  function drop(e) { return e.target.closest && e.target.closest('.cd-drop'); }
  ['dragenter', 'dragover'].forEach(function (t) { document.addEventListener(t, function (e) { var d = drop(e); if (d) { e.preventDefault(); d.classList.add('is-over'); } }); });
  ['dragleave', 'drop'].forEach(function (t) { document.addEventListener(t, function (e) { var d = drop(e); if (!d) return; if (t === 'drop') { e.preventDefault(); var inp = d.querySelector('input[type=file]'); d.dispatchEvent(new CustomEvent('cd:files', { bubbles: true, detail: { files: e.dataTransfer ? e.dataTransfer.files : [] } })); } if (t === 'drop' || !d.contains(e.relatedTarget)) d.classList.remove('is-over'); }); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-cd-pick]');
    if (b) { var d = b.closest('.cd-drop'); var i = d && d.querySelector('input[type=file]'); if (i) i.click(); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.matches && e.target.matches('.cd-drop input[type=file]')) e.target.closest('.cd-drop').dispatchEvent(new CustomEvent('cd:files', { bubbles: true, detail: { files: e.target.files } }));
  });
  function init(root) { (root || document).querySelectorAll('.cd-ba__range').forEach(setPos); }
  window.CodeduckTools = { init: init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); }); else init();
  document.addEventListener('astro:page-load', function () { init(); });
})();
