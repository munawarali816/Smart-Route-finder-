/**
 * Smart Route Finder — Grid world + graph generators.
 *
 * A grid of R x C cells becomes a graph: every free cell is a node and it is
 * connected to its 4 neighbours (up, down, left, right).
 *   cell 0 = empty road   (edge weight 1)
 *   cell 1 = wall         (no node / no edges)
 *   cell 2 = traffic jam  (entering it costs TRAFFIC_COST)
 */
(function (root) {
  'use strict';
  const SRF = (root.SRF = root.SRF || {});

  const EMPTY = 0, WALL = 1, TRAFFIC = 2;
  const TRAFFIC_COST = 5;

  /** Small, fast, seedable random number generator (mulberry32). */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Build a Graph from a grid. Edge weight = average cost of the two cells it joins. */
  function gridToGraph(cells, rows, cols) {
    const g = new SRF.Graph(rows * cols, false);
    g.heuristicKind = 'manhattan';
    g.rows = rows; g.cols = cols;
    const cost = (i) => (cells[i] === TRAFFIC ? TRAFFIC_COST : 1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        g.x[i] = c; g.y[i] = r;
        if (cells[i] === WALL) continue;
        if (c + 1 < cols && cells[i + 1] !== WALL) g.addEdge(i, i + 1, (cost(i) + cost(i + 1)) / 2);
        if (r + 1 < rows && cells[i + cols] !== WALL) g.addEdge(i, i + cols, (cost(i) + cost(i + cols)) / 2);
      }
    }
    return g;
  }

  /** Perfect maze with the randomized depth-first "recursive backtracker", then a few extra openings. */
  function generateMaze(rows, cols, seed = Date.now()) {
    const rand = rng(seed);
    const cells = new Uint8Array(rows * cols).fill(WALL);
    const stack = [[1, 1]];
    cells[1 * cols + 1] = EMPTY;
    const dirs = [[0, 2], [0, -2], [2, 0], [-2, 0]];
    while (stack.length) {
      const [r, c] = stack[stack.length - 1];
      const options = [];
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr > 0 && nr < rows - 1 && nc > 0 && nc < cols - 1 && cells[nr * cols + nc] === WALL) options.push([nr, nc, dr, dc]);
      }
      if (!options.length) { stack.pop(); continue; }
      const [nr, nc, dr, dc] = options[Math.floor(rand() * options.length)];
      cells[(r + dr / 2) * cols + (c + dc / 2)] = EMPTY;
      cells[nr * cols + nc] = EMPTY;
      stack.push([nr, nc]);
    }
    // knock down ~8% of the inner walls so that several routes exist (more interesting comparisons)
    for (let r = 1; r < rows - 1; r++)
      for (let c = 1; c < cols - 1; c++)
        if (cells[r * cols + c] === WALL && rand() < 0.08) cells[r * cols + c] = EMPTY;
    return cells;
  }

  /** Random "traffic" blobs on empty cells. */
  function addRandomTraffic(cells, rows, cols, seed = Date.now(), blobs = 7) {
    const rand = rng(seed);
    for (let b = 0; b < blobs; b++) {
      const cr = Math.floor(rand() * rows), cc = Math.floor(rand() * cols);
      const rad = 2 + rand() * 3.5;
      for (let r = Math.max(0, Math.floor(cr - rad)); r <= Math.min(rows - 1, cr + rad); r++)
        for (let c = Math.max(0, Math.floor(cc - rad)); c <= Math.min(cols - 1, cc + rad); c++) {
          const i = r * cols + c;
          if (cells[i] === EMPTY && (r - cr) ** 2 + (c - cc) ** 2 <= rad * rad && rand() < 0.85) cells[i] = TRAFFIC;
        }
    }
    return cells;
  }

  /** Random obstacles (used by the "random walls" button). */
  function addRandomWalls(cells, density = 0.25, seed = Date.now()) {
    const rand = rng(seed);
    for (let i = 0; i < cells.length; i++) if (cells[i] === EMPTY && rand() < density) cells[i] = WALL;
    return cells;
  }

  /**
   * Benchmark graph: a W x H "road grid", weight = 10..15 (length 10 x congestion 1.0-1.5).
   * V = W*H nodes, E ≈ 2V edges (sparse, like real road networks).
   */
  function benchmarkGraph(n, seed = 42) {
    const rand = rng(seed);
    const W = Math.max(2, Math.round(Math.sqrt(n)));
    const H = Math.max(2, Math.round(n / W));
    const g = new SRF.Graph(W * H, false);
    g.heuristicKind = 'manhattan';
    g.hScale = 10; // min weight is 10 -> 10 x Manhattan distance is admissible
    for (let r = 0; r < H; r++)
      for (let c = 0; c < W; c++) {
        const i = r * W + c;
        g.x[i] = c; g.y[i] = r;
        if (c + 1 < W) g.addEdge(i, i + 1, 10 + Math.floor(rand() * 6));
        if (r + 1 < H) g.addEdge(i, i + W, 10 + Math.floor(rand() * 6));
      }
    g.source = Math.floor(H / 4) * W + Math.floor(W / 4);
    g.target = Math.floor((3 * H) / 4) * W + Math.floor((3 * W) / 4);
    return g;
  }

  SRF.Grid = { EMPTY, WALL, TRAFFIC, TRAFFIC_COST, rng, gridToGraph, generateMaze, addRandomTraffic, addRandomWalls, benchmarkGraph };
})(typeof globalThis !== 'undefined' ? globalThis : window);
