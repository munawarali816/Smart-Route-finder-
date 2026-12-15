/**
 * Bidirectional Dijkstra
 * Runs one Dijkstra forward from the source and one backward from the target,
 * always advancing the side whose queue minimum is smaller. μ is the best
 * complete route seen so far (found when an edge connects the two searches).
 *
 * Stopping rule (proved in the report): stop when  topForward + topBackward ≥ μ.
 * Then μ is the true shortest distance.
 *
 * Intuition: two circles of radius r/2 cover about HALF the area of one circle of radius r,
 * so it usually settles ~half as many nodes as Dijkstra.
 *
 * Time  O((V + E) log V) worst case,  Space O(V + E)
 */
(function (root) {
  'use strict';
  const SRF = root.SRF;
  const { now, recorder, finish, register } = SRF.algo;

  function run(g, s, t, opts = {}) {
    const rec = recorder(opts.record);
    const t0 = now();
    const n = g.n;
    const df = new Float64Array(n).fill(Infinity), db = new Float64Array(n).fill(Infinity);
    const pf = new Int32Array(n).fill(-1), pb = new Int32Array(n).fill(-1);
    const sf = new Uint8Array(n), sb = new Uint8Array(n);
    const qf = new SRF.MinHeap(), qb = new SRF.MinHeap();
    const stats = { expanded: 0, edgesChecked: 0, pushes: 0, maxFrontier: 0 };

    df[s] = 0; qf.push(s, 0); rec.add('frontier', s, 0, 'f');
    db[t] = 0; qb.push(t, 0); rec.add('frontier', t, 0, 'b');
    let mu = s === t ? 0 : Infinity, meetU = s === t ? s : -1, meetV = s === t ? s : -1;

    const clean = (q, settled) => { while (!q.isEmpty() && settled[q.peekVal()]) q.pop(); };

    while (true) {                                            // line 2
      clean(qf, sf); clean(qb, sb);
      if (qf.isEmpty() || qb.isEmpty()) break;
      if (qf.peekKey() + qb.peekKey() >= mu) {                // line 7: stopping rule
        rec.add('found', meetU, 7);
        break;
      }
      const forward = qf.peekKey() <= qb.peekKey();          // line 3
      const q = forward ? qf : qb;
      const dist = forward ? df : db, other = forward ? db : df;
      const prev = forward ? pf : pb, settled = forward ? sf : sb;
      const adjList = forward ? g.adj : g.radj;
      const side = forward ? 'f' : 'b';

      const u = q.pop();
      settled[u] = 1; stats.expanded++;
      rec.add('visit', u, 3, side);
      const du = dist[u];
      const adj = adjList[u];
      for (let i = 0; i < adj.length; i++) {                  // line 4
        const a = adj[i]; stats.edgesChecked++;
        const v = a.to, nd = du + a.e.w;
        if (!settled[v] && nd < dist[v]) {
          dist[v] = nd; prev[v] = u; q.push(v, nd);
          rec.add('frontier', v, 5, side);
        }
        if (other[v] < Infinity && du + a.e.w + other[v] < mu) { // line 6: the searches touch
          mu = du + a.e.w + other[v];
          if (forward) { meetU = u; meetV = v; } else { meetU = v; meetV = u; }
        }
      }
      const fr = qf.size + qb.size;
      if (fr > stats.maxFrontier) stats.maxFrontier = fr;
    }
    stats.pushes = qf.pushes + qb.pushes;

    const found = mu < Infinity;
    let path = [];
    if (found) {
      // forward part: s ... meetU,   backward part: meetV ... t
      const a = [];
      for (let v = meetU; v !== -1; v = pf[v]) { a.push(v); if (v === s) break; }
      a.reverse();
      if (meetV !== meetU) for (let v = meetV; v !== -1; v = pb[v]) { a.push(v); if (v === t) break; }
      path = a;
    }
    return finish(g, found, path, stats, t0, rec, { meeting: meetU });
  }

  register({
    key: 'bidirectional',
    name: 'Bidirectional Dijkstra',
    short: 'Bi-Dijkstra',
    color: '#e11d48',
    run,
    info: {
      time: 'O((V + E) log V) worst case',
      space: 'O(V + E)',
      structure: 'Two binary min-heaps',
      weighted: true,
      optimal: 'Yes (non-negative weights)',
      complete: true,
      idea: 'Searches from both ends at once and stops when the two searches meet and no better meeting point is possible. Explores roughly half the area of Dijkstra.',
    },
    pseudocode: [
      'start Dijkstra forward from s AND backward from t',
      'μ ← ∞                         ▷ best complete route so far',
      'while both queues are not empty:',
      '    pick the side with the smaller queue top;  u ← extractMin',
      '    for each edge (u, v, w) on that side:',
      '        relax v  (as in Dijkstra)',
      '        if v was reached by the other side: μ ← min(μ, d[u] + w + d_other[v])',
      '    if top_forward + top_backward ≥ μ: stop — μ is optimal',
    ],
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
