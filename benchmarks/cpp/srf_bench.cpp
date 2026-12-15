/*
 * Smart Route Finder — C++ benchmark suite
 * ----------------------------------------
 * Native implementations of all algorithms, used for ACCURATE timing on large graphs
 * (up to 1,000,000 nodes). Results go to a CSV file that the Analysis Lab can load.
 *
 * Build:   g++ -O2 -std=c++17 srf_bench.cpp -o srf_bench
 * Run:     ./srf_bench                 (writes results.csv)
 *          ./srf_bench --quick         (smaller sizes, ~5 seconds)
 *          ./srf_bench --out my.csv
 *
 * Graphs: W x H road grids, weight = 10..15 (road length 10 x congestion 1.0-1.5),
 * sparse like real roads (E ≈ 2V). The same family the browser uses.
 * Source = point at 1/4 of the diagonal, target = point at 3/4 of the diagonal.
 */
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <limits>
#include <string>
#include <vector>

using namespace std;
using Clock = chrono::steady_clock;
static const double INF = numeric_limits<double>::infinity();

// ------------------------------------------------------------------ random (mulberry32, same as JS)
struct Rng {
    uint32_t a;
    explicit Rng(uint32_t s) : a(s) {}
    double next() {
        a += 0x6D2B79F5u;
        uint32_t t = a;
        t = (t ^ (t >> 15)) * (t | 1u);
        t ^= t + (t ^ (t >> 7)) * (t | 61u);
        return double(t ^ (t >> 14)) / 4294967296.0;
    }
};

// ------------------------------------------------------------------ graph in CSR form (compressed adjacency)
struct Graph {
    int n = 0, W = 0, H = 0;
    vector<int> start, to;      // neighbours of u: to[start[u] .. start[u+1]-1]
    vector<double> w;
    long long m() const { return (long long)to.size() / 2; } // undirected edges
    double h(int u, int t) const {                       // Manhattan heuristic x 10 (min weight = 10 -> admissible)
        return 10.0 * (abs(u % W - t % W) + abs(u / W - t / W));
    }
};

Graph makeGrid(int n, uint32_t seed) {
    Graph g;
    g.W = max(2, (int)lround(sqrt((double)n)));
    g.H = max(2, (int)lround((double)n / g.W));
    g.n = g.W * g.H;
    Rng rng(seed);
    vector<array<double, 3>> edges;
    for (int r = 0; r < g.H; r++)
        for (int c = 0; c < g.W; c++) {
            int i = r * g.W + c;
            if (c + 1 < g.W) edges.push_back({(double)i, (double)(i + 1), 10.0 + floor(rng.next() * 6)});
            if (r + 1 < g.H) edges.push_back({(double)i, (double)(i + g.W), 10.0 + floor(rng.next() * 6)});
        }
    vector<int> deg(g.n + 1, 0);
    for (auto &e : edges) { deg[(int)e[0]]++; deg[(int)e[1]]++; }
    g.start.assign(g.n + 1, 0);
    for (int i = 0; i < g.n; i++) g.start[i + 1] = g.start[i] + deg[i];
    g.to.resize(g.start[g.n]); g.w.resize(g.start[g.n]);
    vector<int> pos(g.start.begin(), g.start.end() - 1);
    for (auto &e : edges) {
        int u = (int)e[0], v = (int)e[1];
        g.to[pos[u]] = v; g.w[pos[u]++] = e[2];
        g.to[pos[v]] = u; g.w[pos[v]++] = e[2];
    }
    return g;
}

// ------------------------------------------------------------------ binary min-heap (from scratch)
struct MinHeap {
    vector<double> k; vector<int> v;
    bool empty() const { return k.empty(); }
    size_t size() const { return k.size(); }
    double topKey() const { return k[0]; }
    int topVal() const { return v[0]; }
    void push(int val, double key) {
        size_t i = k.size(); k.push_back(key); v.push_back(val);
        while (i > 0) { size_t p = (i - 1) / 2; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
        k[i] = key; v[i] = val;
    }
    int pop() {
        int top = v[0];
        double lk = k.back(); int lv = v.back(); k.pop_back(); v.pop_back();
        size_t n = k.size();
        if (n) {
            size_t i = 0;
            for (;;) {
                size_t c = 2 * i + 1; if (c >= n) break;
                if (c + 1 < n && k[c + 1] < k[c]) c++;
                if (k[c] >= lk) break;
                k[i] = k[c]; v[i] = v[c]; i = c;
            }
            k[i] = lk; v[i] = lv;
        }
        return top;
    }
};

struct Result { double cost = INF; long long expanded = 0, edges = 0; };

double pathCost(const Graph &g, const vector<int> &prev, int s, int t) {
    if (s == t) return 0;
    if (prev[t] < 0) return INF;
    double c = 0;
    for (int v = t; v != s; v = prev[v]) {
        int u = prev[v]; double best = INF;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) if (g.to[i] == v) best = min(best, g.w[i]);
        c += best;
    }
    return c;
}

// ------------------------------------------------------------------ algorithms
Result bfs(const Graph &g, int s, int t) {
    Result r; vector<int> prev(g.n, -1), q(g.n); vector<char> mk(g.n, 0);
    int head = 0, tail = 0; q[tail++] = s; mk[s] = 1;
    while (head < tail) {
        int u = q[head++]; r.expanded++;
        if (u == t) break;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) {
            r.edges++; int v = g.to[i];
            if (!mk[v]) { mk[v] = 1; prev[v] = u; q[tail++] = v; }
        }
    }
    r.cost = pathCost(g, prev, s, t); return r;
}

Result dfs(const Graph &g, int s, int t) {
    Result r; vector<int> prev(g.n, -1), st{s}; vector<char> vis(g.n, 0);
    while (!st.empty()) {
        int u = st.back(); st.pop_back();
        if (vis[u]) continue;
        vis[u] = 1; r.expanded++;
        if (u == t) break;
        for (int i = g.start[u + 1] - 1; i >= g.start[u]; i--) {
            r.edges++; int v = g.to[i];
            if (!vis[v]) { prev[v] = u; st.push_back(v); }
        }
    }
    r.cost = pathCost(g, prev, s, t); return r;
}

Result dijkstra(const Graph &g, int s, int t) {
    Result r; vector<double> d(g.n, INF); vector<int> prev(g.n, -1); vector<char> done(g.n, 0);
    MinHeap pq; d[s] = 0; pq.push(s, 0);
    while (!pq.empty()) {
        int u = pq.pop();
        if (done[u]) continue;
        done[u] = 1; r.expanded++;
        if (u == t) break;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) {
            r.edges++; int v = g.to[i]; double nd = d[u] + g.w[i];
            if (!done[v] && nd < d[v]) { d[v] = nd; prev[v] = u; pq.push(v, nd); }
        }
    }
    r.cost = d[t]; return r;
}

Result dijkstraArray(const Graph &g, int s, int t) {
    Result r; vector<double> d(g.n, INF); vector<char> done(g.n, 0);
    d[s] = 0;
    for (int round = 0; round < g.n; round++) {
        int u = -1; double best = INF;
        for (int i = 0; i < g.n; i++) if (!done[i] && d[i] < best) { best = d[i]; u = i; }
        if (u < 0) break;
        done[u] = 1; r.expanded++;
        if (u == t) break;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) {
            r.edges++; int v = g.to[i]; double nd = best + g.w[i];
            if (!done[v] && nd < d[v]) d[v] = nd;
        }
    }
    r.cost = d[t]; return r;
}

Result astar(const Graph &g, int s, int t) {
    Result r; vector<double> gs(g.n, INF); vector<char> closed(g.n, 0);
    MinHeap pq; gs[s] = 0; pq.push(s, g.h(s, t));
    while (!pq.empty()) {
        int u = pq.pop();
        if (closed[u]) continue;
        closed[u] = 1; r.expanded++;
        if (u == t) break;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) {
            r.edges++; int v = g.to[i]; double ng = gs[u] + g.w[i];
            if (!closed[v] && ng < gs[v]) { gs[v] = ng; pq.push(v, ng + g.h(v, t)); }
        }
    }
    r.cost = gs[t]; return r;
}

Result greedy(const Graph &g, int s, int t) {
    Result r; vector<int> prev(g.n, -1); vector<char> mk(g.n, 0);
    MinHeap pq; mk[s] = 1; pq.push(s, g.h(s, t));
    while (!pq.empty()) {
        int u = pq.pop(); r.expanded++;
        if (u == t) break;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) {
            r.edges++; int v = g.to[i];
            if (!mk[v]) { mk[v] = 1; prev[v] = u; pq.push(v, g.h(v, t)); }
        }
    }
    r.cost = pathCost(g, prev, s, t); return r;
}

Result bidirectional(const Graph &g, int s, int t) {
    Result r; vector<double> df(g.n, INF), db(g.n, INF); vector<char> sf(g.n, 0), sb(g.n, 0);
    MinHeap qf, qb; df[s] = 0; db[t] = 0; qf.push(s, 0); qb.push(t, 0);
    double mu = (s == t) ? 0 : INF;
    for (;;) {
        while (!qf.empty() && sf[qf.topVal()]) qf.pop();
        while (!qb.empty() && sb[qb.topVal()]) qb.pop();
        if (qf.empty() || qb.empty() || qf.topKey() + qb.topKey() >= mu) break;
        bool fw = qf.topKey() <= qb.topKey();
        MinHeap &q = fw ? qf : qb;
        vector<double> &d = fw ? df : db, &o = fw ? db : df;
        vector<char> &st = fw ? sf : sb;
        int u = q.pop(); st[u] = 1; r.expanded++;
        for (int i = g.start[u]; i < g.start[u + 1]; i++) {
            r.edges++; int v = g.to[i]; double nd = d[u] + g.w[i];
            if (!st[v] && nd < d[v]) { d[v] = nd; q.push(v, nd); }
            if (o[v] < INF && nd + o[v] < mu) mu = nd + o[v];
        }
    }
    r.cost = mu; return r;
}

Result bellmanFord(const Graph &g, int s, int t) {
    Result r; vector<double> d(g.n, INF); d[s] = 0;
    for (int round = 1; round < g.n; round++) {
        bool changed = false;
        for (int u = 0; u < g.n; u++) {
            if (d[u] == INF) { r.edges += g.start[u + 1] - g.start[u]; continue; }
            for (int i = g.start[u]; i < g.start[u + 1]; i++) {
                r.edges++; double nd = d[u] + g.w[i];
                if (nd < d[g.to[i]]) { d[g.to[i]] = nd; changed = true; r.expanded++; }
            }
        }
        if (!changed) break;
    }
    r.cost = d[t]; return r;
}

// ------------------------------------------------------------------ benchmark driver
struct Algo { const char *key; Result (*fn)(const Graph &, int, int); int maxN; };

int main(int argc, char **argv) {
    bool quick = false; string out = "results.csv";
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--quick")) quick = true;
        else if (!strcmp(argv[i], "--out") && i + 1 < argc) out = argv[++i];
    }
    vector<int> sizes = quick ? vector<int>{1000, 4000, 16000, 64000}
                              : vector<int>{1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000};
    Algo algos[] = {
        {"bfs", bfs, 1 << 30}, {"dfs", dfs, 1 << 30}, {"dijkstra", dijkstra, 1 << 30},
        {"astar", astar, 1 << 30}, {"greedy", greedy, 1 << 30}, {"bidirectional", bidirectional, 1 << 30},
        {"bellmanFord", bellmanFord, 50000}, {"dijkstraArray", dijkstraArray, 20000},
    };

    FILE *f = fopen(out.c_str(), "w");
    if (!f) { perror("cannot open output"); return 1; }
    fprintf(f, "algorithm,V,E,time_ms,expanded,edges_checked,cost\n");
    printf("%-14s %9s %9s %12s %10s %12s\n", "algorithm", "V", "E", "time (ms)", "expanded", "cost");

    for (int n : sizes) {
        Graph g = makeGrid(n, 42);
        int s = (g.H / 4) * g.W + g.W / 4, t = (3 * g.H / 4) * g.W + 3 * g.W / 4;
        double optimal = dijkstra(g, s, t).cost;
        for (auto &a : algos) {
            if (g.n > a.maxN) continue;
            int reps = g.n <= 20000 ? 7 : g.n <= 200000 ? 5 : 3;
            vector<double> times; Result res;
            for (int k = 0; k < reps; k++) {
                auto t0 = Clock::now();
                res = a.fn(g, s, t);
                times.push_back(chrono::duration<double, milli>(Clock::now() - t0).count());
            }
            sort(times.begin(), times.end());
            double med = times[times.size() / 2];
            bool isOpt = string(a.key) != "bfs" && string(a.key) != "dfs" && string(a.key) != "greedy";
            if (isOpt && fabs(res.cost - optimal) > 1e-9)
                fprintf(stderr, "WARNING: %s returned %.1f but optimal is %.1f\n", a.key, res.cost, optimal);
            fprintf(f, "%s,%d,%lld,%.4f,%lld,%lld,%.0f\n", a.key, g.n, g.m(), med, res.expanded, res.edges, res.cost);
            printf("%-14s %9d %9lld %12.3f %10lld %12.0f\n", a.key, g.n, g.m(), med, res.expanded, res.cost);
        }
        fflush(f);
    }
    fclose(f);
    printf("\nSaved: %s\n", out.c_str());
    return 0;
}
