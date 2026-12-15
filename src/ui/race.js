/**
 * Smart Route Finder — Race Mode.
 * Up to 4 algorithms search the SAME grid side by side. Every frame each racer performs the
 * same number of basic operations (queue pushes / pops), so the race shows how much WORK each
 * algorithm needs — the fair way to compare them, independent of the computer's speed.
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { $, $$, fmtInt, fmtMs, fmtCost, GridView, board, medianTime } = SRF.ui;
  const SPEEDS = [0.3, 0.7, 1.5, 3, 6, 12, 25, 50, 100, 250];
  const MEDALS = ['🥇', '🥈', '🥉', '4️⃣'];

  let racers = [];
  let running = false, finishedCount = 0, raf = 0;

  function init() {
    const box = $('#race-checks');
    const defaults = ['bfs', 'dfs', 'dijkstra', 'astar'];
    box.innerHTML = SRF.ALGO_ORDER.map((k) => {
      const a = SRF.algorithms[k];
      return `<label><input type="checkbox" value="${k}" ${defaults.includes(k) ? 'checked' : ''}><span class="dot" style="background:${a.color}"></span>${a.short}</label>`;
    }).join('');
    box.addEventListener('change', (e) => {
      const checked = $$('input:checked', box);
      if (checked.length > 4) { e.target.checked = false; flash('Maximum 4 racers'); return; }
      buildRacers();
    });
    $('#race-start').addEventListener('click', start);
    $('#race-reset').addEventListener('click', () => { stop(); buildRacers(); });
    $('#race-maze').addEventListener('click', () => { stop(); board.cells = SRF.Grid.generateMaze(board.rows, board.cols, Date.now()); pins(); board.changed('race'); buildRacers(); });
    $('#race-traffic').addEventListener('click', () => { stop(); for (let i = 0; i < board.cells.length; i++) if (board.cells[i] === 2) board.cells[i] = 0; SRF.Grid.addRandomTraffic(board.cells, board.rows, board.cols, Date.now(), 8); pins(); board.changed('race'); buildRacers(); });
    $('#race-open').addEventListener('click', () => { stop(); board.cells.fill(0); board.changed('race'); buildRacers(); });
    board.listeners.push((src) => { if (src !== 'race' && !running) buildRacers(); });
    document.addEventListener('srf:show', (e) => { if (e.detail === 'race') { racers.forEach((r) => { r.view.resize(); r.view.render(board); }); } });
    window.addEventListener('resize', () => racers.forEach((r) => { r.view.resize(); r.view.render(board); }));
    buildRacers();
  }

  function pins() { board.cells[board.start] = 0; board.cells[board.end] = 0; }
  function flash(t) { const m = $('#race-msg'); m.textContent = t; }

  function buildRacers() {
    const keys = $$('#race-checks input:checked').map((x) => x.value);
    const grid = $('#race-grid');
    grid.innerHTML = keys.map((k) => {
      const a = SRF.algorithms[k];
      return `<div class="card racer" data-k="${k}">
        <h3><span><span class="dot" style="background:${a.color}"></span>${a.name}</span><span class="counters" data-c>ready</span></h3>
        <div class="canvas-wrap"><canvas></canvas></div>
      </div>`;
    }).join('');
    racers = keys.map((k) => {
      const card = grid.querySelector(`[data-k="${k}"]`);
      const view = new GridView(card.querySelector('canvas'), board.rows, board.cols);
      view.color = SRF.algorithms[k].color;
      requestAnimationFrame(() => { view.resize(); view.render(board); });
      return { a: SRF.algorithms[k], view, card, counter: card.querySelector('[data-c]') };
    });
    $('#race-results').innerHTML = '';
    flash(keys.length ? '' : 'Select at least one algorithm');
  }

  function start() {
    stop();
    if (!racers.length) return;
    const g = board.graph();
    g.heuristicKind = 'manhattan';
    finishedCount = 0;
    racers.forEach((r) => {
      r.res = r.a.run(g, board.start, board.end, { record: true });
      r.ms = medianTime(() => r.a.run(g, board.start, board.end, {}), 5).ms;
      r.i = 0; r.explored = 0; r.done = false; r.rank = 0; r.ops = 0;
      r.view.clearSearch();
      const old = r.card.querySelector('.medal'); if (old) old.remove();
    });
    $('#race-results').innerHTML = '';
    running = true; flash('');
    let acc = 0;
    const tick = () => {
      if (!running) return;
      acc += SPEEDS[(+$('#race-speed').value) - 1];
      const k = Math.floor(acc); acc -= k;
      for (const r of racers) {
        if (r.done) {
          if (r.view.pathShown < r.view.path.length) r.view.pathShown += Math.max(1, Math.ceil(r.view.path.length / 50));
          r.view.render(board);
          continue;
        }
        const evs = r.res.events;
        let n = k;
        while (n > 0 && r.i < evs.length) {
          const ev = evs[r.i++];
          r.view.applyEvent(ev);
          if (ev.type === 'visit') r.explored++;
          if (ev.type !== 'found') { r.ops++; n--; }
        }
        r.counter.textContent = `${fmtInt(r.explored)} explored`;
        if (r.i >= evs.length) finish(r);
        r.view.render(board);
      }
      if (finishedCount === racers.length && racers.every((r) => r.view.pathShown >= r.view.path.length)) { running = false; showResults(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  function finish(r) {
    r.done = true; finishedCount++; r.rank = finishedCount;
    r.view.highlight = -1;
    r.view.path = r.res.path; r.view.pathShown = 0;
    const m = document.createElement('div');
    m.className = 'medal'; m.textContent = MEDALS[r.rank - 1] || r.rank;
    r.card.appendChild(m);
    r.counter.textContent = r.res.found ? `finished · ${fmtInt(r.explored)} explored · cost ${fmtCost(r.res.cost)}` : 'no route';
  }

  function stop() { running = false; cancelAnimationFrame(raf); }

  function showResults() {
    const best = Math.min(...racers.map((r) => r.res.cost));
    const dj = SRF.algorithms.dijkstra.run(board.graph(), board.start, board.end).cost;
    const sorted = [...racers].sort((a, b) => a.rank - b.rank);
    $('#race-results').innerHTML = `
      <div class="card"><h3>🏁 Results</h3>
      <div class="table-scroll"><table class="data">
      <thead><tr><th>Place</th><th class="l">Algorithm</th><th>Operations</th><th>Nodes explored</th><th>Route cost</th><th>Real time (ms)</th><th>Shortest?</th></tr></thead>
      <tbody>${sorted.map((r) => {
        const opt = Math.abs(r.res.cost - dj) < 1e-9;
        return `<tr><td>${MEDALS[r.rank - 1] || r.rank}</td>
          <td class="l"><span class="dot" style="background:${r.a.color}"></span>${r.a.name}</td>
          <td>${fmtInt(r.ops)}</td><td>${fmtInt(r.explored)}</td>
          <td class="${r.res.cost === best ? 'best' : ''}">${fmtCost(r.res.cost)}</td>
          <td>${fmtMs(r.ms)}</td>
          <td>${opt ? '<span class="pill yes">✓</span>' : '<span class="pill no">✗</span>'}</td></tr>`;
      }).join('')}</tbody></table></div>
</div>`;
    flash('');
    $('#race-results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  SRF.pages = SRF.pages || {};
  SRF.pages.race = { init };
})(typeof globalThis !== 'undefined' ? globalThis : window);
