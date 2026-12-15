/**
 * Smart Route Finder — shared helpers for all algorithms.
 *
 * Every algorithm has the same signature:
 *     run(graph, source, target, options) -> result
 *
 * options.record = true  -> also return a list of "events" for the animation:
 *     { type: 'frontier' | 'visit' | 'found', node, line, side }
 *   type  'frontier' = node discovered / added to the queue
 *         'visit'    = node expanded (taken out of the queue)
 *   line  = index of the pseudocode line that produced the event (highlighted in the UI)
 *   side  = 'f' / 'b' for the forward / backward search of Bidirectional Dijkstra
 *
 * result = { found, path, cost, stats: { expanded, edgesChecked, pushes, maxFrontier, timeMs }, events }
 */
(function (root) {
  'use strict';
  const SRF = (root.SRF = root.SRF || {});
  SRF.algorithms = SRF.algorithms || {};

  const now = (typeof performance !== 'undefined' && performance.now)
    ? () => performance.now()
    : () => Date.now();

  const MAX_EVENTS = 400000; // protect the browser from huge animations

  function recorder(enabled) {
    if (!enabled) return { events: null, add() {} };
    const events = [];
    return {
      events,
      add(type, node, line, side) {
        if (events.length < MAX_EVENTS) events.push({ type, node, line, side });
      },
    };
  }

  /** Follow prev[] pointers back from t to s. */
  function buildPath(prev, s, t) {
    const path = [];
    for (let v = t; v !== -1; v = prev[v]) {
      path.push(v);
      if (v === s) break;
      if (path.length > prev.length) return []; // safety
    }
    path.reverse();
    return path[0] === s ? path : [];
  }

  function finish(graph, found, path, stats, t0, rec, extra) {
    stats.timeMs = now() - t0;
    const cost = found ? graph.pathCost(path) : Infinity;
    return Object.assign({ found, path: found ? path : [], cost, stats, events: rec.events }, extra || {});
  }

  function register(algo) {
    SRF.algorithms[algo.key] = algo;
  }

  SRF.algo = { now, recorder, buildPath, finish, register };
})(typeof globalThis !== 'undefined' ? globalThis : window);
