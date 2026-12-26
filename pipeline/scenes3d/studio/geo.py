"""Modelling: clean, bevelled geometry with UVs in metres, so a texture always has its true size."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

from .core import link, new_object, smooth


def uv_metres(obj):
    """Cube-projects UVs at one unit per metre in object space (including the object's scale)."""
    me = obj.data
    layer = me.uv_layers.active or me.uv_layers.new(name="UVMap")
    nv, nl, np_ = len(me.vertices), len(me.loops), len(me.polygons)
    if not nl:
        return obj
    co, vi = np.empty(nv * 3, np.float32), np.empty(nl, np.int32)
    no, tot = np.empty(np_ * 3, np.float32), np.empty(np_, np.int32)
    me.vertices.foreach_get("co", co)
    me.loops.foreach_get("vertex_index", vi)
    me.polygons.foreach_get("normal", no)
    me.polygons.foreach_get("loop_total", tot)
    c = (co.reshape(-1, 3) * np.array(obj.scale[:], np.float32))[vi]
    ax = np.repeat(np.abs(no.reshape(-1, 3)).argmax(1), tot)
    uv = np.where((ax == 0)[:, None], c[:, [1, 2]], np.where((ax == 1)[:, None], c[:, [0, 2]], c[:, [0, 1]]))
    layer.data.foreach_set("uv", uv.astype(np.float32).ravel())
    return obj


def from_bm(name, bm, mat=None, coll=None, loc=(0, 0, 0), rot=(0, 0, 0), angle=35, uv=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = new_object(name, me, coll, loc, rot)
    if uv:
        uv_metres(o)
    smooth(o, angle)
    if mat:
        me.materials.append(mat)
    return o


def bevel(obj, width=0.005, segments=2, angle=30):
    """Real edges catch light. A rounded edge with weighted normals keeps the faces flat."""
    b = obj.modifiers.new("Bevel", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = width, segments, "ANGLE", math.radians(angle)
    b.use_clamp_overlap = True
    w = obj.modifiers.new("Normals", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    return obj


def box(name, size, loc=(0, 0, 0), mat=None, coll=None, rot=(0, 0, 0), edge=0.004, base=True):
    """A box, loc at the middle of its base (base=True) or its centre."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if base:
        bmesh.ops.translate(bm, vec=(0, 0, size[2] / 2), verts=bm.verts)
    o = from_bm(name, bm, mat, coll, loc, rot)
    if edge:
        bevel(o, min(edge, min(size) * 0.3))
    return o


def cyl(name, r, h, loc=(0, 0, 0), mat=None, coll=None, rot=(0, 0, 0), r2=None, seg=48, edge=0.002, base=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if base:
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    o = from_bm(name, bm, mat, coll, loc, rot)
    if edge:
        bevel(o, edge)
    return o


def sphere(name, r, loc=(0, 0, 0), mat=None, coll=None, seg=40, squash=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=r)
    bmesh.ops.scale(bm, vec=squash, verts=bm.verts)
    return from_bm(name, bm, mat, coll, loc, angle=60)


def curve(points, n=6):
    """Rounds a coarse profile: a spline through the points. A repeated point stays a hard corner."""
    runs, run = [], [points[0]]
    for p in points[1:]:
        if p == run[-1]:
            runs.append(run)
            run = [p]
        else:
            run.append(p)
    runs.append(run)
    out = []
    for r in runs:
        if len(r) < 3:
            out += r if not out else r[1:] if out[-1] == r[0] else r
            continue
        q = [r[0], *r, r[-1]]
        for i in range(1, len(q) - 2):
            for k in range(n):
                t = k / n
                a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
                pt = tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t**3) for j in (0, 1))
                if not out or (abs(pt[0] - out[-1][0]) + abs(pt[1] - out[-1][1])) > 1e-6:
                    out.append((max(0.0, pt[0]), pt[1]))
        out.append(r[-1])
    return out


def lathe(name, profile, loc=(0, 0, 0), mat=None, coll=None, rot=(0, 0, 0), seg=64, angle=30, sweep=360.0):
    """Turns a profile [(radius, z), …] about the Z axis, as a lathe does. sweep < 360 leaves a cutaway."""
    bm = bmesh.new()
    full = sweep >= 359.99
    rings = []
    n = seg if full else seg + 1
    for r, z in profile:
        if r < 1e-6:
            v = bm.verts.new((0, 0, z))
            rings.append([v] * n)
        else:
            rings.append([bm.verts.new((r * math.cos(math.radians(sweep) * i / seg), r * math.sin(math.radians(sweep) * i / seg), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % n
            vs = []
            for v in (a[i], a[j], b[j], b[i]):
                if v not in vs:
                    vs.append(v)
            if len(vs) > 2:
                try:
                    bm.faces.new(vs)
                except ValueError:
                    pass
    if not full and len(profile) > 2:
        for i in (0, n - 1):
            vs = []
            for ring in rings:
                if ring[i] not in vs:
                    vs.append(ring[i])
            try:
                bm.faces.new(vs if i else vs[::-1])
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm(name, bm, mat, coll, loc, rot, angle)


def prism(name, outline, depth, loc=(0, 0, 0), mat=None, coll=None, rot=(0, 0, 0), edge=0.003, holes=(), angle=35):
    """Extrudes a flat outline [(x, y), …] along Z; holes: more outlines cut right through."""
    bm = bmesh.new()

    def ring(pts):
        vs = [bm.verts.new((x, y, 0)) for x, y in pts]
        return [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]

    edges = ring(outline)
    for h in holes:
        edges += ring(h)
    if holes:
        bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=True, edges=edges)
    else:
        bm.faces.new([e.verts[0] for e in edges])
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = from_bm(name, bm, mat, coll, loc, rot, angle)
    if edge:
        bevel(o, edge)
    return o


def tube(name, points, r, mat=None, coll=None, res=12, cyclic=False, smooth_path=True, fill=True):
    """A pipe, cable or string through points."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth, cu.bevel_resolution, cu.resolution_u, cu.use_fill_caps = r, max(1, res // 4), 12, fill
    sp = cu.splines.new("BEZIER" if smooth_path else "POLY")
    pts = sp.bezier_points if smooth_path else sp.points
    pts.add(len(points) - 1)
    for p, co in zip(pts, points):
        if smooth_path:
            p.co, p.handle_left_type, p.handle_right_type = co, "AUTO", "AUTO"
        else:
            p.co = (*co, 1)
    sp.use_cyclic_u = cyclic
    if mat:
        cu.materials.append(mat)
    return new_object(name, cu, coll)


def cable(name, a, b, sag, r=0.006, mat=None, coll=None, n=9):
    """A hanging wire between two points."""
    a, b = Vector(a), Vector(b)
    return tube(name, [a.lerp(b, i / (n - 1)) - Vector((0, 0, sag * 4 * (i / (n - 1)) * (1 - i / (n - 1)))) for i in range(n)], r, mat, coll)


def cut(obj, cutter, solver="EXACT"):
    """Subtracts the cutter from the object (a boolean), and hides the cutter."""
    m = obj.modifiers.new("Cut", "BOOLEAN")
    m.operation, m.object, m.solver = "DIFFERENCE", cutter, solver
    # Cut first, then round the edges the cut made.
    obj.modifiers.move(len(obj.modifiers) - 1, 0)
    cutter.hide_render = True
    cutter.display_type = "WIRE"
    cutter["cutter"] = True
    return obj


def text(name, s, size=0.2, depth=0.01, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, coll=None, align="CENTER", font=None):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = s, size, depth / 2, align, "CENTER"
    cu.bevel_depth = min(depth * 0.12, size * 0.01)
    if font:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    if mat:
        cu.materials.append(mat)
    return new_object(name, cu, coll, loc, rot)


def array(obj, count, step, coll=None):
    """Linked copies in a row: one mesh in memory however many there are."""
    out = [obj]
    for i in range(1, count):
        o = obj.copy()
        o.location = obj.location + Vector(step) * i
        link(o, coll or (obj.users_collection[0] if obj.users_collection else None))
        out.append(o)
    return out


def ring_of(obj, count, axis="Z", centre=(0, 0, 0), start=0.0):
    out = []
    c = Matrix.Translation(centre)
    for i in range(count):
        o = obj if i == 0 else link(obj.copy(), obj.users_collection[0])
        o.matrix_world = c @ Matrix.Rotation(start + 2 * math.pi * i / count, 4, axis) @ c.inverted() @ obj.matrix_basis if i else obj.matrix_basis
        out.append(o)
    return out


def join(objs, name=None):
    """One object from many, with their modifiers applied; keeps scenes light."""
    deps = bpy.context.evaluated_depsgraph_get()
    done = []
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), depsgraph=deps)
        me.transform(o.matrix_world)
        n = new_object(o.name + "_j", me, objs[0].users_collection[0])
        done.append(n)
    for o in objs:
        bpy.data.objects.remove(o)
    with bpy.context.temp_override(active_object=done[0], object=done[0], selected_objects=done, selected_editable_objects=done):
        bpy.ops.object.join()
    done[0].name = name or done[0].name
    return done[0]
