/**
 * Dijkstra's Algorithm — binary heap version (and the classic O(V²) array version).
 *
 * Greedy idea: always settle the unsettled node with the smallest known distance.
 * Correct for NON-NEGATIVE weights: when u is taken from the queue, dist[u] is final
 * (any other route would have to pass a node with distance >= dist[u]).
 *
 * Heap version:   Time O((V + E) log V),  Space O(V + E)  (lazy deletion: heap holds <= E entries)
 * Array version:  Time O(V²),             Space O(V)      (better only for very dense graphs)
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { now, recorder, buildPath, finish, register } = SRF.algo;

  function run(g, s, t, opts = {}) {
    const rec = recorder(opts.record);
    const t0 = now();
    const n = g.n;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const settled = new Uint8Array(n);
    const pq = new SRF.MinHeap();
    const stats = { expanded: 0, edgesChecked: 0, pushes: 0, maxFrontier: 0 };

    dist[s] = 0; pq.push(s, 0); rec.add('frontier', s, 0);
    let found = false;
    while (!pq.isEmpty()) {                                  // line 1
      const u = pq.pop();                                    // line 2
      if (settled[u]) continue;                              // line 3 (stale entry)
      settled[u] = 1; stats.expanded++;
      rec.add('visit', u, 2);
      if (u === t) { found = true; rec.add('found', u, 4); break; }
      const du = dist[u];
      const adj = g.adj[u];
      for (let i = 0; i < adj.length; i++) {                 // line 5
        const a = adj[i]; stats.edgesChecked++;
        const v = a.to, nd = du + a.e.w;
        if (!settled[v] && nd < dist[v]) {                   // line 6
          dist[v] = nd; prev[v] = u;                         // line 7
          pq.push(v, nd);                                    // line 8
          rec.add('frontier', v, 8);
        }
      }
      if (pq.size > stats.maxFrontier) stats.maxFrontier = pq.size;
    }
    stats.pushes = pq.pushes;
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec);
  }

  /** Classic textbook version: linear scan for the minimum each round. */
  function runArray(g, s, t, opts = {}) {
    const rec = recorder(opts.record);
    const t0 = now();
    const n = g.n;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const settled = new Uint8Array(n);
    const stats = { expanded: 0, edgesChecked: 0, pushes: 0, maxFrontier: 0, scans: 0 };
    dist[s] = 0;
    let found = false;
    for (let round = 0; round < n; round++) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n; i++) {                          // O(V) scan -> O(V²) total
        stats.scans++;
        if (!settled[i] && dist[i] < best) { best = dist[i]; u = i; }
      }
      if (u === -1) break;
      settled[u] = 1; stats.expanded++; rec.add('visit', u, 2);
      if (u === t) { found = true; break; }
      const adj = g.adj[u];
      for (let i = 0; i < adj.length; i++) {
        const a = adj[i]; stats.edgesChecked++;
        const v = a.to, nd = best + a.e.w;
        if (!settled[v] && nd < dist[v]) { dist[v] = nd; prev[v] = u; rec.add('frontier', v, 7); }
      }
    }
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec);
  }

  const pseudocode = [
    'dist[·] ← ∞;  dist[s] ← 0;  PQ.insert(s, 0)',
    'while PQ is not empty:',
    '    u ← PQ.extractMin()',
    '    if u already settled: continue;   settle u',
    '    if u = target: return path',
    '    for each edge (u, v, w):',
    '        if dist[u] + w < dist[v]:',
    '            dist[v] ← dist[u] + w;  prev[v] ← u',
    '            PQ.insert(v, dist[v])',
  ];

  register({
    key: 'dijkstra',
    name: "Dijkstra's Algorithm",
    short: 'Dijkstra',
    color: '#7c3aed',
    run,
    info: {
      time: 'O((V + E) log V)',
      space: 'O(V + E)',
      structure: 'Binary min-heap (priority queue)',
      weighted: true,
      optimal: 'Yes (for non-negative weights)',
      complete: true,
      idea: 'Grows a "circle" of settled nodes in order of distance from the start. The first time the target is taken from the queue, its distance is the true shortest distance.',
    },
    pseudocode,
  });

  register({
    key: 'dijkstraArray',
    name: "Dijkstra (array, O(V²))",
    short: 'Dijkstra-Array',
    color: '#a78bfa',
    hidden: true, // only used in the Analysis Lab
    run: runArray,
    info: {
      time: 'O(V²)',
      space: 'O(V)',
      structure: 'Plain array, linear scan for the minimum',
      weighted: true,
      optimal: 'Yes (for non-negative weights)',
      complete: true,
      idea: 'The original 1959 version. Simple, but every round scans all V nodes.',
    },
    pseudocode,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
