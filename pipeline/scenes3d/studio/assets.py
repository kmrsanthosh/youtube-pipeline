"""Free assets: finds, downloads, checks, caches and imports them, and keeps their licences.

Everything here is CC0 (public domain) from Poly Haven, fetched without an account. A file is only
accepted when its size and checksum match what the library publishes. The cache lives in
data/blender-assets; its `licences` folder has a note for every asset with its author and source page. When
an asset cannot be had (offline, withdrawn), the caller gets None and builds a procedural stand-in.
"""
import hashlib
import json
import os
import threading
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import bpy
from mathutils import Matrix, Vector

from .core import bbox, collection, log, smooth

AGENT = {"User-Agent": "blender-scene-studio/1.0 (procedural scene builder)"}
API = "https://api.polyhaven.com"
HOSTS = ("https://dl.polyhaven.org/", "https://api.polyhaven.com/")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "blender-assets"))
OFFLINE = False
LARGEST = 60e6  # bytes; some scanned trees are half a gigabyte, for no gain at film distance
MISSING = []
USED = {}
_models = {}


def configure(root=None, offline=False):
    global ROOT, OFFLINE
    ROOT = os.path.abspath(root) if root else ROOT
    OFFLINE = offline
    MISSING.clear()
    USED.clear()
    _models.clear()


def _get(url, timeout=60):
    if not url.startswith(HOSTS):
        raise ValueError(f"not a permitted asset host: {url}")
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=timeout) as r:
        return r.read()


def _json(name, url):
    """A small JSON answer, cached on disk."""
    path = os.path.join(ROOT, "index", name + ".json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    if OFFLINE:
        raise OSError(f"{name} is not in the cache and downloads are off")
    data = json.loads(_get(url))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.part"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh)
    _put(tmp, path)
    return data


def _fetch(item, dest):
    """Downloads one file unless a good copy is there. Checked by size and MD5."""
    if os.path.exists(dest) and os.path.getsize(dest) == item["size"]:
        return dest
    if OFFLINE:
        raise OSError(f"{os.path.basename(dest)} is not in the cache and downloads are off")
    data = _get(item["url"], 180)
    if len(data) != item["size"] or hashlib.md5(data).hexdigest() != item["md5"]:
        raise OSError(f"{os.path.basename(dest)} did not match its published checksum")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = f"{dest}.{os.getpid()}.{threading.get_ident()}.part"
    with open(tmp, "wb") as fh:
        fh.write(data)
    _put(tmp, dest)
    return dest


def _pick(sizes, want):
    order = ["1k", "2k", "4k", "8k", "16k"]
    have = [s for s in order if s in sizes]
    ok = [s for s in have if order.index(s) <= order.index(want)]
    return ok[-1] if ok else have[0]


def _record(kind, name, info):
    USED[name] = {
        "id": name,
        "kind": kind,
        "title": info.get("name", name),
        "authors": sorted(info.get("authors", {})),
        "source": f"https://polyhaven.com/a/{name}",
        "library": "Poly Haven",
        "license": "CC0 1.0",
        "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
    }
    # One small file per asset, so scenes that run side by side never write over each other.
    path = os.path.join(ROOT, "licences", name + ".json")
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.part"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(USED[name], fh, indent=1, sort_keys=True)
        _put(tmp, path)


def _put(tmp, path):
    """Moves a finished file into place. If another scene got there first, its copy is as good."""
    try:
        os.replace(tmp, path)
    except PermissionError:
        if not os.path.exists(path):
            raise
        os.remove(tmp)


def _try(kind, name, fn):
    try:
        out = fn()
        _record(kind, name, _json(f"info-{name}", f"{API}/info/{name}"))
        return out
    except Exception as e:  # offline or withdrawn: the scene goes on with a procedural stand-in
        MISSING.append({"kind": kind, "id": name, "error": f"{type(e).__name__}: {e}"[:200]})
        log(f"asset {name} not available ({e}); using a stand-in")
        return None


def texture_files(name, res="2k"):
    """{'diff','rough','nor','disp','metal','ao'} -> file, plus 'size' (metres covered), or None."""

    def go():
        files = _json(f"files-{name}", f"{API}/files/{name}")
        info = _json(f"info-{name}", f"{API}/info/{name}")
        maps = {"diff": "Diffuse", "rough": "Rough", "nor": "nor_gl", "metal": "Metal", "disp": "Displacement"}
        jobs = {}
        for k, src in maps.items():
            if src not in files:
                continue
            by_res = files[src]
            item = by_res[_pick(by_res, res)]
            item = item.get("jpg") or item.get("png") or next(iter(item.values()))
            jobs[k] = (item, os.path.join(ROOT, "textures", name, os.path.basename(item["url"])))
        with ThreadPoolExecutor(5) as ex:
            out = dict(zip(jobs, ex.map(lambda j: _fetch(*j), jobs.values())))
        out["size"] = (info.get("dimensions") or [2000])[0] / 1000
        return out

    return _try("texture", name, go)


def hdri(name, res="2k"):
    def go():
        files = _json(f"files-{name}", f"{API}/files/{name}")["hdri"]
        item = files[_pick(files, res)]
        item = item.get("hdr") or item["exr"]
        return _fetch(item, os.path.join(ROOT, "skies", os.path.basename(item["url"])))

    return _try("sky", name, go)


def model_file(name, res="1k"):
    def go():
        sizes = _json(f"files-{name}", f"{API}/files/{name}")["gltf"]
        item = sizes[_pick(sizes, res)]["gltf"]
        total = sum(i["size"] for i in item.get("include", {}).values())
        if total > LARGEST:
            raise OSError(f"{total / 1e6:.0f} MB is over the limit of {LARGEST / 1e6:.0f} MB")
        home = os.path.join(ROOT, "models", name, _pick(sizes, res))
        jobs = [(item, os.path.join(home, os.path.basename(item["url"])))]
        for rel, inc in item.get("include", {}).items():
            dest = os.path.abspath(os.path.join(home, rel))
            if not dest.startswith(home + os.sep):
                raise ValueError(f"file outside its folder: {rel}")
            jobs.append((inc, dest))
        with ThreadPoolExecutor(6) as ex:
            return list(ex.map(lambda j: _fetch(*j), jobs))[0]

    return _try("model", name, go)


def prefetch(models=(), textures=(), skies=(), res="1k", tex_res="2k", sky_res="2k"):
    """Fetches many assets side by side, so building the scene never waits on one at a time."""
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda f: f(), [
            *(lambda n=n: model_file(n, res) for n in models),
            *(lambda n=n: texture_files(n, tex_res) for n in textures),
            *(lambda n=n: hdri(n, sky_res) for n in skies),
        ]))


def _store():
    """A hidden collection holding one master copy of each imported model."""
    c = collection("_library")
    c.hide_render = True
    lc = bpy.context.view_layer.layer_collection.children.get(c.name)
    if lc:
        lc.exclude = True
    return c


def _load(name, res, parts):
    path = model_file(name, res)
    if not path:
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path, loglevel=50)
    new = [o for o in bpy.data.objects if o not in before]
    # The importer adds a ball as the shape of bones, in a collection of its own: not part of the model.
    helper = {o.name for c in bpy.data.collections if c.name.startswith("glTF_not_exported") for o in c.objects}
    meshes = sorted((o for o in new if o.type == "MESH" and o.name not in helper), key=lambda o: o.name)
    bpy.context.view_layer.update()
    # Bake every transform into the mesh, then put the origin at the middle of the base.
    groups = [[m] for m in meshes] if parts else [meshes]
    out = []
    for group in groups:
        lo, hi = bbox(group)
        base = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
        for m in group:
            if m.data.users > 1:
                m.data = m.data.copy()
            m.data.transform(Matrix.Translation(-base) @ m.matrix_world)
            if m.matrix_world.determinant() < 0:
                m.data.flip_normals()
            m.parent = None
            m.matrix_world = Matrix()
        if len(group) > 1:
            with bpy.context.temp_override(active_object=group[0], selected_editable_objects=group, object=group[0], selected_objects=group):
                bpy.ops.object.join()
        o = group[0]
        o.name = f"lib_{name}" + (f"_{len(out)}" if parts else "")
        o["asset"] = name
        for c in list(o.users_collection):
            c.objects.unlink(o)
        _store().objects.link(o)
        out.append(o)
    alive = {o.name for o in out}
    for o in list(bpy.data.objects):
        if o not in before and o.name not in alive:
            bpy.data.objects.remove(o)
    return out


def masters(name, res="1k", parts=False):
    """The master mesh objects of a model: one, or its separate pieces."""
    k = (name, res, parts)
    if k not in _models:
        _models[k] = _load(name, res, parts)
    return _models[k]


def place(name, loc=(0, 0, 0), turn=0.0, scale=1.0, coll=None, res="1k", part=None, label=None, height=None):
    """Puts a copy (sharing the mesh) of a model in the scene; loc is the middle of its base.
    height: scale it to this many metres tall. Returns None when the model cannot be had."""
    import math

    ms = masters(name, res, part is not None)
    if not ms:
        return None
    src = ms[(part or 0) % len(ms)]
    o = bpy.data.objects.new(label or name, src.data)
    o["asset"] = name
    if height:
        scale = height / max(1e-4, src.dimensions.z or max(v.co.z for v in src.data.vertices))
    o.scale = (scale,) * 3
    o.location = loc
    o.rotation_euler.z = math.radians(turn)
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def size(name, res="1k"):
    ms = masters(name, res)
    if not ms:
        return Vector((1, 1, 1))
    xs = [v.co for v in ms[0].data.vertices]
    return Vector([max(c[i] for c in xs) - min(c[i] for c in xs) for i in range(3)])


__all__ = ["configure", "texture_files", "hdri", "model_file", "prefetch", "place", "masters", "size", "MISSING", "USED", "smooth"]
