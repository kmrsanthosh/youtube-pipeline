"""The parts of the scene engine that need no Blender: the model search's rules, the temporary folder and
the one-at-a-time lock. Run: python -m unittest discover -s scenes3d/tests"""
import io
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(HOME, "studio"))
import load  # noqa: E402
import looks  # noqa: E402
import plans  # noqa: E402
import shelf  # noqa: E402

UID = "0123456789abcdef0123456789abcdef"
PATHS = {UID: f"glbs/000-001/{UID}.glb"}


def found(name="Old Truck", tags=(), licence="CC Attribution", **more):
    return {"uid": UID, "name": name, "license": {"label": licence}, "tags": [{"name": t, "slug": t} for t in tags], "user": {"displayName": "Ann"}, "likeCount": 10, "faceCount": 5000, "archives": {"glb": {"size": 1000, "textureCount": 2}}, "thumbnails": {"images": []}, **more}


class Search(unittest.TestCase):
    def test_takes_only_licences_that_allow_it(self):
        self.assertEqual(shelf.row(found(), PATHS)["license"], "by")
        self.assertEqual(shelf.row(found(licence="CC0 Public Domain"), PATHS)["license"], "cc0")
        for other in ("CC Attribution-NonCommercial", "CC Attribution-NoDerivs", "Standard", "", None):
            self.assertIsNone(shelf.row(found(licence=other), PATHS), other)

    def test_leaves_out_what_belongs_to_somebody_else(self):
        for name in ("Arcadius GTA5", "Batman car", "Star Wars ship", "Truck (ripped)", "Pokemon Truck"):
            self.assertIsNone(shelf.row(found(name), PATHS), name)
        self.assertIsNone(shelf.row(found(tags=["fortnite"]), PATHS))
        for name in ("Triple expansion engine", "Sonicator 3000", "Gripper arm", "Trip recorder", "B747"):
            self.assertIsNotNone(shelf.row(found(name), PATHS), name)

    def test_leaves_out_what_cannot_be_fetched(self):
        self.assertIsNone(shelf.row(found(), {}))
        self.assertIsNone(shelf.row(found(isAgeRestricted=True), PATHS))

    def test_prefers_the_thing_itself_well_made(self):
        s = lambda *a, **k: shelf.score(shelf.row(found(*a, **k), PATHS), ["truck"])
        self.assertGreater(s("Truck"), s("Garage door", tags=["truck"]))
        self.assertGreater(s("Truck", tags=["pbr"]), s("Truck", tags=["lowpoly"]))
        self.assertGreater(s("Truck", likeCount=900), s("Truck", likeCount=1))

    def test_asks_for_less_when_nothing_carries_every_word(self):
        asked = []

        def answer(url, *_):
            q = dict(shelf.urllib.parse.parse_qsl(url.split("?")[1]))["q"]
            asked.append(q)
            return io.BytesIO(json.dumps({"results": [found("Cardboard Box")] if q == "cardboard box" else []}).encode())

        with mock.patch.object(shelf, "_open", answer), mock.patch.object(shelf, "paths", lambda: PATHS):
            got = shelf.search("cardboard box on the wooden pallet", 1)
        self.assertEqual([m["name"] for m in got], ["Cardboard Box"])
        self.assertEqual(asked[0], "cardboard box wooden pallet")
        self.assertLess(len(asked), 45)  # a few dozen quick questions at the very most

    def test_credit_names_the_author_and_the_licence(self):
        c = shelf.credit(shelf.row(found(), PATHS))
        self.assertEqual((c["title"], c["authors"], c["license"][:5]), ("Old Truck", ["Ann"], "CC BY"))
        self.assertTrue(c["licenseUrl"].startswith("https://creativecommons.org/"))


class Files(unittest.TestCase):
    def test_refuses_an_address_that_is_not_a_model(self):
        for uid, path in ((UID, "../../evil.glb"), (UID, f"glbs/../{UID}.glb"), ("../x", PATHS[UID]), (UID, f"http://x/{UID}.glb")):
            with self.assertRaises(ValueError):
                shelf.fetch({"uid": uid, "path": path, "name": "x"}, tempfile.gettempdir())

    def test_knows_a_whole_model_and_clears_only_its_own_files(self):
        with tempfile.TemporaryDirectory() as d:
            good, cut, other = os.path.join(d, UID + ".glb"), os.path.join(d, "f" * 32 + ".glb"), os.path.join(d, "mine.glb")
            for path, said in ((good, 20), (cut, 999), (other, 20)):
                with open(path, "wb") as fh:
                    fh.write(struct.pack("<4sII", b"glTF", 2, said) + b"\0" * 8)
            self.assertTrue(shelf.whole_glb(good))
            self.assertFalse(shelf.whole_glb(cut))
            self.assertFalse(shelf.whole_glb(os.path.join(d, "none.glb")))
            self.assertEqual(shelf.fetch({"uid": UID, "path": PATHS[UID], "name": "x"}, d), good)  # there already: nothing is loaded
            shelf.clear(d)
            self.assertEqual(os.listdir(d), ["mine.glb"])

    def test_the_vetted_models_can_all_be_fetched_and_credited(self):
        with open(os.path.join(HOME, "library", "known.json"), encoding="utf-8") as fh:
            known = json.load(fh)
        self.assertEqual(len({k["name"] for k in known}), len(known))
        for k in known:
            self.assertRegex(k["model"]["path"], r"^glbs/[0-9-]+/" + k["model"]["uid"] + r"\.glb$")
            self.assertIn(k["model"]["license"], shelf.LICENCES)
            self.assertTrue(k["model"]["author"] and k["long"] > 0 and k["for"])


class Words(unittest.TestCase):
    """What the film's planner may ask for (src/schemas.ts) is what the engine knows."""

    def test_the_planner_and_the_engine_use_the_same_words(self):
        with open(os.path.join(HOME, "..", "src", "schemas.ts"), encoding="utf-8") as fh:
            schemas = fh.read()
        code = {}
        for f in ("stage", "sets", "camera", "people", "materials", "build"):
            with open(os.path.join(HOME, "studio", f + ".py"), encoding="utf-8") as fh:
                code[f] = fh.read()
        with open(os.path.join(HOME, "make_people.py"), encoding="utf-8") as fh:
            code["cast"] = fh.read()

        def asked(name):
            found = re.search(rf"export const {name} = \[(.*?)\]", schemas, re.S)
            return re.findall(r'"([^"]+)"', found.group(1))

        sets = re.search(r"^SETS = .*?\((.*?)\)\}", code["sets"], re.M | re.S).group(1).replace("places.", "").replace("rooms.", "").split(", ")
        for place in asked("PLACES"):
            if place.startswith("land "):
                self.assertTrue(f'"{place[5:]}"' in code["build"], place)
            else:
                self.assertTrue(place in sets or place in ("studio", "model", "open", "air", "city", "assembly"), place)
        for name, where in (("STAGE_MOODS", "sets"), ("GROUNDS", "materials"), ("STAGE_POSES", "people"), ("STAGE_FACES", "people")):
            for word in asked(name):
                self.assertTrue(re.search(rf'"{word}"\s*[:,\]]', code[where]), f"{name}: {word}")
        for word in asked("STAGE_ACTS")[1:]:
            self.assertTrue(f'"{word}"' in code["stage"], word)
        for word in re.findall(r'"([^"]+)"', re.search(r"move: z\.enum\(\[(.*?)\]", schemas).group(1)):
            self.assertTrue(f'"{word}"' in code["stage"], word)
        for word in looks.READY:  # the standing cast, which plays whoever can't be made
            self.assertTrue(os.path.exists(os.path.join(HOME, "library", "people", word + ".blend")), word)
            for f in ("cast", "people"):
                self.assertTrue(re.search(rf'"{word}"\s*[:,\]]', code[f]), word)
        same = {
            "LOOK_SEXES": looks.SEXES, "LOOK_ORIGINS": looks.ORIGINS, "LOOK_BUILDS": looks.BUILDS, "LOOK_HAIR": {**looks.HAIR["man"], **looks.HAIR["woman"]}, "LOOK_HAIR_COLOURS": looks.HAIR_COLOURS, "LOOK_WEARS": looks.WEARS,
            "LOOK_COLOURS": looks.COLOURS, "LOOK_EXTRAS": looks.EXTRAS, "ROOM_FLOORS": plans.FLOORS, "ROOM_WALLS": plans.WALLS, "ROOM_PAINTS": plans.PAINTS, "ROOM_LOWER": plans.LOWER, "ROOM_CEILINGS": plans.CEILINGS,
            "ROOM_WINDOWS": plans.WINDOWS, "ROOM_LAMPS": plans.LAMPS, "ROOM_CENTRES": plans.CENTRES, "ROOM_WOODS": plans.WOODS, "ROOM_SHELVES": plans.SHELVES,
        }
        for name, words in same.items():
            self.assertEqual(sorted(asked(name)), sorted(words), name)
        for used in (*plans.FLOORS.values(), *plans.WALLS.values(), *plans.WOODS.values()):
            self.assertTrue(used is None or f'"{used}": lambda' in code["materials"], used)

    def test_only_free_pieces_make_the_cast(self):
        code = ""
        for f in ("make_people.py", os.path.join("studio", "looks.py")):
            with open(os.path.join(HOME, f), encoding="utf-8") as fh:
                code += fh.read()
        for word in ("culturalibre", "rehmanpolanski", "elvs", "sonntag78", "littleright", "learning_anime", "o4saken"):
            self.assertNotIn(word, code)  # AGPL or CC BY


class MadeForAFilm(unittest.TestCase):
    """People and rooms from a description."""

    LOOK = {"sex": "man", "age": 58, "from": "south asian", "build": "heavy", "hair": "short", "hairColour": "greying", "wears": "suit and tie", "colour": "grey", "extras": ["glasses"]}

    def test_the_same_look_and_seed_give_the_same_person_and_another_film_another(self):
        self.assertEqual(looks.recipe(self.LOOK, "a"), looks.recipe(self.LOOK, "a"))
        self.assertNotEqual(looks.recipe(self.LOOK, "a")["seed"], looks.recipe(self.LOOK, "b")["seed"])

    def test_every_look_can_be_dressed(self):
        for sex in looks.SEXES:
            for wears in looks.WEARS:
                for hair in {**looks.HAIR["man"], **looks.HAIR["woman"], "unheard of": 0}:
                    for origin in looks.ORIGINS:
                        c = looks.recipe({"sex": sex, "age": 40, "from": origin, "wears": wears, "hair": hair, "colour": "navy"}, 1)
                        self.assertTrue(len(c["wear"]) == len(c["fabric"]) == len(c["dye"]) > 0)
                        self.assertIn(c["sex"], (0, 1))
        self.assertTrue(looks.recipe({}, 1)["wear"])  # nothing said at all

    def test_the_nearest_of_the_standing_cast(self):
        self.assertEqual(looks.nearest({**self.LOOK, "from": "east asian"}), "exec_brown")
        self.assertEqual(looks.nearest({"sex": "woman", "age": 80, "from": "european", "wears": "blouse and skirt"}), "old_woman")
        first = looks.nearest(self.LOOK)
        second = looks.nearest(self.LOOK, [first])
        self.assertNotEqual(first, second)
        self.assertEqual(looks.READY[second][0], "man")

    def test_a_room_is_always_possible(self):
        p = plans.plan({"width": 1, "depth": "wide", "height": 90, "centre": "long table", "floor": "lava", "windows": "high strip"})
        self.assertEqual((p["width"], p["depth"], p["height"], p["floor"]), (5.6, 5.6, 9, "floorboards"))
        for kind in plans.WINDOWS:
            for size in ((3.2, 3.6, 2.4), (24, 30, 9)):
                p = plans.plan({"width": size[0], "depth": size[1], "height": size[2], "windows": kind, "centre": "nothing"})
                ws, _ = plans.windows(p)
                self.assertEqual(bool(ws), kind != "none")
                for i, (u, z, w, h) in enumerate(ws):
                    self.assertTrue(h > 0.4 and z + h < p["height"] and abs(u) + w / 2 < p["depth"] / 2, (kind, size))
                    self.assertTrue(i == 0 or u - w / 2 >= ws[i - 1][0] + w / 2, (kind, size))

    def test_pieces_along_a_wall_keep_clear_of_the_door_and_each_other(self):
        door = (1.0, 2.2)
        at = plans.fit(6, [1.2, 0.8, 0.6], [door])
        self.assertNotIn(None, at)
        spans = sorted([door, *((u - w / 2, u + w / 2) for u, w in zip(at, [1.2, 0.8, 0.6]))])
        self.assertTrue(all(a[1] < b[0] for a, b in zip(spans, spans[1:])))
        self.assertEqual(plans.fit(2, [1.5, 1.5], [])[1], None)


class OneAtATime(unittest.TestCase):
    def test_a_second_blender_waits_for_the_first(self):
        with tempfile.TemporaryDirectory() as d:
            lock = os.path.join(d, "one.lock")
            code = "import sys; sys.path.insert(0, sys.argv[1]); import load\ntry: load.turn(0, sys.argv[2]); print('free')\nexcept load.Busy: print('busy')"
            ask = lambda: subprocess.run([sys.executable, "-c", code, os.path.join(HOME, "studio"), lock], capture_output=True, text=True, timeout=30).stdout.strip()
            self.assertEqual(ask(), "free")
            load.turn(0, lock)
            try:
                self.assertEqual(ask(), "busy")
                # While it waits it says so, and stops saying so once it is its turn.
                later = subprocess.Popen([sys.executable, "-c", "import sys; sys.path.insert(0, sys.argv[1]); import load; load.turn(20, sys.argv[2], sys.argv[3])", os.path.join(HOME, "studio"), lock, d])
                note = os.path.join(d, "waiting")
                for _ in range(100):
                    if os.path.exists(note):
                        break
                    time.sleep(0.1)
                self.assertTrue(os.path.exists(note))
                load._held.close()
                self.assertEqual(later.wait(20), 0)
                self.assertFalse(os.path.exists(note))
            finally:
                load._held.close()
                load._held = None


if __name__ == "__main__":
    unittest.main()
