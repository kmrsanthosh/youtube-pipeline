"""People: lifelike figures with real skin, hair and clothes, who are nobody. They hold a moment still while the camera moves.

A pose is written in metres, in the person's own space (they face -Y, their left is +X, the floor
is z=0): where the hips are, where each foot and hand is, how the back and head lean. The solver
turns that into bone rotations, so a hand put on a table is on the table for every body size.
Poses blend by their numbers, not their bones: contacts hold all the way through a movement.
"""
import math
import os

import bpy
from mathutils import Matrix, Quaternion, Vector

from . import materials
from .core import collection, log

LIBRARY = os.path.join(os.path.dirname(__file__), "..", "library", "people")  # one file each, built by make_people.py
CAST = ["exec_navy", "exec_pinstripe", "exec_charcoal", "exec_brown", "man_shirt", "man_jacket", "clerk", "worker", "worker_young", "old_man", "detective",
        "woman_suit", "woman_trousers", "woman_cream", "woman_blouse", "old_woman"]
FACES = ["calm", "stern", "worried", "tired", "eyes down", "slight smile", "shocked"]
P = "mixamorig:"
FINGERS = ("Index", "Middle", "Ring", "Pinky")


def _v(*a):
    return Vector(a)


# ---- the pose library -------------------------------------------------------------------------
# hands: at = wrist, elbow = which way the elbow points, palm / point = where palm and fingers face.
# feet: at = (sideways, forward), up = heel lift in metres, pitch = toes down in degrees.
def _hand(at, elbow=(0.5, 0.5, -0.7), palm=None, point=None, curl=0.35):
    return {"at": at, "elbow": elbow, "palm": palm, "point": point, "curl": curl}


HANG_L = _hand((0.27, -0.03, 0.80), (0.35, 1, 0), (-1, 0.1, 0), (0.02, -0.12, -1), 0.45)
HANG_R = _hand((-0.27, -0.03, 0.80), (-0.35, 1, 0), (1, 0.1, 0), (-0.02, -0.12, -1), 0.45)
FEET = {"foot_l": {"at": (0.12, 0.02), "yaw": 9, "pitch": 0, "up": 0}, "foot_r": {"at": (-0.12, -0.03), "yaw": -11, "pitch": 0, "up": 0}}
STAND = {"hips": (0.0, 0.0, 0.0), "hips_rot": (0, 0, 0), "spine": (2, 0, 0), "head": (3, 0, 0), "seat": 0.0, **FEET, "hand_l": HANG_L, "hand_r": HANG_R}


def _pose(base=None, **k):
    return {**(base or STAND), **k}


SIT = _pose(seat=0.46, spine=(6, 0, 0), head=(4, 0, 0), foot_l={"at": (0.13, -0.50), "yaw": 6, "pitch": 0, "up": 0}, foot_r={"at": (-0.13, -0.46), "yaw": -6, "pitch": 0, "up": 0},
            hand_l=_hand((0.17, -0.40, 0.60), (0.8, 0.6, -0.3), (0, 0, -1), (-0.15, -1, -0.1), 0.25), hand_r=_hand((-0.17, -0.38, 0.60), (-0.8, 0.6, -0.3), (0, 0, -1), (0.15, -1, -0.1), 0.25))
DESK = 0.75
POSES = {
    "stand": STAND,
    "stand relaxed": _pose(hips=(0.035, 0, 0), hips_rot=(0, -3, 6), spine=(3, 3, -5), head=(4, 1, -6), foot_l={"at": (0.13, 0.04), "yaw": 6, "pitch": 0, "up": 0}, foot_r={"at": (-0.17, -0.10), "yaw": -26, "pitch": 0, "up": 0}),
    "hands in pockets": _pose(spine=(4, 0, 0), hand_l=_hand((0.215, -0.06, 0.92), (0.9, 0.7, 0), (-1, 0, 0), (-0.25, -0.35, -1), 0.6), hand_r=_hand((-0.215, -0.06, 0.92), (-0.9, 0.7, 0), (1, 0, 0), (0.25, -0.35, -1), 0.6)),
    "hands behind": _pose(spine=(-2, 0, 0), head=(2, 0, 0), hand_l=_hand((0.05, 0.19, 0.93), (1, 0.45, 0), (0, 1, 0), (-1, 0.1, -0.5), 0.5), hand_r=_hand((-0.05, 0.215, 0.95), (-1, 0.45, 0), (0, 1, 0), (1, 0.1, -0.5), 0.5)),
    "arms crossed": _pose(spine=(1, 0, 0), head=(4, 0, 0), hand_l=_hand((-0.095, -0.215, 1.12), (0.9, 0.05, -0.75), (0, 1, 0.1), (-1, 0.45, 0.35), 0.35), hand_r=_hand((0.10, -0.265, 1.07), (-0.9, 0.05, -0.75), (0, 1, -0.1), (1, 0.5, 0.05), 0.45)),
    "talk": _pose(spine=(4, 0, -4), head=(2, 2, 6), hand_l=_hand((0.25, -0.33, 1.12), (0.7, 0.5, -0.8), (-0.5, 0.1, 0.8), (-0.15, -1, 0.25), 0.3), hand_r=HANG_R),
    "talk open": _pose(spine=(5, 0, 4), head=(0, -2, -6), hand_l=_hand((0.31, -0.34, 1.10), (0.7, 0.5, -0.8), (-0.2, 0, 1), (0.2, -1, 0.15), 0.2), hand_r=_hand((-0.31, -0.32, 1.13), (-0.7, 0.5, -0.8), (0.2, 0, 1), (-0.2, -1, 0.2), 0.2)),
    "point": _pose(spine=(4, 0, 10), head=(3, 0, 8), hand_r=_hand((-0.24, -0.62, 1.33), (-0.5, 0.2, -0.9), (0.3, 0, -1), (0.0, -1, 0.02), "point")),
    "phone": _pose(spine=(5, 0, 0), head=(8, -5, -4), hand_r=_hand((-0.135, -0.115, 1.415), (-0.55, -0.35, -1), (1, 0.25, 0.1), (0.05, 0.42, 1), 0.75)),
    "look at paper": _pose(spine=(6, 0, 0), head=(22, 0, 0), hand_l=_hand((0.13, -0.33, 1.13), (0.8, 0.4, -0.8), (-0.6, 0.5, 0.6), (-0.3, -0.75, 0.55), 0.5), hand_r=_hand((-0.13, -0.33, 1.13), (-0.8, 0.4, -0.8), (0.6, 0.5, 0.6), (0.3, -0.75, 0.55), 0.5)),
    "lean on desk": _pose(fixed=True, hips=(0, 0.10, 0), hips_rot=(18, 0, 0), spine=(18, 0, 0), head=(-14, 0, 0), foot_l={"at": (0.17, 0.12), "yaw": 8, "pitch": 0, "up": 0}, foot_r={"at": (-0.17, 0.05), "yaw": -8, "pitch": 0, "up": 0},
                          hand_l=_hand((0.31, -0.47, DESK + 0.035), (0.8, 0.8, 0), (0, 0, -1), (-0.1, -1, 0), 0.05), hand_r=_hand((-0.31, -0.47, DESK + 0.035), (-0.8, 0.8, 0), (0, 0, -1), (0.1, -1, 0), 0.05)),
    "handshake": _pose(spine=(8, 0, 8), head=(2, 0, -4), foot_r={"at": (-0.12, -0.24), "yaw": -5, "pitch": 0, "up": 0}, hand_r=_hand((-0.07, -0.44, 1.04), (-0.8, 0.6, -0.7), (1, 0, 0), (0.05, -1, 0.05), 0.35)),
    "carry box": _pose(spine=(-3, 0, 0), head=(5, 0, 0), hand_l=_hand((0.20, -0.40, 0.99), (0.8, 0.8, -0.4), (-0.8, 0, 0.6), (-0.1, -1, 0), 0.15), hand_r=_hand((-0.20, -0.40, 0.99), (-0.8, 0.8, -0.4), (0.8, 0, 0.6), (0.1, -1, 0), 0.15)),
    "hands on hips": _pose(spine=(-2, 0, 3), head=(4, 0, -8), hand_l=_hand((0.20, -0.02, 1.02), (1, 0.5, 0.1), (-0.8, 0.3, -0.4), (-0.75, -0.5, -0.55), 0.35), hand_r=_hand((-0.20, -0.02, 1.02), (-1, 0.5, 0.1), (0.8, 0.3, -0.4), (0.75, -0.5, -0.55), 0.35)),
    "look down": _pose(hips=(0.03, 0, 0), hips_rot=(0, -2, 4), spine=(7, 2, -3), head=(24, 0, -4)),
    "look back": _pose(hips_rot=(0, 0, 8), spine=(2, 0, 24), head=(2, 0, 38), foot_l={"at": (0.13, 0.10), "yaw": 14, "pitch": 12, "up": 0.0}, foot_r={"at": (-0.12, -0.18), "yaw": -8, "pitch": 0, "up": 0}),
    "bend over table": _pose(fixed=True, hips=(0, 0.16, -0.02), hips_rot=(26, 0, 0), spine=(24, 0, 0), head=(6, 0, 0), foot_l={"at": (0.18, 0.18), "yaw": 8, "pitch": 0, "up": 0}, foot_r={"at": (-0.18, 0.06), "yaw": -8, "pitch": 0, "up": 0},
                             hand_l=_hand((0.36, -0.50, DESK + 0.05), (0.9, 0.7, 0.1), (0, -0.12, -1), (-0.25, -1, 0.1), 0.02), hand_r=_hand((-0.36, -0.50, DESK + 0.05), (-0.9, 0.7, 0.1), (0, -0.12, -1), (0.25, -1, 0.1), 0.02)),
    "sit": SIT,
    "think": _pose(SIT, spine=(15, 0, 3), head=(3, 3, -3), hand_l=_hand((0.12, -0.40, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.8, -0.8, 0), 0.15), hand_r=_hand((-0.075, -0.345, 1.075), (-0.45, -0.5, -1), (0.35, 0.9, 0.1), (0.35, 0.25, 1), 0.6)),
    "hands folded": _pose(SIT, spine=(11, 0, 0), head=(3, 0, 0), hand_l=_hand((0.085, -0.42, DESK + 0.05), (1, 0.4, -0.3), (-0.75, 0.3, -0.3), (-0.75, -0.75, 0.1), 0.55), hand_r=_hand((-0.085, -0.42, DESK + 0.055), (-1, 0.4, -0.3), (0.75, 0.3, -0.3), (0.75, -0.75, 0.1), 0.55)),
    "sit at desk": _pose(SIT, spine=(12, 0, 0), head=(9, 0, 0), hand_l=_hand((0.19, -0.42, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.35, -1, 0), 0.12), hand_r=_hand((-0.21, -0.40, DESK + 0.035), (-0.9, 0.5, -0.4), (0, 0, -1), (0.35, -1, 0), 0.12)),
    "write": _pose(SIT, spine=(16, 2, 0), head=(12, 0, -4), hand_l=_hand((0.19, -0.40, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.6, -1, 0), 0.1), hand_r=_hand((-0.13, -0.42, DESK + 0.05), (-0.9, 0.4, -0.4), (0.6, 0, -0.7), (0.45, -1, -0.1), 0.65)),
    "type": _pose(SIT, spine=(9, 0, 0), head=(8, 0, 0), hand_l=_hand((0.105, -0.40, DESK + 0.065), (0.9, 0.6, -0.5), (0, 0, -1), (-0.12, -1, -0.12), 0.4), hand_r=_hand((-0.105, -0.40, DESK + 0.065), (-0.9, 0.6, -0.5), (0, 0, -1), (0.12, -1, -0.12), 0.4)),
    "slump": _pose(SIT, spine=(24, 0, 0), head=(6, 0, 7), hand_l=_hand((0.07, -0.45, DESK + 0.05), (1, 0.4, -0.2), (-0.4, 0.2, -0.8), (-0.7, -0.8, 0), 0.4), hand_r=_hand((-0.09, -0.42, DESK + 0.05), (-1, 0.4, -0.2), (0.4, 0.2, -0.8), (0.7, -0.8, 0), 0.4)),
    "lean back": _pose(SIT, hips=(0, -0.05, 0), hips_rot=(-14, 0, 0), spine=(-3, 0, 0), head=(12, 0, 0), foot_l={"at": (0.15, -0.60), "yaw": 10, "pitch": 0, "up": 0}, hand_l=_hand((0.31, -0.20, 0.71), (0.8, 0.8, 0), (0, 0, -1), (-0.05, -1, -0.1), 0.35), hand_r=_hand((-0.31, -0.20, 0.71), (-0.8, 0.8, 0), (0, 0, -1), (0.05, -1, -0.1), 0.35)),
    "sit talk": _pose(SIT, spine=(13, 0, 5), head=(2, 0, -5), hand_l=_hand((0.20, -0.38, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.5, -1, 0), 0.15), hand_r=_hand((-0.19, -0.50, 0.98), (-0.8, 0.4, -0.7), (0.4, 0, 0.8), (0.05, -1, 0.3), 0.25)),
}
SEATED = {k for k, v in POSES.items() if v["seat"]}
MOVING = ("stride", "run",)  # a moment of a movement, held
AT_TABLE = ("lean on desk", "bend over table")


def blend(a, b, t):
    """A pose between two poses. Numbers and places mix; a missing or named value switches half way."""
    if isinstance(a, dict) and isinstance(b, dict):
        return {k: blend(a.get(k), b.get(k), t) for k in {**a, **b}}
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a + (b - a) * t
    if isinstance(a, (tuple, list)) and isinstance(b, (tuple, list)):
        return tuple(blend(x, y, t) for x, y in zip(a, b))
    return a if t < 0.5 else b


class Person:
    def __init__(self, cast, name=None, loc=(0, 0, 0), turn=0.0, coll=None, skin=None, tint=None):
        self.cast = cast
        home = _library(cast)
        self.name = name or cast
        self.root = bpy.data.objects.new(self.name, None)
        self.root.empty_display_size = 0.2
        coll = coll or collection("People")
        coll.objects.link(self.root)
        old = next(o for o in home.objects if o.type == "ARMATURE")
        self.rig = old.copy()
        coll.objects.link(self.rig)
        self.rig.parent, self.rig.location = self.root, (0, 0, 0)
        self.parts = {}
        for o in home.objects:
            if o.type != "MESH":
                continue
            n = o.copy()
            coll.objects.link(n)
            n.parent = self.rig
            n.matrix_parent_inverse = Matrix()
            for m in n.modifiers:
                if m.type == "ARMATURE":
                    m.object = self.rig
            part = o.name.split(".")[1]
            n.name = f"{self.name}.{part}"
            n["person"] = self.name
            self.parts[part] = n
            if part.startswith("cloth") and "Corrective" not in n.modifiers:  # sleeves and knees keep their volume in a bend
                k = n.modifiers.new("Corrective", "CORRECTIVE_SMOOTH")
                k.factor, k.iterations, k.use_only_smooth = 0.5, 6, True
                n.modifiers.move(len(n.modifiers) - 1, 1)
        self.strands = None
        for o in home.objects:
            if o.type == "CURVES":
                h = o.copy()
                coll.objects.link(h)
                h.parent, h.parent_type, h.parent_bone = self.rig, "BONE", o.parent_bone
                h.matrix_parent_inverse, h.matrix_basis = o.matrix_parent_inverse.copy(), o.matrix_basis.copy()
                h.name = f"{self.name}.strands"
                self.strands = h
        if skin:  # a statue: all of one material
            for n in [*self.parts.values(), *([self.strands] if self.strands else [])]:
                n.data = n.data.copy()
                n.data.materials.clear()
                n.data.materials.append(skin)
        self.root.location = loc
        self.root.rotation_euler.z = math.radians(turn)
        bones = self.rig.data.bones
        self.rest = {b.name: b.matrix_local.copy() for b in bones}
        self.up = {b.name: b.parent.name if b.parent else None for b in bones}
        self.order = [b.name for b in bones]
        self.len = {b.name: b.length for b in bones}
        # The feet of the rest pose stand on z=0 of the mesh; the rig may be offset from it.
        self.floor = min(v.co.z for v in self.parts["shoes"].data.vertices)
        self.hip_h = self.rest[P + "Hips"].translation.z - self.floor
        self.ankle = self.rest[P + "LeftFoot"].translation.z - self.floor
        self.k = self.hip_h / 0.95
        self.palm0 = {}
        for s in ("Left", "Right"):
            h = self.rest[P + s + "Hand"]
            a = self.rest[P + s + "HandIndex1"].translation - self.rest[P + s + "HandPinky1"].translation
            d = (self.rest[P + s + "HandMiddle1"].translation - h.translation).normalized()
            n = d.cross(a).normalized()
            if n.z > 0:
                n.negate()
            self.palm0[s] = (d, n)
        for pb in self.rig.pose.bones:
            pb.rotation_mode = "QUATERNION"
        self._last = {}

    # ---- the solver -----------------------------------------------------------------------------
    def _solve(self, pose):
        """Pose numbers -> armature-space matrix of every bone."""
        rest, up, M = self.rest, self.up, {}
        lift = Vector((0, 0, self.floor))

        def base(b):
            p = up[b]
            return M[p] @ (rest[p].inverted() @ rest[b]) if p else rest[b].copy()

        def turned(m, q):
            t = m.translation.copy()
            r = q.to_matrix().to_4x4() @ m.to_3x3().to_4x4()
            r.translation = t
            return r

        def euler(p, r, y):
            """Lean forward, lean to their left, turn to their left; in the person's own space."""
            return Quaternion((0, 0, 1), math.radians(y)) @ Quaternion((0, 1, 0), math.radians(r)) @ Quaternion((1, 0, 0), math.radians(p))

        def aim(b, d):
            m = base(b)
            return turned(m, m.col[1].to_3d().rotation_difference(Vector(d)))

        def limb(upper, lower, goal, pole):
            a = base(upper).translation
            l1 = (rest[lower].translation - rest[upper].translation).length
            end = {"LeftForeArm": "LeftHand", "RightForeArm": "RightHand", "LeftLeg": "LeftFoot", "RightLeg": "RightFoot"}[lower[len(P):]]
            l2 = (rest[P + end].translation - rest[lower].translation).length
            v = goal - a
            d = max(abs(l1 - l2) + 0.01, min(v.length, (l1 + l2) * 0.997))
            n = v.normalized()
            pole = Vector(pole)
            pole = (pole - n * pole.dot(n)).normalized()
            c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
            mid = a + n * (l1 * c) + pole * (l1 * math.sqrt(max(0, 1 - c * c)))
            M[upper] = aim(upper, mid - a)
            M[lower] = aim(lower, a + n * d - mid)
            return P + end

        hips = P + "Hips"
        m = turned(rest[hips].copy(), euler(*pose["hips_rot"]))
        h = Vector(pose["hips"])
        z = pose["seat"] + 0.105 * self.k if pose["seat"] else self.hip_h - 0.012
        # Sitting to standing passes through heights in between, so blend instead of switching.
        w = min(1.0, pose["seat"] / 0.3)
        z = (1 - w) * (self.hip_h - 0.012) + w * z if pose["seat"] else z
        m.translation = Vector((h.x, h.y, z + h.z)) + lift
        M[hips] = m
        sp, sr, sy = pose["spine"]
        for i, b in enumerate(("Spine", "Spine1", "Spine2")):
            f = (0.3, 0.35, 0.35)[i]
            M[P + b] = turned(base(P + b), euler(sp * f, sr * f, sy * f))
        hp, hr, hy = pose["head"]
        M[P + "Neck"] = turned(base(P + "Neck"), euler(hp * 0.4, hr * 0.4, hy * 0.4))
        M[P + "Head"] = turned(base(P + "Head"), euler(hp * 0.6, hr * 0.6, hy * 0.6))
        for side, s in (("Left", "l"), ("Right", "r")):
            sign = 1 if s == "l" else -1
            f = pose["foot_" + s]
            q = Quaternion((0, 0, 1), math.radians(f["yaw"])) @ Quaternion((1, 0, 0), math.radians(f["pitch"]))
            # Heel up: the foot turns about its ball, so the ankle rises and moves forward.
            ball = 0.125 * self.k
            pt = math.radians(max(0.0, f["pitch"]))
            fwd = Quaternion((0, 0, 1), math.radians(f["yaw"])) @ Vector((0, -1, 0))
            goal = Vector((f["at"][0], f["at"][1], self.ankle + f["up"] + ball * math.sin(pt))) + fwd * ball * (1 - math.cos(pt)) + lift
            knee = fwd + Vector((sign * 0.12, 0, 0.0)) + (Vector((0, 0, 0.9)) if pose["seat"] else Vector())
            foot = limb(P + side + "UpLeg", P + side + "Leg", goal, knee)
            r = q.to_matrix().to_4x4() @ rest[foot].to_3x3().to_4x4()
            r.translation = base(foot).translation
            M[foot] = r
            toe = P + side + "ToeBase"
            if toe in rest:
                M[toe] = turned(base(toe), Quaternion(fwd.cross(Vector((0, 0, 1))), math.radians(max(0.0, f["pitch"]) * 0.85)))
            sh = P + side + "Shoulder"
            hd = pose["hand_" + s]
            # In the air a hand goes with the size of the body; on a table it goes with the table.
            goal = Vector(hd["at"]) * (1 if pose["seat"] or pose.get("fixed") else self.k) + lift
            reach = goal - base(sh).translation
            # The shoulder blade follows a reach forward or up a little.
            M[sh] = turned(base(sh), euler(0, 0, sign * -12 * max(0.0, min(1.0, (-reach.y - 0.25) / 0.4))) @ Quaternion((0, 1, 0), math.radians(sign * (7 * max(0.0, min(1.0, -reach.z / 0.3)) - 9 * max(0.0, min(1.0, reach.z / 0.3))))))
            hand = limb(P + side + "Arm", P + side + "ForeArm", goal, hd["elbow"])
            d0, n0 = self.palm0[side]
            hr0 = rest[hand].to_3x3()
            if hd["palm"] is not None:
                y = Vector(hd["point"]).normalized()
                n = Vector(hd["palm"])
                n = (n - y * n.dot(y)).normalized()
                A = Matrix((d0, n0, d0.cross(n0))).transposed()
                B = Matrix((y, n, y.cross(n))).transposed()
                want = (B @ A.transposed()) @ hr0
                # Half the turn of the wrist belongs to the forearm.
                fore = P + side + "ForeArm"
                ax = M[fore].col[1].to_3d().normalized()
                n_now = (base(hand).to_3x3() @ hr0.inverted()) @ n0
                n_now, n_want = (n_now - ax * n_now.dot(ax)), (n - ax * n.dot(ax))
                if n_now.length > 1e-3 and n_want.length > 0.25:
                    ang = math.atan2(ax.dot(n_now.cross(n_want)), n_now.dot(n_want))
                    M[fore] = turned(M[fore], Quaternion(ax, ang * 0.5))
                r = want.to_4x4()
                r.translation = base(hand).translation
                M[hand] = r
            else:
                M[hand] = base(hand)
                n = (M[hand].to_3x3() @ hr0.inverted()) @ n0
            curl = hd["curl"]
            for fi, finger in enumerate(FINGERS):
                c = (0.0 if finger == "Index" else 0.95) if curl == "point" else curl
                for j in (1, 2, 3):
                    b = f"{P}{side}Hand{finger}{j}"
                    if b not in rest:
                        continue
                    m = base(b)
                    side_ax = (M[hand].to_3x3() @ hr0.inverted()) @ d0.cross(n0)
                    ang = math.radians(c * (52, 78, 48)[j - 1] * (0.92 + fi * 0.05))
                    M[b] = turned(m, Quaternion(side_ax.normalized(), ang))
            tc = 0.5 if curl == "point" else curl
            for j in (1, 2, 3):
                b = f"{P}{side}HandThumb{j}"
                if b in rest:
                    m = base(b)
                    y = m.col[1].to_3d().normalized()
                    to = (M[hand].to_3x3() @ hr0.inverted()) @ (n0 * 0.75 + d0 * 0.65)
                    M[b] = turned(m, Quaternion().slerp(y.rotation_difference(to), tc * (0.35, 0.3, 0.3)[j - 1]))
        for b in self.order:
            if b not in M:
                M[b] = base(b)
        return M

    seated = False

    def set(self, pose, frame=None):
        """Applies a pose (a name or numbers), and keys it when a frame is given."""
        pose = POSES[pose] if isinstance(pose, str) else pose
        M = self._solve(pose)
        for b in self.order:
            p = self.up[b]
            local = (self.rest[p].inverted() @ self.rest[b]).inverted() @ M[p].inverted() @ M[b] if p else self.rest[b].inverted() @ M[b]
            pb = self.rig.pose.bones[b]
            q = local.to_quaternion()
            if b in self._last and q.dot(self._last[b]) < 0:
                q.negate()
            self._last[b] = q
            pb.rotation_quaternion = q
            if p is None:
                pb.location = local.to_translation()
                if frame is not None:
                    pb.keyframe_insert("location", frame=frame)
            if frame is not None:
                pb.keyframe_insert("rotation_quaternion", frame=frame)
        return self

    # ---- movement -------------------------------------------------------------------------------
    def life(self, pose, t, seed, amount=1.0):
        """Nobody holds perfectly still: breath, a shift of weight, small turns of the head."""
        def w(f, p):
            return math.sin(t * f + p + seed * 1.7)

        a = amount
        sp, sr, sy = pose["spine"]
        hp, hr, hy = pose["head"]
        hx, hhy, hz = pose["hips"]
        out = dict(pose)
        out["spine"] = (sp + a * 0.7 * w(1.5, 0), sr + a * 0.35 * w(0.43, 1), sy + a * 0.6 * w(0.31, 2))
        out["head"] = (hp + a * (1.1 * w(0.7, 3) + 0.5 * w(1.9, 1)), hr + a * 0.8 * w(0.37, 5), hy + a * (2.4 * w(0.29, 4) + 0.7 * w(1.1, 2)))
        if not pose["seat"]:
            out["hips"] = (hx + a * 0.006 * w(0.4, 2), hhy + a * 0.004 * w(0.53, 1), hz)
        return out

    def act(self, beats, frames, fps=30, seed=0, alive=1.0, step=2):
        """beats: [(second, pose), …]. The person moves from one to the next over `over` seconds."""
        seq = []
        for b in beats:
            sec, pose, over = (*b, 0.9)[:3]
            seq.append((sec, POSES[pose] if isinstance(pose, str) else pose, over))
        for f in sorted({*range(1, frames + 1, step), frames, frames + 1}):  # one more, for the last frame's motion blur
            t = (f - 1) / fps
            pose = seq[0][1]
            for sec, nxt, over in seq[1:]:
                if t >= sec:
                    u = min(1.0, (t - sec) / over)
                    pose = blend(pose, nxt, u * u * u * (u * (6 * u - 15) + 10))
            self.set(self.life(pose, t, seed, alive), f)
        return self

    def walk(self, points, frames, fps=30, speed=1.35, start=1, carry=None, seed=0, step=2, run=False):
        """Walks along points on the floor. A planted foot stays where it was put down."""
        pts = [Vector((p[0], p[1], p[2] if len(p) > 2 else 0)) for p in points]
        cum = [0.0]
        for a, b in zip(pts, pts[1:]):
            cum.append(cum[-1] + (b - a).length)

        def place(s):
            s = max(0.0, min(cum[-1] - 1e-4, s))
            i = next(i for i in range(len(pts) - 1) if cum[i + 1] > s)
            u = (s - cum[i]) / (cum[i + 1] - cum[i])
            return pts[i].lerp(pts[i + 1], u)

        def heading(s):
            d = place(min(cum[-1], s + 0.35)) - place(max(0, s - 0.35))
            return math.atan2(d.x, -d.y)

        stride = (2.3 if run else 1.42) * self.k * (0.75 + 0.25 * speed / (3.0 if run else 1.35))
        self.root.rotation_euler = (0, 0, 0)
        for f in sorted({*range(1, frames + 1, step), frames, frames + 1}):  # one more, for the last frame's motion blur
            s = speed * max(0, f - start) / fps
            ph = (s / stride + seed * 0.37) % 1.0
            loc, yaw = place(s), heading(s)
            self.root.location = loc
            self.root.rotation_euler.z = yaw
            self.root.keyframe_insert("location", frame=f)
            self.root.keyframe_insert("rotation_euler", frame=f)
            self.set(gait(ph, stride, self.k, run, carry), f)
        from .core import fcurves

        for fc in [*fcurves(self.root), *fcurves(self.rig)]:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"
        return self

    def hold(self, obj, side="r", loc=(0, 0, 0), rot=(0, 0, 0)):
        """Fixes an object to a hand; loc and rot are in the person's space at the current pose."""
        bpy.context.view_layer.update()
        bone = P + ("Right" if side == "r" else "Left") + "Hand"
        obj.parent, obj.parent_type, obj.parent_bone = self.rig, "BONE", bone
        pb = self.rig.pose.bones[bone]
        tail = self.rig.matrix_world @ pb.matrix @ Matrix.Translation((0, pb.length, 0))
        world = self.rig.matrix_world @ Matrix.Translation(pb.matrix.translation + Vector(loc)) @ Matrix.Rotation(math.radians(rot[2]), 4, "Z") @ Matrix.Rotation(math.radians(rot[1]), 4, "Y") @ Matrix.Rotation(math.radians(rot[0]), 4, "X")
        obj.matrix_parent_inverse = Matrix()
        obj.matrix_basis = tail.inverted() @ world
        return obj

    def give(self, thing, coll=None):
        """Puts what a pose implies into the hands: "paper", "phone", "folder"."""
        from . import props

        bpy.context.view_layer.update()
        at = {s: self.rig.pose.bones[f"{P}{n}HandMiddle1"].matrix.translation for s, n in (("l", "Left"), ("r", "Right"))}
        wrist = self.rig.pose.bones[P + "RightHand"].matrix.translation
        if thing in ("paper", "folder"):
            mid = (at["l"] + at["r"]) / 2 - wrist
            tilt = 62
            if thing == "paper":
                o = props.sheet(coll=coll, curl=0.02)
                self.hold(o, "r", mid + Vector((0, -0.055, 0.03)), (tilt - 6, 0, 0))
            else:
                o = props.folder((0, 0, 0), 0, 0.012, coll=coll)
                self.hold(o, "r", mid + Vector((0, -0.05, 0.02)), (tilt - 12, 0, 0))
        elif thing == "phone":
            o = props.smartphone(coll, on=False)
            self.hold(o, "r", at["r"] - wrist + Vector((0.022, 0.0, -0.06)), (-22, 0, 86))
        else:
            raise KeyError(f"nothing called '{thing}' to hold")
        return o

    def face(self, name):
        """What the face says: one of FACES. The brows and lashes go along."""
        for part in ("body", "brows", "lashes"):
            o = self.parts.get(part)
            if o is None or o.data.shape_keys is None:
                continue
            o.data = o.data.copy()  # two people of one kind may feel differently
            for k in o.data.shape_keys.key_blocks:
                k.value = 0.0
            if name not in (None, "calm"):
                o.data.shape_keys.key_blocks[name].value = 1.0
        return self

    def freeze(self, pose, seed=0, lap=False):
        """Holds one moment, as a photograph would have caught it: never quite symmetrical. "stride" is a step half taken."""
        q = gait(0.08 + 0.5 * (seed % 2), 1.42 * self.k, self.k) if pose == "stride" else gait(0.2 + 0.5 * (seed % 2), 2.3 * self.k, self.k, True) if pose == "run" else dict(POSES[pose])
        if pose not in ("stride", "run"):
            q = self.life(q, 3.7 * (seed + 1), seed, 1.6)
        self.seated = bool(q["seat"])
        if lap:  # on a chair with no table: the elbows rest on the knees, or the hands in the lap
            low = pose in ("slump", "think", "hands folded")
            y, z, x = (-0.52, 0.60, 0.055) if low else (-0.36, 0.60, 0.11)
            q = {**q, "spine": (34 if low else 6, 0, 2), "head": (6 if low else 4, 2, -5),
                 "hand_l": _hand((x, y, z), (1, 0.3, -0.5), (-0.6, 0, -0.75), (-0.45, -1, -0.35), 0.4), "hand_r": _hand((-x, y, z + 0.015), (-1, 0.3, -0.5), (0.6, 0, -0.75), (0.45, -1, -0.35), 0.4)}
        if pose in AT_TABLE:  # leans until both hands lie on the table, whatever the length of the arms
            hx, hy, hz = q["hips"]
            for i in range(14):
                M = self._solve(q)
                short = max((M[P + n + "Hand"].translation - Vector(q[h]["at"]) - Vector((0, 0, self.floor))).length for n, h in (("Left", "hand_l"), ("Right", "hand_r")))
                if short < 0.012:
                    break
                r, y = q["hips_rot"][0] + 2.5, q["spine"][0] + 1.5
                q = {**q, "hips_rot": (r, *q["hips_rot"][1:]), "spine": (y, *q["spine"][1:]), "hips": (hx, hy - 0.006 * i, hz - 0.008 * i), "head": (q["head"][0] - 2.0, *q["head"][1:])}
            bent = q["hips_rot"][0] + q["spine"][0]  # and looks up from it, so that there is a face to see
            q = {**q, "head": (max(-60.0, 1 - bent), *q["head"][1:])}
        if pose == "think" and not lap:  # the hand comes to the chin of this head, not of an average one
            M = self._solve(q)
            chin = M[P + "Head"] @ Vector((0, 0, 0))
            q = {**q, "hand_r": {**q["hand_r"], "at": tuple(chin + Vector((-0.05, -0.14, -0.1)) - Vector((0, 0, self.floor)))}}
        self.set(q)
        self.drape()
        return self

    def _cover(self, clothes):
        """Takes away the skin under the clothes, so that none of it comes through a fold."""
        from mathutils.bvhtree import BVHTree

        bpy.context.view_layer.update()
        deps = bpy.context.evaluated_depsgraph_get()
        trees = [BVHTree.FromObject(o, deps) for o in clothes]  # in each object's own space, which they all share
        body = self.parts["body"]
        sub = [m for m in body.modifiers if m.type == "SUBSURF"]
        for m in sub:
            m.show_viewport = False
        bpy.context.view_layer.update()
        me = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        under = set()
        for v in me.vertices:
            for t in trees:
                if t.ray_cast(v.co - v.normal * 0.004, v.normal, 0.09)[0] is not None or t.ray_cast(v.co, -v.normal, 0.03)[0] is not None:  # some garments lie a little inside the skin
                    under.add(v.index)
                    break
        edge = {v for p in me.polygons if not all(i in under for i in p.vertices) for v in p.vertices}
        body.to_mesh_clear()
        for m in sub:
            m.show_viewport = True
        gone = sorted(under - edge)
        if gone:
            g = body.vertex_groups.new(name="under clothes")
            g.add(gone, 1.0, "REPLACE")
            m = body.modifiers.new("Under clothes", "MASK")
            m.vertex_group, m.invert_vertex_group = g.name, True
            body.modifiers.move(len(body.modifiers) - 1, 1)

    def drape(self, extra=0.06, hold=0.2, frames=16):
        """Lets the clothes fall into folds, once, for a moment that is held. The garment gets a little more
        cloth than the body needs and springs that keep it near its place; collar, cuffs and hems stay put."""
        sc = bpy.context.scene
        was = sc.frame_current
        soft = [k for k in self.parts if k.startswith("cloth")]
        work = []
        for i, k in enumerate(soft):
            o = self.parts[k]
            for m in [m for m in o.modifiers if m.type == "SUBSURF"]:
                o.modifiers.remove(m)
            if len(o.data.vertices) < 14000:
                fine = o.modifiers.new("Fine", "SUBSURF")
                fine.levels = fine.render_levels = 1
            o.data = o.data.copy()
            uses = {}
            for p in o.data.polygons:
                for e in p.edge_keys:
                    uses[e] = uses.get(e, 0) + 1
            near = {}
            for v in o.data.edges:
                a, b = v.vertices
                near.setdefault(a, []).append(b)
                near.setdefault(b, []).append(a)
            rim = {v for e, n in uses.items() if n == 1 for v in e}
            ring = {b for a in rim for b in near[a]} - rim
            g = o.vertex_groups.new(name="hold")
            g.add(range(len(o.data.vertices)), hold, "REPLACE")
            leg = {x.index for x in o.vertex_groups if x.name.endswith(("UpLeg", "Leg", "Foot", "Hips"))}
            g.add([v.index for v in o.data.vertices if sum(x.weight for x in v.groups if x.group in leg) > 0.5], hold * 1.7, "REPLACE")
            g.add(list(ring), 0.55, "REPLACE")
            g.add(list(rim), 1.0, "REPLACE")
            c = o.modifiers.new("Cloth", "CLOTH")
            s = c.settings
            s.quality, s.mass = 5, 0.25
            s.tension_stiffness = s.compression_stiffness = 25
            s.shear_stiffness, s.bending_stiffness = 8, 2.0
            s.vertex_group_mass, s.pin_stiffness = "hold", 1.0
            s.shrink_min = s.shrink_max = -extra / (1 + 0.8 * (len(soft) - 1))
            s.effector_weights.gravity = 0.5
            c.collision_settings.use_collision = False
            c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
            work.append((k, o))
        if not work:
            return
        self._cover([o for _, o in work])
        for f in range(1, frames + 1):
            sc.frame_set(f)
        deps = bpy.context.evaluated_depsgraph_get()
        for k, o in work:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
            n = bpy.data.objects.new(o.name + " still", me)
            n["person"] = self.name
            for c in o.users_collection:
                c.objects.link(n)
            n.matrix_world = o.matrix_world
            m = n.modifiers.new("Smooth", "SUBSURF")
            m.levels, m.render_levels = 0, 1
            self.parts[k] = n
        for _, o in work:
            bpy.data.objects.remove(o)
        sc.frame_set(was)
        bpy.context.view_layer.update()

    def head(self):
        """Where the head is, in the world, for cameras and lamps."""
        bpy.context.view_layer.update()
        return self.rig.matrix_world @ (self.rig.pose.bones[P + "Head"].matrix @ Vector((0, 0.09, 0)))

    def everything(self):
        return [*self.parts.values(), *([self.strands] if self.strands else [])]


def gait(ph, stride, k=1.0, run=False, carry=None):
    """One moment of a walk (ph 0..1): contact, down, passing, up. Feet move back evenly on the floor."""
    stance = 0.4 if run else 0.61

    def foot(p, sx):
        p %= 1.0
        front = stride * stance / 2
        if p < stance:
            u = p / stance
            y = -front + 2 * front * u
            pitch = -20 * max(0, 1 - u / 0.16) if not run else 0
            lift = 0
            if u > 0.6:
                pitch = 46 * ((u - 0.6) / 0.4) ** 1.6
            return {"at": (sx * 0.085 * k, y), "yaw": sx * 6, "pitch": pitch, "up": lift}
        u = (p - stance) / (1 - stance)
        e = u * u * (3 - 2 * u)
        y = front - 2 * front * e
        lift = (0.30 if run else 0.075) * math.sin(math.pi * min(1, u * 1.12)) ** 1.2 * k if u < 0.89 else 0.0
        pitch = 46 * max(0, 1 - u / 0.45) - 20 * max(0, (u - 0.55) / 0.45)
        return {"at": (sx * 0.085 * k, y), "yaw": sx * 5, "pitch": pitch, "up": max(lift, 0.012 * math.sin(math.pi * u))}

    a = 2 * math.pi * ph
    bob = -(0.05 if run else 0.022) * k * math.cos(2 * a - 0.5) - (0.075 if run else 0.02) * k
    sway = 0.022 * k * math.sin(a + 0.5)
    swing = (34 if run else 21) * math.cos(a)

    def arm(sx, deg):
        # Shoulder height and arm length are close to these shares of the hip height.
        up = math.radians(deg)
        bend = math.radians((85 if run else 14) + max(0, deg) * (0.3 if run else 0.45))
        sh = Vector((sx * 0.19, 0, 1.42)) * k
        e = sh + Vector((sx * 0.07, -math.sin(up), -math.cos(up))) * 0.275 * k
        w = e + Vector((-sx * 0.02, -math.sin(up + bend), -math.cos(up + bend))) * 0.25 * k
        d = (w - e).normalized()
        return {"at": tuple(w), "elbow": (sx * 0.3, 1, 0), "palm": (-sx, 0.1, 0), "point": tuple(d), "curl": 0.7 if run else 0.45}

    pose = {
        "hips": (sway, 0, bob), "hips_rot": (6 if run else 2, 2.2 * math.sin(a + 0.4), -6 * math.cos(a)), "spine": (9 if run else 3, -2 * math.sin(a + 0.4), 11 * math.cos(a)),
        "head": (0, 0, -4 * math.cos(a)), "fixed": True, "seat": 0.0, "foot_l": foot(ph, 1), "foot_r": foot(ph + 0.5, -1), "hand_l": arm(1, -swing), "hand_r": arm(-1, swing),
    }
    if carry:
        for h in ("hand_l", "hand_r"):
            pose[h] = dict(POSES[carry][h], at=tuple(x * k for x in POSES[carry][h]["at"]))
    return pose


_homes = {}


def _library(cast):
    if cast not in CAST:
        raise KeyError(f"no person called '{cast}'; known: {', '.join(CAST)}")
    name = "person_" + cast
    if name in _homes and _homes[name].name in bpy.data.collections:
        return _homes[name]
    path = os.path.join(os.path.abspath(LIBRARY), cast + ".blend")
    if not os.path.exists(path):
        raise FileNotFoundError(f"{path} is missing: build it with make_people.py")
    with bpy.data.libraries.load(path) as (src, dst):
        dst.collections = [name]
    _homes[name] = dst.collections[0]
    log(f"person loaded: {cast}")
    return _homes[name]


def forget():
    _homes.clear()


HOLDS = {"look at paper": "paper", "phone": "phone"}
