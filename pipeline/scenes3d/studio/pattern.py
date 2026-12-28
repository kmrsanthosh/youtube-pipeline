"""Patterns: how a paper maker would cut clothes, in place of crumpling a finished shape into facets.

A garment is measured from inside, along the bones of whoever wears it: at every height, how far out it reaches in
every direction, and where it is open. From these measures it is cut anew: a sleeve or a trouser leg is a folded
tube, the body a few upright panels, a neckline or a strap a straight cut. The folds lie where the body bends.

Plain numpy, so that the tests can use it without Blender; paper.py puts the pieces in the scene."""
import math

import numpy as np

STEP, TURN = 0.015, 72  # metres along the bone, directions around it
FRONT = 1.5 * math.pi  # with one's left at 0
REGIONS = ("torso", "left arm", "right arm", "left leg", "right leg")


def region(bone):
    b = bone.split(":")[-1]
    side = "left" if b.startswith("Left") else "right"
    if any(w in b for w in ("Shoulder", "Hips", "Spine", "Neck", "Head")):
        return 0
    return REGIONS.index(f"{side} arm" if "Arm" in b or "Hand" in b else f"{side} leg")


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Axis:
    """A line through a part of the body, with a direction that counts as sideways, and heights along it."""

    def __init__(self, joints, side, below, above):
        self.J = np.array(joints, float)
        d = np.diff(self.J, axis=0)
        self.len = np.linalg.norm(d, axis=1)
        self.at = np.concatenate([[0], np.cumsum(self.len)])
        self.way = d / self.len[:, None]
        side = np.array(side, float)
        self.side = np.repeat(side[None], len(self.J), 0) if side.ndim == 1 else side
        self.s = np.arange(-below, self.at[-1] + above, STEP)
        self.shift = np.zeros((len(self.s), 2))

    def frame(self, s):
        """(point, along, sideways, forwards) at the heights s; a bend is shared by both of its sides."""
        s = np.atleast_1d(np.asarray(s, float))
        i = np.clip(np.searchsorted(self.at, s, "right") - 1, 0, len(self.len) - 1)
        p = self.J[i] + self.way[i] * (s - self.at[i])[:, None]
        t = self.way[i].copy()
        for j in range(1, len(self.J) - 1):
            near = min(0.06, 0.4 * self.len[j - 1], 0.4 * self.len[j])
            k = np.clip((s - self.at[j]) / near, -1, 1)[:, None]
            mix = self.way[j - 1] * (1 - k) / 2 + self.way[j] * (1 + k) / 2
            t = np.where(np.abs(k) < 1, mix, t)
        t = unit(t)
        side = np.stack([np.interp(s, self.at, self.side[:, c]) for c in range(3)], 1)
        u = unit(side - (side * t).sum(1)[:, None] * t)
        v = np.cross(t, u)
        c = np.stack([np.interp(s, self.s, self.shift[:, c]) for c in range(2)], 1)
        return p + u * c[:, :1] + v * c[:, 1:], t, u, v

    def place(self, q):
        """Heights, directions and distances of points."""
        best = np.full(len(q), 1e9)
        s = np.zeros(len(q))
        for i, w in enumerate(self.way):
            t = (q - self.J[i]) @ w
            lo, hi = -1e9 if i == 0 else 0, 1e9 if i == len(self.way) - 1 else self.len[i]
            t = np.clip(t, lo, hi)
            d = np.linalg.norm(q - self.J[i] - w * t[:, None], axis=1)
            s, best = np.where(d < best, self.at[i] + t, s), np.minimum(d, best)
        p, _, u, v = self.frame(s)
        x, y = ((q - p) * u).sum(1), ((q - p) * v).sum(1)
        return s, np.arctan2(y, x), np.hypot(x, y)

    def points(self, s, angle, r):
        p, _, u, v = self.frame(s)
        a, r = np.asarray(angle, float)[:, None], np.asarray(r, float)[:, None]
        return p + (u * np.cos(a) + v * np.sin(a)) * r


def bins(a):
    return (np.floor((a % (2 * math.pi)) / (2 * math.pi) * TURN).astype(int)) % TURN


def smooth(m, k, axis, around=False):
    """Running mean that takes no notice of what is missing."""
    ok, x = np.isfinite(m), np.where(np.isfinite(m), m, 0)
    a, b = np.zeros_like(x), np.zeros_like(x)
    n = m.shape[axis]
    for d in range(-k, k + 1):
        if around:
            a, b = a + np.roll(x, d, axis), b + np.roll(ok, d, axis)
            continue
        if abs(d) >= n:
            continue
        src = [slice(None)] * m.ndim
        dst = list(src)
        src[axis], dst[axis] = slice(max(0, -d), min(n, n - d)), slice(max(0, d), min(n, n + d))
        a[tuple(dst)] += x[tuple(src)]
        b[tuple(dst)] += ok[tuple(src)]
    return np.where(b > 0, a / np.maximum(b, 1), np.nan)


def measure(ax, q, part=0.88):
    """How far a garment reaches out at every height in every direction (NaN: it isn't there)."""
    s, a, r = ax.place(q)
    i, j = np.round((s - ax.s[0]) / STEP).astype(int), bins(a)
    ok = (i >= 0) & (i < len(ax.s))
    key, r = (i * TURN + j)[ok], r[ok]
    order = np.lexsort((r, key))
    key, r = key[order], r[order]
    m = np.full(len(ax.s) * TURN, np.nan)
    first = np.concatenate([[0], np.nonzero(np.diff(key))[0] + 1]) if len(key) else np.zeros(0, int)
    last = np.concatenate([first[1:], [len(key)]]) - 1
    m[key[first]] = r[(first + (last - first) * part).astype(int)]
    return m.reshape(len(ax.s), TURN)


def filled(m):
    """The same with its holes closed from what is beside, above and below them."""
    out = m.copy()
    for k in (1, 2, 4, 8, 16, 32):
        if np.isfinite(out).all():
            break
        g = smooth(out, k, 1, True)
        out = np.where(np.isfinite(out), out, g)
    for k in (2, 6, 20, 60):
        if np.isfinite(out).all():
            break
        out = np.where(np.isfinite(out), out, smooth(out, k, 0))
    return smooth(smooth(out, 2, 1, True), 1, 0)


def runs(on):
    """The stretches of directions a garment covers at one height, as (from, to) in bins; [None] when it goes all round."""
    if on.all():
        return [None]
    if not on.any():
        return []
    start = int(np.nonzero(on & ~np.roll(on, 1))[0][0])
    out, k = [], 0
    line = np.roll(on, -start)
    while k < TURN:
        if line[k]:
            e = k
            while e < TURN and line[e]:
                e += 1
            out.append((start + k, start + e))
            k = e
        else:
            k += 1
    return out


def tidy(on, close=2, least=2):
    """Closes slits and forgets crumbs."""
    on = on.copy()
    for want, most in ((False, close), (True, least)):
        for a, b in runs(on == want) if not (on == want).all() else []:
            if b - a <= most:
                on[np.arange(a, b) % TURN] = not want
    return on


def stories(cover, least=3):
    """Cuts a body into storeys in each of which the same strips run from bottom to top.
    Returns [(first row, last row, [strips])], a strip being its (from, to) for every row, or None for all round."""
    rows = [runs(c) for c in cover]

    def same(a, b):
        if len(a) != len(b):
            return False
        if None in a or None in b:
            return a == b
        got = [match(x, b) for x in a]  # one to one: a bib is not the same strip as each of its straps
        wide = lambda x: x[1] - x[0]
        return None not in got and len({(y[0] % TURN, y[1] % TURN) for y in got}) == len(b) and all(0.5 < wide(x) / wide(y) < 2 for x, y in zip(a, got) if max(wide(x), wide(y)) > 6)

    def match(x, others):
        best = None
        for y in others:
            for turn_ in (-TURN, 0, TURN):
                over = min(x[1], y[1] + turn_) - max(x[0], y[0] + turn_)
                if over > 0 and (best is None or over > best[0]):
                    best = (over, (y[0] + turn_, y[1] + turn_))
        return best and best[1]

    cut, k = [], 0
    while k < len(rows):
        e = k
        while e + 1 < len(rows) and same(rows[e], rows[e + 1]):
            e += 1
        cut.append([k, e])
        k = e + 1
    # A storey of a few rows is a ragged edge: it goes to the taller neighbour.
    while len(cut) > 1:
        i = min(range(len(cut)), key=lambda i: cut[i][1] - cut[i][0])
        if cut[i][1] - cut[i][0] + 1 >= least:
            break
        near = [j for j in (i - 1, i + 1) if 0 <= j < len(cut)]
        j = max(near, key=lambda j: cut[j][1] - cut[j][0])
        cut[j] = [min(cut[i][0], cut[j][0]), max(cut[i][1], cut[j][1])]
        del cut[i]
    out = []
    for a, b in cut:
        mid = max(range(a, b + 1), key=lambda r: sum(same(rows[r], rows[x]) for x in range(a, b + 1)))
        strips = []
        for x in rows[mid]:
            if x is None:
                strips.append(None)
                continue
            path = {mid: x}
            for step in (1, -1):
                r, last = mid + step, x
                while a <= r <= b:
                    got = match(last, [y for y in rows[r] if y]) if same(rows[mid], rows[r]) else None
                    last = path[r] = got or last
                    r += step
            strips.append([path[r] for r in range(a, b + 1)])
        if strips:
            out.append((a, b, strips))
    return out


def corners(ax, m, row, n, flat=True):
    """Directions of the n upright folds, spread evenly round an oval: closer together at its narrow ends."""
    r = m[row]
    x, y = (r[0] + r[TURN // 2]) / 2, (r[TURN // 4] + r[3 * TURN // 4]) / 2
    t = (np.arange(n) + (0.5 if flat else 0)) / n * 2 * math.pi + (math.pi / 2 if n % 4 == 2 else 0)
    return np.sort(np.arctan2(y * np.sin(t), x * np.cos(t)) % (2 * math.pi))


def reach(m, row, a):
    """Distance at a (fractional) row, or one row for each, in the directions a."""
    a = np.asarray(a, float)
    row = np.clip(np.broadcast_to(np.asarray(row, float), a.shape), 0, len(m) - 1)
    lo = np.floor(row).astype(int)
    k, up = row - lo, np.minimum(lo + 1, len(m) - 1)
    x = a % (2 * math.pi) / (2 * math.pi) * TURN - 0.5
    i = np.floor(x).astype(int)
    f, i, n = x - i, i % TURN, (i + 1) % TURN
    return (m[lo, i] * (1 - f) + m[lo, n] * f) * (1 - k) + (m[up, i] * (1 - f) + m[up, n] * f) * k


def reach_all(m, row):
    lo = int(np.clip(row, 0, len(m) - 1))
    k = float(np.clip(row - lo, 0, 1))
    return m[lo] * (1 - k) + m[min(lo + 1, len(m) - 1)] * k


def between(a, b, na, nb):
    """Faces between two rows of points given by their directions; a fold where both have a point."""
    F, i, j = [], 0, 0
    while i < len(a) - 1 or j < len(b) - 1:
        up, over = i < len(a) - 1, j < len(b) - 1
        if up and over and abs(a[i + 1] - b[j + 1]) < 0.12 or up and over and i + 1 == len(a) - 1 and j + 1 == len(b) - 1:
            F.append((na + i, na + i + 1, nb + j + 1, nb + j))
            i, j = i + 1, j + 1
        elif up and (not over or a[i + 1] < b[j + 1]):
            F.append((na + i, na + i + 1, nb + j))
            i += 1
        else:
            F.append((na + i, nb + j + 1, nb + j))
            j += 1
    return F


def tube(ax, m, rows, n, grow=1.0):
    """A closed tube through the given rows (fractions allowed): (points, faces)."""
    a = corners(ax, m, int(np.clip(round(rows[len(rows) // 2]), 0, len(m) - 1)), n)
    V, F = [], []
    for k, row in enumerate(rows):
        s = np.full(n, ax.s[0] + row * STEP)
        V += ax.points(s, a, reach(m, row, a) * grow).tolist()
        if k:
            F += [((k - 1) * n + i, (k - 1) * n + (i + 1) % n, k * n + (i + 1) % n, k * n + i) for i in range(n)]
    return V, F


def strip(ax, m, first, path, rows, a, point=False):
    """An open sheet: straight edges from its lowest to its highest row, folds at the directions a in between."""
    V, F, old = [], [], None
    lo, hi = rows[0], rows[-1]
    e = np.array(path, float) * 2 * math.pi / TURN
    n = max(1, len(e) // 5)
    ends = np.median(e[:n], 0), np.median(e[-n:], 0)
    if point:  # the two edges of a neckline meet at the button
        c = (ends[0].sum() - 2 * math.pi) / 2
        ends = np.array([c + 0.01, c + 2 * math.pi - 0.01]), ends[1]
    for row in rows:
        k = (row - lo) / max(1e-6, hi - lo)
        x, y = ends[0] * (1 - k) + ends[1] * k
        inside = np.sort(np.concatenate([a + t * 2 * math.pi for t in (-1, 0, 1, 2)]))
        inside = inside[(inside > x + 0.10) & (inside < y - 0.10)]
        line = np.concatenate([[x], inside, [y]])
        at = len(V)
        V += ax.points(np.full(len(line), ax.s[0] + row * STEP), line, reach(m, row, line)).tolist()
        if old:
            F += between(old[0], line, old[1], at)
        old = (line, at)
    return V, F


def join(parts):
    V, F = [], []
    for v, f in parts:
        n = len(V)
        V += [tuple(p) for p in v]
        F += [tuple(i + n for i in g) for g in f]
    return V, F


class Body:
    """The lines everything is measured along: one up the trunk, one down each limb."""

    def __init__(self, joint):
        """joint(name): where a joint is, in the world."""
        j = {n: np.array(joint(n), float) for n in ("Hips", "Spine1", "Neck", "Head", *(s + b for s in ("Left", "Right") for b in ("Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot")))}
        self.j = j
        self.size = float(np.linalg.norm(j["Head"] - j["Hips"])) / 0.62
        hips, arms = unit(j["LeftUpLeg"] - j["RightUpLeg"]), unit(j["LeftArm"] - j["RightArm"])
        self.lines = [Axis([j["Hips"], j["Spine1"], j["Neck"], j["Head"]], np.array([hips, unit(hips + arms), arms, arms]), 1.15 * self.size, 0.05)]
        for limb, names in (("arm", ("Arm", "ForeArm", "Hand")), ("leg", ("UpLeg", "Leg", "Foot"))):
            for s in ("Left", "Right"):
                a, b, c = (j[s + n] for n in names)
                turn_ = np.cross(b - a, c - b)
                other = arms if limb == "arm" else hips
                if np.linalg.norm(turn_) < 0.12 * np.linalg.norm(b - a) * np.linalg.norm(c - b):
                    turn_ = np.cross(np.cross(b - a, other), b - a) if abs(unit(b - a) @ other) < 0.9 else np.cross(b - a, unit(j["Neck"] - j["Hips"]))
                turn_ = turn_ if turn_ @ other > 0 else -turn_
                self.lines.append(Axis([a, b, c], unit(turn_), 0.12 * self.size, 0.10 * self.size))
        up = self.lines[0]
        self.shoulder = up.place(((j["LeftArm"] + j["RightArm"]) / 2)[None])[0][0]
        self.crotch = up.place(((j["LeftUpLeg"] + j["RightUpLeg"]) / 2)[None])[0][0] + 0.050 * self.size


class Garment:
    """One piece of clothing, measured. q: points spread over it, w: what they weigh with each of REGIONS."""

    def __init__(self, body, q, w):
        self.body, self.q = body, q
        of = np.argmax(w, 1)
        self.share = np.bincount(of, minlength=5) / len(of)
        self.maps, self.raw = [None] * 5, [None] * 5
        legs = self.share[3] + self.share[4]
        self.fault, self._hangs, self.neck, self.gap = None, False, None, None
        self.upright = all(unit(body.j[s + "Leg"] - body.j[s + "UpLeg"]) @ unit(body.j["Hips"] - body.j["Neck"]) > 0.75 for s in ("Left", "Right"))
        if legs > 0.01 and self._skirt(of):
            if self.upright:
                of, self._hangs = np.where(of > 2, 0, of), True  # it hangs from the trunk
            elif legs < 0.3:
                of = np.where(of > 2, -1, of)  # the tail of a jacket lies on the lap: it ends at the waist here
            else:
                self.fault = "it goes round both legs at once"
            self.share = np.bincount(of[of >= 0], minlength=5) / len(of)
        self.used = q[of >= 0]
        for i, ax in enumerate(body.lines):
            if self.share[i] < (0.02 if i else 0.05):
                continue
            mine = q[of == i]
            if i == 0 and self.upright and legs > 0.05:  # standing, the seat goes on into the legs
                mine = np.concatenate([mine, q[of > 2]])
            self.raw[i] = measure(ax, mine)
            if i == 0:
                self.trunk = mine
            self.maps[i] = filled(self.raw[i])

    def _skirt(self, of):
        """A skirt, or the tail of a jacket, lies on the legs but has no cloth between them; trousers always do."""
        part, angle = [], (np.arange(TURN) + 0.5) / TURN * 2 * math.pi
        for i, mine, other in ((3, "LeftUpLeg", "RightUpLeg"), (4, "RightUpLeg", "LeftUpLeg")):
            if (of == i).mean() > 0.005:
                ax, inward = self.body.lines[i], unit(self.body.j[other] - self.body.j[mine])
                m = np.isfinite(measure(ax, self.q[of == i]))
                there = np.nonzero(m.any(1))[0]
                for k in range(there[0] + len(there) // 4, there[-1] + 1):
                    ring = ax.points(np.full(TURN, ax.s[0] + k * STEP), angle, np.full(TURN, 0.1))
                    part.append(m[k][unit(ring - ring.mean(0)) @ inward > 0.8].mean())
        return bool(part) and np.mean(part) < 0.5

    def rows(self, i, least=0.45):
        """First and last row a tube is there."""
        ok = np.nonzero(np.isfinite(self.raw[i]).mean(1) > least)[0]
        return (int(ok[0]), int(ok[-1])) if len(ok) > 1 else None

    def over(self, other):
        """Whether this is worn over the other: it is further out where both are."""
        d = [(a - b)[np.isfinite(a) & np.isfinite(b)] for a, b in zip(self.raw, other.raw) if a is not None and b is not None]
        d = np.concatenate(d) if d else np.zeros(0)
        return len(d) > 40 and np.median(d) > 0

    def hides(self, q, w):
        """Which points of the body are well inside it."""
        of, out = np.argmax(w, 1), np.zeros(len(q), bool)
        if self._hangs:  # the legs in a skirt are in what hangs from the trunk
            s0, _, _ = self.body.lines[0].place(q)
            legs = (of > 2) & (s0 > self.body.lines[0].s[0] + (self.hem + 0.3) * STEP)
            out |= legs
        for i in range(5):
            r = self.maps[i] is not None and self.rows(i, 0.3)
            if not r:
                continue
            s, a, d = self.body.lines[i].place(q)
            k = np.round((s - self.body.lines[i].s[0]) / STEP).astype(int)
            inside = (of == i) & (k > r[0] - (99 if i else -1)) & (k < r[1] - 1)
            at = np.clip(k, 0, len(self.maps[i]) - 1), bins(a)
            out |= inside & (d < self.maps[i][at] + 0.004) & (np.isfinite(self.raw[i][at]) | (i > 0))
        return out

    def tuck(self, V, gap=0.010):
        """Points of a shirt front or a tie, pushed in where this garment is closed over them."""
        ax, m, q = self.body.lines[0], self.maps[0], np.array(V, float)
        if m is None or self.neck is None:
            return V
        s, a, d = ax.place(q)
        row = (s - ax.s[0]) / STEP
        shut = self.gap[0] + 1 if self.gap else self.neck
        want = np.minimum(d, reach(m, row, a) - gap)
        d = np.where((row < shut) & (row > self.hem - 2), want, d)
        return [tuple(x) for x in ax.points(s, a, d).tolist()]

    def under(self, outer, gap=0.014):
        """What is worn beneath stays beneath."""
        for i in range(5):
            if self.maps[i] is not None and outer.maps[i] is not None:
                there = np.isfinite(smooth(smooth(outer.raw[i], 1, 1, True), 2, 0))
                self.maps[i] = np.where(there, np.minimum(self.maps[i], outer.maps[i] - gap), self.maps[i])

    def cut(self):
        """All its pieces as [(name, points, faces)], or a string that says why it can't be cut to a pattern."""
        b, out = self.body, []
        if self.fault:
            return self.fault
        self.neck = self.gap = self.line = None
        if self.maps[0] is not None:
            got = self._trunk()
            if isinstance(got, str):
                return got
            out += got
        for i in range(1, 5):
            r = self.maps[i] is not None and self.rows(i)
            if not r or r[1] - r[0] < 2:
                continue
            ax = b.lines[i]
            bend = (ax.at[1] - ax.s[0]) / STEP
            sewn = self.maps[0] is not None
            first = r[0] + 0.030 * b.size / STEP if sewn and i < 3 else r[0] - 0.05 * b.size / STEP if sewn else r[0]
            rows = [first, *([bend] if first + 4 < bend < r[1] - 3 else []), r[1]]
            V, F = tube(ax, self.maps[i], rows, 8)
            if sewn and i > 2 and self.upright and not self.fault:  # a trouser leg is as wide as the seat where it leaves it
                top = np.array(V[:8])
                out_ = unit(top.mean(0) - (b.j["LeftUpLeg"] + b.j["RightUpLeg"]) / 2)
                far = (top - top.mean(0)) @ out_
                V[:8] = (top + out_ * (np.maximum(far, 0) * 0.10 + np.minimum(far, 0) * 0.45)[:, None]).tolist()  # and meets the other one
            if sewn and i < 3:  # the head of a sleeve slopes up into the yoke
                neck, ring_ = b.j["Neck"], np.array(V[:8])
                mid = ring_.mean(0)
                top = mid + (ring_ - mid) * 0.50 + unit(neck - mid) * 0.060 * b.size - ax.way[0] * 0.004 * b.size
                V, F = [*V, *top.tolist()], [*F, *[(len(V) + k, len(V) + (k + 1) % 8, (k + 1) % 8, k) for k in range(8)]]
            out.append((REGIONS[i], V, F))
        return out or "nothing of it was measured"

    def _trunk(self):
        b, ax, m, raw = self.body, self.body.lines[0], self.maps[0], self.raw[0]
        on = np.isfinite(raw)
        r = self.rows(0, 0.16)
        if not r or r[1] - r[0] < 3:
            return "too little of it is on the body"
        row = lambda s: (s - ax.s[0]) / STEP
        if self.share[3] + self.share[4] > 0.05 and not self._hangs:
            r = (max(r[0], int(row(b.crotch + (0.0 if self.upright else 0.03) * b.size))), r[1])
        angle = (np.arange(TURN) + 0.5) / TURN * 2 * math.pi
        for i, way in ((1, 0.0), (2, math.pi)):  # where a sleeve or a leg starts the trunk is not open
            if self.share[i] > 0.02:
                near = np.abs((angle - way + math.pi) % (2 * math.pi) - math.pi) < math.radians(58)
                on[int(row(b.shoulder - 0.24 * b.size)) :, near] = True
        if self.share[3] + self.share[4] > 0.05:
            on[: max(0, int(row(b.crotch + 0.20 * b.size)))] = True
        on = np.array([tidy(x) for x in on[r[0] : r[1] + 1]])
        for d in (np.roll(on, 1, 0), np.roll(on, -1, 0)):  # a row alone is a flaw in the measuring
            d[0], d[-1] = on[0], on[-1]
        if len(on) > 4:
            on[1:-1] = (on[:-2].astype(int) + on[1:-1] + on[2:]) >= 2
            on = np.array([tidy(x) for x in on])
        # An opening at the front starts at the neck and ends once: below the button a jacket is closed.
        mid = 3 * TURN // 4
        open_ = ~on[:, mid - 1 : mid + 1].any(1)
        if open_[-3:].any() and open_.mean() < 0.8:
            k = len(on) - 1
            while k >= 0 and (open_[k] or len(on) - 1 - k < 3):
                k -= 1
            for j in range(k + 1):
                gone = [x for x in runs(~on[j]) if x and min(abs((x[0] + x[1]) / 2 - mid), abs((x[0] + x[1]) / 2 - mid - TURN)) < 6]
                for x in gone:
                    on[j, np.arange(x[0], x[1]) % TURN] = True
        # The highest row is the neckline itself, not the slope of the shoulders below it.
        s = ax.place(self.trunk)[0]
        edge = self.trunk[s > ax.s[0] + (r[1] - 1.6) * STEP]
        if len(edge) > 60 and row(b.shoulder) < r[1]:
            line = measure(ax, edge, 0.10)
            line = np.where(np.isfinite(line).any(0), np.nanmin(np.where(np.isfinite(line), line, np.inf), 0), np.nan)
            if np.isfinite(line).mean() > 0.3:
                m[r[1] :] = np.minimum(m[r[1]], filled(np.repeat(np.where(np.isfinite(line), line, np.nan)[None], 3, 0))[1])
        if self.share[1] + self.share[2] > 0.04:  # the yoke goes as far as the sleeves
            for side in ("LeftArm", "RightArm"):
                s, w, d = (float(x[0]) for x in ax.place(b.j[side][None]))
                for k in range(max(0, int(row(s)) - 5), min(len(m), int(row(s)) + 3)):
                    off = np.abs((angle - w + math.pi) % (2 * math.pi) - math.pi)
                    want = (d + 0.012 * b.size) * (1 - 0.05 * abs(k - row(s))) * np.where(off < 0.5, 1 - 0.35 * off, 0)
                    m[k] = np.maximum(m[k], want)
        # A round neck is lower at the front; it is a line of its own, not an opening.
        self.line = None
        full = [k for k in range(len(on)) if on[k].all()]
        if self.share[1] + self.share[2] > 0.04 and full and len(on) - 1 - full[-1] < 0.095 * b.size / STEP:
            had = np.isfinite(raw[r[0] : r[1] + 1])
            top = np.array([np.nonzero(had[:, j])[0][-1] if had[:, j].any() else np.nan for j in range(TURN)]) + r[0]
            top = np.maximum(filled(np.repeat(top[None], 3, 0))[1], r[0] + full[-1] - 1)
            self.line = smooth(np.minimum(top, r[1])[None], 5, 1, True)[0]
            on[:] = True
        n = 10
        skirt = self._hangs and self.share[1] + self.share[2] < 0.04
        a = corners(ax, m, int(np.clip(r[0] + 0.25 * (r[1] - r[0]) if skirt else row(b.shoulder - 0.14 * b.size), 0, len(m) - 1)), n)
        marks = [row(x) for x in (b.crotch, ax.at[1] - 0.02, b.shoulder - 0.15 * b.size, b.shoulder + 0.005)]
        parts, straight, sleeved = [], [], self.share[1] + self.share[2] > 0.04
        on[:] |= skirt  # one tube from the waist to the hem
        floors = stories(on)
        if self.share[1] + self.share[2] < 0.04 and len(floors) > 1:
            floors, more = self._straps(floors, r, a)
            parts += more
        for lo, hi, strips in floors:
            lo, hi = lo + r[0], hi + r[0] + 1
            hi = min(hi, r[1])
            rows = [lo, *[k for k in marks if lo + 2 < k < hi - 1.5], hi]
            if skirt and hi - lo > 9:  # it follows the hips, then falls straight
                rows = [lo, lo + (hi - lo) * 0.55, hi]
                m[int(lo) : int(rows[1]) + 1] = np.maximum(m[int(lo) : int(rows[1]) + 1], np.nanmax(m[int(lo) : int(rows[1]) + 1], 0))
                m[int(lo) : int(rows[1]) + 1] += np.linspace(0.034, 0.012, int(rows[1]) + 1 - int(lo))[:, None] * b.size  # room for the legs
            straight.append(rows)
            if lo == r[0] and self.upright and not self._hangs and self.share[3] + self.share[4] > 0.05:
                m[int(lo)] *= 0.98  # the seat narrows towards the legs
            for path in strips:
                if path is None:
                    parts.append(self._round(ax, m, rows, a))
                    continue
                e = np.array(path, float)
                if np.median(e[:, 1] - e[:, 0]) < 1.5:
                    continue
                front_ = abs(((np.median(e.sum(1)) - TURN) / 2) % TURN - 3 * TURN / 4) < 8 and len(strips) == 1 and np.median(e[:, 1] - e[:, 0]) > TURN * 0.5
                parts.append(strip(ax, m, lo, path, rows, a, front_ and sleeved and lo > r[0] + 2))
                wide = np.median(e[:, 1] - e[:, 0])
                hole = ((e[:, 1] - TURN * 1.0 + e[:, 0]) / 2) % TURN
                if sleeved and len(strips) == 1 and wide > TURN * 0.5 and abs(np.median(hole) - 3 * TURN / 4) < 8:
                    ends = np.median(e[: max(1, len(e) // 5)], 0), np.median(e[-max(1, len(e) // 5) :], 0)
                    ends = [x * 2 * math.pi / TURN for x in ends]
                    if lo > r[0] + 2:
                        c = (ends[0].sum() - 2 * math.pi) / 2
                        ends[0] = np.array([c + 0.01, c + 2 * math.pi - 0.01])
                    self.gap = (lo, hi, ends)
        if not parts:
            return "nothing of it goes round the body"
        self.neck, self.hem, self.a = r[1], r[0], a
        for rows in straight:  # what is glued on lies on the cut sheets
            for x, y in zip(rows, rows[1:]):
                u, v = reach_all(m, x), reach_all(m, y)
                for k in range(int(math.ceil(x)), int(y) + 1):
                    q = (k - x) / max(1e-6, y - x)
                    m[k] = u * (1 - q) + v * q
        return [("body", *join(parts))]

    def _straps(self, floors, r, a):
        """What has no sleeves hangs from straps. They run in one piece over the shoulders, from the bib to the back."""
        ax, m = self.body.lines[0], self.maps[0]
        front = 3 * TURN // 4
        covers = lambda s: s is None or np.median([any(x <= front + d < y for d in (-TURN, 0, TURN)) for x, y in s]) > 0.5
        k = next((i for i, (_, _, ss) in enumerate(floors) if i and not any(covers(s) for s in ss)), None)  # above the bib
        if k is None:
            return floors, []
        lo, hi, _ = floors[k]
        row = min(lo + r[0] + 1, r[1])
        s, w, d = ax.place(self.trunk)
        parts, wide = [], 0.040 * self.body.size
        for side in (1, -1):
            mine = (np.cos(w) * side > 0) & (s > ax.s[0] + row * STEP)
            if mine.sum() < 40:
                continue
            q, sq, wq = self.trunk[mine], s[mine], w[mine]
            _, t, u, v = ax.frame(ax.s[0] + r[1] * STEP)
            line = []
            for part_ in (np.sin(wq) < 0, np.sin(wq) >= 0):  # up the front, down the back
                if part_.sum() < 10:
                    continue
                at = [np.median(q[part_][np.abs(sq[part_] - h) < STEP], 0) for h in (ax.s[0] + row * STEP, ax.s[0] + (row + r[1]) / 2 * STEP) if (np.abs(sq[part_] - h) < STEP).sum() > 4]
                line.append(at)
            if len(line) < 2 or not line[0] or not line[1]:
                continue
            top = np.median(q[sq > np.quantile(sq, 0.96)], 0) + t[0] * 0.012
            path = np.array([*line[0], top, *line[1][::-1]])
            out = path - ax.frame(ax.place(path)[0])[0]
            path = path + unit(out) * 0.007
            path[0] -= t[0] * 0.03
            path[-1] -= t[0] * 0.03
            across = np.repeat(u, len(path), 0) * wide / 2
            V = np.concatenate([path - across, path + across]).tolist()
            parts.append((V, [(i, i + 1, len(path) + i + 1, len(path) + i) for i in range(len(path) - 1)]))
        return (floors[:k], parts) if parts else (floors, [])

    def _round(self, ax, m, rows, a):
        V, F, n = [], [], len(a)
        for k, row in enumerate(rows):
            row = np.full(n, float(row))
            if k == len(rows) - 1 and self.line is not None:
                row = np.interp(a, (np.arange(TURN) + 0.5) / TURN * 2 * math.pi, self.line, period=2 * math.pi)
            V += ax.points(ax.s[0] + row * STEP, a, reach(m, row, a) if k < len(rows) - 1 or self.line is None else reach(m, float(rows[-1]), a)).tolist()
            if k:
                F += [((k - 1) * n + i, (k - 1) * n + (i + 1) % n, k * n + (i + 1) % n, k * n + i) for i in range(n)]
        return V, F

    def patch(self, i, rows, edges, out=0.004):
        """A sheet glued on: rows, and for each the directions of its points."""
        ax, m, V, F, n = self.body.lines[i], self.maps[i], [], [], len(edges[0])
        for k, (row, line) in enumerate(zip(rows, edges)):
            line = np.asarray(line, float)
            V += ax.points(ax.s[0] + np.broadcast_to(np.asarray(row, float), (n,)) * STEP, line, reach(m, row, line) + out).tolist()
            if k:
                F += [((k - 1) * n + j, (k - 1) * n + j + 1, k * n + j + 1, k * n + j) for j in range(n - 1)]
        return V, F

    def wide(self, i, row, a, metres):
        """The turn that makes so many metres at a place."""
        return metres / max(0.03, float(reach(self.maps[i], row, np.array([a]))[0]))

    def trimmings(self):
        """What is glued on to say which garment it is: [(name, points, faces, how much lighter its sheet is)], and
        buttons as (point, outwards, radius)."""
        k, front, out, buttons = self.body.size, FRONT, [], []
        ax, m = self.body.lines[0], self.maps[0]
        sleeves, legs = self.share[1] + self.share[2] > 0.05, self.share[3] + self.share[4] > 0.25
        up = 1 / STEP * k  # rows in a metre

        def button(row, a, r=0.011):
            at = ax.points([ax.s[0] + row * STEP], [a], reach(m, row, np.array([a])) + 0.006)[0]
            mid = ax.frame(ax.s[0] + row * STEP)[0][0]
            buttons.append((at, unit(at - mid), r * k))

        if m is not None and self.neck is not None:
            if self.gap and sleeves and self.gap[1] - self.gap[0] > 0.10 * up:  # a jacket: collar, lapels, flaps, two buttons
                lo, hi, (e0, e1) = self.gap
                for side in (0, 1):
                    rows, edges = [], []
                    for q, wide in ((-0.02, 0.010), (0.30, 0.055), (0.60, 0.086), (0.645, 0.056), (0.71, 0.070), (1.0, 0.040)):
                        row = lo + (hi - lo) * q
                        z = e0[side] * (1 - q) + e1[side] * q
                        w = self.wide(0, row, z, wide * k) * (1 if side == 0 else -1)
                        rows.append(row)
                        edges.append(z + w * np.linspace(0, 1, 5))
                    out.append(("lapel", *self.patch(0, rows, edges, 0.006), 1.28))
                x, y = e1[0], e1[1]
                line = np.linspace(x + 0.15, y - 0.15, 9)
                out.append(("collar", *self.patch(0, [hi - 0.045 * up, hi + 0.004 * up], [line, line], 0.007), 1.28))
                if lo > self.hem + 0.05 * up:
                    button(lo - 0.02 * up, front)
                    button(min(lo - 0.02 * up, max(self.hem + 0.05 * up, lo - 0.11 * up)), front)
                flap = self.hem + 0.13 * up
                for way in (-1, 1):
                    w = self.wide(0, flap, front + way * 0.9, 0.13 * k)
                    line = front + way * 0.9 + np.linspace(-w / 2, w / 2, 4)
                    out.append(("flap", *self.patch(0, [flap, flap + 0.05 * up], [line, line], 0.006), 1.22))
            elif not self.gap:  # drawn over the head: bands at the neck and the hem
                all_round = np.concatenate([self.a, self.a[:1] + 2 * math.pi])
                if sleeves and self.line is not None:  # it stands up a little round the neck
                    line = np.interp(all_round % (2 * math.pi), (np.arange(TURN) + 0.5) / TURN * 2 * math.pi, self.line, period=2 * math.pi)
                    r = reach(m, float(self.neck), all_round)
                    V = [*ax.points(ax.s[0] + line * STEP, all_round, r + 0.006), *ax.points(ax.s[0] + line * STEP + 0.020 * k, all_round, r - 0.004)]
                    n = len(all_round)
                    out.append(("neckband", [tuple(v) for v in V], [(j, j + 1, n + j + 1, n + j) for j in range(n - 1)], 0.80))
                if sleeves and not legs:
                    out.append(("hem", *self.patch(0, [self.hem - 0.1, self.hem + 0.05 * up], [all_round, all_round], 0.004), 0.80))
                if legs and not sleeves and self.neck > (self.body.shoulder - ax.s[0]) / STEP - 0.12 * up:  # overalls: a pocket on the bib
                    row = (self.body.shoulder - ax.s[0]) / STEP - 0.27 * up
                    w = self.wide(0, row, front, 0.15 * k)
                    line = front + np.linspace(-w / 2, w / 2, 4)
                    out.append(("pocket", *self.patch(0, [row, row + 0.10 * up], [line, line], 0.005), 1.22))
                    out.append(("pocket hem", *self.patch(0, [row + 0.082 * up, row + 0.10 * up], [line, line], 0.010), 1.45))
        for i in (1, 2):
            r = self.maps[i] is not None and self.rows(i)
            if r and r[1] - r[0] > 0.08 * up:
                a = corners(self.body.lines[i], self.maps[i], (r[0] + r[1]) // 2, 8)
                a = np.concatenate([a, a[:1] + 2 * math.pi])
                jacket = bool(self.gap)
                out.append(("cuff", *self.patch(i, [r[1] - (0.030 if jacket else 0.045) * up, r[1] + 0.1], [a, a], 0.004), 1.22 if jacket else 0.80))
        return out, buttons
