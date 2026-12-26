"""The words a room made for one film is described with, and where its pieces go. Plain Python: no Blender needed.
rooms.py builds from it; the planner (src/schemas.ts) uses the same words."""

# word -> surface in materials.py
FLOORS = {"parquet": "parquet", "floorboards": "old floorboards", "dark planks": "dark planks", "light wood": "oak floor", "carpet": "carpet", "tiles": "tiles", "terrazzo": "terrazzo", "concrete": "concrete", "worn concrete": "hangar floor", "cobbles": "cobbles"}
WALLS = {"painted": None, "plaster": "plaster wall", "brick": "red brick", "old brick": "factory brick", "concrete": "concrete wall", "corrugated iron": "corrugated iron", "planks": "dark planks"}
PAINTS = {"cream": "#CDBF9F", "white": "#D8D6CF", "grey": "#8B8E8D", "pale green": "#93A58B", "pale blue": "#8FA5B0", "ochre": "#B08A48", "dark green": "#2F4A3C", "dark red": "#6B2A26", "navy": "#26344A", "brown": "#6A5240"}
LOWER = {"plain": None, "wood panels": 1.05, "tiled": 1.45, "painted band": 1.15}  # the lower part of the walls, and its height
CEILINGS = ("plain", "beams", "iron roof")
WINDOWS = {  # width, height, sill height, panes across and up; how much of the wall they may take
    "none": None, "small": (0.9, 1.1, 1.05, 2, 2), "tall": (1.1, 1.9, 0.6, 2, 4), "wide": (2.2, 1.35, 0.95, 3, 1), "high strip": (2.4, 0.7, 2.0, 4, 1), "factory": (2.4, 2.0, 1.2, 6, 4), "glass wall": (2.4, 2.5, 0.15, 1, 1),
}
LAMPS = ("hanging lamps", "strip lights", "desk lamp", "wall lights", "none")
CENTRES = ("desk", "table", "long table", "counter", "bench", "nothing")
WOODS = {"walnut": "walnut", "oak": "oak", "dark wood": "dark wood", "worn wood": "worn table", "plywood": "plywood", "steel": "steel", "white": None}
SHELVES = ("none", "books", "files", "boxes", "goods")
SIDES = ("left", "right")


def _in(v, lo, hi, other):
    try:
        return max(lo, min(hi, float(v)))
    except (TypeError, ValueError):
        return other


def plan(r):
    """A description with every gap filled and every size possible."""
    one = lambda k, words, other: r.get(k) if r.get(k) in words else other
    p = {
        "width": _in(r.get("width"), 3.2, 24, 6), "depth": _in(r.get("depth"), 3.6, 30, 5.6), "height": _in(r.get("height"), 2.4, 9, 2.8), "year": int(_in(r.get("year"), 1850, 2100, 2015)),
        "floor": one("floor", FLOORS, "floorboards"), "walls": one("walls", WALLS, "plaster"), "paint": one("paint", PAINTS, "cream"), "lower": one("lower", LOWER, "plain"), "ceiling": one("ceiling", CEILINGS, "plain"),
        "windows": one("windows", WINDOWS, "small"), "windowsAt": one("windowsAt", SIDES, "left"), "blinds": bool(r.get("blinds")), "door": bool(r.get("door", True)), "lamps": one("lamps", LAMPS, "hanging lamps"),
        "centre": one("centre", CENTRES, "table"), "wood": one("wood", WOODS, "oak"), "shelves": one("shelves", SHELVES, "none"),
    }
    if p["centre"] == "long table":
        p["width"] = max(p["width"], 5.6)
    if p["centre"] != "nothing":  # room to walk round it, and for the camera before it
        p["width"], p["depth"] = max(p["width"], 4.2), max(p["depth"], 4.6)
    if p["windows"] == "high strip":
        p["height"] = max(p["height"], 2.9)
    return p


def windows(p):
    """The windows along their wall: [(u, sill, width, height)], and the panes of each."""
    kind = WINDOWS[p["windows"]]
    if not kind:
        return [], (1, 1)
    w, h, z, nx, ny = kind
    h = min(h, p["height"] - z - 0.2)
    if p["height"] > 4 and p["windows"] in ("factory", "high strip"):
        z, h = p["height"] * 0.45, min(h * 1.3, p["height"] * 0.45)
    length = p["depth"] - 0.8
    n = max(1, int((length + 0.5) // (w + (0.12 if p["windows"] == "glass wall" else 0.7))))
    n = min(n, 2 if p["windows"] == "small" else 9)
    w = min(w, length)
    step = length / n
    return [(-length / 2 + step * (i + 0.5), z, w, h) for i in range(n)], (nx, ny)


def fit(length, widths, taken, gap=0.08):
    """Where pieces of these widths go along a wall `length` long, spread evenly and clear of what is `taken`
    ([(from, to)]). None for one there is no room for."""
    taken, out, n = list(taken), [], len(widths)
    for i, w in enumerate(widths):
        want, best = -length / 2 + length * (i + 0.5) / n, None
        for k in range(int(length / 0.05) + 1):
            for u in (want + k * 0.05, want - k * 0.05):
                if best is None and abs(u) + w / 2 <= length / 2 - 0.03 and all(u + w / 2 + gap <= a or u - w / 2 - gap >= b for a, b in taken):
                    best = u
        out.append(best)
        if best is not None:
            taken.append((best - w / 2, best + w / 2))
    return out
