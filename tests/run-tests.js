/**
 * Smart Route Finder — automated correctness tests.
 * Run with:   node tests/run-tests.js
 *
 * Strategy: generate hundreds of random graphs and check that every
 * OPTIMAL algorithm returns exactly the same cost as Dijkstra, and that every
 * returned path is a real, connected path from source to target.
 */
'use strict';
const path = require('path');
const load = (f) => require(path.join(__dirname, '..', f));
['src/graph/priorityQueue.js', 'src/graph/graph.js', 'src/graph/grid.js', 'src/graph/city.js',
 'src/algorithms/common.js', 'src/algorithms/bfs.js', 'src/algorithms/dfs.js', 'src/algorithms/dijkstra.js',
 'src/algorithms/astar.js', 'src/algorithms/greedy.js', 'src/algorithms/bidirectional.js',
 'src/algorithms/bellmanFord.js'].forEach(load);

const SRF = globalThis.SRF;
const A = SRF.algorithms;
let passed = 0, failed = 0;

function check(name, cond, detail = '') {
  if (cond) passed++;
  else { failed++; console.log('  ✗ FAIL:', name, detail); }
}
const close = (a, b) => (a === b) || Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a));

function validPath(g, p, s, t) {
  if (!p.length || p[0] !== s || p[p.length - 1] !== t) return false;
  for (let i = 0; i + 1 < p.length; i++)
    if (!g.adj[p[i]].some((a) => a.to === p[i + 1] && a.e.w < Infinity)) return false;
  return true;
}

// ---------------------------------------------------------------- 1. heap
console.log('1) Binary heap');
{
  const h = new SRF.MinHeap();
  const rand = SRF.Grid.rng(1);
  const xs = Array.from({ length: 5000 }, () => Math.floor(rand() * 1000));
  xs.forEach((x, i) => h.push(i, x));
  const out = [];
  while (!h.isEmpty()) { h.pop(); out.push(h.lastKey); }
  xs.sort((a, b) => a - b);
  check('heap sorts 5000 random keys', out.every((v, i) => v === xs[i]));
}

// ---------------------------------------------------------------- 2. random grids
console.log('2) Random grid worlds (walls + traffic), 300 cases');
for (let k = 0; k < 300; k++) {
  const rows = 8 + (k % 15), cols = 10 + (k % 21);
  const cells = new Uint8Array(rows * cols);
  SRF.Grid.addRandomWalls(cells, 0.15 + (k % 5) * 0.05, 1000 + k);
  SRF.Grid.addRandomTraffic(cells, rows, cols, 2000 + k, 3);
  const s = 0, t = rows * cols - 1;
  cells[s] = 0; cells[t] = 0;
  const g = SRF.Grid.gridToGraph(cells, rows, cols);
  const ref = A.dijkstra.run(g, s, t);
  for (const key of ['astar', 'bidirectional', 'bellmanFord', 'dijkstraArray']) {
    const r = A[key].run(g, s, t);
    check(`${key} finds same reachability (case ${k})`, r.found === ref.found);
    if (ref.found) {
      check(`${key} optimal cost (case ${k})`, close(r.cost, ref.cost), `${r.cost} vs ${ref.cost}`);
      check(`${key} valid path (case ${k})`, validPath(g, r.path, s, t));
    }
  }
  for (const key of ['bfs', 'dfs', 'greedy']) {
    const r = A[key].run(g, s, t);
    check(`${key} reachability (case ${k})`, r.found === ref.found);
    if (ref.found) {
      check(`${key} valid path (case ${k})`, validPath(g, r.path, s, t));
      check(`${key} never beats optimal (case ${k})`, r.cost >= ref.cost - 1e-9);
    }
  }
  // BFS = fewest edges: on a grid without traffic its path length must equal Dijkstra's
  const plain = SRF.Grid.gridToGraph(cells.map((c) => (c === 2 ? 0 : c)), rows, cols);
  const b = A.bfs.run(plain, s, t), d = A.dijkstra.run(plain, s, t);
  if (d.found) check(`BFS optimal on unweighted grid (case ${k})`, close(b.cost, d.cost));
}

// ---------------------------------------------------------------- 3. city with traffic
console.log('3) Demo city, every hour of the day, both metrics');
{
  const g = SRF.City.generateCity(7);
  const alive = []; for (let i = 0; i < g.n; i++) if (g.alive[i]) alive.push(i);
  const rand = SRF.Grid.rng(5);
  for (const mode of ['distance', 'time']) {
    for (let hour = 0; hour < 24; hour += 3) {
      SRF.City.applyTraffic(g, mode, hour);
      for (let q = 0; q < 6; q++) {
        const s = alive[Math.floor(rand() * alive.length)], t = alive[Math.floor(rand() * alive.length)];
        const ref = A.dijkstra.run(g, s, t);
        for (const key of ['astar', 'bidirectional', 'bellmanFord']) {
          const r = A[key].run(g, s, t);
          check(`${key} city ${mode} h${hour}`, close(r.cost, ref.cost), `${r.cost} vs ${ref.cost}`);
        }
        // the heuristic must be admissible: h(s) <= true cost
        g.heuristicKind = 'euclidean';
        check(`admissible heuristic ${mode} h${hour}`, g.h(s, t) <= ref.cost + 1e-6);
      }
    }
  }
  // blocking a road on the best route must never make the route cheaper
  SRF.City.applyTraffic(g, 'time', 8);
  const s = alive[3], t = alive[alive.length - 5];
  const before = A.dijkstra.run(g, s, t);
  const mid = before.path[Math.floor(before.path.length / 2)], nxt = before.path[Math.floor(before.path.length / 2) + 1];
  const e = g.adj[mid].find((a) => a.to === nxt).e;
  e.blocked = true; SRF.City.applyTraffic(g, 'time', 8);
  const after = A.dijkstra.run(g, s, t);
  check('blocking a road never makes the route cheaper', !after.found || after.cost >= before.cost - 1e-9);
  check('route avoids the blocked road', !after.path.some((v, i) => (v === mid && after.path[i + 1] === nxt) || (v === nxt && after.path[i + 1] === mid)));
}

// ---------------------------------------------------------------- 4. negative edges
console.log('4) Negative edges: Dijkstra fails, Bellman-Ford succeeds');
{
  // S=0, A=1, B=2, T=3     S→A 2, S→B 4, B→A −3, A→T 2     shortest S→B→A→T = 3
  const g = new SRF.Graph(4, true);
  g.addEdge(0, 1, 2); g.addEdge(0, 2, 4); g.addEdge(2, 1, -3); g.addEdge(1, 3, 2);
  const d = A.dijkstra.run(g, 0, 3), bf = A.bellmanFord.run(g, 0, 3);
  check('Bellman-Ford gives 3', close(bf.cost, 3), bf.cost);
  check('Dijkstra gives the WRONG answer 4', close(d.cost, 4), d.cost);
  g.addEdge(1, 2, 0); // now A→B→A is a cycle of weight −3
  const bf2 = A.bellmanFord.run(g, 0, 3);
  check('Bellman-Ford detects the negative cycle', bf2.negativeCycle === true);
}

// ---------------------------------------------------------------- 5. edge cases
console.log('5) Edge cases');
{
  const g = new SRF.Graph(3, false); g.addEdge(0, 1, 1);
  for (const key of Object.keys(A)) {
    check(`${key}: unreachable target -> not found`, A[key].run(g, 0, 2).found === false);
    const same = A[key].run(g, 1, 1);
    check(`${key}: source = target -> cost 0`, same.found && same.cost === 0);
  }
  const grid = SRF.Grid.gridToGraph(new Uint8Array(25), 5, 5);
  const rec = A.astar.run(grid, 0, 24, { record: true });
  check('recording produces events', rec.events.length > 0 && rec.events.some((e) => e.type === 'found'));
}

console.log(`\n${failed === 0 ? '✅ ALL TESTS PASSED' : '❌ SOME TESTS FAILED'}  —  ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
