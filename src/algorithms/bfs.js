/**
 * Breadth-First Search (BFS)
 * Explores the graph level by level using a FIFO queue.
 * Finds the path with the FEWEST EDGES — this is the shortest path only when
 * all edges have the same weight. With traffic (weights) it can be wrong.
 *
 * Time  O(V + E)   — each node enqueued once, each edge checked at most twice
 * Space O(V)       — queue + visited + prev arrays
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
    const queue = new Int32Array(n);
    let head = 0, tail = 0;
    const stats = { expanded: 0, edgesChecked: 0, pushes: 1, maxFrontier: 1 };

    marked[s] = 1; queue[tail++] = s; rec.add('frontier', s, 0);
    let found = false;
    while (head < tail) {                                    // line 1
      const u = queue[head++]; stats.expanded++;             // line 2
      rec.add('visit', u, 2);
      if (u === t) { found = true; rec.add('found', u, 3); break; }
      const adj = g.adj[u];
      for (let i = 0; i < adj.length; i++) {                 // line 4
        const a = adj[i]; stats.edgesChecked++;
        if (a.e.w === Infinity) continue;                    // blocked road
        const v = a.to;
        if (!marked[v]) {                                    // line 5
          marked[v] = 1; prev[v] = u; queue[tail++] = v;     // line 6
          stats.pushes++; rec.add('frontier', v, 6);
        }
      }
      if (tail - head > stats.maxFrontier) stats.maxFrontier = tail - head;
    }
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec);
  }

  register({
    key: 'bfs',
    name: 'Breadth-First Search',
    short: 'BFS',
    color: '#0284c7',
    run,
    info: {
      time: 'O(V + E)',
      space: 'O(V)',
      structure: 'FIFO queue',
      weighted: false,
      optimal: 'Only if all edges have equal weight',
      complete: true,
      idea: 'Explores in rings: first all nodes 1 step away, then 2 steps, and so on. It ignores road weights, so it finds the route with the fewest road segments, not the cheapest one.',
    },
    pseudocode: [
      'mark s;  Q.enqueue(s)',
      'while Q is not empty:',
      '    u ← Q.dequeue()',
      '    if u = target: return path',
      '    for each neighbour v of u:',
      '        if v is not marked:',
      '            mark v;  prev[v] ← u;  Q.enqueue(v)',
      'return "no path"',
    ],
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
