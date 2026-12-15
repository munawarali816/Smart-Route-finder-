# Team Guide — Smart Route Finder

## 1. Who owns what

Each member should **upload (commit) their own part from their own GitHub account**, so GitHub shows contributions from all three of you.

| Member | Files to upload | Must be able to explain in the viva |
|---|---|---|
| **Munawar Ali** · BSCS24F60 (Algorithms) | `src/algorithms/*`, `src/graph/priorityQueue.js`, `src/graph/graph.js`, `tests/` | How every algorithm works, its complexity, why Dijkstra fails on negative edges, admissible heuristics |
| **Rehan Tariq** · BSCS24F66 (Interface) | `index.html`, `src/ui/*`, `src/vendor/*`, `docs/screenshots/` | Animator (events → frames), Grid Lab, Race Mode fairness, canvas drawing |
| **Qazi Muhammad Aoun Faroqi** · BSCS24F64 (City & Benchmarks) | `src/graph/grid.js`, `src/graph/city.js`, `benchmarks/`, `data/`, `tools/`, `README.md` | Traffic model, OpenStreetMap loader, C++ benchmark, log-log slopes |

**Everyone** must be able to explain BFS, DFS, Dijkstra and A*, and their Big-O.

## 2. Upload to GitHub (website, no cmd)

1. Unzip `smart-route-finder.zip`.
2. Open your repo → **Add file → Upload files**.
3. Drag the **contents** of the unzipped folder (`index.html`, `src`, `data`, …) into the box. Chrome and Edge keep the folder structure.
4. Commit message, e.g. `Add algorithms and tests` → **Commit changes**.
5. The empty `.gitkeep` files are no longer needed, but they do no harm.

If you share the work: Munawar uploads `src/algorithms` + `tests` first, Rehan uploads `index.html` + `src/ui` + `src/vendor`, Qazi uploads the rest.

## 3. Live website (GitHub Pages, free)

1. Repo → **Settings → Pages**.
2. *Source*: **Deploy from a branch** → Branch: **main** → folder **/ (root)** → **Save**.
3. Wait 1–2 minutes. Your site appears at `https://munawarali816.github.io/<repo-name>/`.
4. Put this link in the README and on your presentation slides.

## 4. Before the demo — checklist

- [ ] Add the university and instructor name in `src/ui/app.js` (the `PROJECT` block at the top). Team names are already filled in.
- [ ] Run `node tests/run-tests.js` and show "ALL TESTS PASSED".
- [ ] Run the C++ benchmark on **your own laptop** and load the CSV in the Analysis Lab (results from your own machine look more convincing).
- [ ] (Optional) Download your own city with `data/fetch_city.py` and load it in the City Map.
- [ ] Practise the 5-minute demo below.

## 5. Suggested 5-minute demo

1. **Home**: "We implemented 7 algorithms from scratch, in JavaScript and C++."
2. **Grid Lab**: run **A*** slowly and point at the highlighted pseudocode line. Press **Compare all**: A* explores ~70 % fewer nodes than Dijkstra with the same optimal cost; DFS is far from optimal.
3. **Race Mode**: BFS vs. DFS vs. Dijkstra vs. A*. "Finishing first is not the same as finding the best route."
4. **City Map**: route at 08:30 → move the slider to 03:00 → the route gets faster. Block a road on the route and watch it re-route. Show "Best time to leave".
5. **Analysis Lab**: the log-log chart has slopes ≈ 1 for linear algorithms and ≈ 2 for array Dijkstra. Show the negative-edge demo (Dijkstra wrong, Bellman-Ford right).

## 6. Likely viva questions (short answers)

**Why is Dijkstra O((V+E) log V)?** Each node is extracted from the heap once (V × log V), and each edge can cause one insertion (E × log V).

**Why does Dijkstra fail with negative weights?** It settles a node permanently when it leaves the queue, assuming no later path can be cheaper. A negative edge can make a later path cheaper.

**What makes a heuristic admissible?** It never over-estimates the real remaining cost. Then A* is optimal. Ours is straight-line distance × minimum cost per unit.

**Why is BFS not optimal on our grid?** BFS minimises the *number of edges*. With traffic, edges have different weights.

**Why is A* faster than Dijkstra if both are O((V+E) log V)?** Big-O is the worst case. A good heuristic makes A* explore far fewer nodes in practice (32 % of Dijkstra's nodes in our benchmark).

**Why does Bidirectional Dijkstra help?** Two searches of radius r/2 cover less area than one of radius r. It stops when top_forward + top_backward ≥ best path found (μ).

**What is lazy deletion?** Instead of decrease-key, we push a duplicate entry with the smaller key and skip outdated entries when they are popped. The heap holds at most E entries, so the complexity is the same.

**Why measure slope on a log-log plot?** If time = c·V^k, then log(time) = log(c) + k·log(V): a straight line whose slope k is the growth exponent.

**When is the O(V²) array version better?** On very dense graphs (E ≈ V²), where the heap version becomes O(V² log V).
