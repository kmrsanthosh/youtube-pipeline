"""The parts of the scene engine that need no Blender: the model search's rules, the temporary folder and
the buffer kept on the computer. Run: python -m unittest discover -s scenes3d/tests"""
import io
import json
import os
import re
import struct
import sys
import tempfile
import unittest
from unittest import mock

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(HOME, "studio"))
import load  # noqa: E402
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

        sets = re.search(r"^SETS = .*?\((.*?)\)\}", code["sets"], re.M | re.S).group(1).replace("places.", "").split(", ")
        for place in asked("PLACES"):
            if place.startswith("land "):
                self.assertTrue(f'"{place[5:]}"' in code["build"], place)
            else:
                self.assertTrue(place in sets or place in ("studio", "open", "air", "city"), place)
        for name, where in (("STAGE_MOODS", "sets"), ("GROUNDS", "materials"), ("STAGE_POSES", "people"), ("STAGE_FACES", "people"), ("CAST", "cast"), ("CAST", "people")):
            for word in asked(name):
                self.assertTrue(re.search(rf'"{word}"\s*[:,\]]', code[where]), f"{name}: {word}")
        for word in asked("STAGE_ACTS")[1:]:
            self.assertTrue(f'"{word}"' in code["stage"], word)
        for word in re.findall(r'"([^"]+)"', re.search(r"move: z\.enum\(\[(.*?)\]", schemas).group(1)):
            self.assertTrue(f'"{word}"' in code["stage"], word)
        for word in asked("CAST"):
            self.assertTrue(os.path.exists(os.path.join(HOME, "library", "people", word + ".blend")), word)

    def test_only_free_pieces_make_the_cast(self):
        with open(os.path.join(HOME, "make_people.py"), encoding="utf-8") as fh:
            code = fh.read()
        for word in ("culturalibre", "rehmanpolanski", "elvs", "sonntag78", "littleright", "learning_anime", "o4saken"):
            self.assertNotIn(word, code)  # AGPL or CC BY


class Buffer(unittest.TestCase):
    def test_leaves_processor_threads_free(self):
        self.assertGreaterEqual((os.cpu_count() or 4) - load.threads(), min(8, (os.cpu_count() or 4) // 2))

    def test_says_what_is_short(self):
        self.assertIsNone(load.short_of(16, (50, 4000)))
        self.assertIn("memory", load.short_of(2, (50, 4000)))
        self.assertIn("graphics card", load.short_of(16, (50, 200)))
        self.assertIn("C", load.short_of(16, (load.HOT, 4000)))
        self.assertIsNone(load.short_of(None, None))

    def test_waits_until_the_card_is_cool_not_just_below_hot(self):
        heat, slept = iter([load.HOT + 1, load.HOT - 1, load.COOL]), []
        waited = load.room(lambda *_: None, 60, lambda: 16, lambda: (next(heat), 4000), slept.append)
        self.assertEqual((waited, len(slept)), (6, 2))

    def test_gives_up_rather_than_filling_the_memory(self):
        with self.assertRaises(load.NoRoom):
            load.room(lambda *_: None, 9, lambda: 1, lambda: (40, 4000), lambda _: None)


if __name__ == "__main__":
    unittest.main()
