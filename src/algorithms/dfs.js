/**
 * Depth-First Search (DFS) — iterative, with an explicit LIFO stack.
 * Goes as deep as possible before backtracking. It finds *a* path,
 * usually a long and winding one: DFS is NOT a shortest-path algorithm.
 *
 * Time  O(V + E)
 * Space O(V)  (the stack can hold O(E) entries in this lazy version, still linear)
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
    const visited = new Uint8Array(n);
    const stack = [s];
    const stats = { expanded: 0, edgesChecked: 0, pushes: 1, maxFrontier: 1 };
    rec.add('frontier', s, 0);
    let found = false;

    while (stack.length) {                                   // line 1
      const u = stack.pop();                                 // line 2
      if (visited[u]) continue;                              // line 3
      visited[u] = 1; stats.expanded++;
      rec.add('visit', u, 3);
      if (u === t) { found = true; rec.add('found', u, 4); break; }
      const adj = g.adj[u];
      // push in reverse so the first neighbour is explored first
      for (let i = adj.length - 1; i >= 0; i--) {            // line 5
        const a = adj[i]; stats.edgesChecked++;
        if (a.e.w === Infinity) continue;
        const v = a.to;
        if (!visited[v]) {                                   // line 6
          prev[v] = u; stack.push(v); stats.pushes++;
          rec.add('frontier', v, 6);
        }
      }
      if (stack.length > stats.maxFrontier) stats.maxFrontier = stack.length;
    }
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec);
  }

  register({
    key: 'dfs',
    name: 'Depth-First Search',
    short: 'DFS',
    color: '#db2777',
    run,
    info: {
      time: 'O(V + E)',
      space: 'O(V)',
      structure: 'LIFO stack',
      weighted: false,
      optimal: 'No — usually a very long route',
      complete: true,
      idea: 'Follows one road as far as it can and only backtracks at a dead end. Good for checking whether ANY route exists, bad for finding a short one.',
    },
    pseudocode: [
      'S.push(s)',
      'while S is not empty:',
      '    u ← S.pop()',
      '    if u is visited: continue;   mark u visited',
      '    if u = target: return path',
      '    for each neighbour v of u:',
      '        if v not visited: prev[v] ← u;  S.push(v)',
      'return "no path"',
    ],
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
