/**
 * Smart Route Finder — Grid Lab page.
 * Draw walls / traffic, drag Start and Target, then watch any algorithm search step by step
 * with the matching pseudocode line highlighted. "Compare all" runs all 7 algorithms.
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { $, $$, fmtInt, fmtMs, fmtCost, Animator, GridView, board, medianTime, fillAlgoSelect } = SRF.ui;
  const { Grid } = SRF;

  let view, animator, tool = 'wall';
  let drag = null;           // 'start' | 'end' | 'paint'
  let paintValue = 1;
  let phase = 'idle';        // idle | searching | path | done
  let lastResult = null, lastAlgo = null, explored = 0, lastLine = -1;
  let drawUntil = 0;

  const el = {};

  function init() {
    ['canvas', 'msg', 'algo', 'heur', 'heurWrap', 'weight', 'weightVal', 'weightWrap', 'speed', 'run', 'pause', 'step', 'skip', 'clearPath',
     'maze', 'walls', 'traffic', 'clearBoard', 'sExplored', 'sCost', 'sSteps', 'sTime', 'pseudo', 'info', 'compare', 'compareOut']
      .forEach((k) => (el[k] = $('#gl-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()))));

    fillAlgoSelect(el.algo, 'astar');
    view = new GridView(el.canvas, board.rows, board.cols);
    view.maxH = () => Math.max(240, window.innerHeight * 0.6);
    view.resize();
    animator = new Animator({ onEvent, onFrame, onDone: onSearchDone });
    animator.setSpeed(+el.speed.value);

    el.algo.addEventListener('change', () => { showAlgoInfo(); resetSearch(); });
    el.heur.addEventListener('change', () => { if (phase === 'done') instantRun(); });
    el.weight.addEventListener('input', () => { el.weightVal.textContent = (+el.weight.value).toFixed(1); if (phase === 'done') instantRun(); });
    el.speed.addEventListener('input', () => animator.setSpeed(+el.speed.value));
    el.run.addEventListener('click', runAnimated);
    el.pause.addEventListener('click', togglePause);
    el.step.addEventListener('click', () => { if (phase !== 'searching') runAnimated(true); else animator.step(1); updatePause(); });
    el.skip.addEventListener('click', () => { if (phase === 'searching') animator.finish(); else if (phase === 'path') { view.pathShown = view.path.length; } });
    el.clearPath.addEventListener('click', resetSearch);
    $$('#page-grid [data-tool]').forEach((b) => b.addEventListener('click', () => {
      tool = b.dataset.tool;
      $$('#page-grid [data-tool]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    el.maze.addEventListener('click', () => { boardEdit(() => { board.cells = Grid.generateMaze(board.rows, board.cols, Date.now()); clearPins(); }); });
    el.walls.addEventListener('click', () => { boardEdit(() => { board.cells.fill(0); Grid.addRandomWalls(board.cells, 0.28, Date.now()); clearPins(); }); });
    el.traffic.addEventListener('click', () => { boardEdit(() => { for (let i = 0; i < board.cells.length; i++) if (board.cells[i] === 2) board.cells[i] = 0; Grid.addRandomTraffic(board.cells, board.rows, board.cols, Date.now(), 8); clearPins(); }); });
    el.clearBoard.addEventListener('click', () => { boardEdit(() => board.cells.fill(0)); });
    el.compare.addEventListener('click', compareAll);

    el.canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', () => { drag = null; });
    window.addEventListener('resize', () => { if (isVisible()) { view.resize(); requestDraw(); } });
    document.addEventListener('srf:show', (e) => { if (e.detail === 'grid') { view.resize(); requestDraw(); } });

    // a nice default board: random traffic and a wall with gaps between Start and Target
    for (let r = 2; r < board.rows - 2; r++) if (r !== 5 && r !== 17) board.cells[r * board.cols + 25] = 1;
    Grid.addRandomTraffic(board.cells, board.rows, board.cols, 12345, 6);
    clearPins();

    showAlgoInfo();
    loop();
  }

  const isVisible = () => $('#page-grid').classList.contains('active');
  function requestDraw(ms = 450) { drawUntil = Math.max(drawUntil, performance.now() + ms); }
  function loop() {
    if (performance.now() < drawUntil || phase === 'searching' || phase === 'path') {
      if (phase === 'path') {
        view.pathShown = Math.min(view.path.length, view.pathShown + Math.max(1, Math.ceil(view.path.length / 60)));
        if (view.pathShown >= view.path.length) { phase = 'done'; showFinal(); requestDraw(); }
      }
      if (isVisible()) view.render(board);
    }
    requestAnimationFrame(loop);
  }

  function clearPins() { board.cells[board.start] = 0; board.cells[board.end] = 0; }

  function boardEdit(fn) {
    animator.stop(); fn(); resetSearch(); board.changed('grid');
  }

  // ------------------------------------------------------------ algorithm info + pseudocode
  function currentAlgo() { return SRF.algorithms[el.algo.value]; }

  function configureGraph(g) {
    g.heuristicKind = el.heur.value;
    g.hScale = 1;
    return g;
  }

  function showAlgoInfo() {
    const a = currentAlgo();
    el.heurWrap.classList.toggle('hidden', !a.usesHeuristic);
    el.weightWrap.classList.toggle('hidden', a.key !== 'astar');
    el.pseudo.innerHTML = a.pseudocode.map((l, i) => `<div data-l="${i}"><span class="ln">${i + 1}</span>${SRF.ui.escape(l)}</div>`).join('');
    const opt = a.info.optimal;
    const pill = /^Yes/.test(opt) ? 'yes' : /^No/.test(opt) ? 'no' : 'maybe';
    el.info.innerHTML = `
      <h3><span class="dot" style="background:${a.color}"></span>${a.name}</h3>
      <p class="small muted" style="margin:6px 0 0">${a.info.idea}</p>
      <dl>
        <dt>Time</dt><dd class="mono">${a.info.time}</dd>
        <dt>Space</dt><dd class="mono">${a.info.space}</dd>
        <dt>Data structure</dt><dd>${a.info.structure}</dd>
        <dt>Uses weights</dt><dd>${a.info.weighted ? '<span class="pill yes">Yes</span>' : '<span class="pill no">No</span>'}</dd>
        <dt>Shortest path?</dt><dd><span class="pill ${pill}">${opt}</span></dd>
      </dl>`;
    lastLine = -1;
  }

  function highlightLine(i) {
    if (i === lastLine) return;
    const prev = el.pseudo.querySelector('.hl'); if (prev) prev.classList.remove('hl');
    const cur = el.pseudo.querySelector(`[data-l="${i}"]`); if (cur) cur.classList.add('hl');
    lastLine = i;
  }

  // ------------------------------------------------------------ running
  function resetSearch() {
    animator.stop(); view.clearSearch(); phase = 'idle'; lastResult = null; explored = 0;
    el.msg.textContent = 'Press ▶ Visualize';
    setStats('—', '—', '—', '—'); highlightLine(-1); updatePause(); requestDraw();
  }

  function setStats(ex, cost, steps, time) {
    el.sExplored.textContent = ex; el.sCost.textContent = cost; el.sSteps.textContent = steps; el.sTime.textContent = time;
  }

  function compute(record) {
    const a = currentAlgo();
    const g = configureGraph(board.graph());
    const opts = { record, weight: a.key === 'astar' ? +el.weight.value : 1 };
    const res = a.run(g, board.start, board.end, opts);
    res.timing = medianTime(() => a.run(g, board.start, board.end, { weight: opts.weight }), 5).ms;
    return { a, res };
  }

  function runAnimated(stepMode) {
    const { a, res } = compute(true);
    view.clearSearch(); view.color = a.color;
    lastResult = res; lastAlgo = a; explored = 0; phase = 'searching';
    el.msg.textContent = `${a.name} is searching…`;
    animator.start(res.events);
    if (stepMode === true) animator.pause();
    updatePause();
  }

  function instantRun() {
    const { a, res } = compute(true);
    view.clearSearch(); view.color = a.color;
    res.events.forEach((ev) => view.applyEvent(ev));
    view.stamp.fill(0);
    view.highlight = -1;
    view.path = res.path; view.pathShown = res.path.length;
    lastResult = res; lastAlgo = a; phase = 'done';
    explored = res.stats.expanded;
    showFinal(); requestDraw();
  }

  function onEvent(ev) {
    view.applyEvent(ev);
    if (ev.type === 'visit') explored++;
  }
  function onFrame() {
    const last = animator.events[animator.i - 1];
    if (last) highlightLine(last.line);
    el.sExplored.textContent = fmtInt(explored);
  }
  function onSearchDone() {
    const r = lastResult;
    view.highlight = -1;
    if (r.found) { view.path = r.path; view.pathShown = 0; phase = 'path'; }
    else { phase = 'done'; showFinal(); }
    updatePause();
  }

  function showFinal() {
    const r = lastResult; if (!r) return;
    setStats(fmtInt(r.stats.expanded), r.found ? fmtCost(r.cost) : '—', r.found ? fmtInt(r.path.length - 1) : '—', fmtMs(r.timing) + ' ms');
    el.msg.textContent = r.found
      ? `${lastAlgo.short} · cost ${fmtCost(r.cost)} · ${fmtInt(r.stats.expanded)} explored`
      : `${lastAlgo.short} · no route`;
    highlightLine(r.found ? lastAlgo.pseudocode.findIndex((l) => /return path|optimal|return path to/.test(l)) : -1);
  }

  function togglePause() {
    if (phase !== 'searching') return;
    if (animator.running) animator.pause(); else animator.resume();
    updatePause();
  }
  function updatePause() {
    el.pause.textContent = phase === 'searching' && !animator.running ? '▶ Resume' : '⏸ Pause';
    el.pause.disabled = phase !== 'searching';
  }

  // ------------------------------------------------------------ mouse
  function onDown(e) {
    const i = view.cellAt(e.clientX, e.clientY); if (i < 0) return;
    e.preventDefault();
    if (i === board.start) drag = 'start';
    else if (i === board.end) drag = 'end';
    else {
      drag = 'paint';
      const target = tool === 'wall' ? 1 : tool === 'traffic' ? 2 : 0;
      paintValue = board.cells[i] === target ? 0 : target; // click again to remove
      paint(i);
    }
  }
  function onMove(e) {
    if (!drag) return;
    const i = view.cellAt(e.clientX, e.clientY); if (i < 0) return;
    if (drag === 'paint') paint(i);
    else {
      if (board.cells[i] === 1 || i === board.start || i === board.end) return;
      board[drag] = i;
      afterEdit();
    }
  }
  function paint(i) {
    if (i === board.start || i === board.end || board.cells[i] === paintValue) return;
    board.cells[i] = paintValue;
    afterEdit();
  }
  function afterEdit() {
    if (phase === 'done' || phase === 'path') instantRun();
    else if (phase === 'searching') resetSearch();
    requestDraw();
    board.changed('grid');
  }

  // ------------------------------------------------------------ compare all
  function compareAll() {
    const g0 = board.graph();
    const rows = SRF.ALGO_ORDER.map((key) => {
      const a = SRF.algorithms[key];
      const g = configureGraph(g0);
      if (!a.usesHeuristic) g.heuristicKind = 'manhattan';
      const t = medianTime(() => a.run(g, board.start, board.end, {}), 7);
      return { a, r: t.result, ms: t.ms };
    });
    const opt = rows.find((x) => x.a.key === 'dijkstra').r;
    $('#gl-compare-card').classList.remove('hidden');
    if (!opt.found) { el.compareOut.innerHTML = '<p class="callout bad">No route between S and T.</p>'; return; }
    const minCost = opt.cost;
    const maxEx = Math.max(...rows.map((x) => x.r.stats.expanded));
    const minEx = Math.min(...rows.map((x) => x.r.stats.expanded));
    const minMs = Math.min(...rows.map((x) => x.ms));
    const tr = rows.map(({ a, r, ms }) => {
      const isOpt = Math.abs(r.cost - minCost) < 1e-9;
      return `<tr>
        <td class="l"><span class="dot" style="background:${a.color}"></span>${a.name}</td>
        <td class="${isOpt ? 'best' : ''}">${fmtCost(r.cost)}${isOpt ? '' : ` <span class="muted small">(+${(((r.cost - minCost) / minCost) * 100).toFixed(0)}%)</span>`}</td>
        <td>${fmtInt(r.path.length - 1)}</td>
        <td class="${r.stats.expanded === minEx ? 'best' : ''}">${fmtInt(r.stats.expanded)}<div class="bar" style="width:${(100 * r.stats.expanded) / maxEx}%;background:${a.color}"></div></td>
        <td>${fmtInt(r.stats.edgesChecked)}</td>
        <td>${fmtInt(r.stats.maxFrontier)}</td>
        <td class="${ms === minMs ? 'best' : ''}">${fmtMs(ms)}</td>
        <td>${isOpt ? '<span class="pill yes">✓</span>' : '<span class="pill no">✗</span>'}</td>
      </tr>`;
    }).join('');
    el.compareOut.innerHTML = `
      <div class="table-scroll"><table class="data">
        <thead><tr><th class="l">Algorithm</th><th>Route cost</th><th>Steps</th><th>Explored</th><th>Edges checked</th><th>Max queue</th><th>Time (ms)</th><th>Best route?</th></tr></thead>
        <tbody>${tr}</tbody></table></div>`;
    $('#gl-compare-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  SRF.pages = SRF.pages || {};
  SRF.pages.grid = { init };
})(typeof globalThis !== 'undefined' ? globalThis : window);
