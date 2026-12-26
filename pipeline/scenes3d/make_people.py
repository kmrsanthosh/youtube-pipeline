"""Builds library/people/<id>.blend: the studio's cast. Lifelike, clothed, rigged people who are nobody.

Only needed to change the cast; the library is part of the project and the pipeline just loads it.
Needs the free MPFB add-on (extensions.blender.org/add-ons/mpfb) enabled in the Blender profile, with
the MakeHuman asset packs (system assets, suits01, shirts01, pants01, hats01, glasses01) in its data folder.
What MakeHuman exports is CC0, and only assets whose own file says CC0 are used: `allowed()` refuses others.
Faces come from random numbers and a skin made from many people: nobody's likeness.

  BLENDER_USER_RESOURCES=<profile> blender -b --python make_people.py -- <done.json> library/people [id ...]
"""
import glob
import json
import os
import random
import re
import sys
import tempfile
import traceback

import addon_utils
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# id: man, age (0.5 is 25 years, 1 is 90), build, height, people (asian, caucasian, african), skin, clothes, hair, hair colour, …
M, W = 1, 0
CAST = {
    "exec_navy": dict(sex=M, age=0.70, muscle=0.5, weight=0.58, height=0.58, race=(0, 1, 0), skin="middleage_caucasian_male", wear=["toigo_male_suit_3"], hair="short02", melanin=0.62, grey=0.25, brow="eyebrow012", eye="brown", seed=5),
    "exec_pinstripe": dict(sex=M, age=0.84, muscle=0.45, weight=0.68, height=0.52, race=(0, 1, 0), skin="old_caucasian_male", wear=["toigo_male_double-breasted_suit"], hair="short04", melanin=0.7, grey=0.8, brow="eyebrow009", eye="grey", seed=11),
    "exec_charcoal": dict(sex=M, age=0.66, muscle=0.58, weight=0.52, height=0.57, race=(0, 0, 1), skin="middleage_african_male", wear=["male_elegantsuit01"], hair="afro01", melanin=0.97, grey=0.08, brow="eyebrow008", eye="brown", seed=17, crop=0.35),
    "exec_brown": dict(sex=M, age=0.72, muscle=0.5, weight=0.55, height=0.54, race=(1, 0, 0), skin="middleage_asian_male", wear=["toigo_male_suit_tie_and_jacket"], hair="short04", melanin=0.95, grey=0.12, brow="eyebrow008", eye="brown", tint=(0.5, 0.9, 0.9), seed=23),
    "man_shirt": dict(sex=M, age=0.56, muscle=0.55, weight=0.47, height=0.58, race=(0.15, 0.85, 0), skin="young_caucasian_male2", wear=["male_casualsuit01"], hair="short02", melanin=0.75, brow="eyebrow012", eye="green", seed=29),
    "man_jacket": dict(sex=M, age=0.68, muscle=0.6, weight=0.58, height=0.6, race=(0, 1, 0), skin="middleage_caucasian_male", wear=["male_casualsuit05"], hair="short01", melanin=0.55, grey=0.3, brow="eyebrow009", eye="blue", beard=0.8, seed=31),
    "clerk": dict(sex=M, age=0.54, muscle=0.45, weight=0.44, height=0.5, race=(0, 0, 1), skin="young_african_male", wear=["male_casualsuit03"], hair="afro01", melanin=0.97, brow="eyebrow008", eye="brown", seed=37, crop=0.45, glasses="spamrakuen_tbm_glasses_frames_01"),
    "worker": dict(sex=M, age=0.66, muscle=0.72, weight=0.58, height=0.6, race=(0, 1, 0), skin="middleage_caucasian_male", wear=["male_worksuit01"], hair="short01", melanin=0.7, grey=0.1, brow="eyebrow009", eye="brownlight", tint=(0.5, 0.7, 0.55), beard=1.0, seed=41),
    "worker_young": dict(sex=M, age=0.53, muscle=0.62, weight=0.48, height=0.55, race=(1, 0, 0), skin="young_asian_male", wear=["male_worksuit01"], hair="short02", melanin=0.95, brow="eyebrow012", eye="brown", tint=(0.52, 0.45, 0.7), seed=43),
    "old_man": dict(sex=M, age=0.92, muscle=0.38, weight=0.5, height=0.5, race=(0, 1, 0), skin="old_caucasian_male", wear=["toigo_fisherman_sweater", "toigo_wool_pants"], hair="short01", melanin=0.75, grey=0.88, brow="eyebrow009", eye="blue", tint=(0.5, 0.35, 0.5), seed=47, crop=0.46),
    "detective": dict(sex=M, age=0.70, muscle=0.5, weight=0.5, height=0.58, race=(0, 1, 0), skin="middleage_caucasian_male", wear=["toigo_male_suit_tie_and_jacket"], hair="short04", melanin=0.8, brow="eyebrow008", eye="grey", hat="fedora01", tint=(0.5, 0.75, 0.75), beard=0.7, seed=53),
    "woman_suit": dict(sex=W, age=0.62, muscle=0.5, weight=0.48, height=0.56, race=(0, 1, 0), skin="middleage_caucasian_female", wear=["toigo_female_suit"], hair="toigo_blunt_bob", melanin=0.6, brow="eyebrow001", eye="bluegreen", seed=59),
    "woman_trousers": dict(sex=W, age=0.64, muscle=0.5, weight=0.52, height=0.6, race=(0, 0, 1), skin="middleage_african_female", wear=["toigo_female_double-breasted_suit"], hair="afro01", melanin=0.97, brow="eyebrow004", eye="brown", seed=61, crop=0.8),
    "woman_cream": dict(sex=W, age=0.54, muscle=0.5, weight=0.45, height=0.55, race=(1, 0, 0), skin="young_asian_female", wear=["toigo_female_suit_2"], hair="long01", melanin=0.95, brow="eyebrow004", eye="brown", tint=(0.32, 0.22, 1.05), seed=67),
    "woman_blouse": dict(sex=W, age=0.57, muscle=0.5, weight=0.48, height=0.52, race=(0, 1, 0), skin="young_caucasian_female", wear=["female_elegantsuit01"], hair="braid01", melanin=0.6, brow="eyebrow001", eye="brownlight", seed=71, crop=0.75),
    "old_woman": dict(sex=W, age=0.90, muscle=0.4, weight=0.55, height=0.46, race=(0, 1, 0), skin="old_caucasian_female", wear=["female_elegantsuit01"], hair="ponytail01", melanin=0.8, grey=0.85, brow="eyebrow004", eye="blue", tint=(0.5, 0.6, 0.6), seed=73),
}
# What a face says, as muscles pulled: from MakeHuman's own units
BOTH = lambda name, w: {name.replace("*", "left"): w, name.replace("*", "right"): w}
FACES = {
    "stern": {**BOTH("eyebrows-*-down", 0.55), **BOTH("eye-*-slit", 0.3), "mouth-compression": 0.45, "mouth-depression": 0.2},
    "worried": {**BOTH("eyebrows-*-inner-up", 0.8), **BOTH("eye-*-opened-up", 0.15), "mouth-depression": 0.4, "mouth-parling": 0.15},
    "tired": {**BOTH("eye-*-closure", 0.42), **BOTH("eyebrows-*-inner-up", 0.25), "mouth-depression": 0.25},
    "eyes down": {**BOTH("eye-*-closure", 0.62), **BOTH("eyebrows-*-down", 0.2), "mouth-compression": 0.15},
    "slight smile": {"mouth-corner-puller": 0.42, **BOTH("eye-*-slit", 0.25), **BOTH("eyebrows-*-up", 0.1)},
    "shocked": {**BOTH("eye-*-opened-up", 0.7), **BOTH("eyebrows-*-up", 0.7), "mouth-open": 0.3},
}
ODD = ["asym-brown-1", "asym-brown-2", "asym-cheek-1", "asym-cheek-2", "asym-eye-1", "asym-eye-3", "asym-eye-5", "asym-jaw-1", "asym-jaw-2", "asym-mouth-1", "asym-mouth-2", "asym-nose-1", "asym-nose-3", "asym-temple-1", "asym-top-1"]
SHAPE = [("head-square", "head-oval"), ("head-rectangular", "head-round"), ("chin-prominent-incr", "chin-prominent-decr"), ("chin-width-incr", "chin-width-decr"), ("head-fat-incr", "head-fat-decr"), ("nose-hump-incr", "nose-hump-decr"), ("nose-width1-incr", "nose-width1-decr"), ("nose-scale-vert-incr", "nose-scale-vert-decr"), ("chin-jaw-drop-incr", "chin-jaw-drop-decr")]
TEX = 2048


def allowed(path):
    """True when an asset's own file says it is CC0."""
    with open(path, encoding="utf-8", errors="ignore") as fh:
        head = fh.read(3000)
    return bool(re.search(r"CC[-_ ]?0", head)) and not re.search(r"AGPL|CC[-_ ]?BY", head, re.I)


def main(out, only):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable("cycles", default_set=True)
    addon_utils.enable("io_anim_bvh")
    addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.locationservice import LocationService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService

    from studio import cloth, flesh, hair

    data = LocationService.get_user_data()
    targets = LocationService.get_mpfb_data("targets")
    os.makedirs(out, exist_ok=True)
    made = {}
    for name in only or CAST:
        for block in (bpy.data.objects, bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images, bpy.data.hair_curves, bpy.data.collections):
            for x in list(block):
                block.remove(x)
        c = CAST[name]
        rnd = random.Random(c["seed"])
        kin = ("asian", "caucasian", "african")[max(range(3), key=lambda i: c["race"][i])]

        def asset(folder, which, ext="*.mhclo"):
            f = sorted(glob.glob(os.path.join(data, folder, which, ext)))[0]
            if ext == "*.mhclo" and not allowed(f):
                raise PermissionError(f"{which} is not CC0")
            return f

        m = TargetService.get_default_macro_info_dict()
        m.update(gender=c["sex"], age=c["age"], muscle=c["muscle"], weight=c["weight"], height=c["height"], proportions=0.72)
        m["race"] = dict(zip(("asian", "caucasian", "african"), map(float, c["race"])))
        body = HumanService.create_human(macro_detail_dict=m)
        body.name = name

        def pull(target, w):
            found = glob.glob(os.path.join(targets, "**", target + ".target.gz"), recursive=True)
            found = [f for f in found if kin in f.replace("\\", "/").split("/")] or found
            if not found:
                print("no such shape:", target)
                return
            TargetService.load_target(body, found[0], weight=w, name=target)

        for a in rnd.sample(ODD, 8):  # no face is the same on both sides
            pull(f"{a}-{rnd.choice('lr')}", rnd.uniform(0.2, 0.55))
        for more, less in SHAPE:
            w = rnd.gauss(0, 0.32)
            pull(more if w > 0 else less, min(0.65, abs(w)))
        units = sorted({u for f in FACES.values() for u in f})
        for u in units:
            pull(u, 0.0)
        rig = HumanService.add_builtin_rig(body, "mixamo")
        parts = {"body": body}
        want = [("Eyes", "eyes", "high-poly", "eyes"), ("Eyebrows", "eyebrows", c["brow"], "brows"), ("Eyelashes", "eyelashes", "eyelashes03" if c["sex"] else "eyelashes01", "lashes")]
        want += [("Clothes", "clothes", w, f"cloth{i}") for i, w in enumerate(c["wear"])]
        want += [("Clothes", "clothes", "shoes03" if c["sex"] else "toigo_ballet_flats", "shoes"), ("Hair", "hair", c["hair"], "hair")]
        want += [("Clothes", "clothes", c[k], k) for k in ("hat", "glasses") if c.get(k)]
        for kind, folder, which, part in want:
            parts[part] = HumanService.add_mhclo_asset(asset(folder, which), body, asset_type=kind, subdiv_levels=0)
        coll = bpy.data.collections.new("person_" + name)
        bpy.context.scene.collection.children.link(coll)
        faces = expressions(body, parts, FACES, HumanService, TargetService)
        for part, o in parts.items():
            freeze(o, rig, 2 if part in ("body", "eyes") else 1 if len(o.data.vertices) < 16000 else 0, faces.get(part))
            o.name = f"{name}.{part}"
            move(o, coll)
        eyes = parts["eyes"].data.vertices
        eye_line = sum((v.co for v in eyes), Vector()) / len(eyes)
        for part, o in parts.items():
            o.data.materials.clear()
            if part == "body":
                flesh.zones(o.data, parts["eyes"].data, rig.data.bones)
                mat = flesh.skin(sorted(glob.glob(os.path.join(data, "skins", c["skin"], "*.png")))[0], c["age"], c.get("beard", 0.35 if c["sex"] and c["age"] > 0.55 else 0.0), dark=bool(c["race"][2]), veins=c["sex"] * c["muscle"] + max(0.0, c["age"] - 0.7))
                if mat["beard"]:
                    flesh.jaw(o.data, eye_line)
            elif part == "eyes":
                mat = flesh.eye(os.path.join(data, "eyes", "materials", c["eye"] + "_eye.png"))
            elif part in ("brows", "lashes"):
                mat = flesh.card(asset("eyebrows", c["brow"], "*.png") if part == "brows" else asset("eyelashes", "eyelashes03" if c["sex"] else "eyelashes01", "*.png"), 1.0 if part == "brows" else 0.45 if c["sex"] else 0.8, c.get("grey", 0) * 0.5 if part == "brows" else 0)
            elif part == "shoes":
                mat = flesh.leather()
            else:
                which = next(w for _, _, w, p in want if p == part)
                files = glob.glob(os.path.join(data, "hair" if part == "hair" else "clothes", which, "*.png"))
                base = next(f for f in sorted(files, key=lambda f: ("diff" not in f.lower(), f)) if not re.search(r"norm|nrm|bump|spec|_ao", os.path.basename(f), re.I))
                nor = next((f for f in files if re.search(r"norm|nrm", os.path.basename(f), re.I)), None)
                bump = next((f for f in files if re.search(r"bump", os.path.basename(f), re.I)), None)
                if part == "hair":
                    style = c["hair"]
                    if style.startswith("short") and c["age"] > 0.7:
                        hair.recede(o.data, eye_line, c["age"])
                    if style == "braid01":
                        hair.lift(o.data, eye_line)
                    hair.trim(o.data, eye_line.z - (0.09 if style.startswith("short") else 0.27), eye_line.z + (0.06 if c.get("hat") else 1))
                    if c.get("crop"):  # close to the head
                        squash(o, body, c["crop"])
                    hair.clear(o.data, body)
                    bpy.context.view_layer.update()
                    if style.startswith("afro"):
                        st = hair.coils(o, body, c["seed"], f"{name}.strands")
                    else:
                        kind = "swept" if style == "short04" else "short" if style.startswith("short") else "tied" if style == "ponytail01" else "long"
                        st = hair.strands(o, bpy.data.images.load(base, check_existing=True), kind, body, [parts[p] for p in parts if p.startswith("cloth")], c["seed"], f"{name}.strands")
                    hair.settle(o, body, "mixamorig:Head")
                    mat = flesh.cap(base, c["melanin"], c.get("grey", 0), not style.startswith(("short", "afro", "pony")))
                    st.data.materials.append(hair.shade(c["melanin"], c.get("grey", 0)))
                    coll.objects.link(st)
                    world = st.matrix_world.copy()
                    st.parent, st.parent_type, st.parent_bone = rig, "BONE", "mixamorig:Head"
                    bpy.context.view_layer.update()
                    st.matrix_world = world
                elif part == "glasses":
                    mat = flesh.plastic()
                else:
                    mat = flesh.wool(base, nor, bump, c.get("tint") if part.startswith("cloth") else (0.5, 0.3, 0.35), cloth.kind(name, part) if part.startswith("cloth") else "suit")
            o.data.materials.append(mat)
        rig.name = rig.data.name = name + ".rig"
        move(rig, coll)
        tmp = tempfile.mkdtemp(prefix="people-")
        shrink(tmp)
        path = os.path.join(out, name + ".blend")
        bpy.data.libraries.write(path, {coll}, compress=True)
        made[name] = {"mb": round(os.path.getsize(path) / 1e6, 1), "hairs": len(coll.objects[f"{name}.strands"].data.curves), "parts": {p: len(o.data.vertices) for p, o in parts.items()}}
        print(name, made[name], flush=True)
    return made


def expressions(body, parts, faces, HumanService, TargetService):
    """Where every point of the face goes for each expression: {part: {expression: coordinates}}."""
    out = {}
    follow = [p for p in ("body", "brows", "lashes") if p in parts]
    for face in (None, *faces):
        for u in {x for f in faces.values() for x in f}:
            TargetService.set_target_value(body, u, faces[face].get(u, 0.0) if face else 0.0)
        HumanService.refit(body)
        for p in follow:
            out.setdefault(p, {})[face] = [v.co.copy() for v in shape(parts[p]).vertices]
    for u in {x for f in faces.values() for x in f}:
        TargetService.set_target_value(body, u, 0.0)
    HumanService.refit(body)
    return out


def shape(o):
    """The mesh of an object with its shapes and masks, but not its pose or smoothing."""
    for mod in o.modifiers:
        if mod.type in ("ARMATURE", "SUBSURF"):
            mod.show_viewport = mod.show_render = False
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)


def squash(cards, body, k):
    """Brings a head of hair closer to the skull, for a short cut."""
    from mathutils.bvhtree import BVHTree

    tree = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices for p in body.data.polygons])
    for v in cards.data.vertices:
        v.co = tree.find_nearest(v.co)[0].lerp(v.co, k)


def move(o, coll):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    coll.objects.link(o)


def freeze(o, rig, subdiv, faces=None):
    """Bakes shape and masks into the mesh; leaves the armature, a render subdivision and the expressions."""
    me = shape(o)
    bones = {b.name for b in rig.data.bones}
    names = [g.name for g in o.vertex_groups]
    o.modifiers.clear()
    if o.data.shape_keys:
        o.shape_key_clear()
    o.data = me
    if [g.name for g in o.vertex_groups] != names:
        o.vertex_groups.clear()
        for n in names:
            o.vertex_groups.new(name=n)
    for g in list(o.vertex_groups):
        if g.name not in bones:
            o.vertex_groups.remove(g)
    if faces:
        o.shape_key_add(name="Basis", from_mix=False)
        for face, co in faces.items():
            if face and len(co) == len(me.vertices):
                k = o.shape_key_add(name=face, from_mix=False)
                k.value = 0.0  # Blender 5 adds them switched on
                for i, (a, b) in enumerate(zip(faces[None], co)):
                    if (a - b).length > 1e-6:
                        k.data[i].co = me.vertices[i].co + (b - a)
    arm = o.modifiers.new("Armature", "ARMATURE")
    arm.object = rig
    if subdiv:
        s = o.modifiers.new("Subdivision", "SUBSURF")
        s.levels, s.render_levels = 0, subdiv
    o.parent = rig
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))


def shrink(tmp):
    """Textures no larger than needed, JPEG where there is no transparency, packed into the library."""
    for im in list(bpy.data.images):
        if not im.users or im.size[0] == 0 or im.packed_file:
            continue
        alpha = im.depth == 32 and min(im.pixels[3::4][::7]) < 0.98  # many files carry an unused channel
        most = 1024 if alpha else TEX
        k = min(1.0, most / max(im.size))
        if k < 1:
            im.scale(int(im.size[0] * k), int(im.size[1] * k))
        path = os.path.join(tmp, f"{abs(hash(im.name))}.{'png' if alpha else 'jpg'}")
        im.file_format = "PNG" if alpha else "JPEG"
        im.save(filepath=path, quality=92)
        im.filepath = path
        im.reload()
        im.pack()
        im.filepath = "//" + os.path.basename(path)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1 :]
    try:
        r = {"ok": True, "made": main(os.path.abspath(a[1]), a[2:])}
    except Exception:
        r = {"ok": False, "error": traceback.format_exc()[-1800:]}
    with open(a[0], "w", encoding="utf-8") as fh:
        json.dump(r, fh)
