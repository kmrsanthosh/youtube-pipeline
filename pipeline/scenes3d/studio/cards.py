"""The coloured card a paper scene is cut from, and the arithmetic that picks a card for a colour.
Plain numpy: it is used inside Blender and by the tests. The colours are those of the film's own
paper (render/palette.ts: PRINT, PAPERS, TONES), so that a set and a drawn picture are one material."""
import numpy as np

INK, CREAM, SHEET, CORE = "#2A221C", "#EFE3CC", "#FAF3E4", "#FFF8E8"
BRICK, OCHRE, TEAL = "#B8381F", "#DFA32F", "#1B5866"

# The dark coloured paper of each chapter tone: walls, trim, floor
TONES = {
    "ember": ("#7E3423", "#A64A2E", "#94775C"),
    "brass": ("#614419", "#8A6325", "#A08560"),
    "steel": ("#22405A", "#34597A", "#97876F"),
    "verdigris": ("#184D4E", "#2B6D6B", "#A8906F"),
    "oxblood": ("#5C2224", "#823231", "#836A5C"),
}
MOOD_TONE = {"lamp light": "ember", "late sun": "ember", "day": "verdigris", "cold": "steel", "teal and amber": "verdigris", "red": "oxblood", "red and blue": "steel"}

CARDS = [
    SHEET, CREAM, "#D9C7A6", "#CDA673", "#BE925E", "#A87B48", "#8C5A34", "#5B4636", "#3F342C", INK,
    OCHRE, "#C98A2B", "#D9743A", BRICK, "#8A2F22", "#DB9A82",
    "#8E9C7C", "#5F7355", "#3C5140", TEAL, "#2F7672", "#6FA39B", "#27415A", "#3F6C92", "#8FB0BF",
    "#B7B3A8", "#8A8A84", "#5F625F", "#3B3A40",
]
ROOM = [c for c in CARDS if c not in (INK, "#3F342C", "#3B3A40")]  # large pieces are never black: black card shows no folds
SKIN = ["#EFC6A4", "#DDB08C", "#C68E66", "#9C6844", "#6E4630", "#4A2F22"]
HAIR = {"blond": "#C99C5A", "brown": "#7A5232", "dark": "#4A3226", "black": "#322A27"}
GREY = "#BDB6A9"


def rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])


def hexa(c):
    return "#" + "".join(f"{int(round(float(x) * 255)):02X}" for x in np.clip(c, 0, 1))


def to_linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4)


def to_screen(c):
    c = np.clip(np.asarray(c, float), 0, None)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


_M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
_W = np.array([0.9505, 1.0, 1.089])


def lab(screen):
    """Screen colours (…, 3) to CIE Lab, where distance is about what the eye sees."""
    x = to_linear(screen) @ _M.T / _W
    f = np.where(x > 0.008856, np.cbrt(np.maximum(x, 1e-9)), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def apart(a, b):
    """How different two cards look: under 20 one is lost in front of the other."""
    return float(np.linalg.norm(lab(rgb(a)) - lab(rgb(b))))


def nearest(screen, cards=CARDS):
    """The card for a colour. Hue counts for more than lightness: a dark red is still red."""
    have, x = lab(np.array([rgb(c) for c in cards])), lab(np.asarray(screen, float))
    d = (((have - x) * np.array([0.7, 1.0, 1.0])) ** 2).sum(1)
    if np.hypot(*x[1:]) < 9:  # what has no colour gets none: a black phone is not navy
        d = d + np.where(np.hypot(have[:, 1], have[:, 2]) > 14, 1e6, 0)
    return cards[int(np.argmin(d))]


def skin(screen):
    """By lightness only: under a coloured lamp or from a bad photograph the hue says nothing."""
    light = lab(np.asarray(screen, float))[0]
    return min(SKIN, key=lambda c: abs(lab(rgb(c))[0] - light))


def hair(linear):
    """From the colour of the layer under the strands: flesh.cap mixes it from brown pigment and a share of grey."""
    r, _, b = (float(x) for x in linear[:3])
    pure = max(0.0, r - b) / 0.62  # what the pigment gives
    grey = min(1.0, max(0.0, (r - pure) / 0.12))
    k = pure / max(0.2, 1 - 0.6 * grey)
    base = HAIR["black" if k < 0.006 else "dark" if k < 0.035 else "brown" if k < 0.085 else "blond"]
    grey = grey**1.4  # seen from a step away, dark hairs win
    return hexa(rgb(base) * (1 - grey) + rgb(GREY) * grey)


def clusters(screen, most=6, near=13.0):
    """The few colours a picture is made of: (n, 3) screen colours to (k, 3), the commonest first."""
    x = lab(screen)
    c = [x[np.argmin(((x - np.median(x, 0)) ** 2).sum(1))]]
    for _ in range(most - 1):  # each new one is what the others describe worst, rare specks aside
        d = np.min([((x - q) ** 2).sum(1) for q in c], 0)
        far = np.quantile(d, 0.97)
        if far < near**2:
            break
        c.append(x[np.argmin(np.abs(d - far))])
    c = np.array(c)
    for _ in range(10):
        k = np.argmin(((x[:, None] - c[None]) ** 2).sum(2), 1)
        c = np.array([x[k == i].mean(0) if (k == i).any() else c[i] for i in range(len(c))])
    k = np.argmin(((x[:, None] - c[None]) ** 2).sum(2), 1)
    n = np.bincount(k, minlength=len(c))
    return np.array([np.asarray(screen)[k == i].mean(0) for i in np.argsort(-n) if n[i]])


def shade(h, k):
    """A card a little lighter (k > 1) or darker."""
    return hexa(rgb(h) * min(k, 0.96 / rgb(h).max()))  # past white a card would change its hue


def ground(tone, others, want=26.0):
    """The wall behind: the chapter's paper, unless what stands before it would be lost there."""
    wall, trim, _ = TONES[tone]
    options = [wall, trim, *(TONES[k][0] for k in ("oxblood", "steel", "ember", "verdigris", "brass") if k != tone), "#CDB48C"]
    if not others:
        return wall
    score = [min(apart(o, c) for c in others) for o in options]
    return next((o for o, s in zip(options, score) if s >= want), options[int(np.argmax(score))])
