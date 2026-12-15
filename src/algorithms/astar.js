/**
 * A* Search
 * Like Dijkstra, but orders the queue by f(v) = g(v) + W·h(v), where h(v) is an
 * estimate of the remaining distance (heuristic). The heuristic "pulls" the
 * search towards the target, so far fewer nodes are explored.
 *
 *  • h admissible (never over-estimates) and consistent  -> optimal path
 *  • h = 0                                               -> exactly Dijkstra
 *  • W > 1 (Weighted A*)                                 -> faster, path at most W × optimal
 *
 * Time  O((V + E) log V) worst case (same as Dijkstra) — much less in practice
 * Space O(V + E)
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { now, recorder, buildPath, finish, register } = SRF.algo;

  function run(g, s, t, opts = {}) {
    const rec = recorder(opts.record);
    const W = opts.weight || 1;
    const t0 = now();
    const n = g.n;
    const gs = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const pq = new SRF.MinHeap();
    const stats = { expanded: 0, edgesChecked: 0, pushes: 0, maxFrontier: 0 };

    gs[s] = 0; pq.push(s, W * g.h(s, t)); rec.add('frontier', s, 0);
    let found = false;
    while (!pq.isEmpty()) {                                  // line 1
      const u = pq.pop();                                    // line 2
      if (closed[u]) continue;                               // line 3
      closed[u] = 1; stats.expanded++;
      rec.add('visit', u, 2);
      if (u === t) { found = true; rec.add('found', u, 4); break; }
      const gu = gs[u];
      const adj = g.adj[u];
      for (let i = 0; i < adj.length; i++) {                 // line 5
        const a = adj[i]; stats.edgesChecked++;
        const v = a.to, ng = gu + a.e.w;
        if (!closed[v] && ng < gs[v]) {                      // line 6
          gs[v] = ng; prev[v] = u;                           // line 7
          pq.push(v, ng + W * g.h(v, t));                    // line 8
          rec.add('frontier', v, 8);
        }
      }
      if (pq.size > stats.maxFrontier) stats.maxFrontier = pq.size;
    }
    stats.pushes = pq.pushes;
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec);
  }

  register({
    key: 'astar',
    name: 'A* Search',
    short: 'A*',
    color: '#059669',
    usesHeuristic: true,
    run,
    info: {
      time: 'O((V + E) log V) worst case',
      space: 'O(V + E)',
      structure: 'Binary min-heap ordered by f = g + h',
      weighted: true,
      optimal: 'Yes, if the heuristic is admissible (W = 1)',
      complete: true,
      idea: 'Dijkstra plus a sense of direction: it prefers nodes that are already close to the start AND look close to the target.',
    },
    pseudocode: [
      'g[s] ← 0;  PQ.insert(s, h(s))',
      'while PQ is not empty:',
      '    u ← PQ.extractMin()          ▷ smallest f = g + h',
      '    if u is closed: continue;   close u',
      '    if u = target: return path',
      '    for each edge (u, v, w):',
      '        if g[u] + w < g[v]:',
      '            g[v] ← g[u] + w;  prev[v] ← u',
      '            PQ.insert(v, g[v] + h(v))',
    ],
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
