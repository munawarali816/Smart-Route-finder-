/**
 * Smart Route Finder — application start-up, page navigation and home page.
 *
 * ✏️  EDIT THE PROJECT DETAILS BELOW (team names, roll numbers, course, instructor).
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { $, $$ } = SRF.ui;

  const PROJECT = {
    course: 'Analysis of Algorithms — Semester Project',
    university: 'Your University Name',
    instructor: 'Instructor Name',
    team: [
      { name: 'Munawar Ali', roll: 'BSCS24F60', role: 'Algorithms & Complexity Analysis' },
      { name: 'Rehan Tariq', roll: 'BSCS24F66', role: 'Visualization & User Interface' },
      { name: 'Qazi Muhammad Aoun Faroqi', roll: 'BSCS24F64', role: 'City Map, Traffic Model & Benchmarks' },
    ],
  };

  function initHome() {
    $('#home-course').textContent = PROJECT.course;
    $('#home-meta').textContent = `${PROJECT.university} · Instructor: ${PROJECT.instructor}`;
    $('#home-team').innerHTML = PROJECT.team.map((m) => `
      <div class="card member row">
        <div class="avatar">${(m.name.split(' ')[0][0] + m.name.split(' ').slice(-1)[0][0]).toUpperCase()}</div>
        <div><b>${SRF.ui.escape(m.name)}</b> <span class="muted small">${SRF.ui.escape(m.roll)}</span><div class="small muted">${SRF.ui.escape(m.role)}</div></div>
      </div>`).join('');
    $('#home-algos').innerHTML = SRF.ALGO_ORDER.map((k) => {
      const a = SRF.algorithms[k];
      return `<span class="chip"><span class="dot" style="background:${a.color}"></span>${a.name} <span class="muted mono small">${a.info.time}</span></span>`;
    }).join('');
    heroAnimation();
  }

  /** Small looping A* animation on the home page. */
  function heroAnimation() {
    const canvas = $('#hero-canvas');
    const rows = 15, cols = 27;
    const b = { rows, cols, cells: null, start: 7 * cols + 2, end: 7 * cols + 24 };
    const view = new SRF.ui.GridView(canvas, rows, cols);
    let events = [], i = 0, wait = 0, path = [];
    function next() {
      b.cells = SRF.Grid.generateMaze(rows, cols, Math.floor(Math.random() * 1e9));
      SRF.Grid.addRandomTraffic(b.cells, rows, cols, Math.floor(Math.random() * 1e9), 3);
      b.cells[b.start] = 0; b.cells[b.end] = 0; b.cells[b.start + 1] = 0; b.cells[b.end - 1] = 0;
      const g = SRF.Grid.gridToGraph(b.cells, rows, cols);
      const keys = ['astar', 'dijkstra', 'bidirectional', 'bfs'];
      const a = SRF.algorithms[keys[Math.floor(Math.random() * keys.length)]];
      const r = a.run(g, b.start, b.end, { record: true });
      view.clearSearch(); view.color = a.color; events = r.events; path = r.path; i = 0; wait = 0;
      $('#hero-caption').innerHTML = `<span class="dot" style="background:${a.color}"></span>${a.name}`;
    }
    function frame() {
      if ($('#page-home').classList.contains('active')) {
        if (i < events.length) { for (let k = 0; k < 4 && i < events.length; k++) view.applyEvent(events[i++]); }
        else if (view.pathShown < path.length) { view.path = path; view.pathShown += 1; view.highlight = -1; }
        else if (++wait > 90) next();
        view.render(b);
      }
      requestAnimationFrame(frame);
    }
    next(); frame();
    window.addEventListener('resize', () => view.resize());
    document.addEventListener('srf:show', (e) => { if (e.detail === 'home') view.resize(); });
  }

  function show(page) {
    if (!$('#page-' + page)) page = 'home';
    $$('section.page').forEach((s) => s.classList.toggle('active', s.id === 'page-' + page));
    $$('nav.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
    if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
    requestAnimationFrame(() => document.dispatchEvent(new CustomEvent('srf:show', { detail: page })));
    window.scrollTo({ top: 0 });
  }

  function start() {
    $$('[data-page]').forEach((b) => b.addEventListener('click', () => show(b.dataset.page)));
    initHome();
    SRF.pages.grid.init();
    SRF.pages.race.init();
    SRF.pages.city.init();
    SRF.pages.analysis.init();
    show((location.hash || '#home').slice(1));
    window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  }

  document.addEventListener('DOMContentLoaded', start);
})(typeof globalThis !== 'undefined' ? globalThis : window);
