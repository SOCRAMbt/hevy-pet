"""Regenerates the README art. Run from anywhere: python docs/readme/build.py

Needs fontTools and Pillow. Text is converted to Figtree outlines (SIL OFL), because GitHub
renders SVGs as images, where no external font can load.
"""
import base64
import io
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image

OUT = Path(__file__).resolve().parent
ROOT = OUT.parents[1]

FONTS = {
    w: instantiateVariableFont(TTFont(ROOT / "public/fonts/figtree.ttf"), {"wght": w})
    for w in (500, 700, 900)
}

BLUE, BLUE_FILL, RED = "#008cff", "#0071ce", "#e5383b"

THEMES = {
    "light": dict(page="#f7f9fb", card="#ffffff", chip="#f2f4f7", line="#e6e9ed",
                  ink="#191a1b", muted="#686e74", link="#0068bd", pen="#d42b2e"),
    "dark": dict(page="#10151c", card="#19212b", chip="#232d39", line="#2e3947",
                 ink="#f0f4f8", muted="#a3afbc", link="#62b4ff", pen="#ff6b6d"),
}


class Art:
    """One SVG document. Glyphs are defined once and reused."""

    def __init__(self, width, height, label, css=""):
        self.w, self.h, self.label, self.css = width, height, label, css
        self.defs, self.body, self.shared = {}, [], []

    def width(self, text, size, weight=500):
        font = FONTS[weight]
        cmap, metrics = font.getBestCmap(), font["hmtx"]
        units = font["head"].unitsPerEm
        return sum(metrics[cmap[ord(c)]][0] for c in text) * size / units

    def text(self, x, y, text, size, fill, weight=500, anchor="start", jitter=False):
        font = FONTS[weight]
        cmap, metrics, glyphs = font.getBestCmap(), font["hmtx"], font.getGlyphSet()
        scale = size / font["head"].unitsPerEm
        if anchor == "middle":
            x -= self.width(text, size, weight) / 2
        out, advance = [], 0
        for i, char in enumerate(text):
            name = cmap[ord(char)]
            key = f"g{weight}-{font.getGlyphID(name)}"
            if key not in self.defs:
                pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
                glyphs[name].draw(pen)
                self.defs[key] = pen.getCommands()
            if self.defs[key]:
                # His handwriting: every letter sits a little differently (fixed, not random).
                dy = ((i * 7) % 5 - 2) * size * 0.022 if jitter else 0
                turn = ((i * 11) % 7 - 3) * 1.6 if jitter else 0
                out.append(
                    f'<use href="#{key}" transform="translate({x + advance:.1f} {y + dy:.1f}) '
                    f'rotate({turn:.1f}) scale({scale:.4f} {-scale:.4f})"/>')
            advance += metrics[name][0] * scale
        self.add(f'<g fill="{fill}">{"".join(out)}</g>')
        return advance

    def add(self, markup):
        self.body.append(markup)

    def open(self, cls):
        self.add(f'<g class="{cls}">')

    def close(self):
        self.add("</g>")

    def rect(self, x, y, w, h, fill, rx=0, extra=""):
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" {extra}/>')

    def image(self, x, y, w, h, uri, extra=""):
        self.add(f'<image x="{x}" y="{y}" width="{w}" height="{h}" href="{uri}" {extra}/>')

    def save(self, name):
        paths = "".join(f'<path id="{k}" d="{d}"/>' for k, d in self.defs.items() if d)
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" '
            f'width="{self.w}" height="{self.h}" role="img" aria-label="{self.label}">'
            f'<title>{self.label}</title><style>{self.css}</style><defs>{paths}{"".join(self.shared)}</defs>'
            f'{"".join(self.body)}</svg>\n')
        (OUT / name).write_text(svg, encoding="utf-8")


def data_uri(path, height):
    img = Image.open(path).convert("RGBA")
    img.thumbnail((height * 2, height), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=82)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


HERO_GORILLA = data_uri(ROOT / "public/mascot/smug.webp", 660)
AVATAR = data_uri(ROOT / "public/mascot/avatar.png", 132)

# Each cycle: your post, then he takes it. The un-animated state is the finished theft,
# so reduced-motion readers and static renderers get the whole joke.
CSS = """
.strike,.him,.liked,.said,.note{animation:14s infinite both;transform-box:fill-box}
.strike{animation-name:strike;transform-origin:left center}
.him{animation-name:him;transform-origin:left center}
.liked{animation-name:liked}
.said{animation-name:said;transform-origin:left top}
.note{animation-name:note}
@keyframes strike{0%,4%{transform:scaleX(0)}8%,97%{transform:scaleX(1)}100%{transform:scaleX(0)}}
@keyframes him{0%,8%{opacity:0;transform:scale(1.8)}11%{opacity:1;transform:scale(.94)}13%,97%{opacity:1;transform:scale(1)}100%{opacity:0}}
@keyframes liked{0%,20%{opacity:0}24%,97%{opacity:1}100%{opacity:0}}
@keyframes said{0%,30%{opacity:0;transform:scale(.6)}34%{opacity:1;transform:scale(1.04)}36%,97%{opacity:1;transform:scale(1)}100%{opacity:0}}
@keyframes note{0%,46%{opacity:0}50%,97%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.strike,.him,.liked,.said,.note{animation:none}}
"""


def wordmark(a, x, y, t):
    used = a.text(x, y, "HEVY", 40, t["ink"], 900)
    px = x + used + 12
    w = a.width("PET", 40, 900) + 22
    a.add(f'<g transform="rotate(-6 {px + w / 2} {y - 14})">')
    a.rect(px, y - 39, w, 50, BLUE_FILL, 9)
    a.text(px + 11, y, "PET", 40, "#ffffff", 900)
    a.close()


def post_card(a, x, y, t):
    """A 540x560 stolen post."""
    a.rect(x, y, 540, 560, t["card"], 20, f'stroke="{t["line"]}" stroke-width="1.5"')
    a.add(f'<clipPath id="av"><circle cx="{x + 58}" cy="{y + 60}" r="32"/></clipPath>')
    a.add(f'<circle cx="{x + 58}" cy="{y + 60}" r="32" fill="{t["chip"]}"/>')
    a.image(x + 26, y + 28, 64, 64, AVATAR, 'clip-path="url(#av)"')

    tx = x + 108
    you = a.width("you", 27, 700)
    a.text(tx, y + 54, "you", 27, t["muted"], 700)
    a.open("strike")
    a.rect(tx - 4, y + 44, you + 8, 5, RED, 2.5)
    a.close()
    a.open("him")
    a.text(tx + you + 14, y + 54, "GORILLA", 27, t["ink"], 900)
    a.close()
    a.text(tx, y + 84, "yesterday", 19, t["muted"])

    a.text(x + 26, y + 146, "Chest Day", 36, t["ink"], 900)
    for i, (label, value) in enumerate((("Duration", "1h 4min"), ("Volume", "6,480 kg"), ("Sets", "18"))):
        sx = x + 26 + i * 170
        a.text(sx, y + 184, label, 18, t["muted"])
        a.text(sx, y + 214, value, 26, t["ink"], 700)
    a.rect(x + 26, y + 236, 488, 1.5, t["line"])

    for i, line in enumerate(("6 sets Bench Press (Barbell)", "4 sets Incline Press (Dumbbell)")):
        ly = y + 260 + i * 58
        a.rect(x + 26, ly, 46, 46, t["chip"], 23)
        a.add(f'<path d="M{x + 38} {ly + 17}v12M{x + 43} {ly + 13}v20M{x + 55} {ly + 13}v20M{x + 60} {ly + 17}v12'
              f'M{x + 43} {ly + 23}h12" stroke="{t["muted"]}" stroke-width="3" stroke-linecap="round" fill="none"/>')
        a.text(x + 86, ly + 31, line, 22, t["ink"])

    a.open("liked")
    a.text(x + 26, y + 408, "Liked by GORILLA, on his own post", 20, t["muted"], 700)
    a.close()
    a.rect(x, y + 430, 540, 1.5, t["line"])

    a.open("said")
    a.rect(x + 26, y + 454, 488, 80, t["chip"], 18)
    a.text(x + 48, y + 486, "GORILLA", 19, t["ink"], 900)
    a.text(x + 48, y + 515, "Great session. Very proud of me.", 23, t["ink"])
    a.close()


ALT_HERO = ("HEVY PET. A gorilla stole your account. A workout post where your name is crossed out, "
            "posted and liked by GORILLA. Example with invented data.")


def hero_wide(theme):
    t = THEMES[theme]
    a = Art(1200, 660, ALT_HERO, CSS)
    a.rect(0, 0, 1200, 660, t["page"], 24)
    wordmark(a, 44, 72, t)
    for i, line in enumerate(("A gorilla stole", "your account.")):
        a.text(42, 170 + i * 74, line, 74, t["ink"], 900)
    a.text(44, 298, "Your workouts. His ego.", 30, t["muted"], 700)

    a.image(180, 322, 320, 338, HERO_GORILLA)
    a.open("note")
    a.add('<g transform="rotate(-8 70 440)">')
    a.text(34, 420, "my", 36, t["pen"], 900, jitter=True)
    a.text(34, 462, "readme", 36, t["pen"], 900, jitter=True)
    a.text(34, 504, "now", 36, t["pen"], 900, jitter=True)
    a.close()
    a.add(f'<path d="M62 528c10 42 44 58 92 46m-22-16 24 15-20 20" fill="none" stroke="{t["pen"]}" '
          'stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
    a.close()

    post_card(a, 616, 40, t)
    a.text(886, 634, "Example with invented data", 19, t["muted"], anchor="middle")
    a.save(f"hero-{theme}.svg")


def hero_tall(theme):
    t = THEMES[theme]
    a = Art(600, 1220, ALT_HERO, CSS)
    a.rect(0, 0, 600, 1220, t["page"], 24)
    wordmark(a, 30, 68, t)
    for i, line in enumerate(("A gorilla stole", "your account.")):
        a.text(28, 162 + i * 70, line, 70, t["ink"], 900)
    a.text(30, 282, "Your workouts. His ego.", 30, t["muted"], 700)
    post_card(a, 30, 316, t)
    a.text(300, 910, "Example with invented data", 20, t["muted"], anchor="middle")
    a.image(268, 920, 284, 300, HERO_GORILLA)
    a.open("note")
    a.add('<g transform="rotate(-7 140 1060)">')
    a.text(48, 1040, "my readme", 44, t["pen"], 900, jitter=True)
    a.text(48, 1092, "now", 44, t["pen"], 900, jitter=True)
    a.close()
    a.add(f'<path d="M90 1122c40 44 100 50 158 20m-30-8 33 6-13 31" fill="none" stroke="{t["pen"]}" '
          'stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>')
    a.close()
    a.save(f"hero-tall-{theme}.svg")


def thread(theme):
    """The mock comment thread. The first exchange is the app's own landing copy."""
    t = THEMES[theme]
    turns = [
        (False, ["Great session.", "Very proud of me."]),
        (True, ["That was MY workout."]),
        (False, ["Then why is my name on it?"]),
        (True, ["You crossed mine out."]),
        (False, ["And I did it beautifully."]),
    ]
    height = 40 + sum(64 + 36 * len(lines) + 18 for _, lines in turns) + 44
    label = ("Example comment thread. Gorilla: Great session. Very proud of me. You: That was MY workout. "
             "Gorilla: Then why is my name on it? You: You crossed mine out. Gorilla: And I did it beautifully.")
    a = Art(640, height, label)
    a.rect(0, 0, 640, height, t["card"], 20, f'stroke="{t["line"]}" stroke-width="2"')
    a.add('<clipPath id="round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath>')
    y = 30
    for mine, lines in turns:
        h = 56 + 36 * len(lines)
        name = "You" if mine else "GORILLA"
        w = max(a.width(line, 28) for line in lines) + 48
        w = max(w, a.width(name, 22, 900) + 48)
        x = 640 - 28 - w if mine else 100
        if not mine:
            a.image(24, y + h - 62, 62, 62, AVATAR, 'clip-path="url(#round)"')
        a.rect(x, y, w, h, BLUE_FILL if mine else t["chip"], 22)
        a.text(x + 24, y + 36, name, 22, "#ffffff" if mine else t["ink"], 900)
        for i, line in enumerate(lines):
            a.text(x + 24, y + 74 + i * 36, line, 28, "#ffffff" if mine else t["ink"])
        y += h + 26
    a.text(320, height - 26, "Example. In the app you answer him with one tap.", 21, t["muted"], anchor="middle")
    a.save(f"thread-{theme}.svg")


def signature(theme):
    t = THEMES[theme]
    a = Art(640, 120, "Signed: the gorilla. You may keep the legs.")
    a.text(320, 62, "signed, the gorilla", 46, t["pen"], 900, anchor="middle", jitter=True)
    a.add(f'<path d="M170 88c80-22 150 16 230-6s60-2 76 6" fill="none" stroke="{t["pen"]}" '
          'stroke-width="5" stroke-linecap="round"/>')
    a.save(f"signature-{theme}.svg")


# The sadness ladder. The un-animated state shows every stage, so nothing depends on motion.
STAGES = (
    ("shocked", "Try 1", "Surprised."),
    ("sad-2", "Try 2", "One small tear."),
    ("sad-3", "Try 3", "Crying."),
    ("sad-4", "Try 4 and after", "Inconsolable."),
)
LADDER_CSS = """
.stage,.sob{transform-box:fill-box;transform-origin:center}
.stage{animation:turn 8s infinite both}
.s1{animation-delay:2s}.s2{animation-delay:4s}.s3{animation-delay:6s}
.sob{animation:sob .5s ease-in-out infinite}
@keyframes turn{0%,25%,100%{transform:scale(1)}8%,18%{transform:scale(1.045)}}
@keyframes sob{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
@media (prefers-reduced-motion:reduce){.stage,.sob{animation:none}}
"""


def ladder(theme, tall):
    t = THEMES[theme]
    label = ("Four drawings of the baby gorilla, one per failed reconnection attempt: surprised, one small tear, "
             "crying, inconsolable. From the fourth attempt on he stays inconsolable.")
    cols = 2 if tall else 4
    w, h = 288, 336
    a = Art(cols * w + (cols + 1) * 16, (4 // cols) * h + (4 // cols + 1) * 16, label, LADDER_CSS)
    for i, (mood, when, caption) in enumerate(STAGES):
        x, y = 16 + (i % cols) * (w + 16), 16 + (i // cols) * (h + 16)
        a.open(f"stage s{i}")
        a.rect(x, y, w, h, t["card"], 20, f'stroke="{t["line"]}" stroke-width="1.5"')
        if i == 3:
            a.open("sob")
        a.image(x + 24, y + 16, 240, 240, data_uri(ROOT / f"public/mascot/{mood}.webp", 300))
        if i == 3:
            a.close()
        a.text(x + w / 2, y + 284, when, 24, t["ink"], 900, anchor="middle")
        a.text(x + w / 2, y + 316, caption, 22, t["muted"], anchor="middle")
        a.close()
    a.save(f"ladder{'-tall' if tall else ''}-{theme}.svg")


# Exercise art as a slow conveyor belt. The tiles are light in both themes: his fur disappears on a dark page.
REEL = (
    ("bench", "Bench"), ("squat", "Squat"), ("deadlift", "Deadlift"), ("shoulder", "Shoulders"),
    ("curl", "Curls"), ("pulldown", "Pulldown"), ("row", "Row"), ("legpress", "Leg press"),
    ("lateral", "Raises"), ("triceps", "Triceps"), ("incline", "Incline"), ("cardio", "Cardio"),
)


def reel():
    t = THEMES["light"]
    step = 174
    span = step * len(REEL)
    css = (f".belt{{animation:belt 42s linear infinite}}@keyframes belt{{to{{transform:translateX(-{span}px)}}}}"
           "@media (prefers-reduced-motion:reduce){.belt{animation:none}}")
    a = Art(1200, 210, "The gorilla posing with exercise equipment: " +
            ", ".join(name.lower() for _, name in REEL) + ".", css)
    a.open("belt")
    for i in range(len(REEL) + 7):  # seven extra tiles cover the width while the belt wraps around
        key, name = REEL[i % len(REEL)]
        x = 8 + i * step
        a.rect(x, 8, 158, 194, t["card"], 20, f'stroke="{t["line"]}" stroke-width="2"')
        a.add(f'<use href="#art-{key}" x="{x + 9}" y="16"/>')
        a.text(x + 79, 186, name, 20, t["ink"], 700, anchor="middle")
    a.close()
    for key, _ in REEL:
        uri = data_uri(ROOT / f"public/art/{key}.webp", 160)
        a.shared.append(f'<image id="art-{key}" width="140" height="140" href="{uri}"/>')
    a.save("reel.svg")


def avatar_png():
    img = Image.open(ROOT / "public/mascot/avatar.png").convert("RGBA")
    img.resize((96, 96), Image.LANCZOS).save(OUT / "gorilla.png", optimize=True)


if __name__ == "__main__":
    for theme in THEMES:
        hero_wide(theme)
        hero_tall(theme)
        thread(theme)
        signature(theme)
        if all((ROOT / f"public/mascot/{mood}.webp").exists() for mood, *_ in STAGES):
            ladder(theme, tall=False)
            ladder(theme, tall=True)
    reel()
    avatar_png()
