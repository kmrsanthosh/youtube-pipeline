"""What somebody made for one film looks like: from a plain description to the recipe make_people.py builds, and
which of the standing cast comes closest when nobody can be made. Plain Python: no Blender needed.

A look: {"sex": "man" | "woman", "age": years, "from": ORIGINS, "build": BUILDS, "hair": HAIR, "hairColour": HAIR_COLOURS,
"wears": WEARS, "colour": COLOURS, "extras": EXTRAS}. Faces come from random numbers: nobody's likeness."""
import random

SEXES = ("man", "woman")
# shape of the head and body (asian, caucasian, african), the photograph of skin, how much darker it is, eyes
ORIGINS = {
    "european": ((0.0, 1.0, 0.0), "caucasian", None, ("blue", "bluegreen", "green", "grey", "brown", "brownlight", "lightblue")),
    "african": ((0.0, 0.0, 1.0), "african", None, ("brown",)),
    "east asian": ((1.0, 0.0, 0.0), "asian", None, ("brown",)),
    "south asian": ((0.22, 0.66, 0.12), "caucasian", (0.60, 0.48, 0.40), ("brown",)),
    "middle eastern": ((0.05, 0.90, 0.05), "caucasian", (0.82, 0.73, 0.65), ("brown", "brown", "brownlight", "green")),
    "latin american": ((0.30, 0.62, 0.08), "caucasian", (0.78, 0.67, 0.58), ("brown", "brown", "brownlight")),
}
BUILDS = {"slim": (0.44, 0.36), "average": (0.50, 0.50), "strong": (0.76, 0.55), "heavy": (0.46, 0.88)}  # muscle, weight
HAIR = {  # hair, and how close to the head it is brought
    "man": {"short": (("short02", None), ("short01", None)), "cropped": (("short01", 0.45),), "slicked back": (("short04", None),), "long": (("faydaen_hair_1", None),), "bald": ((None, None),)},
    "woman": {"short": (("short02", None), ("short01", None)), "bob": (("toigo_curled_under_bob", None), ("toigo_inverted_bob", None), ("toigo_blunt_bob", None)), "long": (("long01", None),), "tied back": (("ponytail01", None),)},
}
HAIR_COLOURS = {"black": (0.97, 0.0), "dark brown": (0.82, 0.0), "brown": (0.64, 0.0), "blond": (0.30, 0.0), "greying": (0.80, 0.42), "grey": (0.78, 0.82), "white": (0.70, 0.97)}  # melanin, grey
COLOURS = {  # linear light
    "charcoal": (0.022, 0.023, 0.026), "black": (0.007, 0.007, 0.008), "navy": (0.012, 0.020, 0.052), "blue": (0.045, 0.115, 0.27), "grey": (0.13, 0.135, 0.14), "brown": (0.060, 0.034, 0.018), "beige": (0.42, 0.33, 0.22),
    "white": (0.62, 0.61, 0.58), "dark green": (0.018, 0.045, 0.026), "burgundy": (0.075, 0.008, 0.006), "rust": (0.26, 0.068, 0.022), "mustard": (0.38, 0.20, 0.028), "teal": (0.014, 0.085, 0.092),
}
S, H, W, K, T = "suit", "shirt", "work", "knit", "trousers"
# Each choice is garments (piece, fabric, what the colour is for: all of it, all that is dark, the denim, its top, or nothing)
WEARS = {
    "suit and tie": {"man": ([("toigo_male_suit_3", S, "dark")], [("male_elegantsuit01", S, "dark")], [("toigo_male_suit_tie_and_jacket", S, "dark")]), "woman": ([("toigo_female_suit", S, "dark")], [("toigo_female_suit_2", S, "dark")])},
    "double-breasted suit": {"man": ([("toigo_male_double-breasted_suit", S, "dark")],), "woman": ([("toigo_female_double-breasted_suit", S, "dark")],)},
    "dinner jacket": {"man": ([("toigo_suit_with_jacket_and_bowtie", S, None)], [("toigo_suit_with_dinner_jacket", S, None)])},
    "shirt and trousers": {"man": ([("male_casualsuit01", H, "top")],)},
    "blouse and skirt": {"woman": ([("female_elegantsuit01", H, None)],)},
    "striped shirt and jeans": {"man": ([("male_casualsuit03", H, None)],)},
    "jacket and jeans": {"man": ([("male_casualsuit05", S, "top")],)},
    "t-shirt and trousers": {"man": ([("toigo_basic_tucked_t-shirt", K, "all"), ("toigo_wool_pants", T, None)],), "woman": ([("toigo_basic_tucked_t-shirt", K, "all"), ("toigo_wool_pants", T, None)],)},
    "jumper and trousers": {"man": ([("toigo_fisherman_sweater", K, "all"), ("toigo_wool_pants", T, None)],), "woman": ([("toigo_fisherman_sweater", K, "all"), ("toigo_wool_pants", T, None)],)},
    "top and long skirt": {"woman": ([("toigo_basic_tucked_t-shirt", K, "all"), ("toigo_long_full_skirt", H, None)],)},
    "dungarees": {"man": ([("male_worksuit01", W, "denim")],), "woman": ([("male_worksuit01", W, "denim")],)},
}
OTHERWISE = {  # what the other wears where there is no such piece
    "man": {"blouse and skirt": "shirt and trousers", "top and long skirt": "shirt and trousers"},
    "woman": {"dinner jacket": "double-breasted suit", "shirt and trousers": "t-shirt and trousers", "striped shirt and jeans": "t-shirt and trousers", "jacket and jeans": "jumper and trousers"},
}
EXTRAS = ("glasses", "stubble", "hat")

# The standing cast, for when nobody can be made: sex, age, where from, what they wear
READY = {
    "exec_navy": ("man", 55, "european", "suit and tie"), "exec_pinstripe": ("man", 72, "european", "double-breasted suit"), "exec_charcoal": ("man", 50, "african", "suit and tie"), "exec_brown": ("man", 57, "east asian", "suit and tie"),
    "man_shirt": ("man", 32, "european", "shirt and trousers"), "man_jacket": ("man", 34, "european", "jacket and jeans"), "clerk": ("man", 30, "african", "striped shirt and jeans"), "worker": ("man", 50, "european", "dungarees"),
    "worker_young": ("man", 29, "east asian", "dungarees"), "old_man": ("man", 80, "european", "jumper and trousers"), "detective": ("man", 55, "european", "suit and tie"), "woman_suit": ("woman", 45, "european", "suit and tie"),
    "woman_trousers": ("woman", 48, "african", "double-breasted suit"), "woman_cream": ("woman", 30, "east asian", "suit and tie"), "woman_blouse": ("woman", 34, "european", "blouse and skirt"), "old_woman": ("woman", 78, "european", "blouse and skirt"),
}
ALIKE = ({"suit and tie", "double-breasted suit", "dinner jacket"}, {"shirt and trousers", "striped shirt and jeans", "jacket and jeans", "t-shirt and trousers", "jumper and trousers"}, {"blouse and skirt", "top and long skirt"}, {"dungarees"})


def age_of(years):
    """MakeHuman's scale: 0.5 is 25 years, 1 is 90. Its people look young for their years from fifty on, so they get a few more."""
    years = max(20, min(90, float(years)))
    return min(1.0, 0.5 + (years + max(0.0, years - 48) * 0.45 - 25) / 130)


def _sex(look):
    return "woman" if look.get("sex") == "woman" else "man"


def recipe(look, seed):
    """The entry for make_people.CAST. The same look and seed give the same person."""
    r = random.Random(f"{seed}|person")
    sex, years = _sex(look), max(20, min(90, float(look.get("age") or 45)))
    race, photo, tone, eyes = ORIGINS.get(look.get("from"), ORIGINS["european"])
    muscle, weight = BUILDS.get(look.get("build"), BUILDS["average"])
    wears = look.get("wears") if look.get("wears") in WEARS else "suit and tie"
    if sex not in WEARS[wears]:
        wears = OTHERWISE[sex][wears]
    garments = r.choice(WEARS[wears][sex])
    styles = HAIR[sex]
    cut = look.get("hair") if look.get("hair") in styles else {"bob": "long", "tied back": "long", "slicked back": "short", "cropped": "short", "bald": "short"}.get(look.get("hair"), "short")
    if look.get("from") == "african" and cut in ("short", "cropped", "slicked back"):  # tight curls
        hair, crop = "afro01", 0.35 if cut == "cropped" else 0.45 if sex == "man" else 0.85
    else:
        hair, crop = r.choice(styles[cut])
    melanin, grey = HAIR_COLOURS.get(look.get("hairColour"), HAIR_COLOURS["dark brown"])
    extras = set(look.get("extras") or ())
    band = "young" if years < 40 else "middleage" if years < 57 else "old"
    skins = [f"{band}_{photo}_{'female' if sex == 'woman' else 'male'}"]
    if skins[0] in ("young_caucasian_male", "young_caucasian_female"):
        skins.append(skins[0] + "2")
    return dict(
        sex=0 if sex == "woman" else 1, age=age_of(years), lined=max(0.0, min(1.0, (years - 42) / 30)), muscle=muscle + r.uniform(-0.05, 0.05), weight=weight + r.uniform(-0.05, 0.05), height=r.uniform(0.49, 0.61), race=race,
        skin=r.choice(skins), tone=tuple(v * k for k in [r.uniform(0.92, 1.08)] for v in tone) if tone else None, dark=photo == "african",
        wear=[g[0] for g in garments], fabric=[g[1] for g in garments], dye=[(COLOURS.get(look.get("colour"), COLOURS["charcoal"]), g[2]) if g[2] else None for g in garments],
        hair=hair, crop=crop, melanin=melanin, grey=grey, brow=r.choice(("eyebrow001", "eyebrow004") if sex == "woman" else ("eyebrow008", "eyebrow009", "eyebrow012")), eye=r.choice(eyes),
        beard=1.0 if "stubble" in extras and sex == "man" else 0.0, seed=r.randrange(1, 10**6),
        **({"glasses": "spamrakuen_tbm_glasses_frames_01"} if "glasses" in extras else {}), **({"hat": "fedora01"} if "hat" in extras and sex == "man" else {}),
    )


def nearest(look, taken=()):
    """Who of the standing cast comes closest; somebody else for each person of a scene."""
    sex, wears = _sex(look), look.get("wears")

    def far(name):
        s, age, origin, clothes = READY[name]
        same = clothes == wears or any({clothes, wears} <= group for group in ALIKE)
        return (s != sex) * 100 + (name in taken) * 50 + abs(age - float(look.get("age") or 45)) / 6 + (origin != look.get("from")) * 3 + (0 if clothes == wears else 0.5 if same else 4)

    return min(READY, key=far)
