/**
 * Bellman-Ford
 * Relaxes EVERY edge, V − 1 times (stops early when nothing changes).
 * Slower than Dijkstra, but it works with NEGATIVE edge weights and can
 * detect negative cycles (a V-th round that still improves something).
 *
 * Time  O(V · E)  worst case   (O(E) best case with the early-exit check)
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
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const stats = { expanded: 0, edgesChecked: 0, pushes: 0, maxFrontier: NaN, rounds: 0 }; // no queue
    dist[s] = 0; rec.add('frontier', s, 0);

    for (let round = 1; round < n; round++) {                 // line 1
      stats.rounds = round;
      let changed = false;                                    // line 2
      for (let u = 0; u < n; u++) {                           // line 3
        const du = dist[u];
        if (du === Infinity) { stats.edgesChecked += g.adj[u].length; continue; }
        const adj = g.adj[u];
        for (let i = 0; i < adj.length; i++) {
          const a = adj[i]; stats.edgesChecked++;
          const v = a.to, nd = du + a.e.w;
          if (nd < dist[v]) {                                 // line 4
            dist[v] = nd; prev[v] = u; changed = true;        // line 5
            stats.expanded++;
            rec.add('visit', v, 5);
          }
        }
      }
      if (!changed) break;                                    // line 6
    }
    // line 7: one more round — if something still improves, there is a negative cycle
    let negativeCycle = false;
    for (let u = 0; u < n && !negativeCycle; u++) {
      if (dist[u] === Infinity) continue;
      for (const a of g.adj[u]) if (dist[u] + a.e.w < dist[a.to]) { negativeCycle = true; break; }
    }
    const found = !negativeCycle && dist[t] < Infinity;
    if (found) rec.add('found', t, 8);
    return finish(g, found, found ? buildPath(prev, s, t) : [], stats, t0, rec, { negativeCycle, distance: dist[t] });
  }

  register({
    key: 'bellmanFord',
    name: 'Bellman-Ford',
    short: 'Bellman-Ford',
    color: '#ea580c',
    run,
    info: {
      time: 'O(V · E)',
      space: 'O(V)',
      structure: 'Edge list, repeated relaxation',
      weighted: true,
      optimal: 'Yes — even with negative edges',
      complete: true,
      idea: 'Does not pick nodes cleverly; it simply improves every edge again and again. Slow, but the only one here that handles negative weights and detects negative cycles.',
    },
    pseudocode: [
      'dist[·] ← ∞;  dist[s] ← 0',
      'repeat V − 1 times:',
      '    changed ← false',
      '    for each edge (u, v, w):',
      '        if dist[u] + w < dist[v]:',
      '            dist[v] ← dist[u] + w;  prev[v] ← u;  changed ← true',
      '    if not changed: stop early',
      'if any edge can still be relaxed: NEGATIVE CYCLE',
      'return path to target',
    ],
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
