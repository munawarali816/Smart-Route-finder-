/**
 * Smart Route Finder — Priority Queue (Binary Min-Heap), written from scratch.
 *
 *   push(value, key)  O(log n)   – insert and "sift up"
 *   pop()             O(log n)   – remove the minimum and "sift down"
 *   peekKey()         O(1)
 *
 * Keys and values are stored in two parallel arrays (faster than objects).
 * Dijkstra / A* use "lazy deletion": instead of a decrease-key operation we push
 * a new (node, smallerKey) pair and skip outdated pairs when they are popped.
 * This keeps the heap simple and still gives O((V + E) log V) running time.
 */
(function (root) {
  'use strict';
  const SRF = (root.SRF = root.SRF || {});

  class MinHeap {
    constructor() {
      this.keys = [];
      this.vals = [];
      this.pushes = 0; // operation counters (used in the analysis)
      this.pops = 0;
      this.lastKey = undefined;
    }

    get size() { return this.keys.length; }

    isEmpty() { return this.keys.length === 0; }

    peekKey() { return this.keys[0]; }

    peekVal() { return this.vals[0]; }

    push(val, key) {
      const k = this.keys, v = this.vals;
      let i = k.length;
      k.push(key); v.push(val);
      this.pushes++;
      // sift up: move the parent down while it is bigger than the new key
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (k[p] <= key) break;
        k[i] = k[p]; v[i] = v[p];
        i = p;
      }
      k[i] = key; v[i] = val;
    }

    /** Removes and returns the value with the smallest key (its key is stored in this.lastKey). */
    pop() {
      const k = this.keys, v = this.vals;
      const topVal = v[0];
      this.lastKey = k[0];
      this.pops++;
      const lastK = k.pop(), lastV = v.pop();
      const n = k.length;
      if (n > 0) {
        // sift down: move the smaller child up while it is smaller than lastK
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= n) break;
          if (c + 1 < n && k[c + 1] < k[c]) c++;
          if (k[c] >= lastK) break;
          k[i] = k[c]; v[i] = v[c];
          i = c;
        }
        k[i] = lastK; v[i] = lastV;
      }
      return topVal;
    }
  }

  SRF.MinHeap = MinHeap;
})(typeof globalThis !== 'undefined' ? globalThis : window);
