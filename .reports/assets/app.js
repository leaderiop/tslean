/* Effect Lean — Council Report app: mermaid init, nav state, copy buttons, KPI dashboard */
(function () {
  'use strict';

  // Mermaid (vendored locally in assets/vendor/mermaid.min.js)
  if (window.mermaid) {
    window.mermaid.initialize({
      startOnLoad: true,
      theme: 'dark',
      securityLevel: 'loose',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      themeVariables: {
        primaryColor: '#182135',
        primaryTextColor: '#e6ebf4',
        primaryBorderColor: '#2dd4bf',
        lineColor: '#94a3b8',
        secondaryColor: '#131a2a',
        tertiaryColor: '#0f1522',
        fontSize: '13px'
      }
    });
  }

  // Copy buttons on code blocks
  document.querySelectorAll('pre.code').forEach(function (pre) {
    var btn = document.createElement('button');
    btn.className = 'copybtn';
    btn.type = 'button';
    btn.textContent = 'copy';
    btn.addEventListener('click', function () {
      var text = pre.innerText.replace(/^copy\n?/, '').replace(/\n?copy$/, '');
      navigator.clipboard.writeText(text).then(function () {
        btn.textContent = 'copied';
        setTimeout(function () { btn.textContent = 'copy'; }, 1200);
      });
    });
    pre.appendChild(btn);
  });

  // Active nav link
  var here = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav a').forEach(function (a) {
    var href = a.getAttribute('href') || '';
    if (href.split('/').pop() === here) a.classList.add('active');
  });

  // Back to top
  var top = document.querySelector('.topbtn');
  if (top) {
    window.addEventListener('scroll', function () {
      top.classList.toggle('show', window.scrollY > 500);
    }, { passive: true });
    top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  }

  // KPI dashboard renderer (data embedded as window.KPIS by the build)
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function gateChip(k) {
    var t = k.threshold || {};
    if (t.gate) return '<span class="chip gate" title="Hard gate: blocks phase exit / merge">' + esc(t.operator) + ' ' + esc(t.value) + ' · GATE</span>';
    return '<span class="chip watch" title="Watch metric">' + esc(t.operator || '—') + ' ' + esc(t.value == null ? '—' : t.value) + ' · WATCH</span>';
  }
  function phaseChip(p) {
    var cls = { P0: 'lang-c9', P1: 'lang-c2', P2: 'lang-c3', P3: 'lang-c10' }[p] || '';
    return '<span class="chip ' + cls + '">' + esc(p || '—') + '</span>';
  }
  function renderKpis() {
    var host = document.getElementById('kpi-grid');
    if (!host || !window.KPIS) return;
    var kpis = (window.KPIS.kpis || []);
    host.innerHTML = kpis.map(function (k) {
      return '<div class="card" id="' + esc(k.id) + '">' +
        '<div class="kpi-id">' + esc(k.id) + ' · ' + esc(k.phase) + '</div>' +
        '<h3>' + esc(k.name) + '</h3>' +
        '<div class="formula">' + esc(k.formula) + '</div>' +
        '<div class="row"><span>Target: ' + esc(k.target) + '</span>' + gateChip(k) + '</div>' +
        '<div class="row"><span>' + esc(k.owner || '') + '</span><span>' + esc(k.cadence || '') + '</span></div>' +
        '</div>';
    }).join('');
    var n = document.getElementById('stat-kpis');
    var g = document.getElementById('stat-gates');
    if (n) n.textContent = kpis.length;
    if (g) g.textContent = kpis.filter(function (k) { return k.threshold && k.threshold.gate; }).length;
  }
  renderKpis();
  document.addEventListener('DOMContentLoaded', renderKpis);
})();
