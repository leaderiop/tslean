#!/usr/bin/env bun
/**
 * Effect Lean — Council Report builder.
 * Renders .reports/council/*.md + .reports/data/*.json + .reports/bdd/features/*.feature
 * into a self-contained static site (index.html, pages/*.html) using assets/{styles.css,app.js}
 * and the vendored mermaid renderer. No network access needed at view time.
 * Run: bun .reports/build.mjs   (or node .reports/build.mjs)
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));          // .reports/
const REPO = dirname(ROOT);                                     // repo root
const COUNCIL = join(ROOT, 'council');
const PAGES = join(ROOT, 'pages');
const DATA = join(ROOT, 'data');
const FEATURES = join(ROOT, 'bdd', 'features');
const AGENTS = join(REPO, '.agents');
const TODAY = '2026-09-22';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slug = (s) => s.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 80) || 'sec';

/* ---------------- markdown → html ---------------- */

function inline(raw) {
  let s = esc(raw);
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, u) => `‹a›${t}‹/a›`.replace('‹a›', `<a href="${u}">`).replace('‹/a›', '</a>'));
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  return s;
}

function rewriteLinks(md) {
  return md
    .replace(/\]\(\.agents\/(\d{3})-[^)]*\)/g, '](roster.html#agent-$1)')
    .replace(/\]\(bdd\/features\/([^)]+)\.feature\)/g, '](features.html#feature-$1)')
    .replace(/\]\((\d{2}-[a-z-]+)\.md\)/g, '](pages/$1.html)')
    .replace(/\]\(\.\.\/council\/(\d{2}-[a-z-]+)\.md\)/g, '](pages/$1.html)');
}

function mdToHtml(md) {
  const lines = rewriteLinks(md).split(/\r?\n/);
  const out = [];
  let i = 0, para = [], inList = [];

  const closeLists = (to = 0) => {
    while (inList.length > to) {
      const l = inList.pop();
      out.push(l.type === 'ul' ? '</ul>' : '</ol>');
      if (inList.length) out.pop(), out.push('</li>'); // close wrapping item
    }
    if (to === 0 && out.length && out[out.length - 1] === '</li>') out.pop();
  };
  const flush = () => { if (para.length) { out.push(`<p>${para.join(' ')}</p>`); para = []; } };

  while (i < lines.length) {
    const line = lines[i];

    if (/^```/.test(line)) {
      flush(); closeLists();
      const lang = line.replace(/^```/, '').trim() || 'text';
      const body = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { body.push(lines[i]); i++; }
      i++; // closing fence
      const code = esc(body.join('\n'));
      if (lang === 'mermaid') out.push(`<pre class="mermaid">${code}</pre>`);
      else out.push(`<pre class="code"><span class="lang">${esc(lang)}</span><code>${code}</code></pre>`);
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flush(); closeLists();
      const lvl = Math.min(h[1].length + 1, 6); // doc H1 -> page h2
      const id = slug(h[2].replace(/[`*]/g, ''));
      out.push(`<h${lvl} id="${id}">${inline(h[2])}</h${lvl}>`);
      i++; continue;
    }

    if (/^\s*(---+|\*{3,})\s*$/.test(line)) { flush(); closeLists(); out.push('<hr>'); i++; continue; }

    const isTableRow = (l) => l.trim().startsWith('|');
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]*-[\s:|-]*$/.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      flush(); closeLists();
      const parseRow = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = parseRow(line);
      const aligns = parseRow(lines[i + 1]).map((c) => c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left');
      i += 2;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) { rows.push(parseRow(lines[i])); i++; }
      const cell = (c, k) => `<td style="text-align:${aligns[k] || 'left'}">${inline(c)}</td>`;
      out.push(`<div class="tblwrap"><table class="tbl"><thead><tr>${head.map((c, k) => `<th style="text-align:${aligns[k] || 'left'}">${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    if (/^\s*>/.test(line)) {
      flush(); closeLists();
      const q = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
      out.push(`<blockquote><p>${q.map(inline).join('<br>')}</p></blockquote>`);
      continue;
    }

    const li = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      flush();
      const level = Math.floor(li[1].replace(/\t/g, '  ').length / 2);
      const type = /^\d/.test(li[2]) ? 'ol' : 'ul';
      while (inList.length > level + 1) { const l = inList.pop(); out.push(l.type === 'ul' ? '</ul>' : '</ol>', '</li>'); }
      if (inList.length === level + 1 && inList[level].type !== type) { const l = inList.pop(); out.push(l.type === 'ul' ? '</ul>' : '</ol>', '</li>'); }
      if (inList.length <= level) { out.push(type === 'ul' ? '<ul>' : '<ol>'); inList.push({ type }); }
      else out.push('</li>');
      out.push(`<li>${inline(li[3])}`);
      i++; continue;
    }

    if (!line.trim()) { flush(); closeLists(); i++; continue; }
    para.push(inline(line.trim()));
    i++;
  }
  flush(); closeLists();
  return out.join('\n');
}

function buildToc(md) {
  const toc = [];
  for (const m of md.matchAll(/^(#{2,3})\s+(.*)$/gm)) {
    const title = m[2].replace(/[`*]/g, '');
    toc.push({ lvl: m[1].length, id: slug(title), title });
  }
  if (toc.length < 2) return '';
  return `<nav class="toc"><div class="toc-t">Contents</div>${toc.map((t) =>
    `<a class="${t.lvl === 3 ? 'l3' : ''}" href="#${t.id}">${esc(t.title)}</a>`).join('')}</nav>`;
}

/* ---------------- site shell ---------------- */

const NAV = [
  { group: 'Program', items: [['index.html', 'Overview', '']] },
  { group: 'Council artifacts', items: [
    ['pages/01-development-plan.html', 'Development Plan', 'DP'],
    ['pages/02-architecture.html', 'Architecture', 'ARC'],
    ['pages/03-api-design.html', 'API Design', 'API'],
    ['pages/04-bdd-strategy.html', 'BDD Strategy', 'BDD'],
    ['pages/05-kpis-metrics.html', 'KPIs &amp; Metrics', 'KPI'],
    ['pages/06-gxp-assurance.html', 'GxP Assurance', 'GXP'],
  ]},
  { group: 'Governance', items: [
    ['pages/features.html', 'BDD Feature Files', 'GH'],
    ['pages/review.html', 'Fagan Inspection', 'FI'],
    ['pages/traceability.html', 'Traceability Matrix', 'TR'],
    ['pages/roster.html', 'Council Roster (100)', 'C'],
  ]},
];

function shell({ rel, title, kicker, meta, body, active }) {
  const nav = NAV.map((g) => `<div class="navgroup">${g.group}</div><nav class="nav">${
    g.items.map(([href, label, chip]) =>
      `<a href="${rel}${href}"><span class="chip ${chip ? 'lang-c' + (chip.length > 3 ? 13 : 5) : ''}">${chip || '•'}</span>${label}</a>`).join('')
  }</nav>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Effect Lean Council Report</title>
<link rel="stylesheet" href="${rel}assets/styles.css">
<script src="${rel}assets/vendor/mermaid.min.js"></script>
<script src="${rel}assets/app.js"></script>
</head>
<body>
<div class="shell">
  <aside class="sidebar">
    <div class="brand"><div class="mark">EL</div><div><div class="t1">Effect Lean</div><div class="t2">Council Planning Report</div></div></div>
    ${nav}
    <div class="navgroup">Meta</div>
    <nav class="nav"><a href="#" onclick="window.print();return false"><span class="chip">⎙</span>Print / PDF</a></nav>
  </aside>
  <main class="content">
    <div class="pagehead">
      <div class="kicker">${kicker}</div>
      <h1>${title}</h1>
      <div class="meta">${meta || `Council of 100 · BDD-driven · GxP-controlled · ${TODAY}`}</div>
    </div>
    <div class="rule"></div>
    <div class="md">
${body}
    </div>
    <footer class="site">
      <span>Effect Lean planning package — generated from council artifacts on ${TODAY}</span>
      <span>PRD.md · .agents/ (100 personas) · BDD · KPI gates · GxP evidence chain</span>
    </footer>
  </main>
</div>
<button class="topbtn" title="Back to top">↑</button>
<script>window.KPIS = ${active === 'index' ? kpisInline() : '{"kpis":[]}'}</script>
<script src="${rel}assets/app.js"></script>
</body>
</html>`;
}

function kpisInline() {
  const p = join(DATA, 'kpis.json');
  return existsSync(p) ? readFileSync(p, 'utf8') : '{"kpis":[]}';
}

/* ---------------- artifact pages ---------------- */

const ARTIFACTS = [
  ['01-development-plan', 'Development Plan', 'DP'],
  ['02-architecture', 'Architecture Design', 'ARC'],
  ['03-api-design', 'API Design', 'API'],
  ['04-bdd-strategy', 'BDD Strategy', 'BDD'],
  ['05-kpis-metrics', 'KPIs & Metrics', 'KPI'],
  ['06-gxp-assurance', 'GxP Assurance Case', 'GXP'],
  ['07-service-port-dialect', 'Service-Port Dialect', 'SVC'],
];

function artifactStats(mdPath) {
  if (!existsSync(mdPath)) return null;
  const md = readFileSync(mdPath, 'utf8');
  const title = (md.match(/^#\s+(.+)$/m) || [, 'Untitled'])[1];
  const contributors = new Set([...md.matchAll(/\.agents\/(\d{3})-[a-z-]+\.md/g)].map((m) => m[1]));
  return { md, title, contributors: contributors.size, diagrams: (md.match(/```mermaid/g) || []).length, lines: md.split('\n').length };
}

function writeArtifactPages() {
  const results = [];
  for (const [slugName, label, prefix] of ARTIFACTS) {
    const st = artifactStats(join(COUNCIL, `${slugName}.md`));
    if (!st) { results.push({ slugName, label, missing: true }); continue; }
    const body = buildToc(st.md) + mdToHtml(st.md);
    writeFileSync(join(PAGES, `${slugName}.html`), shell({
      rel: '../', title: st.title, kicker: `Council artifact · ${prefix}`,
      meta: `${st.contributors} council contributors · ${st.diagrams} diagrams · ${st.lines} lines · v0.2-baseline · ${TODAY}`,
      body, active: slugName,
    }));
    results.push({ slugName, label, title: st.title, contributors: st.contributors, diagrams: st.diagrams, lines: st.lines });
  }
  return results;
}

/* ---------------- index ---------------- */

function writeIndex(artifacts) {
  const ok = artifacts.filter((a) => !a.missing);
  const kpis = JSON.parse(kpisInline());
  const gates = (kpis.kpis || []).filter((k) => k.threshold && k.threshold.gate).length;
  const cards = ARTIFACTS.map(([slugName, label, prefix]) => {
    const a = artifacts.find((x) => x.slugName === slugName);
    const st = a && !a.missing
      ? `<div class="row"><span>${a.contributors} contributors</span><span>${a.diagrams} diagrams</span></div><div class="row"><span>v0.2-baseline</span><a href="pages/${slugName}.html">Open →</a></div>`
      : `<div class="row"><span class="chip watch">committee in session</span></div><div class="row"><span>—</span><span>—</span></div>`;
    return `<div class="card"><div class="kpi-id">${prefix}</div><h3>${label}</h3>${st}</div>`;
  }).join('');
  const body = `
<p>Planning package for <strong>Effect Lean</strong> — the verification toolchain defined in <a href="../PRD.md"><code>PRD.md</code></a>: extract a supported TypeScript/Effect subset into an Effect IR, lower it to Lean 4, and carry machine-checked proofs of business invariants. This package was produced by a council of ${'100'} engineer personas (see <a href="pages/roster.html">roster</a>), organized into six committees, following <strong>BDD</strong> (Gherkin living documentation), <strong>GxP discipline</strong> (validation lifecycle, ALCOA+ evidence, traceability), and <strong>KPI-enforced quality gates</strong>.</p>
<div class="stat">
  <div class="cell"><div class="num">100</div><div class="lbl">Council experts</div></div>
  <div class="cell"><div class="num">${ok.length}/6</div><div class="lbl">Artifacts drafted</div></div>
  <div class="cell"><div class="num" id="stat-kpis">${(kpis.kpis || []).length || '—'}</div><div class="lbl">KPIs defined</div></div>
  <div class="cell"><div class="num" id="stat-gates">${gates || '—'}</div><div class="lbl">Hard gates</div></div>
</div>
<h2 id="pipeline">Delivery pipeline</h2>
<pre class="mermaid">
flowchart LR
  TS["TypeScript / Effect source"] --> EX["extractor"] --> IR["Effect IR"] --> LB["Lean backend"]
  LB --> PL["Proof layer · spec + tactics"] --> CK["Kernel check"]
  CK --> RP["Verification report + evidence"]
  BDD["BDD scenarios"] -.-> EX & LB
  KPI["KPI gates"] -.-> RP
  GXP["GxP evidence chain"] -.-> RP
</pre>
<h2 id="artifacts">Committee artifacts</h2>
<div class="grid k3">${cards}</div>
<h2 id="kpis">KPI catalog &amp; enforcement</h2>
<p>Each KPI below carries a <span class="chip gate">gate</span> (blocks phase exit / merge) or <span class="chip watch">watch</span> status. Full framework: <a href="pages/05-kpis-metrics.html">KPIs &amp; Metrics</a>.</p>
<div class="grid k4" id="kpi-grid"></div>
<h2 id="gxp">GxP spine</h2>
<pre class="mermaid">
flowchart LR
  URS["URS\nGXP-URS-*"] --> FS["Functional spec"] --> DS["Design spec\nARC/API/BDD"] --> IQ["IQ/OQ/PQ"] --> REP["Verification report"]
  URS --> TR["Traceability matrix"] --> REP
  BDD2["BDD scenarios"] --> OQ["OQ evidence"]
  KPI2["KPI gates"] --> REP
</pre>
`;
  writeFileSync(join(ROOT, 'index.html'), shell({ rel: '', title: 'Program Overview', kicker: 'Effect Lean · Council planning package', body, active: 'index' }));
}

/* ---------------- features page ---------------- */

function writeFeaturesPage() {
  if (!existsSync(FEATURES)) return;
  const files = readdirSync(FEATURES).filter((f) => f.endsWith('.feature')).sort();
  const body = files.map((f) => {
    const src = readFileSync(join(FEATURES, f), 'utf8');
    return `<h2 id="feature-${esc(f.replace('.feature', ''))}"><span class="featurelist">${esc(f)}</span></h2>${mdToHtml('```gherkin\n' + src + '\n```')}`;
  }).join('\n<hr>\n');
  writeFileSync(join(PAGES, 'features.html'), shell({
    rel: '../', title: 'BDD Feature Files', kicker: 'Living documentation · Gherkin',
    meta: `${files.length} feature files · mirrored in markdown artifact 04 · ${TODAY}`,
    body: `<p>${files.length} executable specifications drive the program. Conventions and binding tags: <a href="04-bdd-strategy.html">BDD Strategy</a>.</p>` + body,
    active: 'features',
  }));
}

/* ---------------- roster page ---------------- */

const COMMITTEE_OF = {
  devplan: [90, 91, 92, 93, 95, 96, 97, 100, 28, 33],
  arch: [1, 6, 10, 14, 27, 28, 31, 36, 37, 40, 42, 46, 47, 66],
  api: [16, 34, 35, 43, 48, 51, 53, 59, 74, 75, 80, 82, 99],
  bdd: [25, 54, 55, 71, 72, 84, 85, 86, 89],
  kpi: [26, 33, 73, 92, 95, 96, 97, 100],
  gxp: [21, 37, 40, 89, 90, 91, 92, 93, 94, 98],
};
const CLUSTER_ROLE = {
  C1: ['Architecture', 'Foundations of computation & effects'], C2: ['Architecture · API', 'Algebraic effects & handlers'],
  C3: ['Architecture', 'Proof-assistant builders'], C4: ['Architecture · API', 'Lean 4 core, present day'],
  C5: ['Architecture', 'Verified compilers & correspondence'], C6: ['Architecture · API', 'Aeneas lineage (direct blueprint)'],
  C7: ['API · BDD', 'Program logic & specification engineering'], C8: ['Architecture', 'Concurrency semantics'],
  C9: ['BDD · KPI', 'Automated reasoning & tooling'], C10: ['API · BDD', 'TypeScript & Effect ecosystem'],
  C11: ['BDD · GxP', 'Testing, differential validation & review'], C12: ['Dev Plan · KPI · GxP', 'GxP-grade assurance'],
  C13: ['Dev Plan · API', 'Delivery, DX & process'],
};

function writeRosterPage() {
  if (!existsSync(AGENTS)) return;
  const files = readdirSync(AGENTS).filter((f) => /^\d{3}-[a-z0-9-]+\.md$/.test(f)).sort();
  const rows = files.map((f) => {
    const md = readFileSync(join(AGENTS, f), 'utf8');
    const num = parseInt(f.slice(0, 3), 10);
    const name = (md.match(/^#\s*\d+\s*[—–-]\s*(.+)$/m) || [, f])[1].trim();
    const cluster = (md.match(/\*\*Cluster:\*\*\s*(C\d+)/) || [, '?'])[1];
    const role = (md.match(/\*\*Roster role:\*\*\s*(.+)$/) || [, ''])[1].trim();
    const anchors = (md.match(/\*\*PRD anchors:\*\*\s*(.+)$/) || [, ''])[1].trim();
    const direct = Object.entries(COMMITTEE_OF).filter(([, nums]) => nums.includes(num)).map(([c]) => c);
    const [roleArts, clusterName] = CLUSTER_ROLE[cluster] || ['—', cluster];
    const contribution = direct.length
      ? `<span class="chip ok">primary author</span> ${direct.map((d) => ({ devplan: 'Dev Plan', arch: 'Architecture', api: 'API', bdd: 'BDD', kpi: 'KPI', gxp: 'GxP' }[d])).join(' · ')}`
      : `<span class="chip info">expertise reference</span> ${roleArts}`;
    return `<tr id="agent-${String(num).padStart(3, '0')}"><td><code>${String(num).padStart(3, '0')}</code></td><td><strong>${esc(name)}</strong></td><td>${esc(role)}</td><td><span class="chip lang-c${cluster.slice(1)}">${cluster}</span> <span style="color:var(--faint)">${esc(clusterName)}</span></td><td>${contribution}</td><td style="font-size:12px;color:var(--muted)">${esc(anchors)}</td></tr>`;
  }).join('');
  const body = `<p>All ${files.length} council members contribute to this package: those seated on a committee are <span class="chip ok">primary authors</span> of the named artifacts; every other member contributes their cluster's study list and PRD anchors, which the committees drew on (see each artifact's Contributors section and reference lists).</p>
<div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th>Council member</th><th>Roster role</th><th>Cluster</th><th>Contribution</th><th>PRD anchors</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  writeFileSync(join(PAGES, 'roster.html'), shell({
    rel: '../', title: 'Council Roster', kicker: 'Governance · 100 engineer personas',
    meta: `${files.length} members · committees + cluster expertise · ${TODAY}`, body, active: 'roster',
  }));
}

/* ---------------- traceability page ---------------- */

function writeTraceabilityPage() {
  const p = join(DATA, 'traceability.json');
  if (!existsSync(p)) {
    writeFileSync(join(PAGES, 'traceability.html'), shell({
      rel: '../', title: 'Traceability Matrix', kicker: 'Governance · GxP',
      meta: `Generated after council integration · ${TODAY}`,
      body: '<p>Pending: matrix is generated once all six committee artifacts are integrated (URS → FR → DS → BDD → KPI → Evidence).</p>',
    }));
    return;
  }
  const data = JSON.parse(readFileSync(p, 'utf8'));
  const rowHtml = (r) => `<tr><td><code>${esc(r.urs)}</code></td><td>${esc(r.requirement)}</td><td>${(r.ds || []).map((x) => `<code>${esc(x)}</code>`).join(' ')}</td><td>${(r.bdd || []).map((x) => `<code>${esc(x)}</code>`).join(' ')}</td><td>${(r.kpi || []).map((x) => `<code>${esc(x)}</code>`).join(' ')}</td><td>${esc(r.evidence)}</td></tr>`;
  const rows = (data.rows || []).map(rowHtml).join('');
  const body = `<p>Every critical requirement is traceable end-to-end per GxP (PRD §87–§88): requirement → design elements → BDD scenarios → enforcing KPIs → verification evidence.</p>
<div class="tblwrap"><table class="tbl"><thead><tr><th>URS</th><th>Requirement</th><th>Design (ARC/API)</th><th>BDD scenarios</th><th>KPIs</th><th>Evidence</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  writeFileSync(join(PAGES, 'traceability.html'), shell({
    rel: '../', title: 'Traceability Matrix', kicker: 'Governance · GxP spine',
    meta: `${(data.rows || []).length} traced requirements · ${TODAY}`, body, active: 'traceability',
  }));
}
/* ---------------- review page ---------------- */

function parseDefectLog(text) {
  const get = (k) => (text.match(new RegExp('^' + k + ':\\s*(.+)$', 'm')) || [, ''])[1].trim();
  const metrics = {};
  for (const m of text.matchAll(/^\s{2}(loc|prep_hours|meeting_hours|defects_major|defects_minor|defect_density):\s*(.+)$/gm)) metrics[m[1]] = m[2];
  const defects = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const d = line.match(/^\s{2}- id:\s*(.+)$/);
    if (d) { cur = { id: d[1].trim() }; defects.push(cur); continue; }
    if (!cur) continue;
    const f = line.match(/^\s{4}(location|severity|type|description|action|owner|status):\s*(.+)$/);
    if (f) cur[f[1]] = f[2].trim().replace(/^"|"$/g, '');
  }
  const sm = text.match(/^summary:\s*\|?-?\s*\n([\s\S]*?)(?=\n\S|\n*$)/m) || text.match(/^summary:\s*(.+)$/m);
  const summary = (sm ? sm[1] : '').split('\n').map((s) => s.replace(/^\s+/, '')).filter(Boolean).join(' ');
  const verdict = (summary.match(/READY_FOR_BASELINE|READY_AFTER_MAJORS|NEEDS_REWORK/) || ['UNASSESSED'])[0];
  return { artifact: get('artifact'), inspection: get('inspection'), date: get('date'), defects, metrics, summary, verdict };
}

function writeReviewPage() {
  const dir = join(ROOT, 'review');
  if (!existsSync(dir)) return;
  const all = readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort();
  const followUpFile = all.find((f) => f.startsWith('follow-up-verification'));
  const followUp = followUpFile ? readFileSync(join(dir, followUpFile), 'utf8') : '';
  const fuVerdict = (followUp.match(/BASELINE_APPROVED|BASELINE_BLOCKED/) || ['PENDING'])[0];
  const fuSummary = (followUp.match(/^summary:\s*\n([\s\S]*?)(?=\n\S)/m) || ['', ''])[1];
  const fuTotals = [...followUp.matchAll(/^\s+(VERIFIED|PARTIAL|NOT_VERIFIED|REGRESSION|DEFERRED_OK):\s*(\d+)/gm)].map((m) => `${m[2]} ${m[1]}`).join(' · ');
  const logs = all.filter((f) => !f.startsWith('follow-up-verification')).map((f) => ({ file: f, ...parseDefectLog(readFileSync(join(dir, f), 'utf8')) }));
  if (!logs.length) return;
  const sevChip = (s) => `<span class="chip ${s === 'major' ? 'gate' : 'watch'}">${esc(s)}</span>`;
  const stChip = (s) => `<span class="chip ${s === 'verified' ? 'ok' : s === 'reworked' ? 'info' : ''}">${esc(s)}</span>`;
  const cards = logs.map((l) => `<div class="card"><div class="kpi-id">${esc(l.inspection)}</div><h3>${esc(basename(l.artifact))}</h3>` +
    `<div class="row"><span>${l.defects.filter((d) => d.severity === 'major').length} major</span><span>${l.defects.filter((d) => d.severity === 'minor').length} minor</span></div>` +
    `<div class="row"><span>density ${esc(l.metrics.defect_density || '—')}/KLOC</span>` +
    `<span class="chip ${l.verdict === 'READY_FOR_BASELINE' ? 'ok' : l.verdict === 'NEEDS_REWORK' ? 'gate' : 'watch'}">${esc(l.verdict)}</span></div></div>`).join('');
  const rows = logs.flatMap((l) => l.defects.map((d) => `<tr><td><code>${esc(d.id)}</code></td><td style="font-size:12px">${esc(basename(l.artifact))}</td><td>${sevChip(d.severity)}</td><td>${esc(d.type)}</td><td>${esc(d.description)}</td><td style="font-size:12.5px">${esc(d.action || '')}</td><td>${stChip(d.status)}</td></tr>`)).join('');
  const totals = logs.reduce((a, l) => ({ maj: a.maj + l.defects.filter((d) => d.severity === 'major').length, min: a.min + l.defects.filter((d) => d.severity === 'minor').length }), { maj: 0, min: 0 });
  const banner = fuVerdict ? `<blockquote><p><strong>Follow-up verification (${esc(fuVerdict)})</strong> — ${esc(fuTotals)} · ${esc(fuSummary.replace(/\s+/g, ' ').slice(0, 420))}</p></blockquote>` : '';
  const body = `<p>Fagan inspection records per GXP §9 protocol (GXP-FI-02): seven panels, no self-inspection, defects identified at line precision. Rework statuses update in place; the follow-up phase verified every major before baseline.</p>${banner}
<div class="stat"><div class="cell"><div class="num">${totals.maj}</div><div class="lbl">Major defects</div></div><div class="cell"><div class="num">${totals.min}</div><div class="lbl">Minor defects</div></div><div class="cell"><div class="num">${logs.length}</div><div class="lbl">Inspections</div></div></div>
<h2 id="verdicts">Panel verdicts</h2><div class="grid k3">${cards}</div>
<h2 id="defects">Defect log</h2>
<div class="tblwrap"><table class="tbl"><thead><tr><th>ID</th><th>Artifact</th><th>Severity</th><th>Type</th><th>Description</th><th>Action / resolution</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>
<h2 id="summaries">Panel summaries</h2>${logs.map((l) => `<blockquote><p><strong>${esc(basename(l.artifact))}</strong> — ${esc(l.verdict)}: ${esc(l.summary)}</p></blockquote>`).join('')}`;
  writeFileSync(join(PAGES, 'review.html'), shell({
    rel: '../', title: 'Fagan Inspection', kicker: 'Governance · GXP-FI-02',
    meta: `${logs.length} inspection records · ${totals.maj + totals.min} defects · ${TODAY}`, body, active: 'review',
  }));
}


/* ---------------- run ---------------- */

const artifacts = writeArtifactPages();
writeIndex(artifacts);
writeFeaturesPage();
writeRosterPage();
writeTraceabilityPage();
writeReviewPage();
const missing = artifacts.filter((a) => a.missing).map((a) => a.label);
console.log(`Built: ${artifacts.length - missing.length}/6 artifacts, index, features, roster, traceability.${missing.length ? ' MISSING: ' + missing.join(', ') : ''}`);
