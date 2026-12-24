"""Fotografías sintéticas de demostración para LILA.

Escenas procedurales con grano analógico, viñeta y virado partido, sobre la paleta
del sistema (Frida: cobalto, rosa mexicano, cempasúchil, jade, granada · Pizarnik: lila, tinta).
Son placeholders deliberadamente fotográficos: ejercitan el mismo camino que una foto real.

Uso: python scripts/gen_photos.py  →  seed/media/*.jpg
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "seed" / "media"
OUT.mkdir(parents=True, exist_ok=True)

C = {
    "tinta": (20, 18, 16), "noche": (14, 12, 24), "indigo": (28, 30, 74), "cobalto": (31, 78, 156),
    "lila": (154, 134, 184), "hueso": (236, 229, 216), "rosa": (228, 0, 124), "cempasuchil": (232, 163, 61),
    "jade": (46, 125, 91), "granada": (158, 27, 50), "piel": (196, 150, 122), "sal": (214, 214, 206),
    "mar": (120, 142, 150), "ocre": (176, 120, 58),
}


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(w, h, stops):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / (h - 1)
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                col = mix(c0, c1, (t - p0) / max(p1 - p0, 1e-6))
                break
        d.line([(0, y), (w, y)], fill=col)
    return img


def layer(base, draw_fn, blur=0, opacity=1.0):
    """Dibuja sobre una capa con máscara propia, la difumina y la funde."""
    w, h = base.size
    col = Image.new("RGB", (w, h))
    mask = Image.new("L", (w, h), 0)
    draw_fn(ImageDraw.Draw(col), ImageDraw.Draw(mask), w, h)
    if blur:
        col = col.filter(ImageFilter.GaussianBlur(blur))
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    if opacity < 1:
        mask = mask.point(lambda v: int(v * opacity))
    base.paste(col, (0, 0), mask)
    return base


def glow(base, cx, cy, r, color, strength=0.8):
    def d(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=color)
        m.ellipse([cx - r, cy - r, cx + r, cy + r], fill=int(255 * strength))
    return layer(base, d, blur=r * 0.6)


def finish(img, grain=18, vignette=0.55, shadows=(10, 12, 30), highlights=(255, 244, 228), seed=0):
    w, h = img.size
    # Virado partido: sombras frías, luces cálidas.
    gray = img.convert("L")
    tone = Image.merge("RGB", [gray.point(lambda v, i=i: int(shadows[i] + (highlights[i] - shadows[i]) * v / 255)) for i in range(3)])
    img = Image.blend(img, tone, 0.22)
    # Viñeta.
    vig = Image.new("L", (w, h), 0)
    ImageDraw.Draw(vig).ellipse([-w * 0.25, -h * 0.2, w * 1.25, h * 1.2], fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(min(w, h) * 0.18))
    dark = Image.new("RGB", (w, h), (0, 0, 0))
    img = Image.composite(img, Image.blend(img, dark, vignette), vig)
    # Grano de película (luminancia), centrado en gris medio.
    random.seed(seed)
    noise = Image.effect_noise((w, h), grain).convert("RGB")
    img = ImageChops.add(img, ImageChops.subtract(noise, Image.new("RGB", (w, h), (128, 128, 128))), 1.0, 0)
    img = ImageChops.subtract(img, ImageChops.subtract(Image.new("RGB", (w, h), (128, 128, 128)), noise), 1.0, 0)
    return img.filter(ImageFilter.GaussianBlur(0.6))


P = (1200, 1500)   # retrato 4:5
L = (1500, 1000)   # apaisado 3:2


def espejo_luna():
    w, h = P
    img = gradient(w, h, [(0, C["noche"]), (1, C["indigo"])])
    def frame(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=mix(C["indigo"], C["lila"], 0.35))
        m.rounded_rectangle([w * .26, h * .14, w * .74, h * .82], radius=int(w * .24), fill=200)
    layer(img, frame, blur=6)
    glow(img, int(w * .52), int(h * .36), int(w * .09), C["hueso"], 1)
    glow(img, int(w * .52), int(h * .36), int(w * .22), C["lila"], .45)
    return finish(img, seed=1)


def habitacion_azul():
    w, h = L
    img = gradient(w, h, [(0, mix(C["cobalto"], C["noche"], .2)), (.72, C["cobalto"]), (.721, mix(C["ocre"], C["tinta"], .55)), (1, C["tinta"])])
    def window(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=C["hueso"])
        m.rectangle([w * .58, h * .16, w * .78, h * .58], fill=235)
    layer(img, window, blur=4)
    def spill(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=C["cempasuchil"])
        m.polygon([(w * .58, h * .72), (w * .78, h * .72), (w * .98, h), (w * .3, h)], fill=110)
    layer(img, spill, blur=40)
    return finish(img, seed=2)


def doble():
    w, h = P
    img = gradient(w, h, [(0, C["lila"]), (1, mix(C["lila"], C["noche"], .7))])
    for x, a in ((.36, .9), (.64, .55)):
        def fig(c, m, w, h, x=x, a=a):
            c.rectangle([0, 0, w, h], fill=C["noche"])
            m.ellipse([w * (x - .07), h * .22, w * (x + .07), h * .36], fill=int(255 * a))
            m.rounded_rectangle([w * (x - .13), h * .37, w * (x + .13), h * 1.05], radius=int(w * .1), fill=int(255 * a))
        layer(img, fig, blur=18)
    return finish(img, seed=3, vignette=.4)


def lila_1940():
    w, h = L
    img = gradient(w, h, [(0, C["noche"]), (.45, C["indigo"]), (.78, C["lila"]), (.8, mix(C["tinta"], C["indigo"], .3)), (1, C["tinta"])])
    glow(img, int(w * .7), int(h * .74), 14, C["cempasuchil"], 1)
    glow(img, int(w * .7), int(h * .74), 70, C["rosa"], .35)
    return finish(img, seed=4)


def ofrenda():
    w, h = P
    img = gradient(w, h, [(0, C["tinta"]), (1, mix(C["granada"], C["tinta"], .6))])
    rnd = random.Random(5)
    for _ in range(46):
        x, y = rnd.uniform(.08, .92) * w, rnd.uniform(.45, .95) * h
        r = rnd.uniform(.03, .07) * w
        col = rnd.choice([C["cempasuchil"], C["cempasuchil"], mix(C["cempasuchil"], C["granada"], .4)])
        glow(img, int(x), int(y), int(r), col, rnd.uniform(.6, 1))
    for x in (.3, .52, .74):
        glow(img, int(w * x), int(h * .36), 10, C["hueso"], 1)
        glow(img, int(w * x), int(h * .36), 60, C["cempasuchil"], .4)
    return finish(img, seed=5)


def rosa_mexicano():
    w, h = P
    img = gradient(w, h, [(0, mix(C["rosa"], C["hueso"], .12)), (1, mix(C["rosa"], C["granada"], .45))])
    rnd = random.Random(6)
    def leaves(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=mix(C["granada"], C["tinta"], .5))
        for _ in range(26):
            cx, cy = rnd.uniform(-.1, .7) * w, rnd.uniform(-.1, .6) * h
            a = rnd.uniform(0, math.pi)
            lw, lh = rnd.uniform(.05, .1) * w, rnd.uniform(.16, .28) * h
            pts = [(cx + math.cos(a + t) * lw * math.cos(t * 2) - math.sin(a) * lh * math.sin(t) * .5,
                    cy + math.sin(a + t) * lh * .5) for t in [i / 12 * 2 * math.pi for i in range(12)]]
            m.polygon(pts, fill=150)
    layer(img, leaves, blur=22)
    return finish(img, seed=6, vignette=.35)


def granada():
    w, h = L
    img = gradient(w, h, [(0, mix(C["granada"], C["tinta"], .55)), (1, C["tinta"])])
    rnd = random.Random(7)
    cx, cy = w * .5, h * .52
    for _ in range(120):
        a, r = rnd.uniform(0, 2 * math.pi), rnd.uniform(0, h * .3) ** 1 * rnd.uniform(.6, 1)
        x, y = cx + math.cos(a) * r * 1.2, cy + math.sin(a) * r
        glow(img, int(x), int(y), int(rnd.uniform(10, 18)), mix(C["granada"], C["rosa"], rnd.uniform(0, .5)), .95)
    return finish(img, seed=7)


def jardin_casa_azul():
    w, h = P
    img = gradient(w, h, [(0, C["cobalto"]), (1, mix(C["cobalto"], C["noche"], .4))])
    rnd = random.Random(8)
    for _ in range(40):
        glow(img, int(rnd.uniform(0, w)), int(rnd.uniform(.4, 1.05) * h), int(rnd.uniform(.05, .12) * w),
             mix(C["jade"], C["tinta"], rnd.uniform(0, .5)), rnd.uniform(.6, 1))
    glow(img, int(w * .78), int(h * .2), int(w * .14), C["cempasuchil"], .55)
    return finish(img, seed=8)


def sal():
    w, h = L
    img = gradient(w, h, [(0, C["hueso"]), (.55, C["sal"]), (.551, mix(C["mar"], C["hueso"], .45)), (1, mix(C["mar"], C["sal"], .3))])
    return finish(img, seed=9, vignette=.2, grain=24)


def marea_baja():
    w, h = P
    img = gradient(w, h, [(0, C["sal"]), (1, C["mar"])])
    rnd = random.Random(10)
    def ripples(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=C["hueso"])
        for i in range(30):
            y = h * (.35 + i * .022) + rnd.uniform(-4, 4)
            m.line([(0, y), (w, y + rnd.uniform(-20, 20))], fill=rnd.randint(80, 200), width=rnd.randint(2, 6))
    layer(img, ripples, blur=3)
    return finish(img, seed=10, vignette=.3, grain=22)


def mano():
    w, h = P
    img = gradient(w, h, [(0, C["hueso"]), (1, mix(C["hueso"], C["ocre"], .25))])
    def hand(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=C["piel"])
        m.ellipse([w * .3, h * .42, w * .72, h * .78], fill=240)
        for i, (dx, ln) in enumerate(((.33, .26), (.42, .32), (.52, .33), (.62, .28))):
            m.rounded_rectangle([w * dx, h * (.46 - ln * .9), w * (dx + .075), h * .55], radius=int(w * .04), fill=240)
    layer(img, hand, blur=26)
    return finish(img, seed=11, vignette=.3)


def ultima_luz():
    w, h = L
    img = gradient(w, h, [(0, C["tinta"]), (1, C["tinta"])])
    def band(c, m, w, h):
        c.rectangle([0, 0, w, h], fill=C["hueso"])
        m.polygon([(w * .2, 0), (w * .34, 0), (w * .62, h), (w * .44, h)], fill=200)
    layer(img, band, blur=30)
    glow(img, int(w * .45), int(h * .62), 120, C["cempasuchil"], .3)
    return finish(img, seed=12)


SCENES = {
    "espejo-con-luna": espejo_luna, "habitacion-azul": habitacion_azul, "doble": doble,
    "lila-a-las-19-40": lila_1940, "ofrenda": ofrenda, "rosa-mexicano": rosa_mexicano,
    "corazon-de-granada": granada, "jardin-de-la-casa-azul": jardin_casa_azul, "sal": sal,
    "marea-baja": marea_baja, "mano": mano, "ultima-luz": ultima_luz,
}

if __name__ == "__main__":
    for name, fn in SCENES.items():
        img = fn()
        img.save(OUT / f"{name}.jpg", "JPEG", quality=84, optimize=True, progressive=True)
        print(f"{name}.jpg  {img.size[0]}x{img.size[1]}")
