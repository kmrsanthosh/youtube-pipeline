"""The patterns clothes are cut to (studio/pattern.py), on made-up bodies: no Blender needed."""
import importlib.util
import math
import os
import unittest

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("pattern", os.path.join(HERE, "..", "studio", "pattern.py"))
pattern = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pattern)

JOINTS = {
    "Hips": (0, 0, 1.0), "Spine1": (0, 0, 1.2), "Neck": (0, 0, 1.50), "Head": (0, 0, 1.62),
    "LeftArm": (0.18, 0, 1.45), "LeftForeArm": (0.20, 0, 1.17), "LeftHand": (0.20, -0.12, 0.95),
    "LeftUpLeg": (0.09, 0, 0.94), "LeftLeg": (0.10, 0, 0.52), "LeftFoot": (0.10, 0.02, 0.10),
}
JOINTS.update({k.replace("Left", "Right"): (-x, y, z) for k, (x, y, z) in list(JOINTS.items()) if k.startswith("Left")})
BODY = pattern.Body(lambda n: JOINTS[n])
RNG = np.random.default_rng(1)


def trunk(lo, hi, n=20000, open_from=None):
    """An oval jumper, or a jacket with a neckline that opens from a height on. It looks towards -y."""
    a, z = RNG.uniform(0, 2 * math.pi, n), RNG.uniform(lo, hi, n)
    q = np.stack([0.17 * np.cos(a), 0.11 * np.sin(a), z], 1)
    if open_from is not None:
        half = np.clip((z - open_from) / (hi - open_from), 0, 1) * 0.7
        q = q[np.abs((a - 1.5 * math.pi + math.pi) % (2 * math.pi) - math.pi) >= half]
    return q


def sleeve(side, n=9000):
    j = [np.array(JOINTS[side + x]) for x in ("Arm", "ForeArm", "Hand")]
    k, a = RNG.uniform(0, 2, n), RNG.uniform(0, 2 * math.pi, n)
    p = np.where(k[:, None] < 1, j[0] + (j[1] - j[0]) * k[:, None], j[1] + (j[2] - j[1]) * (k[:, None] - 1))
    way = np.where(k[:, None] < 1, pattern.unit(j[1] - j[0]), pattern.unit(j[2] - j[1]))
    u = pattern.unit(np.cross(way, (1.0, 0.1, 0.0)))
    return p + (u * np.cos(a)[:, None] + np.cross(way, u) * np.sin(a)[:, None]) * 0.055


def garment(*parts):
    """parts: (points, region)"""
    q = np.concatenate([p for p, _ in parts])
    w = np.zeros((len(q), 5))
    w[np.arange(len(q)), np.concatenate([np.full(len(p), r) for p, r in parts])] = 1
    return pattern.Garment(BODY, q, w)


JUMPER = lambda **k: garment((trunk(0.95, 1.52, **k), 0), (sleeve("Left"), 1), (sleeve("Right"), 2))


class Patterns(unittest.TestCase):
    def test_bones_belong_to_regions(self):
        self.assertEqual([pattern.region("mixamorig:" + b) for b in ("Spine2", "LeftForeArm", "RightHandThumb1", "LeftFoot", "RightUpLeg", "LeftShoulder")], [0, 1, 2, 3, 4, 0])

    def test_a_jumper_is_a_body_and_two_tubes(self):
        g = JUMPER()
        got = g.cut()
        self.assertEqual([n for n, _, _ in got], ["body", "left arm", "right arm"])
        self.assertIsNone(g.gap)
        self.assertLess(sum(len(f) for _, _, f in got), 140)  # few large folds, not crumples
        V = np.array(got[0][1])
        self.assertLess(np.abs(V[:, 0]).max(), 0.24)
        for _, v, f in got:
            self.assertTrue(np.isfinite(np.array(v)).all())
            self.assertLess(max(max(x) for x in f), len(v))

    def test_a_jacket_opens_at_the_front_and_closes_in_a_point(self):
        g = JUMPER(open_from=1.22)
        g.cut()
        lo, hi, (below, above) = g.gap
        self.assertAlmostEqual(g.body.lines[0].s[0] + lo * pattern.STEP, 0.22, delta=0.08)  # a slit of a few degrees still counts as closed
        self.assertLess(below[0] + 2 * math.pi - below[1], 0.05)
        self.assertGreater(above[0] + 2 * math.pi - above[1], 0.6)
        middle = ((above[0] + above[1]) / 2 + math.pi) % (2 * math.pi)
        self.assertAlmostEqual(middle, pattern.FRONT, delta=0.15)
        names = [n for n, *_ in g.trimmings()[0]]
        self.assertEqual((names.count("lapel"), names.count("collar"), names.count("cuff")), (2, 1, 2))
        self.assertTrue(all(at[1] < 0 for at, _, _ in g.trimmings()[1]))  # buttons on the chest

    def test_a_shirt_stays_under_the_jacket(self):
        a, b = JUMPER(), garment((trunk(0.95, 1.52) * (1.15, 1.15, 1), 0))
        self.assertTrue(b.over(a))
        self.assertFalse(a.over(b))
        a.under(b)
        row = len(a.maps[0]) // 2 + 10
        self.assertLess(np.nanmax(a.maps[0][row] - b.maps[0][row]), -0.005)

    def test_a_skirt_on_a_lap_is_not_cut_to_a_pattern(self):
        sitting = {**JOINTS, "LeftLeg": (0.1, -0.42, 0.94), "RightLeg": (-0.1, -0.42, 0.94), "LeftFoot": (0.1, -0.44, 0.5), "RightFoot": (-0.1, -0.44, 0.5)}
        n, body = 9000, pattern.Body(lambda j: sitting[j])
        q = np.stack([RNG.uniform(-0.2, 0.2, n), RNG.uniform(-0.45, 0, n), np.full(n, 1.02)], 1)
        w = np.zeros((n, 5))
        w[np.arange(n), np.where(q[:, 0] > 0, 3, 4)] = 1
        self.assertIsInstance(pattern.Garment(body, q, w).cut(), str)

    def test_a_standing_skirt_is_one_tube_and_trousers_are_two(self):
        n = 16000
        a, z = RNG.uniform(0, 2 * math.pi, n), RNG.uniform(0.62, 1.08, n)
        skirt = np.stack([0.21 * np.cos(a), 0.13 * np.sin(a), z], 1)
        w = np.zeros((n, 5))
        w[np.arange(n), np.where(z > 0.95, 0, np.where(skirt[:, 0] > 0, 3, 4))] = 1
        g = pattern.Garment(BODY, skirt, w)
        self.assertEqual([x for x, _, _ in g.cut()], ["body"])
        leg = lambda x: np.stack([x + 0.085 * np.cos(a), 0.085 * np.sin(a), RNG.uniform(0.15, 0.95, n)], 1)
        seat = trunk(0.92, 1.08)
        self.assertEqual([x for x, _, _ in garment((seat, 0), (leg(0.09), 3), (leg(-0.09), 4)).cut()], ["body", "left leg", "right leg"])

    def test_a_bib_is_not_the_same_strip_as_its_straps(self):
        bib, straps = np.zeros(72, bool), np.zeros(72, bool)
        bib[45:63] = bib[10:26] = True
        straps[46:49] = straps[59:62] = True
        self.assertEqual([len(s) for _, _, s in pattern.stories(np.array([bib] * 6 + [straps] * 6))], [2, 2])
        self.assertEqual([(a, b) for a, b, _ in pattern.stories(np.array([bib] * 6 + [straps] * 6))], [(0, 5), (6, 11)])


if __name__ == "__main__":
    unittest.main()
