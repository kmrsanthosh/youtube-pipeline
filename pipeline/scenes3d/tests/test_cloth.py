"""The cloth solver on small pieces whose right answer is known. It needs numpy, not Blender.
Run: python -m unittest discover -s scenes3d/tests"""
import importlib
import os
import sys
import types
import unittest
from unittest import mock

try:
    import numpy as np
except ImportError:
    np = None

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_cloth():
    """cloth.py with stand-ins for Blender's modules, which only drape() needs."""
    fake = {n: types.ModuleType(n) for n in ("bpy", "mathutils", "mathutils.bvhtree", "studio", "studio.core")}
    fake["mathutils"].Vector = lambda p: np.array(p, float)
    fake["mathutils.bvhtree"].BVHTree = object
    fake["studio"].__path__ = [os.path.join(HOME, "studio")]
    fake["studio"].core = fake["studio.core"]
    fake["studio.core"].log = print
    with mock.patch.dict(sys.modules, fake):
        return importlib.import_module("studio.cloth")


class Floor:
    """A solid that ends at a height."""

    def __init__(self, z):
        self.z = z

    def find_nearest(self, p, reach=9.0):
        d = abs(p[2] - self.z)
        return (np.array([p[0], p[1], self.z]), np.array([0, 0, 1.0]), 0, d) if d <= reach else (None, None, None, None)


@unittest.skipIf(np is None, "numpy is not installed")
class Cloth(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cloth = load_cloth()

    def sheet(self, n=13, step=0.02, z=1.0):
        """A flat square of cloth: places, and its threads, slants and folds."""
        i = np.arange(n * n).reshape(n, n)
        x = np.stack([np.tile(np.arange(n) * step, n), np.repeat(np.arange(n) * step, n), np.full(n * n, z)], 1)
        pairs = lambda a, b: np.stack([a.ravel(), b.ravel()], 1)
        threads = np.concatenate([pairs(i[:, 1:], i[:, :-1]), pairs(i[1:], i[:-1])])
        slants = np.concatenate([pairs(i[1:, 1:], i[:-1, :-1]), pairs(i[1:, :-1], i[:-1, 1:])])
        folds = np.concatenate([pairs(i[:, 2:], i[:, :-2]), pairs(i[2:], i[:-2])])
        return x, i, [threads, slants, folds]

    def hang(self, x, ties, reach, solids=(), ease=1.0, steps=32):
        long = [np.linalg.norm(x[t[:, 0]] - x[t[:, 1]], axis=1) * ease for t in ties]
        start = x + np.random.default_rng(1).normal(0, 0.0004, x.shape) * (reach > 0)[:, None]
        return self.cloth._settle(start, ties, long, (1.0, 0.3, 0.04), reach, list(solids), steps), long

    def test_falls_and_keeps_its_threads_as_long_as_they_were(self):
        x, i, ties = self.sheet()
        reach = np.full(len(x), 1.0)
        reach[i[0]] = 0  # held along one edge
        now, long = self.hang(x, ties, reach)
        self.assertTrue(np.allclose(now[i[0]], x[i[0]]), "the held edge moved")
        self.assertGreater(1 - now[i[-1], 2].mean(), self.cloth.REACH, "it falls less far than a garment may need to")
        t = ties[0]
        stretch = np.linalg.norm(now[t[:, 0]] - now[t[:, 1]], axis=1) / long[0]
        self.assertLess(np.percentile(stretch, 99), 1.05, "it stretches like rubber")

    def test_lies_on_what_is_under_it(self):
        x, _, ties = self.sheet(z=1.01)
        now, _ = self.hang(x, ties, np.full(len(x), 1.0), [Floor(1.0)])
        self.assertGreater(now[:, 2].min(), 1.0)
        self.assertLess(now[:, 2].max(), 1.01)

    def test_nothing_goes_further_than_its_reach(self):
        x, _, ties = self.sheet()
        now, _ = self.hang(x, ties, np.full(len(x), 0.03))
        self.assertLess(np.linalg.norm(now - x, axis=1).max(), 0.032)

    def test_squeezed_cloth_folds_instead_of_shrinking(self):
        x, i, ties = self.sheet()
        reach = np.full(len(x), 0.05)
        reach[i[:, 0]] = reach[i[:, -1]] = 0  # both sides are held, with a tenth more cloth between them
        now, _ = self.hang(x, ties, reach, ease=1.1)
        self.assertGreater(np.ptp(now[i[6], 2]), 0.01)
        bends = np.diff(np.sign(np.diff(now[i[6], 2], 2))) != 0
        self.assertGreater(bends.sum(), 2, "it only sags")

    def test_a_piece_that_is_held_everywhere_stays(self):
        x, _, ties = self.sheet()
        now, _ = self.hang(x, ties, np.zeros(len(x)))
        self.assertTrue(np.allclose(now, x))

    def test_every_kind_of_garment_has_its_fabric(self):
        import ast

        with open(os.path.join(HOME, "studio", "flesh.py"), encoding="utf8") as f:
            tree = ast.parse(f.read())
        fabrics = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and n.targets[0].id == "FABRICS")
        self.assertEqual(set(fabrics), set(self.cloth.KINDS))
        for cast in ("exec_navy", "worker", "old_man", "clerk", "somebody new"):
            self.assertIn(self.cloth.kind(cast, "cloth0"), fabrics)

    def test_edges_that_touch_are_sewn_but_neighbours_are_not(self):
        cut = np.array([[0, 0, 0], [0.02, 0, 0], [0.04, 0, 0], [0.02, 0.003, 0], [0.3, 0, 0]], float)
        fine, _, ties = self.sheet(9, 0.003)

        class Tree:
            def __init__(self, n):
                self.p = []

            def insert(self, p, i):
                self.p.append((np.array(p), i))

            def balance(self):
                pass

            def find_range(self, p, r):
                return [(q, i, float(np.linalg.norm(q - p))) for q, i in self.p if np.linalg.norm(q - p) <= r]

        fake = types.ModuleType("mathutils.kdtree")
        fake.KDTree = Tree
        with mock.patch.dict(sys.modules, {"mathutils.kdtree": fake}):
            seams = {tuple(sorted(s)) for s in self.cloth._stitches(cut, np.arange(5), np.array([[0, 1], [1, 2]]), 5)[0].tolist()}
            self.assertEqual(len(self.cloth._stitches(fine, np.arange(len(fine)), ties[0], len(fine))[0]), 0, "fine cloth is sewn to itself")
        self.assertEqual(seams, {(1, 3)})

    def test_a_jacket_is_stiff_at_the_lapels_and_soft_at_the_side(self):
        class Tree:
            def __init__(self, n):
                self.p = []

            def insert(self, p, i):
                self.p.append(np.array(p))

            def balance(self):
                pass

            def find(self, q):
                far = [float(np.linalg.norm(p - q)) for p in self.p]
                return None, int(np.argmin(far)), min(far)

        fake = types.ModuleType("mathutils.kdtree")
        fake.KDTree = Tree
        # collar, lapel, under the lapel, side, back of the skirt
        cut = np.array([[0.05, 0.0, 1.48], [0.06, -0.15, 1.2], [0.09, -0.14, 1.2], [0.22, 0.0, 1.1], [0.0, 0.14, 0.8]])
        with mock.patch.dict(sys.modules, {"mathutils.kdtree": fake}):
            stiff = self.cloth._canvas(cut, np.array([0, 1, 4]), np.arange(5), 1.5)
        self.assertEqual(stiff[:3].tolist(), [1, 1, 1])
        self.assertEqual(stiff[3:].tolist(), [0, 0])


if __name__ == "__main__":
    unittest.main()
