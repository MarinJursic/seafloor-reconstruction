"""Extract 25 m depth contours from the triangles used in the Monterey showcase."""

import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parents[1] / "public" / "data"


def clip_to_strip(p, q, low, high):
    if p[1] > q[1]:
        clipped = clip_to_strip(q, p, low, high)
        return clipped[::-1] if clipped else None
    if q[1] < low or p[1] > high:
        return None
    if p[1] == q[1]:
        return p, q

    def at_row(row):
        return p[0] + (row - p[1]) * (q[0] - p[0]) / (q[1] - p[1]), row

    return at_row(low) if p[1] < low else p, at_row(high) if q[1] > high else q


def triangle_segments(triangle, low, high):
    depths = [vertex[2] for vertex in triangle]
    for level in range(math.ceil(min(depths) / 25) * 25, math.ceil(max(depths) / 25) * 25, 25):
        points = []
        for p, q in zip(triangle, triangle[1:] + triangle[:1]):
            if (p[2] > level) != (q[2] > level):
                fraction = (level - p[2]) / (q[2] - p[2])
                points.append(tuple(p[k] + fraction * (q[k] - p[k]) for k in (0, 1)))
        if len(points) != 2:
            continue
        clipped = clip_to_strip(*points, low, high)
        if clipped:
            # Give shared triangle edges the same graph key despite floating-point roundoff.
            edge = tuple(sorted(tuple(round(v, 8) for v in point) for point in clipped))
            if edge[0] != edge[1]:
                yield level, edge


def extract(grid):
    rows, cols = grid["rows"], grid["cols"]
    depths = np.array(grid["reference"]).reshape(rows, cols) / 100
    gap = grid["gaps"]["320"]
    estimates = np.array(gap["learned"]).reshape(-1, cols) / 100
    offset = 0
    for start, end in gap["bands"]:
        depths[start:end] = estimates[offset : offset + end - start]
        offset += end - start

    start, end = gap["bands"][1]
    segments = defaultdict(set)
    for row in range(start - 1, end):
        for col in range(cols - 1):
            a, b, c, d = [
                (x, y, depths[y, x])
                for x, y in ((col, row), (col + 1, row), (col, row + 1), (col + 1, row + 1))
            ]
            for triangle in ((a, b, c), (b, c, d)):
                for level, edge in triangle_segments(triangle, start - 0.5, end - 0.5):
                    segments[level].add(edge)

    paths = []
    for level, edges in sorted(segments.items()):
        adjacent = defaultdict(set)
        for p, q in edges:
            adjacent[p].add(q)
            adjacent[q].add(p)
        if any(len(neighbors) > 2 for neighbors in adjacent.values()):
            raise ValueError(f"Ambiguous contour junction at {level} m")
        # Start open paths at a strip boundary before tracing the remaining loops.
        for first in sorted(adjacent, key=lambda p: (len(adjacent[p]), p)):
            if not adjacent[first]:
                continue
            line = [first]
            while adjacent[line[-1]]:
                p = line[-1]
                q = min(adjacent[p])
                adjacent[p].remove(q)
                adjacent[q].remove(p)
                line.append(q)
            paths.append({"level": level, "points": line, "closed": line[0] == line[-1]})
    return paths


if __name__ == "__main__":
    paths = extract(json.loads((DATA / "terrain.json").read_text()))
    (DATA / "showcase-contours.json").write_text(json.dumps(paths, separators=(",", ":")) + "\n")
