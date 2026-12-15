/**
 * Smart Route Finder — Weighted graph (adjacency list).
 *
 * Every edge is ONE shared object { u, v, w, base, type, blocked, jam }.
 * Both endpoints point to the same object, so changing traffic or blocking
 * a road updates the graph in O(1) without rebuilding it.
 *
 * Space: O(V + E).  Iterating the neighbours of u: O(deg(u)).
 */
(function (root) {
  'use strict';
  const SRF = (root.SRF = root.SRF || {});

  class Graph {
    /**
     * @param {number} n          number of nodes
     * @param {boolean} directed  directed graph? (roads are two-way by default)
     */
    constructor(n, directed = false) {
      this.n = n;
      this.directed = directed;
      this.adj = Array.from({ length: n }, () => []);  // outgoing  [{to, e}]
      this.radj = directed ? Array.from({ length: n }, () => []) : this.adj; // incoming
      this.edges = [];
      this.x = new Float64Array(n);  // coordinates, used by the A* heuristic
      this.y = new Float64Array(n);
      this.heuristicKind = 'euclidean';
      this.hScale = 1;               // multiply the heuristic (e.g. 1 / maxSpeed for travel time)
    }

    addEdge(u, v, w, type = 'street') {
      const e = { id: this.edges.length, u, v, w, base: w, type, blocked: false, jam: 1 };
      this.edges.push(e);
      this.adj[u].push({ to: v, e });
      if (this.directed) this.radj[v].push({ to: u, e });
      else this.adj[v].push({ to: u, e });
      return e;
    }

    get m() { return this.edges.length; }

    /** Heuristic h(u) — an estimate of the remaining cost from u to target t. */
    h(u, t) {
      const dx = Math.abs(this.x[u] - this.x[t]);
      const dy = Math.abs(this.y[u] - this.y[t]);
      switch (this.heuristicKind) {
        case 'manhattan': return (dx + dy) * this.hScale;
        case 'chebyshev': return Math.max(dx, dy) * this.hScale;
        case 'zero':      return 0;
        default:          return Math.sqrt(dx * dx + dy * dy) * this.hScale; // euclidean
      }
    }

    /** Real cost of a path (sum of current edge weights). */
    pathCost(path) {
      let c = 0;
      for (let i = 0; i + 1 < path.length; i++) {
        const u = path[i], v = path[i + 1];
        let best = Infinity;
        for (const a of this.adj[u]) if (a.to === v && a.e.w < best) best = a.e.w;
        c += best;
      }
      return c;
    }
  }

  SRF.Graph = Graph;
})(typeof globalThis !== 'undefined' ? globalThis : window);
