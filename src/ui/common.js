/**
 * Smart Route Finder — shared UI helpers:
 *   • formatting helpers
 *   • Animator   (plays the recorded algorithm events frame by frame)
 *   • GridView   (draws a grid world on a <canvas>, used by Grid Lab and Race Mode)
 *   • the shared board (the grid that Grid Lab and Race Mode both use)
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;

  SRF.ALGO_ORDER = ['bfs', 'dfs', 'dijkstra', 'astar', 'greedy', 'bidirectional', 'bellmanFord'];

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const fmtInt = (x) => (x === undefined || x === null || !isFinite(x) ? '—' : Math.round(x).toLocaleString('en-US'));
  const fmtMs = (x) => (!isFinite(x) ? '—' : x < 0.01 ? x.toFixed(4) : x < 1 ? x.toFixed(3) : x < 100 ? x.toFixed(2) : x.toFixed(0));
  const fmtCost = (x) => (!isFinite(x) ? '—' : Number.isInteger(x) ? x.toLocaleString('en-US') : x.toFixed(1));
  const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Median running time of fn over `reps` runs (milliseconds). */
  function medianTime(fn, reps = 5) {
    // Browsers round performance.now() (often to 0.1 ms), so very fast runs are repeated
    // in a batch until at least 4 ms have passed, and the batch time is divided by the count.
    const ts = []; let last;
    for (let i = 0; i < reps; i++) {
      let k = 0; const t0 = SRF.algo.now(); let t1;
      do { last = fn(); k++; t1 = SRF.algo.now(); } while (t1 - t0 < 4 && k < 2000);
      ts.push((t1 - t0) / k);
    }
    ts.sort((a, b) => a - b);
    return { ms: ts[Math.floor(ts.length / 2)], result: last };
  }

  function hexToRgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  /** Builds <option>s for an algorithm <select>. */
  function fillAlgoSelect(sel, selected = 'astar') {
    sel.innerHTML = SRF.ALGO_ORDER.map((k) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${SRF.algorithms[k].name}</option>`).join('');
  }

  // ------------------------------------------------------------------ Animator
  const SPEEDS = [0.15, 0.35, 0.7, 1.5, 3, 6, 12, 30, 80, 250];

  class Animator {
    constructor({ onEvent, onFrame, onDone }) {
      this.onEvent = onEvent; this.onFrame = onFrame; this.onDone = onDone;
      this.events = []; this.i = 0; this.rate = 3; this.acc = 0; this.running = false; this.raf = 0;
    }
    setSpeed(level) { this.rate = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, level - 1))]; }
    start(events) { this.stop(); this.events = events || []; this.i = 0; this.acc = 0; this.resume(); }
    get done() { return this.i >= this.events.length; }
    resume() {
      if (this.running || this.done) return;
      this.running = true;
      const tick = () => {
        if (!this.running) return;
        this.acc += this.rate;
        let k = Math.floor(this.acc); this.acc -= k;
        while (k-- > 0 && this.i < this.events.length) this.onEvent(this.events[this.i++], this.i);
        this.onFrame && this.onFrame();
        if (this.done) { this.running = false; this.onDone && this.onDone(); return; }
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }
    pause() { this.running = false; cancelAnimationFrame(this.raf); }
    step(n = 1) {
      this.pause();
      while (n-- > 0 && this.i < this.events.length) this.onEvent(this.events[this.i++], this.i);
      this.onFrame && this.onFrame();
      if (this.done) this.onDone && this.onDone();
    }
    finish() { this.pause(); while (this.i < this.events.length) this.onEvent(this.events[this.i++], this.i); this.onFrame && this.onFrame(); this.onDone && this.onDone(); }
    stop() { this.pause(); this.events = []; this.i = 0; }
  }

  // ------------------------------------------------------------------ shared board
  const board = {
    rows: 23, cols: 51,
    cells: null, start: 0, end: 0,
    listeners: [],
    init() {
      this.cells = new Uint8Array(this.rows * this.cols);
      this.start = 11 * this.cols + 8;
      this.end = 11 * this.cols + 42;
    },
    changed(src) { this.listeners.forEach((f) => f(src)); },
    graph() { return SRF.Grid.gridToGraph(this.cells, this.rows, this.cols); },
  };
  board.init();

  // ------------------------------------------------------------------ GridView
  // state codes: 0 none, 1 frontier, 2 visited, 3 visited (backward side), 4 frontier (backward)
  class GridView {
    constructor(canvas, rows, cols) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.setSize(rows, cols);
      this.color = '#7c3aed'; this.colorB = '#2563eb'; // backward search of Bidirectional Dijkstra
      this.path = []; this.pathShown = 0;
      this.highlight = -1;
    }
    setSize(rows, cols) {
      this.rows = rows; this.cols = cols;
      this.state = new Uint8Array(rows * cols);
      this.stamp = new Float64Array(rows * cols);
      this.resize();
    }
    resize() {
      const avail = this.canvas.parentElement.clientWidth || 800;
      const dpr = window.devicePixelRatio || 1;
      this.cell = avail / this.cols;
      if (this.maxH) this.cell = Math.min(this.cell, this.maxH() / this.rows); // keep the whole board on screen
      const w = Math.floor(this.cell * this.cols), h = Math.round(this.cell * this.rows);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    clearSearch() { this.state.fill(0); this.stamp.fill(0); this.path = []; this.pathShown = 0; this.highlight = -1; }
    applyEvent(ev) {
      const n = ev.node; if (n < 0) return;
      const back = ev.side === 'b';
      if (ev.type === 'frontier') { if (this.state[n] !== 2 && this.state[n] !== 3) { this.state[n] = back ? 4 : 1; this.stamp[n] = performance.now(); } }
      else if (ev.type === 'visit') { this.state[n] = back ? 3 : 2; this.stamp[n] = performance.now(); this.highlight = n; }
    }
    cellAt(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const c = Math.floor((clientX - r.left) / this.cell), rr = Math.floor((clientY - r.top) / this.cell);
      if (c < 0 || rr < 0 || c >= this.cols || rr >= this.rows) return -1;
      return rr * this.cols + c;
    }
    render(b) {
      const ctx = this.ctx, cs = this.cell, now = performance.now();
      const W = this.cols * cs, H = this.rows * cs;
      ctx.fillStyle = '#e4e2de'; ctx.fillRect(0, 0, W, H);
      const gap = cs > 10 ? 1 : 0;
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const i = r * this.cols + c, x = c * cs, y = r * cs;
          const cell = b.cells[i];
          if (cell === 1) { ctx.fillStyle = '#3f3a36'; ctx.fillRect(x, y, cs, cs); ctx.fillStyle = '#57514c'; ctx.fillRect(x, y, cs, Math.max(1.5, cs * 0.12)); continue; }
          let fill = '#ffffff';
          const st = this.state[i];
          let scale = 1;
          if (st) {
            const age = Math.min(1, (now - this.stamp[i]) / 350);
            scale = 0.35 + 0.65 * (1 - Math.pow(1 - age, 3));
            if (st === 2) fill = hexToRgba(this.color, cell === 2 ? 0.7 : 0.42 + 0.4 * (1 - age));
            else if (st === 3) fill = hexToRgba(this.colorB, cell === 2 ? 0.7 : 0.42 + 0.4 * (1 - age));
            else if (st === 1) fill = hexToRgba(this.color, 0.16);
            else if (st === 4) fill = hexToRgba(this.colorB, 0.16);
          }
          ctx.fillStyle = cell === 2 ? '#fdecc8' : '#ffffff';
          ctx.fillRect(x + gap, y + gap, cs - gap, cs - gap);
          if (st) {
            const s = (cs - gap) * scale, o = (cs - gap - s) / 2;
            ctx.fillStyle = fill;
            ctx.fillRect(x + gap + o, y + gap + o, s, s);
          }
          if (cell === 2) { // traffic marker
            ctx.fillStyle = 'rgba(180,83,9,0.75)';
            const d = Math.max(2, cs * 0.14);
            ctx.fillRect(x + cs * 0.3, y + cs * 0.5 - d / 2, cs * 0.4, d);
            ctx.fillRect(x + cs * 0.3, y + cs * 0.3 - d / 2, cs * 0.4, d);
            ctx.fillRect(x + cs * 0.3, y + cs * 0.7 - d / 2, cs * 0.4, d);
          }
        }
      }
      // currently expanded node
      if (this.highlight >= 0 && this.pathShown === 0) {
        const r = Math.floor(this.highlight / this.cols), c = this.highlight % this.cols;
        ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 2;
        ctx.strokeRect(c * cs + 1.5, r * cs + 1.5, cs - 2, cs - 2);
      }
      // path
      if (this.pathShown > 0) {
        const p = this.path, k = Math.min(this.pathShown, p.length);
        ctx.save();
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let j = 0; j < k; j++) {
          const r = Math.floor(p[j] / this.cols), c = p[j] % this.cols;
          const x = c * cs + cs / 2, y = r * cs + cs / 2;
          j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = '#1c1917'; ctx.lineWidth = Math.max(4, cs * 0.42); ctx.stroke();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = Math.max(2.5, cs * 0.26); ctx.stroke();
        ctx.restore();
      }
      this.drawPin(b.start, '#22c55e', 'S');
      this.drawPin(b.end, '#ef4444', 'T');
    }
    drawPin(i, color, letter) {
      const ctx = this.ctx, cs = this.cell;
      const r = Math.floor(i / this.cols), c = i % this.cols;
      const x = c * cs + cs / 2, y = r * cs + cs / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 4;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, cs * 0.46, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(9, cs * 0.55)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(letter, x, y + 1);
    }
  }

  SRF.ui = { $, $$, fmtInt, fmtMs, fmtCost, escape, medianTime, hexToRgba, fillAlgoSelect, Animator, GridView, board };
})(typeof globalThis !== 'undefined' ? globalThis : window);
