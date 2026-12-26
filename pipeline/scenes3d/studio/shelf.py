"""Ready-made 3D models, found and fetched when a scene needs them. No catalogue is kept on disk.

Search is live, on Sketchfab's public search. Its own downloads need an account, so a model is fetched
from Objaverse 1.0 instead: the copy of the Creative Commons models that the Allen Institute publishes on
Hugging Face. About half of what a search finds is there. Only CC BY 4.0 and CC0 models are used: both
allow use in a monetised film; CC BY asks for a credit, which `credit()` writes. Models that copy films,
games, toys or anime are left out: an uploader cannot give away someone else's character.
Files are .glb: data only, no scripts. They wait in a temporary folder while a film is made, and `clear()`
removes them. Plain Python, so the pipeline can search without Blender.

    python studio/shelf.py search "jet airliner" ["other wording" ...] [-n 20]
    python studio/shelf.py clear
"""
import gzip
import json
import math
import os
import re
import struct
import sys
import tempfile
import threading
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

AGENT = {"User-Agent": "blender-scene-studio/1.0"}
BASE = "https://huggingface.co/datasets/allenai/objaverse/resolve/main/"
SEARCH = "https://api.sketchfab.com/v3/search?"
ROOT = os.path.join(tempfile.gettempdir(), "scene-studio-models")
LICENCES = {"by": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"), "cc0": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/")}
LARGEST = 150e6

# Whole words, in the name or the tags. Other people's characters and worlds, and things a
# documentary has no use for.
OTHERS = """starwars star-wars jedi sith mandalorian lightsaber stormtrooper marvel avengers ironman spiderman
batman joker superman dccomics disney pixar pokemon pikachu nintendo mario luigi zelda sonic sega minecraft
roblox fortnite overwatch halo warhammer 40k warcraft dota valorant csgo gta witcher cyberpunk2077 skyrim
fallout fnaf undertale among-us amongus transformers gundam naruto dragonball goku onepiece anime manga
kancolle vocaloid miku hololive genshin furry fursona fanart fan-art harrypotter hogwarts lego rick-and-morty
simpsons spongebob shrek godzilla alien-xenomorph predator terminator robocop doom quake resident-evil
silent-hill dark-souls eldenring bloodborne bikini nude naked nsfw sexy hentai erotic lingerie
ripped rip modelrip extracted ingame gamerip csgo2 payday assassins-creed farcry battlefield callofduty hitman sims""".split()
STYLISED = "lowpoly low-poly stylized stylised cartoon cute toon handpainted hand-painted voxel chibi toy cell-shaded kawaii 3dprint 3d-print printable magicavoxel blockbench miniature lowpolymodel fantasy scifi sci-fi".split()
REAL = "pbr realistic photogrammetry photorealistic photoscan realism 3dscan scan realitycapture substancepainter highpoly high-poly game-ready gameready vintage".split()


def words(text):
    return re.findall(r"[a-z0-9]+", text.lower())


def _slugs(x):
    return {t["name"].lower() for t in x.get("tags") or []} | {t.get("slug", "").lower() for t in x.get("tags") or []}


def row(x, paths):
    """What is worth knowing about a search result, or None when it must not or cannot be used."""
    kind = {"CC Attribution": "by", "CC0 Public Domain": "cc0"}.get((x.get("license") or {}).get("label"))
    if not kind or x["uid"] not in paths or x.get("isAgeRestricted"):
        return None
    tags, name = _slugs(x), x.get("name") or ""
    flat = {t.replace("-", "").replace(" ", "") for t in tags} | set(words(name))
    flat |= {w.rstrip("0123456789") for w in flat} - {""}  # "GTA5": taken out of a game, whatever licence it was given
    joined = "".join(words(name))
    if any(o in tags or o.replace("-", "") in flat or (len(o) > 7 and o.replace("-", "") in joined) for o in OTHERS):
        return None
    user = x.get("user") or {}
    glb = (x.get("archives") or {}).get("glb") or {}
    thumbs = sorted((x.get("thumbnails") or {}).get("images") or [], key=lambda i: abs(i.get("width", 0) - 400))
    return {
        "uid": x["uid"], "name": name[:160], "tags": " ".join(sorted(t for t in tags if t))[:600],
        "author": user.get("displayName") or user.get("username") or "unknown", "license": kind,
        "likes": x.get("likeCount") or 0, "faces": x.get("faceCount") or 0, "textures": glb.get("textureCount"),
        "bytes": glb.get("size") or 0, "animations": x.get("animationCount") or 0, "picked": bool(x.get("staffpickedAt")),
        "thumb": thumbs[0]["url"] if thumbs else "", "path": paths[x["uid"]],
        "stylised": bool(flat & {w.replace("-", "") for w in STYLISED}), "real": bool(flat & {w.replace("-", "") for w in REAL}),
    }


def _open(url, timeout=60):
    return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=timeout)


_paths = {}


def paths():
    """Which models can be fetched without an account, and where. Held in memory for one run."""
    if not _paths:
        with _open(BASE + "object-paths.json.gz") as r:
            _paths.update(json.loads(gzip.decompress(r.read())))
    return _paths


def score(m, asked):
    """How promising a found model is: the words first, then what other people thought of it."""
    name, tags = words(m["name"]), set(words(m["tags"]))
    stem = lambda w: w[:-1] if len(w) > 3 and w.endswith("s") else w
    n, t, a = {stem(w) for w in name}, {stem(w) for w in tags}, [stem(w) for w in asked]
    hit = sum(1.0 if w in n else 0.55 if w in t else 0.0 for w in a) / max(1, len(a))
    extra = min(0.25, 0.03 * max(0, len(n) - len(a)))  # "engine stand for truck" is not an engine
    s = 5.0 * hit - extra + 0.55 * math.log10(1 + m["likes"]) + (0.4 if m["picked"] else 0)
    s += 0.6 if m["real"] else 0
    s -= 1.5 if m["stylised"] else 0
    s -= 0.5 if m["textures"] == 0 else 0
    s -= 0.6 if m["faces"] < 1500 else 0
    s -= 0.7 if m["faces"] > 1.5e6 else 0
    s -= 0.3 if m["bytes"] > 80e6 else 0
    return round(s, 3)


SMALL = ("a", "an", "the", "of", "with", "and", "for", "in", "on")


def shorter(q):
    """The same wish in fewer words, each one less: the search only finds what carries every word."""
    ws = [w for w in words(q) if w not in SMALL]
    return [" ".join(ws[:i] + ws[i + 1 :]) for i in range(len(ws))] if len(ws) > 1 else []


def search(queries, n=12):
    """The best models for one or more wordings of the same thing, best first. When too few carry all the
    words, shorter wordings are tried; what those find comes after what fits the whole wish."""
    queries = [queries] if isinstance(queries, str) else list(queries)
    there = paths()

    def ask(q, licence, sort):
        ask_for = {"type": "models", "q": q, "downloadable": "true", "license": licence, "count": 24, **({"sort_by": sort} if sort else {})}
        with _open(SEARCH + urllib.parse.urlencode(ask_for), 30) as r:
            return q, json.loads(r.read())["results"]

    out, failed = {}, []

    def go(j):
        try:
            return ask(*j)
        except (OSError, ValueError, KeyError) as e:
            failed.append(e)
            return j[0], []

    # By fit and by likes: the first finds the rare thing, the second the well-made one.
    jobs, asking, seen = [], {q: q for q in (" ".join(w for w in words(x) if w not in SMALL) or x for x in queries)}, set()  # wording -> the wish it stands for
    for _ in range(3):  # the whole wish, then one and two words less
        now = [(q, lic, sort) for q in asking for lic, sort in (("by", ""), ("by", "-likeCount"), ("cc0", ""))]
        jobs += now
        seen |= set(asking)
        with ThreadPoolExecutor(4) as ex:
            for q, found in ex.map(go, now):
                asked = [w for w in words(asking[q]) if w not in SMALL]
                for x in found:
                    m = row(x, there)
                    if m:
                        m["score"] = score(m, asked)  # against the whole wish, so a missing word counts
                        if m["score"] > out.get(m["uid"], {"score": -99})["score"]:
                            out[m["uid"]] = m
        if len(out) >= n:
            break
        asking = {v: wish for q, wish in asking.items() for v in shorter(q) if v not in seen}
        asking = dict(list(asking.items())[:6])
        if not asking:
            break
    if jobs and len(failed) == len(jobs):
        raise OSError(f"the model search did not answer: {failed[0]}")
    return sorted(out.values(), key=lambda m: -m["score"])[:n]


def credit(m):
    name, url = LICENCES[m["license"]]
    return {"id": m["uid"], "kind": "model", "title": m["name"], "authors": [m["author"]], "source": f"https://sketchfab.com/3d-models/{m['uid']}", "library": "Sketchfab, via Objaverse", "license": name, "licenseUrl": url}


def whole_glb(path):
    """True for a complete glTF 2 binary file."""
    try:
        with open(path, "rb") as fh:
            magic, version, size = struct.unpack("<4sII", fh.read(12))
        return magic == b"glTF" and version == 2 and size == os.path.getsize(path)
    except (OSError, struct.error):
        return False


def fetch(m, root=None):
    """The .glb of a found model, in the temporary folder. Raises when it is not a whole model."""
    if not re.fullmatch(r"[0-9a-f]{32}", m["uid"]) or not re.fullmatch(r"glbs/[0-9-]+/[0-9a-f]{32}\.glb", m["path"]):
        raise ValueError(f"not a model address: {m['path']}")
    dest = os.path.join(root or ROOT, m["uid"] + ".glb")
    if whole_glb(dest):
        return dest
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = f"{dest}.{os.getpid()}.{threading.get_ident()}.part"
    try:
        with _open(BASE + m["path"]) as r, open(tmp, "wb") as fh:
            got = 0
            while chunk := r.read(1 << 20):
                got += len(chunk)
                if got > LARGEST:
                    raise OSError(f"{m['name']} is over the limit of {LARGEST / 1e6:.0f} MB")
                fh.write(chunk)
        if not whole_glb(tmp):
            raise OSError(f"{m['name']} arrived damaged")
        os.replace(tmp, dest)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return dest


def clear(root=None):
    """Removes the fetched models. Only .glb files this module named; returns the bytes freed."""
    home, freed = root or ROOT, 0
    for f in os.listdir(home) if os.path.isdir(home) else []:
        if re.fullmatch(r"[0-9a-f]{32}\.glb(\..*part)?", f):
            freed += os.path.getsize(os.path.join(home, f))
            os.remove(os.path.join(home, f))
    return freed


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if sys.argv[1:2] == ["search"]:
        n = int(sys.argv[sys.argv.index("-n") + 1]) if "-n" in sys.argv else 12
        asked = sys.argv[2 : sys.argv.index("-n")] if "-n" in sys.argv else sys.argv[2:]
        for m in search(asked, n):
            print(f"{m['score']:6.2f} {m['uid']} {m['likes']:5} likes {m['faces']:8} faces {m['bytes'] / 1e6:6.1f} MB {m['license']:4} {m['name'][:60]}")
    elif sys.argv[1:2] == ["clear"]:
        print(f"freed {clear() / 1e6:.0f} MB")
    else:
        print(__doc__)
