"""Geometry Nodes groups the studio reuses. Every one takes a seed and gives the same result each
time, and is an ordinary node group in the saved .blend, so it can be opened and tuned by hand.

  Scatter    plants, stones or debris over a surface, by density, slope, height and patches
  Place      buildings, trees, lamps at given points, each with its own turn, size and kind
  Sway       a slow wind for whatever was scattered (rotation about each root)
  Grow line  a route or cable that draws itself along a curve
"""
import bmesh
import bpy

from .core import new_object


class G:
    """Builds a Geometry Nodes tree with little ceremony."""

    def __init__(self, name):
        self.t = bpy.data.node_groups.new(name, "GeometryNodeTree")
        self.t.is_modifier = True
        self.sock = {}
        self.input("Geometry", "NodeSocketGeometry")
        self.t.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
        self.i, self.o = self.t.nodes.new("NodeGroupInput"), self.t.nodes.new("NodeGroupOutput")

    def input(self, name, kind="NodeSocketFloat", default=None):
        s = self.t.interface.new_socket(name, in_out="INPUT", socket_type=kind)
        if default is not None:
            s.default_value = default
        self.sock[name] = s.identifier
        return s

    def arg(self, name):
        return self.i.outputs[name]

    def n(self, kind, props=None, **inputs):
        node = self.t.nodes.new(kind)
        for k, v in (props or {}).items():
            setattr(node, k, v)
        for k, v in inputs.items():
            self.put(self.pick(node, k.replace("_", " ")), v)
        return node

    @staticmethod
    def pick(node, name):
        """The socket of that name that is in use: nodes keep hidden ones for other data types."""
        found = [s for s in node.inputs if s.name == name]
        return next((s for s in found if s.enabled), found[0]) if found else node.inputs[int(name[1:])]

    def put(self, sock, v):
        if isinstance(v, bpy.types.Node):
            v = next(o for o in v.outputs if o.enabled)
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif v is not None:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        m = self.t.nodes.new("ShaderNodeMath")
        m.operation, m.use_clamp = op, clamp
        self.put(m.inputs[0], a)
        self.put(m.inputs[1], b)
        return m.outputs[0]

    def random(self, lo, hi, seed, kind="FLOAT", salt=0):
        r = self.t.nodes.new("FunctionNodeRandomValue")
        r.data_type = kind
        ins = [s for s in r.inputs if s.enabled]
        self.put(next(s for s in ins if s.name == "Min"), lo)
        self.put(next(s for s in ins if s.name == "Max"), hi)
        self.put(next(s for s in ins if s.name == "Seed"), self.math("ADD", seed, salt))
        return next(o for o in r.outputs if o.enabled)

    def named(self, name, kind="FLOAT"):
        a = self.t.nodes.new("GeometryNodeInputNamedAttribute")
        a.data_type = kind
        a.inputs["Name"].default_value = name
        return next(o for o in a.outputs if o.enabled and o.name == "Attribute")


def modifier(obj, group, **values):
    """Adds a node group as a modifier and sets its inputs by their names."""
    m = obj.modifiers.new(group.name, "NODES")
    m.node_group = group
    ids = {s.name: s.identifier for s in group.interface.items_tree if s.item_type == "SOCKET" and s.in_out == "INPUT"}
    for k, v in values.items():
        i = ids[k.replace("_", " ")]
        try:
            getattr(m.properties.inputs, i).value = v  # Blender 5.2 and later
        except AttributeError:
            m[i] = v
    return m


def scatter_group():
    if "Scatter" in bpy.data.node_groups:
        return bpy.data.node_groups["Scatter"]
    g = G("Scatter")
    for name, kind, d in (("Surface", "NodeSocketObject", None), ("Things", "NodeSocketCollection", None), ("Density", "NodeSocketFloat", 1.0), ("Spacing", "NodeSocketFloat", 0.2), ("Seed", "NodeSocketInt", 0),
                          ("Smallest", "NodeSocketFloat", 0.7), ("Largest", "NodeSocketFloat", 1.3), ("Steepest", "NodeSocketFloat", 0.75), ("Lowest", "NodeSocketFloat", -1000.0), ("Highest", "NodeSocketFloat", 1000.0),
                          ("Patch Size", "NodeSocketFloat", 0.1), ("Patches", "NodeSocketFloat", 0.0), ("Lean", "NodeSocketFloat", 0.06), ("Wind", "NodeSocketFloat", 0.0), ("Keep Clear", "NodeSocketFloat", 0.0)):
        g.input(name, kind, d)
    A = g.arg
    src = g.n("GeometryNodeObjectInfo", {"transform_space": "RELATIVE"}, Object=A("Surface")).outputs["Geometry"]
    pos = g.n("ShaderNodeSeparateXYZ", Vector=g.t.nodes.new("GeometryNodeInputPosition").outputs[0])
    nor = g.n("ShaderNodeSeparateXYZ", Vector=g.t.nodes.new("GeometryNodeInputNormal").outputs[0])
    ok = g.math("MULTIPLY", g.math("GREATER_THAN", nor.outputs[2], A("Steepest")), g.math("MULTIPLY", g.math("GREATER_THAN", pos.outputs[2], A("Lowest")), g.math("LESS_THAN", pos.outputs[2], A("Highest"))))
    # Patches: things grow in groups with bare ground between, not evenly.
    nz = g.n("ShaderNodeTexNoise", Scale=A("Patch Size"), Detail=4.0)
    g.put(nz.inputs["Vector"], g.t.nodes.new("GeometryNodeInputPosition").outputs[0])
    mr = g.n("ShaderNodeMapRange")
    for i, v in enumerate((nz.outputs[0], 0.44, 0.60)):
        g.put(mr.inputs[i], v)
    patch = g.math("ADD", g.math("MULTIPLY", mr.outputs[0], A("Patches")), g.math("SUBTRACT", 1.0, A("Patches")), clamp=True)
    # A clearing about the origin, where the subject or the camera is.
    r2 = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", pos.outputs[0], pos.outputs[0]), g.math("MULTIPLY", pos.outputs[1], pos.outputs[1])))
    factor = g.math("MULTIPLY", g.math("MULTIPLY", ok, patch), g.math("GREATER_THAN", r2, A("Keep Clear")))
    d = g.t.nodes.new("GeometryNodeDistributePointsOnFaces")
    d.distribute_method = "POISSON"
    g.put(d.inputs["Mesh"], src)
    g.put(g.pick(d, "Distance Min"), A("Spacing"))
    g.put(g.pick(d, "Density Max"), A("Density"))
    g.put(g.pick(d, "Density Factor"), factor)
    g.put(g.pick(d, "Seed"), A("Seed"))
    things = g.n("GeometryNodeCollectionInfo", Collection=A("Things"), Separate_Children=True, Reset_Children=True)
    lean = g.math("MULTIPLY", A("Lean"), 1.0)
    t = g.t.nodes.new("GeometryNodeInputSceneTime").outputs["Seconds"]
    phase = g.random(0.0, 6.28, A("Seed"), salt=9)
    gust = g.math("MULTIPLY", g.math("SINE", g.math("ADD", g.math("MULTIPLY", t, 1.7), g.math("ADD", phase, g.math("MULTIPLY", pos.outputs[0], 0.25)))), A("Wind"))
    rot = g.n("ShaderNodeCombineXYZ", X=g.math("ADD", g.math("MULTIPLY", g.random(-1.0, 1.0, A("Seed"), salt=1), lean), gust), Y=g.math("MULTIPLY", g.random(-1.0, 1.0, A("Seed"), salt=2), lean), Z=g.random(0.0, 6.2832, A("Seed"), salt=3))
    inst = g.n("GeometryNodeInstanceOnPoints", Points=d.outputs["Points"], Instance=things, Pick_Instance=True)
    g.put(inst.inputs["Rotation"], rot)
    g.put(inst.inputs["Scale"], g.random(A("Smallest"), A("Largest"), A("Seed"), salt=4))
    g.put(g.o.inputs[0], inst)
    return g.t


def scatter(name, surface, things, coll=None, **values):
    """things: a collection, or master objects to pick from at random."""
    o = new_object(name, bpy.data.meshes.new(name), coll)
    c = things if isinstance(things, bpy.types.Collection) else pool(name, things)
    modifier(o, scatter_group(), Surface=surface, Things=c, **values)
    return o


def pool(name, objs):
    """A hidden collection of originals for instancing."""
    c = bpy.data.collections.new(name + " originals")
    for o in objs:
        c.objects.link(o)
    return c


def place_group():
    if "Place" in bpy.data.node_groups:
        return bpy.data.node_groups["Place"]
    g = G("Place")
    g.input("Things", "NodeSocketCollection")
    things = g.n("GeometryNodeCollectionInfo", Collection=g.arg("Things"), Separate_Children=True, Reset_Children=True)
    inst = g.n("GeometryNodeInstanceOnPoints", Points=g.arg("Geometry"), Instance=things, Pick_Instance=True)
    g.put(g.pick(inst, "Instance Index"), g.named("kind", "INT"))
    g.put(inst.inputs["Rotation"], g.n("ShaderNodeCombineXYZ", Z=g.named("turn")))
    g.put(inst.inputs["Scale"], g.named("size", "FLOAT_VECTOR"))
    g.put(g.o.inputs[0], inst)
    return g.t


def place_many(name, things, points, coll=None):
    """points: [(x, y, z, turn in radians, size or (sx, sy, sz), which thing)]. Each thing's mesh is
    in memory once however many times it stands in the scene."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([p[:3] for p in points], [], [])
    for attr, kind, vals in (("turn", "FLOAT", [p[3] for p in points]), ("kind", "INT", [int(p[5]) for p in points])):
        me.attributes.new(attr, kind, "POINT").data.foreach_set("value", vals)
    size = [x for p in points for x in (p[4] if isinstance(p[4], (tuple, list)) else (p[4],) * 3)]
    me.attributes.new("size", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", size)
    o = new_object(name, me, coll)
    # Collection Info sorts by name, so the originals are numbered.
    for i, t in enumerate(things):
        t.name = f"{name} {i:03d}"
    modifier(o, place_group(), Things=pool(name, things))
    return o


def line_group():
    if "Grow line" in bpy.data.node_groups:
        return bpy.data.node_groups["Grow line"]
    g = G("Grow line")
    for name, d in (("Radius", 0.01), ("Start", 0.0), ("End", 1.0)):
        g.input(name, "NodeSocketFloat", d)
    g.input("Material", "NodeSocketMaterial")
    trim = g.n("GeometryNodeTrimCurve", Curve=g.arg("Geometry"))
    g.put(g.pick(trim, "Start"), g.arg("Start"))
    g.put(g.pick(trim, "End"), g.arg("End"))
    prof = g.n("GeometryNodeCurvePrimitiveCircle", Resolution=10, Radius=g.arg("Radius"))
    mesh = g.n("GeometryNodeCurveToMesh", Curve=trim, Profile_Curve=prof, Fill_Caps=True)
    g.put(g.o.inputs[0], g.n("GeometryNodeSetMaterial", Geometry=mesh, Material=g.arg("Material")))
    return g.t


def grow_line(name, points, radius, mat, first, last, coll=None, trail=None):
    """A line that draws itself between two frames. trail: the share of it that stays lit behind."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    o = new_object(name, cu, coll)
    m = modifier(o, line_group(), Radius=radius, Material=mat)
    ids = {s.name: s.identifier for s in line_group().interface.items_tree if s.item_type == "SOCKET" and s.in_out == "INPUT"}
    for f, v in ((first, 0.0), (last, 1.0)):
        _key(m, ids["End"], v, f)
        if trail:
            _key(m, ids["Start"], max(0.0, v - trail), f)
    return o


def _key(mod, ident, value, frame):
    try:
        s = getattr(mod.properties.inputs, ident)
        s.value = value
        s.keyframe_insert("value", frame=frame)
    except AttributeError:
        mod[ident] = value
        mod.id_data.keyframe_insert(f'modifiers["{mod.name}"]["{ident}"]', frame=frame)


def grid(name, size, cells, coll=None, height=None, mat=None):
    """A flat or shaped sheet: height(x, y) gives z."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=cells, y_segments=cells, size=size / 2)
    if height:
        for v in bm.verts:
            v.co.z = height(v.co.x, v.co.y)
    from . import geo

    return geo.from_bm(name, bm, mat, coll, angle=60)
