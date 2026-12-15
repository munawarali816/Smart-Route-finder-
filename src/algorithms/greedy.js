/**
 * Greedy Best-First Search
 * Orders the queue ONLY by the heuristic h(v) ("how close does v look to the target?").
 * It ignores the cost already travelled, so it rushes towards the target:
 * very few nodes explored, but the route is not guaranteed to be shortest.
 *
 * Time  O((V + E) log V) worst case
 * Space O(V)
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { now, recorder, buildPath, finish, register } = SRF.algo;

  function run(g, s, t, opts = {}) {
    const rec = recorder(opts.record);
    const t0 = now();
    const n = g.n;
    const prev = new Int32Array(n).fill(-1);
    const marked = new Uint8Array(n);
    const pq = new SRF.MinHeap();
    const stats = { expanded: 0, edgesChecked: 0, pushes: 0, maxFrontier: 0 };

    marked[s] = 1; pq.push(s, g.h(s, t)); rec.add('frontier', s, 0);
    let found = false;
    while (!pq.isEmpty()) {                                  // line 1
      const u = pq.pop(); stats.expanded++;                  // line 2
      rec.add('visit', u, 2);
      if (u === t) { found = true; rec.add('found', u, 3); break; }
      const adj = g.adj[u];
      for (let i = 0; i < adj.length; i++) {                 // line 4
        const a = adj[i]; stats.edgesChecked++;
        if (a.e.w === Infinity) continue;
        const v = a.to;
        if (!marked[v]) {                                    // line 5
          marked[v] = 1; prev[v] = u;                        // line 6
          pq.push(v, g.h(v, t));
          rec.add('frontier', v, 6);
        }
      }
      if (pq.size > stats.maxFrontier) stats.maxFrontier = pq.size;
    }
    stats.pushes = pq.pushes;
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec);
  }

  register({
    key: 'greedy',
    name: 'Greedy Best-First Search',
    short: 'Greedy',
    color: '#ca8a04',
    usesHeuristic: true,
    run,
    info: {
      time: 'O((V + E) log V) worst case',
      space: 'O(V)',
      structure: 'Binary min-heap ordered by h only',
      weighted: false,
      optimal: 'No',
      complete: true,
      idea: 'Always walks to the node that LOOKS closest to the target. Very fast when the road is open, but easily fooled by walls and traffic.',
    },
    pseudocode: [
      'mark s;  PQ.insert(s, h(s))',
      'while PQ is not empty:',
      '    u ← PQ.extractMin()          ▷ smallest h only',
      '    if u = target: return path',
      '    for each neighbour v of u:',
      '        if v is not marked:',
      '            mark v;  prev[v] ← u;  PQ.insert(v, h(v))',
      'return "no path"',
    ],
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
