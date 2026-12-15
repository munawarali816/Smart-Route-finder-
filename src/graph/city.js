/**
 * Smart Route Finder — City road network + traffic model.
 *
 * 1) generateCity(seed): builds a realistic demo city (Lahore-inspired layout):
 *      • streets on a jittered grid, some missing (dead ends, irregular blocks)
 *      • main boulevards, an outer ring road and a diagonal expressway
 *      • a river that can only be crossed on a few bridges
 * 2) fromOSM(json): loads a REAL city exported by data/fetch_city.py (OpenStreetMap).
 * 3) applyTraffic(g, mode, hour): sets every edge weight for the chosen metric:
 *      'distance' -> metres            (shortest route)
 *      'time'     -> seconds of travel (fastest route, depends on the time of day)
 *
 * Heuristic stays ADMISSIBLE in both modes:
 *   distance: straight-line metres <= any road distance
 *   time:     straight-line metres / top speed <= any real travel time
 */
(function (root) {
  'use strict';
  const SRF = (root.SRF = root.SRF || {});

  const SPEED = { highway: 80, main: 50, street: 30 };           // km/h (free flow)
  const PEAK_AMP = { highway: 1.6, main: 2.4, street: 0.9 };      // how badly each road type jams
  const MAX_SPEED_MS = SPEED.highway / 3.6;

  const gauss = (x, mu, s) => Math.exp(-((x - mu) ** 2) / (2 * s * s));

  /** Rush-hour curve: morning peak ~08:30, lunch bump ~13:30, evening peak ~18:00. */
  function rushLevel(hour) {
    return Math.min(1.15, gauss(hour, 8.5, 1.3) + 1.15 * gauss(hour, 18, 1.6) + 0.35 * gauss(hour, 13.5, 1.5));
  }

  /** Congestion multiplier (>= 1) for one edge at a given hour. */
  function congestion(e, hour) {
    const p = rushLevel(hour);
    let f = 1 + PEAK_AMP[e.type] * p * e.noise;
    if (e.hot) f *= 1 + 0.6 * p;
    return f * e.jam;
  }

  function finishGraph(g) {
    // largest connected component -> only snap start/end to "alive" nodes
    const comp = new Int32Array(g.n).fill(-1);
    let best = -1, bestSize = 0, id = 0;
    const stack = [];
    for (let s = 0; s < g.n; s++) {
      if (comp[s] !== -1 || g.adj[s].length === 0) continue;
      let size = 0; comp[s] = id; stack.push(s);
      while (stack.length) {
        const u = stack.pop(); size++;
        for (const a of g.adj[u]) if (comp[a.to] === -1) { comp[a.to] = id; stack.push(a.to); }
      }
      if (size > bestSize) { bestSize = size; best = id; }
      id++;
    }
    g.alive = new Uint8Array(g.n);
    for (let i = 0; i < g.n; i++) g.alive[i] = comp[i] === best ? 1 : 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < g.n; i++) {
      if (!g.adj[i].length) continue;
      minX = Math.min(minX, g.x[i]); maxX = Math.max(maxX, g.x[i]);
      minY = Math.min(minY, g.y[i]); maxY = Math.max(maxY, g.y[i]);
    }
    g.bounds = { minX, minY, maxX, maxY };
    return g;
  }

  function generateCity(seed = 7) {
    const rand = SRF.Grid.rng(seed);
    const ROWS = 18, COLS = 28, SP = 220; // ~6.2 km x 3.9 km
    const id = (r, c) => r * COLS + c;
    const g = new SRF.Graph(ROWS * COLS, false);
    g.heuristicKind = 'euclidean';
    g.kind = 'demo';
    g.name = 'Demo city (Lahore-style)';

    const isMainRow = (r) => r % 5 === 2;
    const isMainCol = (c) => c % 6 === 3;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const j = isMainRow(r) || isMainCol(c) ? 0.08 : 0.22;
        g.x[id(r, c)] = c * SP + (rand() - 0.5) * 2 * j * SP;
        g.y[id(r, c)] = r * SP + (rand() - 0.5) * 2 * j * SP;
      }

    // river: meandering north-south line between columns ~9 and ~12
    const riverX = (y) => SP * (10.5 + 1.3 * Math.sin(y / (SP * 3.2)) + 0.5 * Math.sin(y / (SP * 1.3)));
    g.river = [];
    for (let y = -SP; y <= ROWS * SP; y += SP / 4) g.river.push([riverX(y), y]);
    const bridgeRows = new Set([2, 7, 12, 16]);

    const dist = (a, b) => Math.hypot(g.x[a] - g.x[b], g.y[a] - g.y[b]);
    const crossesRiver = (a, b) => {
      const ya = g.y[a], yb = g.y[b];
      const sa = g.x[a] - riverX(ya), sb = g.x[b] - riverX(yb);
      return sa * sb < 0;
    };
    const hotZone = (x, y) => Math.hypot(x - 15 * SP, y - 8 * SP) < 4.5 * SP || Math.hypot(x - 7 * SP, y - 5 * SP) < 2.5 * SP;

    const add = (a, b, type) => {
      const e = g.addEdge(a, b, dist(a, b), type);
      e.length = dist(a, b);
      e.noise = 0.8 + rand() * 0.45;
      e.hot = hotZone((g.x[a] + g.x[b]) / 2, (g.y[a] + g.y[b]) / 2) ? 1 : 0;
      return e;
    };

    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        // horizontal
        if (c + 1 < COLS) {
          const a = id(r, c), b = id(r, c + 1);
          const ring = r === 0 || r === ROWS - 1;
          const type = ring ? 'highway' : isMainRow(r) ? 'main' : 'street';
          const riverOk = !crossesRiver(a, b) || bridgeRows.has(r);
          if (riverOk && (type !== 'street' || rand() > 0.13)) add(a, b, type);
        }
        // vertical
        if (r + 1 < ROWS) {
          const a = id(r, c), b = id(r + 1, c);
          const ring = c === 0 || c === COLS - 1;
          const type = ring ? 'highway' : isMainCol(c) ? 'main' : 'street';
          if (!crossesRiver(a, b) && (type !== 'street' || rand() > 0.13)) add(a, b, type);
        }
      }
    // diagonal expressway (like a canal road) — crosses the river on its own bridge
    for (let k = 0; k < 14; k++) add(id(2 + k, 5 + k), id(3 + k, 6 + k), 'highway');

    g.labels = [
      { x: 6.6 * SP, y: 4.6 * SP, text: 'Walled City' },
      { x: 15 * SP, y: 7.2 * SP, text: 'Gulberg' },
      { x: 3.5 * SP, y: 11 * SP, text: 'Shadman' },
      { x: 21.5 * SP, y: 3.6 * SP, text: 'Cantt' },
      { x: 22.5 * SP, y: 12.5 * SP, text: 'DHA' },
      { x: 16 * SP, y: 15.2 * SP, text: 'Model Town' },
      { x: 4 * SP, y: 15.6 * SP, text: 'Johar Town' },
      { x: 15.5 * SP, y: 1.4 * SP, text: 'Township' },
    ];
    g.riverName = 'River Ravi';
    return finishGraph(g);
  }

  /**
   * Load a real road network produced by data/fetch_city.py
   * JSON format: { name, nodes: [[lat, lon], ...], edges: [[u, v, length_m, "highway-type"], ...] }
   */
  function fromOSM(json) {
    const nodes = json.nodes, edges = json.edges;
    const g = new SRF.Graph(nodes.length, false);
    g.heuristicKind = 'euclidean';
    g.kind = 'osm';
    g.name = json.name || 'OpenStreetMap city';
    let lat0 = 0, lon0 = 0;
    for (const [la, lo] of nodes) { lat0 += la; lon0 += lo; }
    lat0 /= nodes.length; lon0 /= nodes.length;
    const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540;
    nodes.forEach(([la, lo], i) => { g.x[i] = (lo - lon0) * kx; g.y[i] = -(la - lat0) * ky; });
    const rand = SRF.Grid.rng(99);
    const typeOf = (t) => {
      t = String(t || '');
      if (/motorway|trunk/.test(t)) return 'highway';
      if (/primary|secondary/.test(t)) return 'main';
      return 'street';
    };
    for (const [u, v, len, t] of edges) {
      if (u === v) continue;
      const straight = Math.hypot(g.x[u] - g.x[v], g.y[u] - g.y[v]);
      const L = Math.max(len || 0, straight); // keep heuristic admissible
      const e = g.addEdge(u, v, L, typeOf(t));
      e.length = L; e.noise = 0.8 + rand() * 0.45; e.hot = 0;
    }
    g.labels = []; g.river = null;
    return finishGraph(g);
  }

  /** Set edge weights for the chosen metric and hour. */
  function applyTraffic(g, mode, hour) {
    for (const e of g.edges) {
      if (e.blocked) { e.w = Infinity; continue; }
      if (mode === 'distance') e.w = e.length;
      else e.w = (e.length / (SPEED[e.type] / 3.6)) * congestion(e, hour);
    }
    g.hScale = mode === 'distance' ? 1 : 1 / MAX_SPEED_MS;
    g.mode = mode;
  }

  SRF.City = { SPEED, rushLevel, congestion, generateCity, fromOSM, applyTraffic };
})(typeof globalThis !== 'undefined' ? globalThis : window);
