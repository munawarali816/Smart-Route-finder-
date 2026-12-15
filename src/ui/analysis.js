/**
 * Smart Route Finder — Analysis Lab.
 *  1. Running time vs graph size (log-log) for C++ results, live browser runs or a loaded CSV
 *  2. Empirical growth exponent (slope of the log-log line) vs the theoretical complexity
 *  3. Experiment: Dijkstra with a binary heap vs a plain array
 *  4. Experiment: A* heuristics (admissible vs weighted)
 *  5. Experiment: negative edges — Dijkstra fails, Bellman-Ford works
 *  6. Complexity reference table
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { $, fmtInt, fmtMs, fmtCost, medianTime } = SRF.ui;

  const LOG2 = (x) => Math.log(x) / Math.LN2;
  const THEORY = {
    bfs: ['O(V + E)', (V, E) => V + E],
    dfs: ['O(V + E)', (V, E) => V + E],
    dijkstra: ['O((V + E) log V)', (V, E) => (V + E) * LOG2(V)],
    astar: ['O((V + E) log V)', (V, E) => (V + E) * LOG2(V)],
    greedy: ['O((V + E) log V)', (V, E) => (V + E) * LOG2(V)],
    bidirectional: ['O((V + E) log V)', (V, E) => (V + E) * LOG2(V)],
    bellmanFord: ['O(V · E)', (V, E) => V * E],
    dijkstraArray: ['O(V²)', (V) => V * V],
  };
  const ORDER = [...SRF.ALGO_ORDER, 'dijkstraArray'];
  const datasets = { cpp: null, browser: null, file: null };
  let charts = {};

  function init() {
    if (root.SRF_CPP_RESULTS) datasets.cpp = root.SRF_CPP_RESULTS.rows;
    $('#an-dataset').addEventListener('change', render);
    $('#an-theory').addEventListener('change', render);
    $('#an-run').addEventListener('click', runBrowserBenchmark);
    $('#an-csv').addEventListener('change', loadCsv);
    $('#an-heur-run').addEventListener('click', heuristicExperiment);
    $('#an-neg-dij').addEventListener('click', () => negativeDemo('dijkstra'));
    $('#an-neg-bf').addEventListener('click', () => negativeDemo('bellmanFord'));
    $('#an-neg-cycle').addEventListener('change', () => { drawNegative(null); $('#an-neg-out').innerHTML = ''; });
    document.addEventListener('srf:show', (e) => { if (e.detail === 'analysis' && !charts.time) render(); });
    if (root.SRF_CPP_RESULTS) $('#an-cpp-meta').textContent = root.SRF_CPP_RESULTS.meta;
    complexityTable();
    drawNegative(null);
  }

  // ------------------------------------------------------------ data
  function current() {
    const k = $('#an-dataset').value;
    return datasets[k] || [];
  }
  function byAlgo(rows) {
    const m = {};
    for (const r of rows) (m[r.algorithm] = m[r.algorithm] || []).push(r);
    Object.values(m).forEach((a) => a.sort((x, y) => x.V - y.V));
    return m;
  }
  function parseCsv(text) {
    const lines = text.trim().split(/\r?\n/);
    const head = lines.shift().split(',').map((s) => s.trim());
    return lines.map((l) => {
      const c = l.split(','); const o = {};
      head.forEach((h, i) => (o[h] = h === 'algorithm' ? c[i].trim() : +c[i]));
      return o;
    });
  }
  function loadCsv(e) {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        datasets.file = parseCsv(rd.result);
        const opt = $('#an-dataset option[value=file]'); opt.disabled = false; opt.textContent = f.name;
        $('#an-dataset').value = 'file'; render();
      } catch (err) { alert('Could not read CSV: ' + err.message); }
    };
    rd.readAsText(f);
  }

  /** Least-squares slope of log(y) against log(x). */
  function slope(pts) {
    const n = pts.length; if (n < 2) return NaN;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const [x, y] of pts) { const a = Math.log(x), b = Math.log(y); sx += a; sy += b; sxx += a * a; sxy += a * b; }
    return (n * sxy - sx * sy) / (n * sxx - sx * sx);
  }

  // ------------------------------------------------------------ charts
  function logChart(canvas, sets, yTitle) {
    return new Chart(canvas, {
      type: 'scatter',
      data: { datasets: sets },
      options: {
        maintainAspectRatio: false, animation: false,
        plugins: { legend: { labels: { color: '#44403c', boxWidth: 12, usePointStyle: true, filter: (i) => !i.text.startsWith('theory') } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: V=${fmtInt(c.raw.x)}, ${fmtMs(c.raw.y)}` } } },
        scales: {
          x: { type: 'logarithmic', title: { display: true, text: 'V (number of nodes, log scale)', color: '#6b6560' }, ticks: { color: '#6b6560', callback: (v) => (/^(1|2|5)/.test(String(v)) ? fmtInt(v) : '') }, grid: { color: '#ece9e5' } },
          y: { type: 'logarithmic', title: { display: true, text: yTitle, color: '#6b6560' }, ticks: { color: '#6b6560', callback: (v) => (/^(1|2|5)/.test(String(v)) ? (v < 1 ? v : fmtInt(v)) : '') }, grid: { color: '#ece9e5' } },
        },
      },
    });
  }

  function render() {
    const rows = current();
    const groups = byAlgo(rows);
    const showTheory = $('#an-theory').checked;
    Object.values(charts).forEach((c) => c.destroy()); charts = {};
    if (!rows.length) {
      $('#an-fit').innerHTML = '<p class="muted">No data yet.</p>';
      return;
    }
    const timeSets = [], expSets = [];
    for (const k of ORDER) {
      const g = groups[k]; if (!g) continue;
      const a = SRF.algorithms[k];
      timeSets.push({ label: a.short, data: g.map((r) => ({ x: r.V, y: Math.max(r.time_ms, 1e-4) })), showLine: true, borderColor: a.color, backgroundColor: a.color, pointRadius: 3, borderWidth: 2 });
      expSets.push({ label: a.short, data: g.map((r) => ({ x: r.V, y: Math.max(1, r.expanded) })), showLine: true, borderColor: a.color, backgroundColor: a.color, pointRadius: 3, borderWidth: 2 });
      if (showTheory) {
        const f = THEORY[k][1];
        const c = Math.exp(g.reduce((s, r) => s + Math.log(Math.max(r.time_ms, 1e-4)) - Math.log(f(r.V, r.E)), 0) / g.length);
        timeSets.push({ label: 'theory ' + a.short, data: g.map((r) => ({ x: r.V, y: c * f(r.V, r.E) })), showLine: true, borderColor: a.color, borderDash: [5, 5], pointRadius: 0, borderWidth: 1.2 });
      }
    }
    charts.time = logChart($('#an-chart-time'), timeSets, 'running time (ms, log scale)');
    charts.explored = logChart($('#an-chart-explored'), expSets, 'nodes explored / relaxations (log scale)');

    // ---- fit table
    const tr = ORDER.filter((k) => groups[k]).map((k) => {
      const g = groups[k], a = SRF.algorithms[k];
      const s = slope(g.map((r) => [r.V, Math.max(r.time_ms, 1e-4)]));
      const ts = slope(g.map((r) => [r.V, THEORY[k][1](r.V, r.E)]));
      const big = g[g.length - 1];
      let verdict;
      if (Math.abs(s - ts) <= 0.3) verdict = '<span class="pill yes">matches theory</span>';
      else if (s < ts) verdict = '<span class="pill maybe">faster than worst case</span>';
      else verdict = '<span class="pill no">slower (memory effects)</span>';
      return `<tr><td class="l"><span class="dot" style="background:${a.color}"></span>${a.name}</td>
        <td class="mono l">${THEORY[k][0]}</td><td>${isFinite(ts) ? ts.toFixed(2) : '—'}</td><td><b>${isFinite(s) ? s.toFixed(2) : '—'}</b></td>
        <td>${fmtInt(big.V)}</td><td>${fmtMs(big.time_ms)}</td><td>${fmtInt(big.expanded)}</td><td>${verdict}</td></tr>`;
    }).join('');
    $('#an-fit').innerHTML = `<div class="table-scroll"><table class="data">
      <thead><tr><th class="l">Algorithm</th><th class="l">Big-O</th><th>Expected slope</th><th>Measured slope</th><th>Largest V</th><th>Time (ms)</th><th>Explored</th><th>Verdict</th></tr></thead>
      <tbody>${tr}</tbody></table></div>
`;

    heapChart(groups);
  }

  function heapChart(groups) {
    const h = groups.dijkstra, a = groups.dijkstraArray;
    if (!h || !a) { $('#an-heap-text').textContent = ''; return; }
    const maxV = a[a.length - 1].V;
    const hh = h.filter((r) => r.V <= maxV * 1.01);
    charts.heap = logChart($('#an-chart-heap'), [
      { label: 'Binary heap O((V+E) log V)', data: hh.map((r) => ({ x: r.V, y: r.time_ms })), showLine: true, borderColor: '#7c3aed', backgroundColor: '#7c3aed', borderWidth: 2 },
      { label: 'Array O(V²)', data: a.map((r) => ({ x: r.V, y: r.time_ms })), showLine: true, borderColor: '#f97316', backgroundColor: '#f97316', borderWidth: 2 },
    ], 'running time (ms, log scale)');
    const last = a[a.length - 1], match = h.find((r) => Math.abs(r.V - last.V) / last.V < 0.02);
    const first = a[0], m0 = h.find((r) => Math.abs(r.V - first.V) / first.V < 0.02);
    if (match && m0) {
      $('#an-heap-text').innerHTML = `Array version is <b>${(first.time_ms / m0.time_ms).toFixed(0)}×</b> slower at V = ${fmtInt(first.V)} and <b>${(last.time_ms / match.time_ms).toFixed(0)}×</b> slower at V = ${fmtInt(last.V)}.`;
    }
  }

  // ------------------------------------------------------------ live browser benchmark
  async function runBrowserBenchmark() {
    const btn = $('#an-run'); btn.disabled = true;
    const max = +$('#an-max').value;
    const sizes = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000].filter((s) => s <= max);
    const limits = { bellmanFord: 20000, dijkstraArray: 10000 };
    const jobs = [];
    for (const n of sizes) for (const k of ORDER) if (n <= (limits[k] || Infinity)) jobs.push([n, k]);
    const rows = [];
    let gCache = null, gN = 0;
    for (let j = 0; j < jobs.length; j++) {
      const [n, k] = jobs[j];
      if (gN !== n) { gCache = SRF.Grid.benchmarkGraph(n, 42); gN = n; }
      const g = gCache;
      $('#an-status').textContent = `Running ${SRF.algorithms[k].short} on V = ${fmtInt(g.n)}…`;
      $('#an-progress').style.width = `${(100 * j) / jobs.length}%`;
      await new Promise((r) => setTimeout(r, 0));
      const reps = n <= 20000 ? 5 : 3;
      const t = medianTime(() => SRF.algorithms[k].run(g, g.source, g.target), reps);
      rows.push({ algorithm: k, V: g.n, E: g.m, time_ms: t.ms, expanded: t.result.stats.expanded, edges_checked: t.result.stats.edgesChecked, cost: t.result.cost });
    }
    $('#an-progress').style.width = '100%';
    $('#an-status').textContent = `Done · ${jobs.length} measurements`;
    datasets.browser = rows;
    const opt = $('#an-dataset option[value=browser]'); opt.disabled = false; opt.textContent = 'Browser run';
    $('#an-dataset').value = 'browser';
    $('#an-download').classList.remove('hidden');
    $('#an-download').onclick = () => {
      const csv = 'algorithm,V,E,time_ms,expanded,edges_checked,cost\n' + rows.map((r) => [r.algorithm, r.V, r.E, r.time_ms.toFixed(4), r.expanded, r.edges_checked, r.cost].join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'browser-results.csv'; a.click();
    };
    btn.disabled = false;
    render();
  }

  // ------------------------------------------------------------ heuristic experiment
  function heuristicExperiment() {
    const g = SRF.Grid.benchmarkGraph(90000, 7);
    const s = g.source, t = g.target;
    const variants = [
      ['Dijkstra (h = 0)', 'dijkstra', 'zero', 1],
      ['A* — Manhattan (admissible, tight)', 'astar', 'manhattan', 1],
      ['A* — Euclidean (admissible, weaker)', 'astar', 'euclidean', 1],
      ['A* — Chebyshev (admissible, weakest)', 'astar', 'chebyshev', 1],
      ['Weighted A* — W = 1.1', 'astar', 'manhattan', 1.1],
      ['Weighted A* — W = 1.25', 'astar', 'manhattan', 1.25],
      ['Weighted A* — W = 2', 'astar', 'manhattan', 2],
      ['Greedy Best-First (h only)', 'greedy', 'manhattan', 1],
    ];
    const res = variants.map(([label, key, hk, W]) => {
      g.heuristicKind = hk; g.hScale = 10;
      const m = medianTime(() => SRF.algorithms[key].run(g, s, t, { weight: W }), 3);
      return { label, r: m.result, ms: m.ms };
    });
    const opt = res[0].r.cost, base = res[0].r.stats.expanded;
    $('#an-heur-out').innerHTML = `<div class="table-scroll"><table class="data"><thead><tr><th class="l">Variant</th><th>Nodes explored</th><th>% of Dijkstra</th><th>Route cost</th><th>Above optimal</th><th>Time (ms)</th></tr></thead><tbody>
      ${res.map(({ label, r, ms }) => `<tr><td class="l">${label}</td><td>${fmtInt(r.stats.expanded)}<div class="bar" style="width:${(100 * r.stats.expanded) / base}%"></div></td>
        <td>${((100 * r.stats.expanded) / base).toFixed(1)}%</td><td>${fmtCost(r.cost)}</td>
        <td class="${r.cost === opt ? 'best' : ''}">${r.cost === opt ? '0% ✓' : '+' + (((r.cost - opt) / opt) * 100).toFixed(1) + '%'}</td><td>${fmtMs(ms)}</td></tr>`).join('')}
      </tbody></table></div>
`;
  }

  // ------------------------------------------------------------ negative edges
  const NEG_NODES = [['S', 60, 120], ['A', 230, 45], ['B', 230, 195], ['T', 400, 120]];
  function negGraph() {
    const g = new SRF.Graph(4, true);
    g.addEdge(0, 1, 2); g.addEdge(0, 2, 4); g.addEdge(2, 1, -3); g.addEdge(1, 3, 2);
    if ($('#an-neg-cycle').checked) g.addEdge(1, 2, 0);
    return g;
  }
  function drawNegative(path) {
    const g = negGraph();
    const on = new Set();
    if (path) for (let i = 0; i + 1 < path.length; i++) on.add(path[i] + '-' + path[i + 1]);
    const edgeSvg = g.edges.map((e) => {
      const [, x1, y1] = NEG_NODES[e.u], [, x2, y2] = NEG_NODES[e.v];
      const bend = (e.u === 1 && e.v === 2) ? 40 : (e.u === 2 && e.v === 1 && $('#an-neg-cycle').checked) ? -40 : 0;
      const mx = (x1 + x2) / 2 + bend, my = (y1 + y2) / 2;
      const hl = on.has(e.u + '-' + e.v);
      const col = hl ? '#d97706' : e.w < 0 ? '#dc2626' : '#78716c';
      return `<path d="M${x1},${y1} Q${mx},${my} ${x2},${y2}" stroke="${col}" stroke-width="${hl ? 4 : 2}" fill="none" marker-end="url(#arr${hl ? 'h' : e.w < 0 ? 'n' : ''})"/>
        <text x="${(x1 + x2) / 2 + bend * 0.6 + (e.u === 0 ? -14 : 12)}" y="${my - 6}" font-size="15" font-weight="700" fill="${col}">${e.w}</text>`;
    }).join('');
    const nodes = NEG_NODES.map(([n, x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="#ffffff" stroke="#0f766e" stroke-width="2.5"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-weight="800">${n}</text>`).join('');
    const mk = (id, c) => `<marker id="arr${id}" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
    $('#an-neg-svg').innerHTML = `<svg class="neg" viewBox="0 0 460 240" width="100%" style="max-width:520px"><defs>${mk('', '#78716c')}${mk('n', '#dc2626')}${mk('h', '#d97706')}</defs>${edgeSvg}${nodes}</svg>`;
  }
  function negativeDemo(key) {
    const g = negGraph();
    const r = SRF.algorithms[key].run(g, 0, 3);
    drawNegative(r.found ? r.path : null);
    const names = (p) => p.map((i) => NEG_NODES[i][0]).join(' → ');
    let html;
    if (key === 'bellmanFord' && r.negativeCycle) html = `<div class="callout bad"><b>Bellman-Ford:</b> negative cycle detected ✓</div>`;
    else if (key === 'bellmanFord') html = `<div class="callout good"><b>Bellman-Ford:</b> ${names(r.path)} = <b>${r.cost}</b> ✓ correct</div>`;
    else html = `<div class="callout bad"><b>Dijkstra:</b> ${r.found ? `${names(r.path)} = <b>${r.cost}</b>` : 'no path'} ✗ wrong (correct: S → B → A → T = 3)</div>`;
    $('#an-neg-out').innerHTML = html;
  }

  // ------------------------------------------------------------ complexity table
  function complexityTable() {
    const rows = ORDER.map((k) => {
      const a = SRF.algorithms[k];
      const opt = a.info.optimal; const pill = /^Yes/.test(opt) ? 'yes' : /^No/.test(opt) ? 'no' : 'maybe';
      return `<tr><td class="l"><span class="dot" style="background:${a.color}"></span>${a.name}</td><td class="mono l">${a.info.time}</td><td class="mono l">${a.info.space}</td>
        <td class="l">${a.info.structure}</td><td class="l">${a.info.weighted ? '✓' : '✗'}</td><td class="l"><span class="pill ${pill}">${opt}</span></td></tr>`;
    }).join('');
    $('#an-complexity').innerHTML = `<div class="table-scroll"><table class="data"><thead><tr><th>Algorithm</th><th class="l">Time</th><th class="l">Space</th><th class="l">Data structure</th><th class="l">Weights</th><th class="l">Shortest path guaranteed?</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  SRF.pages = SRF.pages || {};
  SRF.pages.analysis = { init, render };
})(typeof globalThis !== 'undefined' ? globalThis : window);
