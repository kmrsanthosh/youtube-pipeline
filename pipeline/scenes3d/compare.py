"""Before and after, side by side: python scenes3d/compare.py <before folder> <after folder> <out folder>

Pairs the still.png of scenes with the same name, puts them next to each other with a caption, and makes
one sheet of all pairs. Runs on Python and Pillow, without Blender."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H, BAR, GAP = 1280, 720, 64, 12
PAPER, INK, ORANGE = "#EFE8DB", "#241D16", "#C2410C"


def font(size):
    for f in ("segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default(size)


def fit(path):
    """The picture in a 16:9 frame, whole, or a plain card when there is none."""
    im = Image.new("RGB", (W, H), "#CFC6B5")
    if path and os.path.exists(path):
        p = Image.open(path).convert("RGB")
        p.thumbnail((W, H), Image.LANCZOS)
        im.paste(p, ((W - p.width) // 2, (H - p.height) // 2))
    else:
        ImageDraw.Draw(im).text((W / 2, H / 2), "no earlier version", INK, font(40), "mm")
    return im


def pair(name, before, after):
    o = Image.new("RGB", (2 * W + GAP, H + BAR), PAPER)
    d = ImageDraw.Draw(o)
    for i, (word, p) in enumerate((("Before", before), ("After", after))):
        x = i * (W + GAP)
        o.paste(fit(p), (x, BAR))
        d.text((x + 24, BAR / 2), word, ORANGE if i else INK, font(34), "lm")
    d.text((2 * W + GAP - 24, BAR / 2), name[3:].replace("-", " "), INK, font(28), "rm")
    return o


def main():
    before, after, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    names = sorted(n for n in os.listdir(after) if os.path.exists(os.path.join(after, n, "still.png")))
    pairs = []
    for n in names:
        p = pair(n, os.path.join(before, n, "still.png"), os.path.join(after, n, "still.png"))
        p.save(os.path.join(out, n + ".jpg"), quality=92)
        pairs.append(p.resize((p.width // 2, p.height // 2), Image.LANCZOS))
    if pairs:
        w, h = pairs[0].size
        sheet = Image.new("RGB", (w, (h + 10) * len(pairs)), PAPER)
        for i, p in enumerate(pairs):
            sheet.paste(p, (0, i * (h + 10)))
        sheet.save(os.path.join(out, "all.jpg"), quality=90)
    print(f"{len(pairs)} pairs in {out}")


if __name__ == "__main__":
    main()
