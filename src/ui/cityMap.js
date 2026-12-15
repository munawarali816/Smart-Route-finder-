/**
 * Smart Route Finder — City Map page.
 *  • choose Start and Destination on a city road network (demo city or a real OpenStreetMap export)
 *  • "Fastest" (travel time, depends on the hour) or "Shortest" (distance)
 *  • time-of-day slider changes traffic -> the best route changes live
 *  • click roads to BLOCK them or add a JAM -> instant re-routing
 *  • "Best time to leave" chart: fastest travel time for every hour of the day
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { $, $$, fmtInt, fmtMs, medianTime, fillAlgoSelect, hexToRgba } = SRF.ui;
  const { City } = SRF;

  let g, start = -1, end = -1, tool = 'start';
  let canvas, ctx, base, baseCtx, over, overCtx;
  let W = 0, H = 0, dpr = 1;
  const view = { scale: 1, tx: 0, ty: 0 };
  let explored = [], path = [], pathShown = 0, animEvents = null, animI = 0, raf = 0, color = '#34d399';
  let lastResult = null, depChart = null;
  let pointer = null;
  const el = {};

  function init() {
    ['canvas', 'msg', 'algo', 'metric', 'hour', 'hourLabel', 'rush', 'run', 'compare', 'anim', 'resetRoads', 'newCity', 'file', 'route', 'compareOut', 'departure', 'depText', 'name']
      .forEach((k) => (el[k] = $('#city-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()))));
    canvas = el.canvas; ctx = canvas.getContext('2d');
    base = document.createElement('canvas'); baseCtx = base.getContext('2d');
    over = document.createElement('canvas'); overCtx = over.getContext('2d');
    fillAlgoSelect(el.algo, 'astar');

    el.algo.addEventListener('change', () => { if (lastResult) route(false); });
    el.metric.addEventListener('change', () => { refreshWeights(); if (lastResult) route(false); });
    el.hour.addEventListener('input', () => { updateHour(); refreshWeights(); if (lastResult) route(false); });
    el.run.addEventListener('click', () => route(el.anim.checked));
    el.compare.addEventListener('click', compareAll);
    el.resetRoads.addEventListener('click', () => { g.edges.forEach((e) => { e.blocked = false; e.jam = 1; }); refreshWeights(); if (lastResult) route(false); });
    el.newCity.addEventListener('click', () => loadGraph(City.generateCity(Math.floor(Math.random() * 1e6))));
    el.file.addEventListener('change', onFile);
    $$('#page-city [data-ctool]').forEach((b) => b.addEventListener('click', () => {
      tool = b.dataset.ctool;
      $$('#page-city [data-ctool]').forEach((x) => x.classList.toggle('on', x === b));
      hint();
    }));

    canvas.addEventListener('pointerdown', (e) => { pointer = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', () => { if (isVisible()) { resize(); fit(); redrawAll(); } });
    document.addEventListener('srf:show', (e) => { if (e.detail === 'city') { resize(); if (!view.fitted) fit(); redrawAll(); } });

    updateHour();
    loadGraph(City.generateCity(7));
  }

  const isVisible = () => $('#page-city').classList.contains('active');

  // ------------------------------------------------------------ graph loading
  function loadGraph(graph) {
    g = graph;
    el.name.textContent = `${g.name} · ${fmtInt(countAlive())} intersections · ${fmtInt(g.m)} roads`;
    lastResult = null; path = []; explored = []; el.route.innerHTML = ''; el.compareOut.innerHTML = '';
    if (depChart) { depChart.destroy(); depChart = null; }
    el.depText.textContent = 'Press 🧭 Find route.';
    // default start / end: two far-apart points (demo city: Walled City -> DHA)
    if (g.labels && g.labels.length) {
      start = nearestNode(g.labels[0].x, g.labels[0].y);
      end = nearestNode(g.labels[4].x, g.labels[4].y);
    } else {
      const b = g.bounds;
      start = nearestNode(b.minX + (b.maxX - b.minX) * 0.15, b.minY + (b.maxY - b.minY) * 0.2);
      end = nearestNode(b.minX + (b.maxX - b.minX) * 0.85, b.minY + (b.maxY - b.minY) * 0.8);
    }
    refreshWeights(false);
    view.fitted = false;
    if (isVisible()) { resize(); fit(); }
    redrawAll();
    hint();
  }

  function countAlive() { let c = 0; for (let i = 0; i < g.n; i++) c += g.alive[i]; return c; }

  function onFile(e) {
    const f = e.target.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(reader.result);
        if (!json.nodes || !json.edges) throw new Error('JSON must contain "nodes" and "edges"');
        loadGraph(City.fromOSM(json));
        el.msg.textContent = `Loaded ${f.name}`;
      } catch (err) { alert('Could not load this file: ' + err.message); }
    };
    reader.readAsText(f);
    e.target.value = '';
  }

  // ------------------------------------------------------------ weights / hour
  function hourText(h) {
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    const t = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const r = City.rushLevel(h);
    const label = r > 0.75 ? 'Rush hour' : r > 0.35 ? 'Busy' : r > 0.12 ? 'Moderate' : h < 5 || h > 22 ? 'Night — empty roads' : 'Light traffic';
    return [t, label, r];
  }
  function updateHour() {
    const [t, label, r] = hourText(+el.hour.value);
    el.hourLabel.innerHTML = `<span>${t}</span><span class="muted">${label}</span>`;
    el.rush.style.width = `${Math.min(100, (r / 1.15) * 100)}%`;
  }
  function refreshWeights(redraw = true) {
    City.applyTraffic(g, el.metric.value, +el.hour.value);
    if (redraw) { drawBase(); compose(); }
  }

  // ------------------------------------------------------------ view transform
  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = canvas.clientWidth; H = canvas.clientHeight;
    for (const c of [canvas, base, over]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    for (const c of [ctx, baseCtx, overCtx]) c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function fit() {
    if (!W) return;
    const b = g.bounds, pad = 36;
    view.scale = Math.min((W - 2 * pad) / (b.maxX - b.minX || 1), (H - 2 * pad) / (b.maxY - b.minY || 1));
    view.tx = (W - (b.maxX - b.minX) * view.scale) / 2 - b.minX * view.scale;
    view.ty = (H - (b.maxY - b.minY) * view.scale) / 2 - b.minY * view.scale;
    view.fitted = true;
  }
  const sx = (x) => x * view.scale + view.tx;
  const sy = (y) => y * view.scale + view.ty;

  // ------------------------------------------------------------ drawing
  function roadColor(e) {
    if (e.blocked) return '#b91c1c';
    if (g.mode !== 'time') return e.type === 'highway' ? '#78716c' : e.type === 'main' ? '#a8a29e' : '#d6d3d1';
    const f = City.congestion(e, +el.hour.value);
    if (e.jam > 1) return '#b91c1c';
    return f < 1.35 ? '#16a34a' : f < 2.0 ? '#ca8a04' : f < 2.8 ? '#ea580c' : '#dc2626';
  }
  function drawBase() {
    const c = baseCtx;
    c.fillStyle = '#f1efeb'; c.fillRect(0, 0, W, H);
    const zoomW = Math.max(0.6, Math.min(2.2, view.scale / 0.12));
    if (g.river) {
      c.save(); c.strokeStyle = '#b9d4ee'; c.lineWidth = Math.max(8, 110 * view.scale); c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); g.river.forEach(([x, y], i) => (i ? c.lineTo(sx(x), sy(y)) : c.moveTo(sx(x), sy(y)))); c.stroke(); c.restore();
    }
    const order = { street: 0, main: 1, highway: 2 };
    const edges = [...g.edges].sort((a, b) => order[a.type] - order[b.type]);
    const width = { street: 1.4, main: 2.8, highway: 4.2 };
    c.lineCap = 'round';
    for (const e of edges) {
      c.strokeStyle = roadColor(e);
      c.globalAlpha = g.mode === 'time' && e.type === 'street' && !e.blocked && e.jam === 1 ? 0.6 : 1;
      c.lineWidth = width[e.type] * zoomW;
      if (e.blocked) c.setLineDash([5, 4]); else c.setLineDash([]);
      c.beginPath(); c.moveTo(sx(g.x[e.u]), sy(g.y[e.u])); c.lineTo(sx(g.x[e.v]), sy(g.y[e.v])); c.stroke();
    }
    c.globalAlpha = 1; c.setLineDash([]);
    for (const e of g.edges) if (e.blocked) {
      const x = sx((g.x[e.u] + g.x[e.v]) / 2), y = sy((g.y[e.u] + g.y[e.v]) / 2);
      c.fillStyle = '#b91c1c'; c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 3.5, y); c.lineTo(x + 3.5, y); c.stroke();
    }
    c.font = '700 11px system-ui'; c.textAlign = 'center'; c.fillStyle = 'rgba(68, 64, 60, 0.7)';
    for (const l of g.labels || []) c.fillText(l.text.toUpperCase(), sx(l.x), sy(l.y));
    if (g.river) { c.font = 'italic 600 12px system-ui'; c.fillStyle = '#3b6ea5'; const p = g.river[Math.floor(g.river.length * 0.62)]; c.fillText(g.riverName, sx(p[0]) + 42, sy(p[1])); }
  }
  function drawOverlay(fromIndex = 0) {
    const c = overCtx;
    if (fromIndex === 0) c.clearRect(0, 0, W, H);
    c.fillStyle = hexToRgba(color, 0.95);
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
    const r = Math.max(2, Math.min(4, view.scale * 20));
    for (let k = fromIndex; k < explored.length; k++) {
      const n = explored[k];
      c.beginPath(); c.arc(sx(g.x[n]), sy(g.y[n]), r, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }
  function compose() {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(base, 0, 0, W, H);
    ctx.drawImage(over, 0, 0, W, H);
    if (pathShown > 1) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9;
      ctx.beginPath();
      for (let i = 0; i < Math.min(pathShown, path.length); i++) { const n = path[i]; i ? ctx.lineTo(sx(g.x[n]), sy(g.y[n])) : ctx.moveTo(sx(g.x[n]), sy(g.y[n])); }
      ctx.stroke();
      ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 5.5; ctx.stroke();
      ctx.restore();
    }
    pin(start, '#15803d', 'A'); pin(end, '#b91c1c', 'B');
  }
  function pin(n, col, letter) {
    if (n < 0) return;
    const x = sx(g.x[n]), y = sy(g.y[n]);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 5;
    ctx.fillStyle = col; ctx.beginPath();
    ctx.arc(x, y - 18, 11, Math.PI * 0.85, Math.PI * 2.15); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, x, y - 19);
  }
  function redrawAll() { if (!W) return; drawBase(); drawOverlay(0); compose(); }

  // ------------------------------------------------------------ interaction
  function nearestNode(x, y) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < g.n; i++) { if (!g.alive[i]) continue; const d = (g.x[i] - x) ** 2 + (g.y[i] - y) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function nearestEdge(px, py) {
    let best = null, bd = Infinity;
    for (const e of g.edges) {
      const ax = sx(g.x[e.u]), ay = sy(g.y[e.u]), bx = sx(g.x[e.v]), by = sy(g.y[e.v]);
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d < bd) { bd = d; best = e; }
    }
    return bd < 12 ? best : null;
  }
  function onPointerMove(e) {
    if (!pointer) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    if (!pointer.moved && Math.hypot(dx, dy) < 5) return;
    pointer.moved = true; pointer.x = e.clientX; pointer.y = e.clientY;
    view.tx += dx; view.ty += dy; redrawAll();
  }
  function onPointerUp(e) {
    if (!pointer) return;
    const moved = pointer.moved; pointer = null;
    if (moved) return;
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    if (tool === 'start' || tool === 'end') {
      const n = nearestNode((px - view.tx) / view.scale, (py - view.ty) / view.scale);
      if (n < 0) return;
      if (tool === 'start') start = n; else end = n;
      if (tool === 'start') { tool = 'end'; $$('#page-city [data-ctool]').forEach((x) => x.classList.toggle('on', x.dataset.ctool === 'end')); }
      if (lastResult) route(false); else { compose(); }
      hint();
    } else {
      const edge = nearestEdge(px, py); if (!edge) return;
      if (tool === 'block') edge.blocked = !edge.blocked;
      else edge.jam = edge.jam > 1 ? 1 : 6;
      refreshWeights();
      if (lastResult) route(false);
      el.msg.textContent = tool === 'block' ? (edge.blocked ? 'Road closed' : 'Road opened') : (edge.jam > 1 ? 'Jam added (6× slower)' : 'Jam removed');
    }
  }
  function onWheel(e) {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    const k = Math.exp(-e.deltaY * 0.0015);
    view.tx = px - (px - view.tx) * k; view.ty = py - (py - view.ty) * k; view.scale *= k;
    redrawAll();
  }
  function hint() {
    const t = { start: 'Click to set start A', end: 'Click to set destination B', block: 'Click a road to close / open it', jam: 'Click a road to add / remove a jam' }[tool];
    el.msg.textContent = `${t} · drag = move · scroll = zoom`;
  }

  // ------------------------------------------------------------ routing
  function routeFacts(p) {
    let dist = 0, time = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = g.adj[p[i]].find((x) => x.to === p[i + 1]); if (!a) continue;
      const e = a.e;
      dist += e.length;
      time += (e.length / (City.SPEED[e.type] / 3.6)) * City.congestion(e, +el.hour.value);
    }
    return { dist, time };
  }
  function runAlgo(key, record) {
    const a = SRF.algorithms[key];
    g.heuristicKind = 'euclidean';
    return a.run(g, start, end, { record });
  }

  function route(animate) {
    cancelAnimationFrame(raf);
    const key = el.algo.value, a = SRF.algorithms[key];
    color = a.color;
    const res = runAlgo(key, animate);
    res.timing = medianTime(() => runAlgo(key, false), 5).ms;
    lastResult = res;
    explored = []; path = res.path; drawOverlay(0);
    if (animate && res.events) {
      animEvents = res.events.filter((ev) => ev.type === 'visit'); animI = 0; pathShown = 0;
      const per = Math.max(1, Math.ceil(animEvents.length / 110));
      const tick = () => {
        const from = explored.length;
        for (let k = 0; k < per && animI < animEvents.length; k++) explored.push(animEvents[animI++].node);
        drawOverlay(from);
        if (animI >= animEvents.length) pathShown = Math.min(path.length, pathShown + Math.max(1, Math.ceil(path.length / 40)));
        compose();
        if (animI < animEvents.length || pathShown < path.length) raf = requestAnimationFrame(tick);
        else showRoute(res, a);
      };
      el.msg.textContent = `${a.name} is exploring the city…`;
      raf = requestAnimationFrame(tick);
    } else {
      // instant: show explored nodes + full path
      const rec = runAlgo(key, true);
      explored = rec.events.filter((ev) => ev.type === 'visit').map((ev) => ev.node);
      drawOverlay(0); pathShown = path.length; compose(); showRoute(res, a);
    }
  }

  function showRoute(res, a) {
    if (!res.found) {
      el.route.innerHTML = '<div class="callout bad" style="margin-top:10px">No route: blocked roads cut off the destination.</div>';
      el.msg.textContent = 'No route found'; return;
    }
    const f = routeFacts(res.path);
    const opt = runAlgo('dijkstra', false).cost;
    const isOpt = Math.abs(res.cost - opt) < 1e-6 * Math.max(1, opt);
    el.route.innerHTML = `<div class="stats tight">
      <div class="stat"><div class="k">Travel time</div><div class="v">${(f.time / 60).toFixed(1)} min</div></div>
      <div class="stat"><div class="k">Distance</div><div class="v">${(f.dist / 1000).toFixed(2)} km</div></div>
      <div class="stat"><div class="k">Explored</div><div class="v">${fmtInt(res.stats.expanded)} <span class="small muted">/ ${fmtInt(countAlive())}</span></div></div>
      <div class="stat"><div class="k">Result · ${fmtMs(res.timing)} ms</div><div class="v sm">${isOpt ? `<span class="pill yes">✓ best ${g.mode === 'time' ? 'fastest' : 'shortest'} route</span>` : `<span class="pill no">✗ ${(((res.cost - opt) / opt) * 100).toFixed(1)}% worse</span>`}</div></div></div>`;
    el.msg.textContent = `${a.short}: ${(f.time / 60).toFixed(1)} min, ${(f.dist / 1000).toFixed(2)} km`;
    departureChart();
  }

  function compareAll() {
    if (start < 0 || end < 0) return;
    $('#city-compare-card').classList.remove('hidden');
    const rows = SRF.ALGO_ORDER.map((k) => {
      const t = medianTime(() => runAlgo(k, false), 5);
      return { a: SRF.algorithms[k], r: t.result, ms: t.ms, f: t.result.found ? routeFacts(t.result.path) : null };
    });
    const opt = rows.find((x) => x.a.key === 'dijkstra').r.cost;
    const minEx = Math.min(...rows.map((x) => x.r.stats.expanded)), minMs = Math.min(...rows.map((x) => x.ms));
    el.compareOut.innerHTML = `<div class="table-scroll"><table class="data">
      <thead><tr><th class="l">Algorithm</th><th>Travel time</th><th>Distance</th><th>Explored</th><th>CPU (ms)</th><th>Best route?</th></tr></thead><tbody>
      ${rows.map(({ a, r, ms, f }) => {
        const ok = Math.abs(r.cost - opt) < 1e-6 * Math.max(1, opt);
        return `<tr><td class="l"><span class="dot" style="background:${a.color}"></span>${a.name}</td>
        <td>${f ? (f.time / 60).toFixed(1) + ' min' : '—'}</td><td>${f ? (f.dist / 1000).toFixed(2) + ' km' : '—'}</td>
        <td class="${r.stats.expanded === minEx ? 'best' : ''}">${fmtInt(r.stats.expanded)}</td>
        <td class="${ms === minMs ? 'best' : ''}">${fmtMs(ms)}</td>
        <td>${ok ? '<span class="pill yes">✓</span>' : '<span class="pill no">✗</span>'}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    $('#city-compare-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /** Fastest travel time for every hour of the day (Dijkstra, time metric). */
  function departureChart() {
    if (typeof Chart === 'undefined') return;
    const hours = [...Array(24).keys()];
    const mins = hours.map((h) => {
      City.applyTraffic(g, 'time', h);
      const r = SRF.algorithms.astar.run(g, start, end);
      return r.found ? r.cost / 60 : null;
    });
    City.applyTraffic(g, el.metric.value, +el.hour.value); // restore
    const valid = mins.filter((x) => x !== null);
    if (!valid.length) return;
    const best = Math.min(...valid), worst = Math.max(...valid);
    const bh = mins.indexOf(best), wh = mins.indexOf(worst);
    const cur = Math.floor(+el.hour.value);
    const colors = mins.map((m, h) => (h === cur ? '#0f766e' : m === best ? '#16a34a' : m === worst ? '#dc2626' : '#d6d3d1'));
    const data = { labels: hours.map((h) => `${String(h).padStart(2, '0')}:00`), datasets: [{ data: mins, backgroundColor: colors, borderRadius: 4 }] };
    if (depChart) { depChart.data = data; depChart.update('none'); }
    else depChart = new Chart(el.departure, {
      type: 'bar', data,
      options: { maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.raw.toFixed(1)} min` } } },
        scales: { x: { ticks: { color: '#6b6560', maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } },
          y: { ticks: { color: '#6b6560' }, grid: { color: '#ece9e5' }, title: { display: true, text: 'minutes', color: '#6b6560' } } } },
    });
    el.depText.innerHTML = `Best <b style="color:#15803d">${String(bh).padStart(2, '0')}:00</b> · ${best.toFixed(1)} min &nbsp;·&nbsp; Worst <b style="color:#b91c1c">${String(wh).padStart(2, '0')}:00</b> · ${worst.toFixed(1)} min &nbsp;·&nbsp; <b>+${(((worst - best) / best) * 100).toFixed(0)}%</b> in rush hour`;
  }

  SRF.pages = SRF.pages || {};
  SRF.pages.city = { init };
})(typeof globalThis !== 'undefined' ? globalThis : window);
