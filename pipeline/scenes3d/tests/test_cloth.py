"""The fitting of stiff clothes, on small pieces whose right answer is known. It needs numpy, not Blender.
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


class Vec(np.ndarray if np else object):
    """As much of Blender's Vector as cloth.py uses."""

    def __new__(cls, p):
        return np.asarray(p, float).view(cls)

    @property
    def length(self):
        return float(np.linalg.norm(self))


def load_cloth():
    """cloth.py with stand-ins for Blender's modules, which only drape() needs."""
    fake = {n: types.ModuleType(n) for n in ("bpy", "mathutils", "mathutils.bvhtree", "studio", "studio.core")}
    fake["mathutils"].Vector = Vec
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
        """A flat square of cloth: places and threads."""
        i = np.arange(n * n).reshape(n, n)
        x = np.stack([np.tile(np.arange(n) * step, n), np.repeat(np.arange(n) * step, n), np.full(n * n, z)], 1)
        pairs = lambda a, b: np.stack([a.ravel(), b.ravel()], 1)
        rim = np.unique(np.concatenate([i[0], i[-1], i[:, 0], i[:, -1]]))
        return x, i, np.concatenate([pairs(i[:, 1:], i[:, :-1]), pairs(i[1:], i[:-1])]), rim

    def test_cloth_inside_a_body_comes_out_and_the_rest_stays(self):
        x, i, _, _ = self.sheet()
        x[i[6], 2] = 0.99  # one row lies a centimetre inside
        now = self.cloth._outside(x + (0, 0, 0.01), Floor(1.005), self.cloth.GAP)
        self.assertTrue(np.allclose(now[i[6], 2], 1.005 + self.cloth.GAP))
        self.assertTrue(np.allclose(now[i[5], 2], 1.01))

    def let_out(self, kind):
        x, i, edges, rim = self.sheet(31, 0.005)

        class Normals:
            def foreach_get(self, _, a):
                a.reshape(-1, 3)[:] = (0, 0, 1)

        me = types.SimpleNamespace(vertex_normals=Normals())
        return x, i, rim, self.cloth._let_out(dict(kind=kind, start=x, me=me, edges=edges, rim=rim))

    def test_cloth_beside_an_opening_in_the_skin_is_left_alone(self):
        class Edge:
            """Skin that ends at x = 0, facing up."""

            def find_nearest(self, p, reach=9.0):
                hit = np.array([min(p[0], 0.0), p[1], 1.0])
                d = float(np.linalg.norm(np.array(p) - hit))
                return (hit, np.array([0, 0, 1.0]), 0, d) if d <= reach else (None, None, None, None)

        x = np.array([[0.02, 0, 0.998], [-0.02, 0, 0.99]])  # beside it, and under it
        now = self.cloth._outside(x, Edge(), self.cloth.GAP)
        self.assertTrue(np.allclose(now[0], x[0]))
        self.assertTrue(np.allclose(now[1, 2], 1 + self.cloth.GAP))

    def test_a_jumper_gets_room_but_keeps_its_edges(self):
        x, i, rim, now = self.let_out("knit")
        self.assertTrue(np.allclose(now[rim], x[rim]))
        self.assertAlmostEqual(now[i[15, 15], 2] - 1, self.cloth.ROOM["knit"], places=4)
        steps = np.abs(np.diff(now[i[15], 2]))
        self.assertLess(steps.max(), 0.3 * self.cloth.ROOM["knit"], "there is a ridge along the edge")

    def test_a_suit_keeps_its_cut(self):
        x, _, _, now = self.let_out("suit")
        self.assertTrue(np.array_equal(now, x))

    def test_pieces_that_do_not_touch_are_told_apart(self):
        self.assertEqual(self.cloth._islands(5, np.array([[0, 1], [3, 4]])).tolist(), [0, 0, 2, 3, 3])

    def test_every_kind_of_garment_has_its_fabric(self):
        import ast

        with open(os.path.join(HOME, "studio", "flesh.py"), encoding="utf8") as f:
            tree = ast.parse(f.read())
        fabrics = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign) and n.targets[0].id == "FABRICS")
        self.assertLessEqual(set(self.cloth.ROOM), set(fabrics))
        for cast in ("exec_navy", "worker", "old_man", "clerk", "somebody new"):
            self.assertIn(self.cloth.kind(cast, "cloth0"), fabrics)


if __name__ == "__main__":
    unittest.main()
