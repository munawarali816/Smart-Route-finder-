"""
Smart Route Finder - download a REAL road network from OpenStreetMap.

Creates a .json file that you can open in the web app:
    City Map  ->  "Load real map (.json)"

Setup (once):
    pip install osmnx

Examples:
    python fetch_city.py                                   # Lahore, Gulberg area, 2.5 km radius
    python fetch_city.py --place "Karachi" --lat 24.8607 --lon 67.0011 --dist 3000
    python fetch_city.py --place "Islamabad F-7" --lat 33.7215 --lon 73.0565 --dist 2000 --out islamabad.json

Tips:
  * Keep --dist between 1500 and 4000 metres. Bigger maps work, but the animation gets slow.
  * Find the latitude/longitude of any place on Google Maps: right-click the map -> the first line.
"""
import argparse
import json

import osmnx as ox


def to_undirected(G):
    """Works with both osmnx 1.x and 2.x."""
    if hasattr(ox, "convert") and hasattr(ox.convert, "to_undirected"):
        return ox.convert.to_undirected(G)
    return ox.utils_graph.get_undirected(G)


def main():
    p = argparse.ArgumentParser(description="Export an OpenStreetMap road network for Smart Route Finder")
    p.add_argument("--place", default="Lahore - Gulberg", help="name shown in the app")
    p.add_argument("--lat", type=float, default=31.5204, help="centre latitude")
    p.add_argument("--lon", type=float, default=74.3587, help="centre longitude")
    p.add_argument("--dist", type=int, default=2500, help="radius in metres")
    p.add_argument("--out", default="city.json", help="output file")
    a = p.parse_args()

    print(f"Downloading drivable roads within {a.dist} m of ({a.lat}, {a.lon}) ...")
    G = ox.graph_from_point((a.lat, a.lon), dist=a.dist, network_type="drive", simplify=True)
    G = to_undirected(G)

    ids = list(G.nodes)
    index = {n: i for i, n in enumerate(ids)}
    nodes = [[round(G.nodes[n]["y"], 7), round(G.nodes[n]["x"], 7)] for n in ids]

    edges, seen = [], set()
    for u, v, data in G.edges(data=True):
        key = (min(u, v), max(u, v))
        if u == v or key in seen:
            continue
        seen.add(key)
        hw = data.get("highway", "residential")
        if isinstance(hw, list):
            hw = hw[0]
        edges.append([index[u], index[v], round(float(data.get("length", 0)), 1), hw])

    out = {"name": f"{a.place} (OpenStreetMap)", "nodes": nodes, "edges": edges}
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"Saved {a.out}: {len(nodes)} intersections, {len(edges)} road segments.")
    print("Open the web app -> City Map -> 'Load real map (.json)' and choose this file.")
    print("Map data (c) OpenStreetMap contributors, ODbL.")


if __name__ == "__main__":
    main()
