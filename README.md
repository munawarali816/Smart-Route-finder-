# 🧭 Smart Route Finder

**Finding the shortest and most efficient route between two locations, and proving which algorithm does it best.**

*Analysis of Algorithms — Semester Project*

Smart Route Finder implements **7 pathfinding algorithms from scratch**, shows step by step how each one searches, races them against each other, routes through a city with **time-of-day traffic**, and measures their real performance against **theoretical complexity** on graphs of up to **1,000,000 nodes** (C++).

![Home](docs/screenshots/home.png)

---

## ✨ Features

| Module | What it does |
|---|---|
| 🧪 **Grid Lab** | Draw walls and traffic, drag Start/Target, and watch any algorithm explore with **animation + live pseudocode highlighting**. Change the A* heuristic and weight. "Compare all" runs all 7 algorithms on the same board. |
| 🏁 **Race Mode** | Up to 4 algorithms race on the same map. Each gets the **same number of queue operations per frame**, so the race shows the *work* each one needs. |
| 🚦 **City Map** | Fastest or shortest route on a city road network. A **departure-time slider** changes traffic (rush hour vs. night); click to **block roads** or add **jams** and the route recalculates instantly. A **"Best time to leave"** chart and **real OpenStreetMap** cities are supported. |
| 📈 **Analysis Lab** | Log-log charts of time vs. size, **measured growth exponent vs. Big-O**, plus 3 experiments: heap vs. array Dijkstra, A* heuristics, and negative edges (Dijkstra fails, Bellman-Ford works). |
| ⚙️ **C++ benchmark suite** | Native implementations for accurate timing from 1,000 to 1,000,000 nodes; results load into the Analysis Lab. |
| ✅ **Test suite** | 5,297 automated checks prove that all optimal algorithms agree with each other on hundreds of random graphs. |

## 🧠 Algorithms

| Algorithm | Time | Space | Data structure | Shortest path? |
|---|---|---|---|---|
| Breadth-First Search | O(V + E) | O(V) | FIFO queue | Only if all weights are equal |
| Depth-First Search | O(V + E) | O(V) | LIFO stack | ❌ No |
| Dijkstra | O((V + E) log V) | O(V + E) | Binary min-heap *(written from scratch)* | ✅ Yes (weights ≥ 0) |
| Dijkstra (array version) | O(V²) | O(V) | Plain array | ✅ Yes (weights ≥ 0) |
| A* Search | O((V + E) log V) worst | O(V + E) | Min-heap on f = g + h | ✅ Yes, with an admissible heuristic |
| Greedy Best-First | O((V + E) log V) worst | O(V) | Min-heap on h | ❌ No |
| Bidirectional Dijkstra | O((V + E) log V) worst | O(V + E) | Two min-heaps | ✅ Yes (weights ≥ 0) |
| Bellman-Ford | O(V · E) | O(V) | Repeated edge relaxation | ✅ Yes, even with negative weights; detects negative cycles |

## 📊 Key results (C++, road-grid graphs, E ≈ 2V)

| V = 1,000,000 nodes | Time | Nodes explored | Route |
|---|---|---|---|
| Dijkstra | 143 ms | 872,682 | optimal |
| **A\*** | **50 ms** (2.9× faster) | **278,756** (32 %) | optimal ✅ |
| Bidirectional Dijkstra | 149 ms | 723,348 (83 %) | optimal ✅ |
| Greedy Best-First | 0.5 ms | 1,001 | 13.5 % longer ❌ |

* **Heap vs. array:** at V = 10,000 the O(V²) array Dijkstra is **116× slower** than the binary-heap version.
* **Growth exponents** (slope of log-time vs. log-V): BFS 1.13, DFS 1.03, Dijkstra 1.14, A* 1.17, array-Dijkstra **1.98**, all matching the theory (≈ 1, ≈ 1.1 and 2).
* **Bellman-Ford** measured slope 1.49, well below its O(V·E) worst case, thanks to early termination.
* **Negative edges:** Dijkstra returns cost 4 on the demo graph, but the true answer is 3. Bellman-Ford finds 3 and detects negative cycles.

<p align="center"><img src="docs/screenshots/analysis.png" width="49%"> <img src="docs/screenshots/city-map.png" width="49%"></p>
<p align="center"><img src="docs/screenshots/race.png" width="49%"> <img src="docs/screenshots/compare.png" width="49%"></p>

## 🚀 How to run

### Web app (no installation)
Download the repository and **double-click `index.html`**. Everything (including Chart.js) is stored locally, so it works **offline** in Chrome, Edge or Firefox.

Or open the live version: `https://<your-username>.github.io/<repo-name>/` (see *GitHub Pages* below).

### Tests (Node.js)
```bash
node tests/run-tests.js
# ✅ ALL TESTS PASSED — 5297 passed, 0 failed
```

### C++ benchmarks
```bash
cd benchmarks/cpp
g++ -O2 -std=c++17 srf_bench.cpp -o srf_bench
./srf_bench --out ../../data/cpp-results.csv        # about 5 seconds  (use --quick for a short run)
node ../../tools/csv-to-js.js ../../data/cpp-results.csv "My laptop, Intel i5, g++ -O2"
```
Or simply load the CSV in **Analysis Lab → Load CSV**.
On Windows use the same commands in *Git Bash* or *MSYS2*, or compile in Code::Blocks / Visual Studio (C++17).

### Real city map (Python, optional)
```bash
pip install osmnx
python data/fetch_city.py --place "Lahore - Gulberg" --lat 31.5204 --lon 74.3587 --dist 2500 --out lahore.json
```
Then go to **City Map → Load real map (.json)**. Map data © OpenStreetMap contributors.

## 🗂 Project structure

```
smart-route-finder/
├── index.html                  ← open this
├── src/
│   ├── graph/                  ← data structures
│   │   ├── priorityQueue.js    binary min-heap (from scratch)
│   │   ├── graph.js            adjacency-list graph + heuristics
│   │   ├── grid.js             grid → graph, maze generator, benchmark graphs
│   │   └── city.js             city generator, traffic model, OpenStreetMap loader
│   ├── algorithms/             ← one file per algorithm (with pseudocode + complexity info)
│   │   ├── common.js  bfs.js  dfs.js  dijkstra.js  astar.js
│   │   └── greedy.js  bidirectional.js  bellmanFord.js
│   ├── ui/                     ← user interface
│   │   ├── app.js              navigation, home page, TEAM DETAILS
│   │   ├── common.js           animator + grid renderer
│   │   ├── gridLab.js  race.js  cityMap.js  analysis.js
│   │   └── styles.css
│   └── vendor/chart.umd.min.js Chart.js 4.4.7 (MIT)
├── benchmarks/cpp/srf_bench.cpp  ← C++ implementations + benchmark driver
├── data/
│   ├── cpp-results.csv / .js   benchmark results shown in the Analysis Lab
│   └── fetch_city.py           OpenStreetMap exporter
├── tests/run-tests.js          correctness tests
├── tools/csv-to-js.js          CSV → JS converter
└── docs/                       report, screenshots, team guide
```

## 🔬 Design decisions (for the viva)

* **One graph model for everything.** Grid, city and benchmark graphs are all the same `Graph` class, so every algorithm runs unchanged on all three.
* **Shared edge objects.** Each road is one object referenced by both endpoints, so traffic changes and road blocks update in **O(1)** without rebuilding the graph.
* **Lazy-deletion heap.** Instead of decrease-key we push a new entry and skip stale ones. This is simpler, and still O((V + E) log V) because the heap holds at most E entries.
* **Admissible heuristics.** Grid: Manhattan distance × minimum edge cost. City: straight-line distance (shortest mode) or straight-line distance ÷ top speed (fastest mode). Because they never over-estimate, A* stays optimal; the test suite verifies `h(s) ≤ true cost`.
* **Recording, not stepping.** Algorithms run at full speed and *record* events (`frontier`, `visit`, `found`, pseudocode line). The animation replays them, so animation never distorts timing.
* **Fair timing.** Median of several runs; very fast runs are repeated in batches because browsers round `performance.now()`.
* **Traffic model.** Travel time = length ÷ speed limit × congestion, where congestion follows a morning (08:30) and evening (18:00) rush-hour curve and depends on the road type.

## 👥 Team

| Member | Roll No. | Role |
|---|---|---|
| Munawar Ali | BSCS24F60 | Algorithms & complexity analysis |
| Rehan Tariq | BSCS24F66 | Visualization & user interface |
| Qazi Muhammad Aoun Faroqi | BSCS24F64 | City map, traffic model & benchmarks |

## 📚 References

1. T. H. Cormen, C. E. Leiserson, R. L. Rivest, C. Stein — *Introduction to Algorithms*, 4th ed., MIT Press (Ch. 20 & 22).
2. E. W. Dijkstra — "A note on two problems in connexion with graphs", *Numerische Mathematik*, 1959.
3. P. E. Hart, N. J. Nilsson, B. Raphael — "A Formal Basis for the Heuristic Determination of Minimum Cost Paths", *IEEE Trans. SSC*, 1968.
4. R. Bellman — "On a routing problem", *Quarterly of Applied Mathematics*, 1958.
5. I. Pohl — "Bi-directional search", *Machine Intelligence 6*, 1971.
6. G. Boeing — "OSMnx: New methods for acquiring, constructing, analyzing, and visualizing complex street networks", *Computers, Environment and Urban Systems*, 2017.

## 📄 License
MIT. Chart.js is MIT-licensed. Map data © OpenStreetMap contributors (ODbL).
