"""The colours of the paper look: which card stands for what. No Blender needed."""
import os
import re
import sys
import unittest

import numpy as np

HOME = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(HOME, "studio"))
import cards  # noqa: E402


def colour(h):
    return float(np.hypot(*cards.lab(cards.rgb(h))[1:]))


class Cards(unittest.TestCase):
    def test_what_has_no_colour_gets_none(self):
        for among in (cards.CARDS, cards.ROOM):
            for h in ("#101010", "#252C33", "#808080", "#C8C8C8", "#FFFFFF"):
                self.assertLessEqual(colour(cards.nearest(cards.rgb(h), among)), 14, h)

    def test_a_dark_red_is_still_red_and_navy_stays_blue(self):
        r = cards.rgb(cards.nearest(cards.rgb("#5A1414")))
        self.assertGreater(r[0], 1.5 * r[2])
        b = cards.rgb(cards.nearest(cards.rgb("#1F2E4A")))
        self.assertGreater(b[2], 1.3 * b[0])

    def test_furniture_is_never_black(self):
        self.assertNotIn(cards.INK, cards.ROOM)

    def test_a_lighter_card_keeps_its_hue(self):
        for h in ("#CDB48C", "#27415A"):
            a, b = cards.lab(cards.rgb(h)), cards.lab(cards.rgb(cards.shade(h, 1.6)))
            turn = np.degrees(np.arctan2(a[2], a[1]) - np.arctan2(b[2], b[1]))
            self.assertLess(abs((turn + 180) % 360 - 180), 12, h)

    def test_the_wall_is_one_the_subject_stands_out_from(self):
        for tone in cards.TONES:
            for shown in (["#27415A"], ["#FAF3E4"], ["#2A221C", "#5F625F"]):
                wall = cards.ground(tone, shown)
                self.assertGreater(min(cards.apart(wall, c) for c in shown), 12, (tone, shown))

    def test_the_few_colours_of_a_picture(self):
        spots = np.concatenate([np.tile(cards.rgb("#B8321F"), (300, 1)), np.tile(cards.rgb("#27415A"), (100, 1))])
        found = [cards.hexa(c) for c in cards.clusters(spots)]
        self.assertEqual(found, ["#B8321F", "#27415A"])

    def test_skin_stays_skin_from_the_darkest_to_the_lightest(self):
        got = [cards.skin(cards.rgb(h)) for h in ("#4A2E20", "#8A5A3C", "#E5B796")]
        light = [cards.lab(cards.rgb(h))[0] for h in got]
        self.assertEqual(light, sorted(light))
        self.assertGreater(light[2] - light[0], 20)

    def test_every_mood_has_a_tone_and_the_film_has_the_same(self):
        self.assertTrue(set(cards.MOOD_TONE.values()) <= set(cards.TONES))
        with open(os.path.join(os.path.dirname(HOME), "render", "palette.ts"), encoding="utf-8") as f:
            film = f.read()
        for name in cards.TONES:
            self.assertTrue(re.search(rf"\b{name}\b", film), name)


if __name__ == "__main__":
    unittest.main()
