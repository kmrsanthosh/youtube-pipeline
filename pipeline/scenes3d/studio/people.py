"""People: lifelike figures with real skin, hair and clothes, who are nobody. They hold a moment still while the camera moves.

A pose is written in metres, in the person's own space (they face -Y, their left is +X, the floor
is z=0): where the hips are, where each foot and hand is, how the back and head lean. The solver
turns that into bone rotations, so a hand put on a table is on the table for every body size.
Poses blend by their numbers, not their bones: contacts hold all the way through a movement.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

from . import cloth, materials
from .core import collection, log, rng

LIBRARY = os.path.join(os.path.dirname(__file__), "..", "library", "people")  # one file each, built by make_people.py
CAST = ["exec_navy", "exec_pinstripe", "exec_charcoal", "exec_brown", "man_shirt", "man_jacket", "clerk", "worker", "worker_young", "old_man", "detective",
        "woman_suit", "woman_trousers", "woman_cream", "woman_blouse", "old_woman"]
FACES = ["calm", "stern", "worried", "tired", "eyes down", "slight smile", "shocked"]
P = "mixamorig:"
FINGERS = ("Index", "Middle", "Ring", "Pinky")


def _v(*a):
    return Vector(a)


# ---- the shapes of a hand -----------------------------------------------------------------------
# Index, middle, ring and little finger: how far its three joints are bent and how far it is spread towards the
# thumb, in degrees. Then which way the three bones of the thumb go: (to the fingertips, out of the palm, to the thumb's side).
HANDS = {
    "open": (((8, 14, 8, 7), (8, 16, 10, 1), (11, 19, 11, -5), (13, 21, 12, -12)), ((0.50, 0.35, 0.79), (0.76, 0.28, 0.58), (0.90, 0.26, 0.34))),
    "relaxed": (((20, 26, 14, 1), (27, 32, 17, 0), (33, 36, 19, 0), (36, 38, 20, -1)), ((0.60, 0.50, 0.62), (0.84, 0.42, 0.34), (0.92, 0.38, 0.10))),
    "flat": (((1, 5, 3, 0), (0, 6, 3, 0), (2, 6, 4, 1), (3, 8, 5, 0)), ((0.62, 0.22, 0.75), (0.84, 0.14, 0.52), (0.95, 0.12, 0.28))),
    "rest": (((6, 16, 9, 0), (8, 19, 11, 0), (11, 22, 12, 1), (12, 23, 13, 1)), ((0.64, 0.36, 0.68), (0.87, 0.30, 0.38), (0.94, 0.28, 0.16))),
    "cupped": (((38, 34, 18, 0), (42, 36, 20, 0), (45, 38, 21, 1), (46, 40, 22, 2)), ((0.55, 0.55, 0.63), (0.80, 0.52, 0.30), (0.88, 0.47, 0.05))),
    "tips": (((34, 14, 6, 10), (38, 15, 6, 2), (37, 15, 6, -6), (30, 14, 6, -15)), ((0.46, 0.50, 0.73), (0.70, 0.60, 0.39), (0.76, 0.62, 0.20))),
    "fist": (((74, 92, 52, 0), (80, 94, 54, 0), (83, 95, 54, 1), (84, 94, 52, 3)), ((0.52, 0.66, 0.54), (0.60, 0.72, -0.34), (0.20, 0.62, -0.76))),
    "point": (((4, 8, 4, 1), (70, 84, 46, 0), (76, 88, 48, 1), (78, 88, 46, 3)), ((0.52, 0.62, 0.58), (0.68, 0.70, -0.20), (0.44, 0.66, -0.60))),
    "hold": (((16, 16, 9, 2), (18, 18, 10, 0), (21, 20, 11, 0), (24, 22, 12, 0)), ((0.58, 0.64, 0.50), (0.84, 0.53, 0.10), (0.97, 0.24, -0.05))),
    "pinch": (((42, 40, 20, -2), (50, 44, 22, 0), (58, 50, 26, 0), (62, 52, 26, 0)), ((0.55, 0.66, 0.51), (0.76, 0.64, 0.10), (0.86, 0.50, -0.06))),
}


def blend(a, b, t):
    """A pose between two poses. Numbers and places mix; a missing or named value switches half way."""
    if isinstance(a, dict) and isinstance(b, dict):
        return {k: blend(a.get(k), b.get(k), t) for k in {**a, **b}}
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a + (b - a) * t
    if isinstance(a, (tuple, list)) and isinstance(b, (tuple, list)):
        return tuple(blend(x, y, t) for x, y in zip(a, b))
    return a if t < 0.5 else b


# ---- the pose library -------------------------------------------------------------------------
# hands: at = wrist, elbow = which way the elbow points, palm / point = where palm and fingers face, shape = one of HANDS,
#        on = what the hand touches (see Person._touch), way = from where it comes to it (else: palm first),
#        lean = what carries the elbow: "table" or "leg".
# feet: at = (sideways, forward), up = heel lift in metres, pitch = toes down in degrees.
def _hand(at, elbow=(0.5, 0.5, -0.7), palm=None, point=None, shape="relaxed", on=None, way=None, lean=None):
    return {"at": at, "elbow": elbow, "palm": palm, "point": point, "shape": HANDS[shape], "like": shape, "on": on, "way": way, "lean": lean}


def _foot(x, y, yaw=0, pitch=0):
    return {"at": (x, y), "yaw": yaw, "pitch": pitch, "up": 0}


HANG_L = _hand((0.25, -0.05, 0.875), (0.35, 1, 0), (-1, 0.25, 0), (0.0, -0.16, -1), on="air")
HANG_R = _hand((-0.25, -0.05, 0.875), (-0.35, 1, 0), (1, 0.25, 0), (0.0, -0.16, -1), on="air")
STAND = {"hips": (0.0, 0.0, 0.0), "hips_rot": (0, 0, 0), "spine": (2, 0, 0), "head": (3, 0, 0), "seat": 0.0, "shrug": (0, 0),
         "foot_l": _foot(0.12, 0.02, 9), "foot_r": _foot(-0.12, -0.03, -11), "hand_l": HANG_L, "hand_r": HANG_R}


def _pose(base=None, **k):
    return {**(base or STAND), **k}


DESK, EDGE = 0.75, 0.27  # a table as the poses expect it: its height, and how far in front of the person it begins
SIT = _pose(seat=0.46, spine=(6, 0, 0), head=(4, 0, 0), foot_l=_foot(0.15, -0.48, 10), foot_r=_foot(-0.13, -0.40, -7),
            hand_l=_hand((0.15, -0.30, 0.68), (1, 0.6, -0.2), (0, 0, -1), (-0.30, -1, -0.12), "rest", "body"), hand_r=_hand((-0.14, -0.25, 0.69), (-1, 0.6, -0.2), (0, 0, -1), (0.42, -1, -0.10), "rest", "body"))
CLASP_R = _hand((-0.075, -0.40, DESK + 0.05), (-1, 0.4, -0.3), (0.85, 0.45, -0.25), (0.62, -0.78, 0.0), "cupped", "table", (0, 0, -1))
CLASP_L = _hand((0.085, -0.41, DESK + 0.07), (1, 0.4, -0.3), (-0.75, 0.62, -0.25), (-0.80, -0.58, 0.05), "cupped", "hand")
POSES = {
    "stand": STAND,
    "stand relaxed": _pose(hips=(0.035, 0, 0), hips_rot=(0, -3, 6), spine=(3, 3, -5), head=(4, 1, -6), foot_l=_foot(0.13, 0.04, 6), foot_r=_foot(-0.17, -0.10, -26)),
    "hands in pockets": _pose(spine=(4, 0, 0), hand_l=_hand((0.205, -0.03, 0.935), (0.8, 1, 0), (-1, 0.15, 0), (-0.12, -0.32, -1), "relaxed", "pocket"), hand_r=_hand((-0.205, -0.03, 0.935), (-0.8, 1, 0), (1, 0.15, 0), (0.12, -0.32, -1), "relaxed", "pocket")),
    "hands behind": _pose(spine=(-2, 0, 0), head=(2, 0, 0), hand_l=_hand((0.075, 0.16, 0.93), (1, 0.6, 0), (0, 1, 0.1), (-1, 0.05, -0.45), "relaxed", "body", (0, -1, 0)), hand_r=_hand((-0.06, 0.21, 0.955), (-1, 0.6, 0), (0, 1, 0.1), (1, 0.05, -0.35), "relaxed", "hand", (0, -1, 0))),
    "arms crossed": _pose(spine=(-1, 0, 0), head=(4, 0, 0), hand_l=_hand((0.07, -0.165, 1.12), (0.9, 0.35, -0.75), (0, 1, 0), (-1, 0.32, 0.08), "flat", "body"), hand_r=_hand((0.07, -0.225, 1.14), (-0.9, 0.30, -0.75), (-0.45, 1, -0.1), (1, 0.62, 0.30), "flat", "arm")),
    "talk": _pose(spine=(4, 0, -4), head=(2, 2, 6), hand_l=_hand((0.25, -0.33, 1.12), (0.7, 0.5, -0.8), (-0.5, 0.1, 0.8), (-0.15, -1, 0.25), "open"), hand_r=HANG_R),
    "talk open": _pose(spine=(5, 0, 4), head=(0, -2, -6), hand_l=_hand((0.31, -0.31, 1.08), (0.7, 0.5, -0.8), (-0.35, 0, 1), (0.2, -1, 0.12), "open"), hand_r=_hand((-0.29, -0.33, 1.14), (-0.7, 0.5, -0.8), (0.45, 0, 1), (-0.1, -1, 0.25), "open")),
    "point": _pose(spine=(4, 0, 10), head=(3, 0, 8), hand_r=_hand((-0.20, -0.47, 1.31), (-0.6, 0.2, -0.9), (0.35, 0, -1), (0.0, -1, 0.04), "point")),
    "phone": _pose(spine=(5, 0, 0), head=(8, -5, -4), hand_r=_hand((-0.12, -0.09, 1.42), (-0.7, -0.5, -1), (1, 0.05, -0.2), (0.22, 0.42, 1), "cupped", "ear")),
    "look at paper": _pose(spine=(6, 0, 0), head=(22, 0, 0), hand_l=_hand((0.15, -0.30, 1.10), (0.8, 0.4, -0.8), (-0.15, 0.65, 0.75), (-0.70, -0.55, 0.42), "hold"), hand_r=_hand((-0.145, -0.29, 1.09), (-0.8, 0.4, -0.8), (0.15, 0.65, 0.75), (0.65, -0.60, 0.42), "hold")),
    "lean on desk": _pose(hips=(0, 0.10, 0), hips_rot=(24, 0, 0), spine=(8, 0, 0), shrug=(7, 9), foot_l=_foot(0.16, 0.16, 10), foot_r=_foot(-0.15, 0.02, -8),
                          hand_l=_hand((0.27, -0.36, DESK + 0.035), (1, 0.6, 0), (0, 0, -1), (0.12, -1, 0), "flat", "table"), hand_r=_hand((-0.26, -0.39, DESK + 0.035), (-1, 0.6, 0), (0, 0, -1), (0.02, -1, 0), "flat", "table")),
    "handshake": _pose(spine=(8, 0, 8), head=(2, 0, -4), foot_r=_foot(-0.12, -0.24, -5), hand_r=_hand((-0.08, -0.38, 1.07), (-0.8, 0.6, -0.7), (1, 0, 0.1), (0.05, -1, 0.05), "open")),
    "carry box": _pose(spine=(-3, 0, 0), head=(5, 0, 0), hand_l=_hand((0.20, -0.30, 1.00), (0.8, 0.8, -0.4), (-0.8, 0, 0.6), (-0.1, -1, 0), "cupped"), hand_r=_hand((-0.20, -0.30, 1.00), (-0.8, 0.8, -0.4), (0.8, 0, 0.6), (0.1, -1, 0), "cupped")),
    "hands on hips": _pose(spine=(-2, 0, 3), head=(4, 0, -8), hand_l=_hand((0.215, 0.02, 1.00), (1, 0.55, 0.1), (-1, 0.1, -0.15), (-0.25, -0.85, -0.42), "rest", "body"), hand_r=_hand((-0.215, 0.03, 1.01), (-1, 0.55, 0.1), (1, 0.1, -0.15), (0.25, -0.80, -0.50), "rest", "body")),
    "look down": _pose(hips=(0.03, 0, 0), hips_rot=(0, -2, 4), spine=(7, 2, -3), head=(24, 0, -4)),
    "look back": _pose(hips_rot=(0, 0, 8), spine=(2, 0, 24), head=(2, 0, 38), foot_l=_foot(0.13, 0.10, 14, 12), foot_r=_foot(-0.12, -0.18, -8)),
    "bend over table": _pose(hips=(0, 0.08, 0), hips_rot=(41, 0, 0), spine=(2, 0, 0), shrug=(13, 10), foot_l=_foot(0.17, 0.26, 12), foot_r=_foot(-0.15, 0.02, -6),
                             hand_l=_hand((0.24, -0.36, DESK + 0.10), (1, 0.3, 0), (-0.60, 0.8, 0), (-0.05, -0.35, -1), "fist", "table"), hand_r=_hand((-0.22, -0.34, DESK + 0.10), (-1, 0.3, 0), (0.50, 0.85, 0), (0.05, -0.35, -1), "fist", "table")),
    "sit": SIT,
    "think": _pose(SIT, spine=(12, -3, 4), head=(4, -4, -4), hand_l=_hand((0.09, -0.42, DESK + 0.035), (1, 0.4, -0.3), (0, 0, -1), (-0.95, -0.45, 0), "rest", "table"),
                   hand_r=_hand((-0.10, -0.33, 1.0), (-0.7, -0.4, -1), (-0.1, 1, -0.1), (0.80, 0.10, 0.60), "cupped", "chin", (0, 0, 1), "table")),
    "hands folded": _pose(SIT, spine=(11, 0, 0), head=(3, 0, 0), hand_l=CLASP_L, hand_r=CLASP_R),
    "sit at desk": _pose(SIT, spine=(12, 0, 0), head=(9, 0, 0), hand_l=_hand((0.17, -0.45, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.50, -1, 0), "rest", "table"), hand_r=_hand((-0.20, -0.42, DESK + 0.035), (-0.9, 0.5, -0.4), (0, 0, -1), (0.32, -1, 0), "rest", "table")),
    "write": _pose(SIT, spine=(16, 2, 0), head=(14, 0, -4), hand_l=_hand((0.15, -0.44, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.75, -0.8, 0), "flat", "table"), hand_r=_hand((-0.13, -0.42, DESK + 0.05), (-0.9, 0.4, -0.4), (0.75, 0, -0.65), (0.40, -1, -0.05), "pinch", "table", (0, 0, -1))),
    "type": _pose(SIT, spine=(9, 0, 0), head=(8, 0, 0), hand_l=_hand((0.105, -0.40, DESK + 0.075), (0.9, 0.6, -0.5), (0, 0, -1), (-0.12, -1, -0.12), "tips", "table"), hand_r=_hand((-0.105, -0.41, DESK + 0.075), (-0.9, 0.6, -0.5), (0, 0, -1), (0.12, -1, -0.12), "tips", "table")),
    "slump": _pose(SIT, spine=(26, 0, 0), head=(12, 0, 7), hand_l=_hand((0.075, -0.45, DESK + 0.07), (1, 0.4, -0.2), (0, 0.1, -1), (-0.95, -0.45, -0.1), "rest", "hand", (0, 0, -1)), hand_r=_hand((-0.10, -0.44, DESK + 0.04), (-1, 0.4, -0.2), (0, 0, -1), (0.90, -0.45, 0), "rest", "table")),
    "lean back": _pose(SIT, hips=(0, -0.05, 0), hips_rot=(-14, 0, 0), spine=(-3, 0, 0), head=(12, 0, 0), foot_l=_foot(0.15, -0.60, 10), hand_l=_hand((0.17, -0.27, 0.68), (1, 0.6, 0), (0, 0, -1), (-0.2, -1, -0.1), "rest", "body"), hand_r=_hand((-0.16, -0.22, 0.69), (-1, 0.6, 0), (0, 0, -1), (0.35, -1, -0.1), "rest", "body")),
    "sit talk": _pose(SIT, spine=(13, 0, 5), head=(2, 0, -5), hand_l=_hand((0.16, -0.44, DESK + 0.035), (0.9, 0.5, -0.4), (0, 0, -1), (-0.70, -0.9, 0), "rest", "table"), hand_r=_hand((-0.21, -0.44, 0.98), (-0.8, 0.4, -0.7), (0.45, 0, 0.8), (0.05, -1, 0.3), "open")),
}
# On a chair or a sofa with no table before it: the elbows on the knees, or the hands in the lap.
KNEES = _pose(SIT, foot_l=_foot(0.17, -0.42, 12), foot_r=_foot(-0.16, -0.37, -9))
LAP = {
    "slump": _pose(KNEES, spine=(34, 0, 2), head=(8, 2, 7), hand_l={**CLASP_L, "at": (0.05, -0.55, 0.57), "point": (-0.55, -0.70, -0.45), "lean": "leg"}, hand_r={**CLASP_R, "at": (-0.055, -0.54, 0.55), "point": (0.40, -0.75, -0.50), "on": None, "lean": "leg"}),
    "think": _pose(KNEES, spine=(26, -2, 6), head=(-9, -4, -4), hand_l=_hand((0.12, -0.36, 0.67), (1, 0.4, -0.2), (0, 0, -1), (-0.6, -1, -0.1), "rest", "body"), hand_r={**POSES["think"]["hand_r"], "lean": "leg"}),
    "hands folded": _pose(SIT, hand_l={**CLASP_L, "at": (0.075, -0.30, 0.71), "point": (-0.85, -0.50, -0.1)}, hand_r={**CLASP_R, "at": (-0.085, -0.29, 0.675), "point": (0.75, -0.65, -0.1), "on": None}),
    "sit talk": _pose(SIT, spine=(9, 0, 5), head=(2, 0, -5), hand_r=_hand((-0.22, -0.36, 0.92), (-0.8, 0.4, -0.7), (0.45, 0, 0.8), (0.05, -1, 0.3), "open")),
    **{k: _pose(SIT, spine=(9, 0, 0), head=(12, 0, 0)) for k in ("sit at desk", "write", "type")},
}
# What the second person who takes a pose does instead; every other pose is mirrored for them.
AGAIN = {
    "bend over table": _pose(hips=(0.03, 0.10, 0), hips_rot=(16, -5, 8), spine=(8, -12, 6), shrug=(0, 9), foot_l=_foot(0.18, 0.20, 20), foot_r=_foot(-0.13, 0.05, -8),
                             hand_l=_hand((0.21, 0.19, 0.98), (1, 0.6, 0.3), (-1, 0.1, -0.15), (-0.20, -0.62, -0.75), "rest", "body"), hand_r=_hand((-0.18, -0.36, DESK + 0.035), (-1, 0.5, 0), (0, 0, -1), (0.12, -1, 0), "flat", "table")),
}
SEATED = {k for k, v in POSES.items() if v["seat"]}
MOVING = ("stride", "run",)  # a moment of a movement, held
AT_TABLE = ("lean on desk", "bend over table")
RIGHT_HANDED = ("phone", "look at paper", "handshake", "write")  # never mirrored: something is in the right hand
ROOM = {"table": 0.001, "body": 0.008, "arm": 0.008, "hand": 0.001, "chin": -0.003, "air": 0.012, "pocket": -0.006}  # metres left between a hand and what it is on; in a pocket it is under the cloth
ELSEWHERE = ("look down", "look back", "look at paper", "phone", "write", "type", "think", "slump", "stride", "run")  # their eyes are not on another person


def _mirror(q):
    """The same pose with left and right exchanged."""
    def flip(v):
        return v and (-v[0], *v[1:])

    out = {**q, "hips": flip(q["hips"]), "shrug": q["shrug"][::-1]}
    for k in ("hips_rot", "spine", "head"):
        out[k] = (q[k][0], -q[k][1], -q[k][2])
    for a, b in (("l", "r"), ("r", "l")):
        f, h = q["foot_" + b], q["hand_" + b]
        out["foot_" + a] = {**f, "at": flip(f["at"]), "yaw": -f["yaw"]}
        out["hand_" + a] = {**h, **{k: flip(h[k]) for k in ("at", "elbow", "palm", "point", "way")}}
    return out


class Person:
    def __init__(self, cast, name=None, loc=(0, 0, 0), turn=0.0, coll=None, skin=None, tint=None, file=None):
        """file: where somebody made for one film is kept (make_people.py); the standing cast is in the library."""
        self.cast = cast
        home = _library(cast, file)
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
        self.rig.location.z = -self.floor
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
        self._last, self._skin = {}, {}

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
            knee = fwd + Vector((sign * pose.get("knees", 0.12), 0, 0.0)) + (Vector((0, 0, 0.9)) if pose["seat"] else Vector())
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
            # The shoulder blade follows a reach forward or up a little, and rises when the arm carries weight.
            raised = 7 * max(0.0, min(1.0, -reach.z / 0.3)) - 9 * max(0.0, min(1.0, reach.z / 0.3)) - pose.get("shrug", (0, 0))[s == "r"]
            M[sh] = turned(base(sh), euler(0, 0, sign * -12 * max(0.0, min(1.0, (-reach.y - 0.25) / 0.4))) @ Quaternion((0, 1, 0), math.radians(sign * raised)))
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
            palm = M[hand].to_3x3() @ hr0.inverted()
            ahead, out = palm @ d0, palm @ n0
            aside = ahead.cross(out) * -sign  # to the thumb's side
            fingers, thumb = hd["shape"]
            more = hd.get("bend", (0,) * 5)  # what the last step adds until each finger touches
            for finger, joints, extra in zip(FINGERS, fingers, more):
                bent, spread = 0.0, math.radians(joints[3])
                for j in (1, 2, 3):
                    bent += math.radians(joints[j - 1] + extra * (1, 0.6, 0.35)[j - 1])
                    b = f"{P}{side}Hand{finger}{j}"
                    M[b] = aim(b, (ahead * math.cos(spread) + aside * math.sin(spread)) * math.cos(bent) + out * math.sin(bent))
            for j, (x, y, z) in enumerate(thumb):
                b, way = f"{P}{side}HandThumb{j + 1}", ahead * x + out * y + aside * z
                M[b] = aim(b, Quaternion(way.cross(out).normalized(), math.radians(more[4])) @ way)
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
        """Puts what a pose implies into the hands: "paper", "phone", "folder", "pen", "box"."""
        from . import geo, props

        bpy.context.view_layer.update()
        at = {s: self.rig.pose.bones[f"{P}{n}HandMiddle1"].matrix.translation for s, n in (("l", "Left"), ("r", "Right"))}
        wrist = self.rig.pose.bones[P + "RightHand"].matrix.translation
        if thing in ("paper", "folder"):
            # Between the thumbs and the fingers, tilted towards the reader.
            grip = [self.rig.pose.bones[f"{P}{n}Hand{b}"] for n in ("Left", "Right") for b in ("Thumb3", "Index2")]
            mid = sum((b.tail for b in grip), Vector()) / 4 - wrist
            o = props.sheet(coll=coll, curl=0.02) if thing == "paper" else props.folder((0, 0, 0), 0, 0.012, coll=coll)
            loc, n = mid + Vector((0, -0.045, 0.045)), Vector((0, 1, 1)).normalized()  # n: towards the reader
            # The fingers are behind it: no fingertip may come through the page.
            tips = [v for h in ("Left", "Right") for f in ("Index", "Middle", "Ring", "Pinky") for j in (1, 2, 3) for b in [self.rig.pose.bones.get(f"{P}{h}Hand{f}{j}")] if b for v in (b.head, b.tail)]
            front = max((v - wrist).dot(n) for v in tips) + 0.010
            self.hold(o, "r", loc + n * max(0.0, front - loc.dot(n)), (45, 0, 180))
        elif thing == "phone":  # between the palm and the ear, its lower end towards the mouth
            o = props.smartphone(coll, on=False)
            hand = self.rig.pose.bones[P + "RightHand"].matrix.to_3x3() @ self.rest[P + "RightHand"].to_3x3().inverted()
            ahead, out = (hand @ v for v in self.palm0["Right"])
            turn = Matrix((out.cross(ahead), -out, ahead)).transposed().to_euler("XYZ")
            self.hold(o, "r", ahead * 0.06 + out * 0.036, [math.degrees(a) for a in turn])
        elif thing == "pen":  # from the fingertips back over the web of the thumb
            tip = [self.rig.pose.bones[f"{P}RightHand{n}3"].tail for n in ("Index", "Thumb")]
            nib = (tip[0] + tip[1]) / 2 - wrist
            back = (self.rig.pose.bones[P + "RightHandIndex1"].head - wrist) * 0.75 + Vector((0, 0, 0.03))
            way = (back - nib).normalized()
            o = geo.tube("Pen", [nib - way * 0.035, nib - way * 0.028, nib + way * 0.105], 0.0045, materials.plastic("#101218", 0.2, 0.0), coll)
            self.hold(o, "r")
        elif thing == "box":  # as wide as the hands are apart
            a, b = at["l"], at["r"]
            o = props.box_of_card(((a - b).length - 0.035, 0.30, 0.25), (0, 0, 0), 0, rng(0, "carried", self.name), coll, "THIS SIDE UP")
            self.hold(o, "r", (a + b) / 2 - wrist + Vector((0, 0, -0.04)), (0, 0, math.degrees(math.atan2(a.y - b.y, a.x - b.x))))
        else:
            raise KeyError(f"nothing called '{thing}' to hold")
        return o

    def face(self, name):
        """What the face says: one of FACES. The brows and lashes go along."""
        self.expression = name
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

    def freeze(self, pose, seed=0, lap=False, desk=DESK, again=0):
        """Holds one moment, as a photograph would have caught it: never quite symmetrical. "stride" is a step half taken.
        again: how many people in the scene hold this pose already; the next one holds it differently."""
        self.pose = pose
        if pose in MOVING:
            q = gait(0.08 + 0.5 * (seed % 2), 1.42 * self.k, self.k) if pose == "stride" else gait(0.2 + 0.5 * (seed % 2), 2.3 * self.k, self.k, True)
            self.seated, table = False, None
        else:
            q, sits = POSES[pose], pose in SEATED
            table = self._table() if not lap and (sits or pose in AT_TABLE) else None
            if table is None and pose in AT_TABLE:
                table = (EDGE, desk)
            if sits and table is None:
                q = LAP.get(pose, q)
            if sits and self._skirt():
                l, r = q["foot_l"], q["foot_r"]
                y = (l["at"][1] + r["at"][1]) / 2
                q = {**q, "knees": -0.04, "foot_l": {**l, "at": (0.105, y - 0.02), "yaw": 3}, "foot_r": {**r, "at": (0.005, y + 0.03), "yaw": -2}}
            if again % 2:
                q = AGAIN.get(pose) or (q if pose in RIGHT_HANDED else _mirror(q))
            q, self.seated = dict(self.life(q, 3.7 * (seed + 1), seed, 1.6)), sits
            for k, sign in (("hand_l", 1), ("hand_r", -1)):
                h = q[k]
                x, y, z = (v * (1 if sits or h["on"] == "table" else self.k) for v in h["at"])
                if table and (sits or h["on"] == "table"):
                    y, z = y + EDGE - table[0], z + table[1] - DESK
                q[k] = {**h, "at": (x, y, z), "bend": tuple(3.5 * math.sin(2.1 * i + 1.3 * seed + sign) for i in range(5))}
            q["fixed"] = True
            if not sits:
                q = self._tall(q if table else self._weight(q, seed))
            for _ in range(2):
                q = self._touch(self._reach(q, table), table)
        if pose in AT_TABLE:  # looks up from it, so that there is a face to see
            q = self._look(q, Vector((0, -1.7, self._eyes(q).z - 0.05)))
        self.held = q
        self.set(q)
        if "eyes" in self.parts:
            if pose == "think":  # the gaze rests on the work on the table
                if getattr(self, "expression", None) == "worried":
                    for part in ("body", "brows", "lashes"):
                        o = self.parts.get(part)
                        if o and o.data.shape_keys:
                            o.data.shape_keys.key_blocks["eyes down"].value = 0.38
                self._gaze(down=10)
            elif pose in AT_TABLE:
                self._gaze(down=6)
        self.drape()
        return self

    def _skirt(self):
        """Whether the clothes end well above the ankles: then the knees stay together on a chair."""
        return min(v.co.z for k, o in self.parts.items() if k.startswith("cloth") for v in o.data.vertices) > 0.2

    # ---- weight and contact ---------------------------------------------------------------------
    def _table(self):
        """The table in front of the person: (how far away it begins, how high it is), found by looking down on it."""
        w, deps, found = self.root.matrix_world, bpy.context.evaluated_depsgraph_get(), []
        for x in (-0.14, 0, 0.14):
            for i in range(50):
                p = w @ Vector((x, -0.12 - 0.01 * i, 1.04))
                for _ in range(6):  # past the arms of whoever is there
                    ok, hit, no, _, o, _ = bpy.context.scene.ray_cast(deps, p, (0, 0, -1), distance=0.45)
                    if not ok or not o.get("person"):
                        break
                    p = hit - Vector((0, 0, 0.001))
                if ok and no.z > 0.9 and 0.6 < hit.z - w.translation.z < 1.0:
                    found.append((0.12 + 0.01 * i, hit.z - w.translation.z))
        if len(found) < 12:
            return None
        height = sorted(z for _, z in found)[len(found) // 4]  # the wood, not the papers on it
        return min(y for y, z in found if z > height - 0.02), height

    def _weight(self, q, seed):
        """Nobody stands on both legs alike: the hip goes over one of them, the other knee gives, the shoulders lean back against it."""
        side = 1 if q["hips"][0] > 0.02 or (q["hips"][0] > -0.02 and seed % 2) else -1
        a, free = 0.0 if abs(q["hips"][0]) > 0.02 else 1.0, "foot_r" if side > 0 else "foot_l"
        hx, hy, hz = q["hips"]
        p, r, y = q["hips_rot"]
        sp, sr, sy = q["spine"]
        f = q[free]
        return {**q, "hips": (hx + a * side * 0.03, hy, hz), "hips_rot": (p, r - side * 2.6 * a, y + side * 3 * a), "spine": (sp, sr + side * (4.2 * a + 1), sy - side * 2 * a),
                "head": (q["head"][0], q["head"][1] - side * 2.2, q["head"][2]), free: {**f, "at": (f["at"][0] - side * 0.025 * a, f["at"][1] - 0.045 * a), "yaw": f["yaw"] - side * 7 * a}}

    def _long(self, side, *joints):
        """How long the bones of an arm or a leg are, from joint to joint."""
        at = [self.rest[P + side + j].translation for j in joints]
        return [(b - a).length for a, b in zip(at, at[1:])]

    def _tall(self, q):
        """Raises the hips until the leg that carries the weight is straight."""
        for _ in range(3):
            M, up = self._solve(q), []
            for side, s in (("Left", "foot_l"), ("Right", "foot_r")):
                hip, f = M[P + side + "UpLeg"].translation, q[s]
                full = 0.992 * sum(self._long(side, "UpLeg", "Leg", "Foot"))
                flat = math.hypot(hip.x - f["at"][0], hip.y - f["at"][1])
                up.append(self.ankle + f["up"] + self.floor + math.sqrt(max(0.0, full * full - flat * flat)) - hip.z)
            q = {**q, "hips": (*q["hips"][:2], q["hips"][2] + min(up))}
        return q

    def _points(self, M, part, only=None):
        """Where points of a part of the body or of the clothes are in a solved pose; `only`: some of them."""
        if part not in self._skin:
            o, at = self.parts[part], {b: i for i, b in enumerate(self.order)}
            names = [at.get(g.name) for g in o.vertex_groups]
            co, w = np.ones((len(o.data.vertices), 4)), np.zeros((len(o.data.vertices), len(at)))
            for v in o.data.vertices:
                co[v.index, :3] = v.co
                for g in v.groups:
                    if names[g.group] is not None:
                        w[v.index, names[g.group]] = g.weight
            w /= np.maximum(1e-9, w.sum(1))[:, None]
            self._skin[part] = co, w, np.array([b[len(P):] for b in self.order])[w.argmax(1)], [tuple(f.vertices) for f in o.data.polygons]
        co, w, *_ = self._skin[part]
        if only is not None:
            co, w = co[only], w[only]
        turn = np.array([M[b] @ self.rest[b].inverted() for b in self.order])[:, :3]
        return np.einsum("nb,bij,nj->ni", w, turn, co, optimize=True)

    def _of(self, *bones):
        """The points of the body that go along with these bones most."""
        self._skin or self._points(self.rest, "body")
        return np.nonzero([str(b).startswith(bones) for b in self._skin["body"][2]])[0]

    def _surface(self, M, bones=(), without=(), clothes=True):
        """The body and its clothes in a solved pose, as something to measure against."""
        co, faces, n = [], [], 0
        for part in ["body"] + [k for k in self.parts if k.startswith("cloth") and clothes]:
            p = self._points(M, part)
            _, _, of, polygons = self._skin[part]
            ok = np.array([str(b).startswith(bones or "") and not (without and str(b).startswith(without)) for b in of])
            faces += [tuple(i + n for i in f) for f in polygons if all(ok[i] for i in f)]
            co.append(p)
            n += len(p)
        return BVHTree.FromPolygons([Vector(p) for p in np.concatenate(co)], faces)

    def _reach(self, q, table):
        """Leans until the hands come to what they rest on and the elbows to what carries them, whatever the size of the body."""
        best, legs = None, None
        lift = Vector((0, 0, self.floor))
        for i in range(45):
            M, miss = self._solve(q), 0.0
            for key, side in (("hand_l", "Left"), ("hand_r", "Right")):
                h = q[key]
                if h["on"] in ("chin", "ear"):
                    d, n = (Vector(h[k]).normalized() for k in ("point", "palm"))
                    n = (n - d * n.dot(d)).normalized()
                    u = d.cross(n) * (-1 if side == "Left" else 1)
                    h = q[key] = {**h, "at": tuple(self._spot(M, h["on"]) - (d * 0.10 + u * 0.035 if h["on"] == "chin" else d * 0.17 + n * 0.05) * self.k - lift)}
                a, goal = M[P + side + "Arm"].translation, Vector(h["at"]) + lift
                l1, l2 = self._long(side, "Arm", "ForeArm", "Hand")
                if h["on"] not in ("table", "body", "hand", "chin", "ear") and not h["lean"]:
                    continue
                gap = (goal - a).length
                miss = max(miss, gap - 0.995 * (l1 + l2))
                if not (h["lean"] or (table and self.seated)) or gap > l1 + l2:
                    continue
                if h["lean"] == "leg" and legs is None:
                    legs = self._surface(M, ("LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"))
                e, off = self._elbow(a, goal, l1, l2, h, table, legs)
                q[key], miss = {**h, "elbow": e}, max(miss, off)
            if best is None or miss < best[0] - 0.001:
                best = miss, dict(q)
            if miss < 0.006:
                break
            p, sp, hd, (x, y, z) = q["hips_rot"], q["spine"], q["head"], q["hips"]
            if self.seated and table and y > -0.10:  # to the edge of the chair first
                q = {**q, "hips": (x, y - 0.014, z)}
            elif self.seated:  # the face stays where it was, unless the head hangs
                q = {**q, "hips_rot": (p[0] + 0.7, *p[1:]), "spine": (sp[0] + 0.9, *sp[1:]), "head": (hd[0] - (0 if self.pose == "slump" else 1.6), *hd[1:])}
            else:
                q = self._tall({**q, "hips_rot": (p[0] + 1.6, *p[1:]), "spine": (sp[0] + 0.3, *sp[1:]), "hips": (x, y + 0.003, z)})
        return best[1]

    def _elbow(self, a, goal, l1, l2, hand, table, legs):
        """Turns the arm about the line from shoulder to wrist until the elbow lies on what carries it, or the forearm
        clears the edge of the table: (which way the elbow points, how far it is from there)."""
        n, d = (goal - a).normalized(), (goal - a).length
        c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
        natural = Vector(hand["elbow"])
        x = (natural - n * natural.dot(n)).normalized()
        y, room, best = n.cross(x), 0.046 * self.k, None
        for i in range(-36, 37):
            t = math.radians(3 * i)
            way = x * math.cos(t) + y * math.sin(t)
            e = a + n * (l1 * c) + way * (l1 * math.sqrt(max(0.0, 1 - c * c)))
            off = 0.0
            if hand["lean"] == "leg":
                hit = legs.ray_cast(Vector((e.x, e.y, 1.2)), Vector((0, 0, -1)))[0]
                off = abs(e.z - hit.z - room) if hit else 0.3
            elif table:
                over, top = -e.y - table[0], table[1] + self.floor
                if hand["lean"]:
                    off = abs(e.z - top - room) + max(0.0, 0.03 - over)
                else:
                    edge = e.lerp(goal, max(0.0, min(1.0, -over / max(1e-3, e.y - goal.y))))  # the forearm where it crosses the edge
                    off = max(0.0, top + room * 0.85 - (e.z if over > 0 else edge.z))
            cost = off + 0.012 * abs(t)
            if best is None or cost < best[0]:
                best = cost, tuple(way), off
        return best[1:]

    def _touch(self, q, table):
        """The last step of a pose: brings each hand onto what it rests on, by measuring how far its skin is from it. First the
        palm (or the knuckles, or the fingertips), then every finger bends until it touches. Clothes count, so a hand lies on
        the cloth and not in it."""
        q = dict(q)
        top = table and table[1] + self.floor
        for _ in range(3):
            for key, side, other in (("hand_r", "Right", "Left"), ("hand_l", "Left", "Right"))[:: -1 if q["hand_r"]["on"] in ("hand", "arm") else 1]:
                h = q[key]
                on, like = h["on"], h["like"]
                if on in (None, "ear"):
                    continue
                M = self._solve(q)
                own, arms = (side + "Arm", side + "ForeArm", side + "Hand"), ("LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand")
                if on == "air":  # hangs from the shoulder, clear of the body
                    a, out = M[P + side + "Arm"].translation, 0.13 if side == "Left" else -0.13
                    h["at"] = tuple(a + Vector((out, -0.12, -1)).normalized() * 0.975 * sum(self._long(side, "Arm", "ForeArm", "Hand")) - Vector((0, 0, self.floor)))
                    M = self._solve({**q, key: h})
                way = Vector(h["way"] or ((-1 if side == "Left" else 1, 0, 0) if on == "air" else h["palm"])).normalized()
                solid = None if on == "table" else self._surface(M, ("Head",), clothes=False) if on == "chin" else self._surface(M, (other + "Hand",), clothes=False) if on == "hand" else self._surface(M, without=own if on == "arm" else arms)

                def gap(points):
                    """How far these points are from the surface, straight along the way of the hand."""
                    if solid is None:
                        return min(p[2] - top for p in points)
                    hits = (solid.ray_cast(Vector(p) - way * 0.1, way, 0.3)[3] for p in points)
                    return min((d - 0.1 for d in hits if d is not None), default=None)

                rows = [self._of(side + "Hand" + f) for f in (*FINGERS, "Thumb")]
                if like == "tips":
                    first = self._of(*(side + "Hand" + f + "3" for f in FINGERS))
                elif on == "chin":
                    first = rows[0]
                elif like in ("flat", "rest", "open") or (on, like) == ("hand", "cupped"):
                    first = np.setdiff1d(self._of(side + "Hand"), np.concatenate(rows))
                else:
                    first = self._of(side + "Hand", *([side + "ForeArm"] if on == "air" else []))
                if on == "pocket":  # as deep as its outermost point is under the cloth
                    hits = [solid.ray_cast(Vector(p) - way * 0.4, way, 0.5)[3] for p in self._points(M, "body", np.concatenate(rows))]
                    far = max((d - 0.4 for d in hits if d is not None and d < 0.45), default=None)
                else:
                    far = gap(self._points(M, "body", first))
                if far is not None:
                    far -= ROOM[on]
                    h = q[key] = {**h, "at": tuple(Vector(h["at"]) + way * max(-0.12, min(0.0 if on == "air" else 0.12, far)))}
                if on in ("air", "pocket", "chin") or like in ("fist", "pinch") or (on, like) == ("table", "cupped"):
                    continue
                start = h["bend"]
                lo, hi = [-20.0] * 5, [28.0 if like != "cupped" else 45.0] * 4 + [15.0]
                for i in range(8):
                    mid = [(a + b) / 2 for a, b in zip(lo, hi)]
                    M = self._solve({**q, key: {**h, "bend": mid}})
                    for j, r in enumerate(rows):
                        g = gap(self._points(M, "body", r))
                        if g is None or g > ROOM[on]:
                            lo[j] = mid[j]
                        else:
                            hi[j] = mid[j]
                # A finger that finds nothing to touch stays as it was, and none is far from its neighbours.
                bend = [a if b < 27 or like == "cupped" else c for a, b, c in zip(lo, hi, start)]
                q[key] = {**h, "bend": (*(min(a, min(bend[:4]) + 10) for a in bend[:4]), bend[4])}
        return q

    # ---- the look of the eyes -------------------------------------------------------------------
    def _spot(self, M, what):
        """Where the chin or the right ear is in a solved pose."""
        at = self._of("Head")
        co = self._skin["body"][0][at]
        i = np.argmin(co[:, 2] + 0.6 * co[:, 1] + 3 * np.abs(co[:, 0]) if what == "chin" else co[:, 0])
        return Vector(self._points(M, "body", at[i : i + 1])[0])

    def _eyes(self, q):
        """The point between the eyes in a pose."""
        c = [v.co for v in self.parts["eyes"].data.vertices] if "eyes" in self.parts else [self.rest[P + "Head"] @ Vector((0, 0.09, 0))]
        return self._solve(q)[P + "Head"] @ self.rest[P + "Head"].inverted() @ (sum(c, Vector()) / len(c))

    def _look(self, q, to, most=(62, 60)):
        """Turns the head until the face is towards a point in the person's own space; the last degrees are left to the eyes."""
        for _ in range(3):
            d = (to - self._eyes(q)).normalized()
            f = (self._solve(q)[P + "Head"].to_3x3() @ self.rest[P + "Head"].to_3x3().inverted()) @ Vector((0, -1, 0))
            pitch, yaw = math.degrees(math.asin(f.z) - math.asin(d.z)), math.degrees(math.atan2(d.x, -d.y) - math.atan2(f.x, -f.y))
            p, r, y = q["head"]
            q = {**q, "head": (max(-most[0], min(30.0, p + pitch + 5)), r, max(-most[1], min(most[1], y + yaw)))}
        return q

    def _gaze(self, to=None, down=0.0):
        """Turns the eyes in the head: towards a point in the world, or down by some degrees."""
        eyes = self.parts["eyes"]
        if not hasattr(self, "_ahead"):
            self._ahead = eyes.data
        eyes.data = self._ahead.copy()
        back = to and (self.rig.matrix_world @ self.rig.pose.bones[P + "Head"].matrix @ self.rest[P + "Head"].inverted()).inverted() @ to
        for sign in (-1, 1):
            verts = [v for v in eyes.data.vertices if sign * v.co.x > 0]
            if verts:
                centre = Vector([(min(v.co[i] for v in verts) + max(v.co[i] for v in verts)) / 2 for i in range(3)])
                turn = Matrix.Rotation(math.radians(down), 3, "X")
                if to:
                    d = back - centre
                    turn = Matrix.Rotation(max(-0.45, min(0.45, math.atan2(d.x, -d.y))), 3, "Z") @ Matrix.Rotation(-max(-0.28, min(0.3, math.atan2(d.z, math.hypot(d.x, d.y)))), 3, "X")
                for v in verts:
                    v.co = centre + turn @ (v.co - centre)

    def _cover(self, clothes):
        """Takes away the skin under the clothes, so that none of it comes through a fold. Skin is under a garment
        when it looks at the inside of it: an arm that hangs beside the trousers looks at the outside."""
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
        head = body.vertex_groups.get(P + "Head")
        tucked = set()  # the fingers of a hand that is pushed under the other arm would come out of its sleeve
        if self.pose == "arms crossed" and getattr(self, "held", None):
            sides = [name for k, name in (("hand_l", "LeftHand"), ("hand_r", "RightHand")) if self.held[k]["on"] == "body"]
            tucked = {g.index for g in body.vertex_groups for name in sides if g.name.startswith(P + name) and g.name != P + name}

        def inside(tree, start, way, reach, n):
            hit, no, _, _ = tree.ray_cast(start, way, reach)
            return hit is not None and no.dot(n) > 0

        for v in me.vertices:
            if head and any(g.group == head.index and g.weight > 0.2 for g in v.groups):
                continue  # the chin can look straight down onto the collar
            if tucked and sum(g.weight for g in v.groups if g.group in tucked) > 0.4:
                under.add(v.index)
                continue
            for t in trees:
                if inside(t, v.co - v.normal * 0.004, v.normal, 0.09, v.normal) or inside(t, v.co, -v.normal, 0.03, v.normal):  # some garments lie a little inside the skin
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

    def drape(self):
        """Lets the clothes fall, once, for a moment that is held; see cloth.py."""
        cloth.drape(self)
        self._cover([o for k, o in self.parts.items() if k.startswith("cloth")])

    def head(self):
        """Where the head is, in the world, for cameras and lamps."""
        bpy.context.view_layer.update()
        return self.rig.matrix_world @ (self.rig.pose.bones[P + "Head"].matrix @ Vector((0, 0.09, 0)))

    def eye_focus(self, eye):
        """The near eye in a profile, both in a frontal view. Use the posed eyes, even with a bowed head."""
        head = self.head()
        eyes = self.parts.get("eyes")
        if eyes:
            ev = eyes.evaluated_get(bpy.context.evaluated_depsgraph_get())
            # The two eyes share one mesh. Split in rest space, before a turn of the head.
            if len(ev.data.vertices) == len(eyes.data.vertices):
                pair = [[], []]
                for a, b in zip(eyes.data.vertices, ev.data.vertices):
                    pair[int(a.co.x > 0)].append(ev.matrix_world @ b.co)
                if all(pair):
                    a, b = sorted((sum(ps, Vector()) / len(ps) for ps in pair), key=lambda p: (p - eye).length)
                    return a.lerp(b, 0.25) + (eye - a).normalized() * 0.008
        return head + (eye - head).normalized() * 0.09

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
        return _hand(tuple(w), (sx * 0.3, 1, 0), (-sx, 0.1, 0), tuple(d), "cupped" if run else "relaxed")

    pose = {
        "hips": (sway, 0, bob), "hips_rot": (6 if run else 2, 2.2 * math.sin(a + 0.4), -6 * math.cos(a)), "spine": (9 if run else 3, -2 * math.sin(a + 0.4), 11 * math.cos(a)),
        "head": (0, 0, -4 * math.cos(a)), "fixed": True, "seat": 0.0, "foot_l": foot(ph, 1), "foot_r": foot(ph + 0.5, -1), "hand_l": arm(1, -swing), "hand_r": arm(-1, swing),
    }
    if carry:
        for h in ("hand_l", "hand_r"):
            pose[h] = dict(POSES[carry][h], at=tuple(x * k for x in POSES[carry][h]["at"]))
    return pose


_homes = {}


def _library(cast, file=None):
    if not file and cast not in CAST:
        raise KeyError(f"no person called '{cast}'; known: {', '.join(CAST)}")
    name = file or "person_" + cast
    if name in _homes and _homes[name].name in bpy.data.collections:
        return _homes[name]
    path = file or os.path.join(os.path.abspath(LIBRARY), cast + ".blend")
    if not os.path.exists(path):
        raise FileNotFoundError(f"{path} is missing: build it with make_people.py")
    with bpy.data.libraries.load(path) as (src, dst):
        dst.collections = [next(c for c in src.collections if c.startswith("person_"))]
    _homes[name] = dst.collections[0]
    log(f"person loaded: {cast}")
    return _homes[name]


def forget():
    _homes.clear()


def meet(people):
    """Two people who face each other look each other in the eyes, unless their pose has them look elsewhere."""
    bpy.context.view_layer.update()
    for a in people:
        if a.pose in ELSEWHERE or getattr(a, "expression", None) == "eyes down" or "eyes" not in a.parts:
            continue
        back = a.rig.matrix_world.inverted()
        seen = [(d, b) for b in people if b is not a for d in [back @ b.head()] if -3.0 < d.y < -0.4 and abs(d.x) < -0.7 * d.y]
        if seen:
            b = min(seen, key=lambda x: x[0].length)[1]
            to = b.rig.matrix_world @ b._eyes(b.held)
            a.held = a._look(a.held, back @ to)
            a.set(a.held)
            bpy.context.view_layer.update()
            a._gaze(to)


HOLDS = {"look at paper": "paper", "phone": "phone", "write": "pen", "carry box": "box"}
