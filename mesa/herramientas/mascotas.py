"""Esculpe las mascotas con fotos de referencia y escribe public/tres/modelos/<id>.bin (y su miniatura con --fotos).
Uso, desde mesa/:  python herramientas/mascotas.py [id ...] [--fotos]
Requiere numpy y fast-simplification; --fotos usa playwright con Edge.
Cada mascota es un campo de distancia (formas unidas con suavizado) más una función que pinta cada vértice. Ejes: x derecha, y arriba, z al frente."""
import struct, sys
from pathlib import Path
import numpy as np
import fast_simplification

ROOT = Path(__file__).resolve().parent.parent / 'public'
V = lambda *a: np.array(a, float)
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
def turn(x=0, y=0, z=0):
    c, s = np.cos, np.sin
    return np.array([[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]]) @ np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]) @ np.array([[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]])
def noise(p, f, seed=0):
    """Ruido suave de valores, entre -1 y 1."""
    p = p * f + seed * 17.3 + 100; i = np.floor(p).astype(np.int64); t = p - i; t = t * t * (3 - 2 * t); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = ((i[..., 0] + dx) * 73856093 ^ (i[..., 1] + dy) * 19349663 ^ (i[..., 2] + dz) * 83492791) % 10007 / 5003.5 - 1
                out = out + h * np.where(dx, t[..., 0], 1 - t[..., 0]) * np.where(dy, t[..., 1], 1 - t[..., 1]) * np.where(dz, t[..., 2], 1 - t[..., 2])
    return out
def ell(c, r, rot=None):
    c, r = V(*c), V(*r)
    def f(p):
        q = p - c; q = q @ rot if rot is not None else q; a = np.linalg.norm(q / r, axis=-1); b = np.linalg.norm(q / r ** 2, axis=-1)
        return a * (a - 1) / np.maximum(b, 1e-6)
    return f
def cap(a, b, ra, rb, flat=(1, 1, 1)):
    w = V(*flat); a, b = V(*a) * w, V(*b) * w; d = b - a
    def f(p):
        q = p * w - a; t = np.clip(q @ d / (d @ d), 0, 1); return (np.linalg.norm(q - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)) / max(w)
    return f
def join(parts):
    """Unión suave en orden: (k, forma); k negativo resta."""
    def f(p):
        out = None
        for k, g in parts:
            d = g(p)
            if out is None: out = d
            elif k > 0: h = np.maximum(k - np.abs(out - d), 0) / k; out = np.minimum(out, d) - h * h * k / 4
            else: k = -k; h = np.maximum(k - np.abs(out + d), 0) / k; out = np.maximum(out, -d) + h * h * k / 4
        return out
    return f
both = lambda k, make: [(k, make(-1)), (k, make(1))]
def chain(k, points, radii): return [(k, cap(points[i], points[i + 1], radii[i], radii[i + 1])) for i in range(len(points) - 1)]
def grad(f, p, e=2e-3):
    g = np.stack([f(p + e * np.eye(3)[i]) - f(p - e * np.eye(3)[i]) for i in range(3)], -1); return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
def surface(f, lo, hi, h, faces):
    """Malla del campo (surface nets), reducida y vuelta a pegar a la superficie."""
    axes = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]; n = [len(a) for a in axes]
    d = np.stack([f(np.stack(np.meshgrid([x], axes[1], axes[2], indexing='ij'), -1))[0] for x in axes[0]]); s = d < 0
    c = [s[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k] for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cell = ~(np.all(c, 0) | ~np.any(c, 0)); ids = -np.ones(cell.shape, int); ids[cell] = np.arange(cell.sum()); v = np.argwhere(cell) * h + V(*lo) + h / 2; tri = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3; a = np.take(s, range(n[ax] - 1), ax); b = np.take(s, range(1, n[ax]), ax); e = np.argwhere(a != b); e = e[(e[:, u] > 0) & (e[:, w] > 0) & (e[:, u] < n[u] - 1) & (e[:, w] < n[w] - 1)]
        def at(du, dw): q = e.copy(); q[:, u] -= du; q[:, w] -= dw; return ids[tuple(q.T)]
        q = np.stack([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], 1); flip = ~s[tuple(e.T)]; q[flip] = q[flip][:, ::-1]; tri += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    stick = lambda v: v - np.clip(f(v), -h, h)[:, None] * grad(f, v) * .9
    for _ in range(3): v = stick(v)
    tri = np.concatenate(tri); v, tri = fast_simplification.simplify(v.astype('f4'), tri.astype('i4'), target_count=faces, agg=2); v = v.astype(float)
    return stick(v), tri
def ball(c, r, paint, rot=None, seg=(14, 10)):
    """Pieza suelta (ojos, nariz, lengua): esfera deformada con color fijo o por dirección."""
    a, b = np.meshgrid(np.arange(seg[0]) / seg[0] * 2 * np.pi, np.linspace(0, np.pi, seg[1] + 1)[1:-1]); q = np.stack([np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)], -1).reshape(-1, 3); q = np.vstack([q, [[0, 0, 1], [0, 0, -1]]])
    m, n = seg[0], seg[1] - 1; t = []
    for i in range(n - 1):
        for j in range(m): k = (j + 1) % m; t += [[i * m + j, (i + 1) * m + j, (i + 1) * m + k], [i * m + j, (i + 1) * m + k, i * m + k]]
    for j in range(m): k = (j + 1) % m; t += [[m * n, j, k], [m * n + 1, (n - 1) * m + k, (n - 1) * m + j]]
    w = q * V(*r); w = w @ rot.T if rot is not None else w
    return w + V(*c), np.array(t), paint(q) if callable(paint) else np.tile(rgb(paint), (len(q), 1))
def hair(a, b, c, r, color):
    """Bigote: tira triangular curva."""
    t = np.linspace(0, 1, 6)[:, None]; mid = (1 - t) ** 2 * V(*a) + 2 * t * (1 - t) * V(*b) + t ** 2 * V(*c); w = r * (1 - .7 * t); ring = [mid + w * V(np.cos(x), np.sin(x), .3) for x in (0, 2.1, 4.2)]; v = np.stack(ring, 1).reshape(-1, 3); f = []
    for i in range(5):
        for j in range(3): k = (j + 1) % 3; f += [[i * 3 + j, i * 3 + k, i * 3 + 3 + k], [i * 3 + j, i * 3 + 3 + k, i * 3 + 3 + j]]
    return v, np.array(f), np.tile(rgb(color), (len(v), 1))
def eye(f, c, r, iris, pupil, rot, look=(0, 0), rim='#1d1512'):
    """Ojo con borde oscuro, iris, pupila y brillo, apoyado en la superficie de f."""
    for _ in range(12): c = V(*c) - rot @ V(0, 0, 1) * (f(V(*c)[None])[0] + r[2] * .3)
    def paint(q):
        x, y = q[:, 0] - look[0], q[:, 1] - look[1]; d = np.hypot(x, y); out = np.tile(rgb(rim), (len(q), 1)); front = q[:, 2] > 0
        out[front & (d < .86)] = rgb(iris); out[front & (np.hypot(x / pupil[0], y / pupil[1]) < 1)] = rgb('#0c0909'); return out
    n = rot @ V(0, 0, 1); up = rot @ V(0, 1, 0); right = rot @ V(1, 0, 0)
    return [ball(c, r, paint, rot, (28, 22)), ball(V(*c) + n * r[2] * .9 + up * r[1] * .34 - right * r[0] * .3, [r[0] * .2] * 2 + [r[2] * .2], '#fffdf6', rot, (8, 6))]

def gato_atigrado():
    """Gato pardo atigrado, robusto, sentado derecho: orejas grandes, ojos verde oliva, barbilla clara y patas con anillos."""
    tail = [(0, .09, -.27), (.19, .065, -.27), (.325, .055, -.1), (.335, .05, .08), (.25, .045, .22)]
    ear = lambda s: cap((s * .108, .895, .075), (s * .168, 1.055, .06), .07, .008, (1, 1, 1.9)); hollow = lambda s: cap((s * .112, .9, .118), (s * .163, 1.02, .088), .044, .004, (1, 1, 1.7))
    f = join([(0, ell((0, .25, -.07), (.25, .25, .255))), (.14, ell((0, .45, -.01), (.195, .27, .19))), (.1, ell((0, .5, .07), (.15, .2, .135))), (.1, cap((0, .6, .03), (0, .73, .07), .15, .135)),
        *both(.08, lambda s: ell((s * .175, .18, .03), (.115, .17, .175))), *both(.05, lambda s: ell((s * .185, .04, .17), (.056, .042, .105))),
        *both(.05, lambda s: cap((s * .088, .42, .1), (s * .08, .07, .175), .07, .046)), *both(.03, lambda s: ell((s * .08, .038, .205), (.056, .038, .068))),
        *[(.012, ell((s * .08 + t * .03, .034, .257 - abs(t) * .012), (.019, .027, .024))) for s in (-1, 1) for t in (-1, 0, 1)],
        *chain(.05, tail, [.055, .05, .047, .044, .032]), (.07, ell((0, .81, .09), (.178, .155, .158))), *both(.07, lambda s: ell((s * .085, .765, .15), (.085, .072, .075))),
        (.04, cap((0, .83, .19), (0, .775, .262), .05, .027)), *both(.03, lambda s: ell((s * .034, .742, .243), (.046, .036, .038))), (.03, ell((0, .712, .222), (.04, .028, .035))),
        *both(.03, ear), *both(-.012, hollow)])
    base, gold, dark, cream = rgb('#806a52'), rgb('#a88658'), rgb('#2b211b'), rgb('#e9dcc6')
    def paint(p, n):
        x, y, z = p.T; a = np.abs(x); w = noise(p, 9, 1); fine = noise(p, 70, 2); head = step(.66, .74, y); c = mix(np.tile(base, (len(p), 1)), gold, np.clip(.35 + .5 * noise(p, 6, 3) + .3 * fine, 0, 1))
        line = lambda d, r: 1 - step(r * .55, r, np.abs(d)); dark_ = np.zeros(len(p))
        body = (1 - head) * step(.1, .2, a + .9 * np.clip(-z, 0, 1)) * (1 - .8 * step(.1, .2, z) * (y > .12)); bands = np.sin((y * 1.0 + z * .55 + .025 * w) * 58 + 1.4 * w)
        dark_ = np.maximum(dark_, body * step(.15, .75, bands) * .85); dark_ = np.maximum(dark_, line(x + .01 * w, .065) * (z < -.02) * (y > .1) * .95 * (1 - head * (y > .9)))
        legs = (y < .4) & (z > .09) & (a < .15); dark_ = np.maximum(dark_, legs * step(.3, .8, np.sin(y * 74 + w)) * step(.07, .11, y) * .75)
        dark_ = np.maximum(dark_, step(-.1, .3, -np.abs(y - .56 + .5 * a) * 12 + .2) * (z > .08) * .55)  # collar tenue
        skull = head * (y > .84) * step(-.16, .02, z); dark_ = np.maximum(dark_, skull * np.maximum.reduce([line(a - .024 - .25 * (y - .86), .015), line(a - .066 - .35 * (y - .86), .016), line(x, .008)]) * .95)
        cheek = head * (a > .1) * (y < .83); dark_ = np.maximum(dark_, cheek * np.maximum(line(y - .8 - .25 * (a - .1), .012), line(y - .755 - .2 * (a - .1), .012)) * .9)
        t = np.array([0, .24, .47, .66, .84]); P = np.array(tail); d = np.linalg.norm(p[:, None] - P, axis=-1); along = (t * np.exp(-(d / .09) ** 2)).sum(1) / np.maximum(np.exp(-(d / .09) ** 2).sum(1), 1e-9); tail_ = (y < .125) & ((z < -.29) | (a > .255) | ((x > .2) & (z > .2) & (a > .245)))
        dark_ = np.where(tail_, np.maximum(step(.2, .7, np.sin(along * 44)), step(.74, .8, along)) * .95, dark_)
        c = mix(c, dark, np.clip(dark_ * (.88 + .2 * fine), 0, 1))
        pale = np.maximum.reduce([step(.06, .035, np.hypot(a * .75, (y - .727) * 1.05)) * (z > .18), .55 * step(.022, .012, np.abs(np.hypot((a - .078) / 1.0, (y - .822) / .9) - .052)) * (z > .14), .5 * step(.1, .02, a) * step(.3, .45, y) * step(.68, .6, y) * (z > .08), .55 * step(.07, .03, y) * (z > .1)])
        c = mix(c, cream, np.clip(pale, 0, 1)); inner = (y > .895) * step(.2, .6, n[:, 2]) * step(.03, .0, np.minimum(hollow(-1)(p), hollow(1)(p))); return mix(c, rgb('#b98279'), .85 * inner)
    extra = [ball((0, .772, .288), (.021, .014, .012), '#a4584f')]
    for s in (-1, 1):
        extra += eye(f, (s * .078, .822, .205), (.04, .038, .026), '#a9b052', (.36, .7), turn(y=s * .34, x=-.06))
        extra += [hair((s * .05, .748 + i * .009, .275), (s * .15, .765 + i * .022, .29), (s * .27, .735 + i * .035, .24), .0028, '#f3ece0') for i in (-1, 0, 1)]
        extra.append(hair((0, .76, .29), (s * .008, .735, .292), (s * .04, .735, .283), .004, '#2b1d19'))
    return f, paint, extra, 15500

def cocker():
    """Cocker spaniel inglés dorado, sentado: orejas largas y rizadas, hocico abierto con la lengua de fuera, pecho y patas con flecos."""
    lobe = lambda s: [(0, cap((s * .125, .875, .035), (s * .2, .74, .06), .05, .07, (1, 1, .8))), (.07, ell((s * .222, .62, .075), (.07, .17, .1), turn(z=s * .1))), (.05, ell((s * .228, .51, .085), (.066, .09, .092)))]
    shape = join([(0, ell((0, .24, -.13), (.235, .24, .25))), (.14, ell((0, .44, -.02), (.19, .28, .2))), (.1, ell((0, .47, .09), (.16, .21, .14))), (.1, cap((0, .58, .02), (0, .74, .05), .145, .125)),
        *both(.08, lambda s: ell((s * .195, .17, .02), (.11, .17, .19))), *both(.05, lambda s: ell((s * .235, .048, .19), (.068, .05, .1))),
        *both(.05, lambda s: cap((s * .112, .42, .1), (s * .122, .09, .19), .085, .068)), *both(.04, lambda s: ell((s * .124, .05, .235), (.078, .052, .088))),
        *[(.014, ell((s * .124 + t * .042, .043, .3 - abs(t) * .016), (.026, .036, .03))) for s in (-1, 1) for t in (-1, 0, 1)],
        (.05, cap((0, .17, -.34), (0, .25, -.43), .05, .035)), (.07, ell((0, .855, .05), (.145, .135, .15))), (.05, cap((0, .815, .15), (0, .79, .285), .082, .06)), *both(.03, lambda s: ell((s * .04, .765, .255), (.042, .05, .065))), (.02, ell((0, .688, .205), (.05, .024, .085), turn(x=.22)))])
    ears = lambda p: np.minimum(join(lobe(-1))(p), join(lobe(1))(p))
    def curls(p):
        """Ondas del pelo largo; valen cero en la cara."""
        x, y, z = np.moveaxis(p, -1, 0); a = np.abs(x); ear = step(.16, .2, a) * step(.84, .74, y) * step(.38, .46, y); fringe = np.maximum(step(.62, .5, y) * step(.02, .1, z) * .8, .35 * step(.66, .5, y)) * (1 - ear) * step(.06, .12, y)
        w = noise(p, 11, 5); return ear, fringe, np.sin(y * 70 + 3.4 * np.sin(z * 30 + 3 * w) + 2.2 * np.sin(x * 46 + 2 * w) + 3.4 * w), np.sin(x * 74 + 2.4 * np.sin(y * 30) + 3 * w)
    def f(p):
        ear, fringe, r1, r2 = curls(p); a = shape(p); b = ears(p); h = np.maximum(.018 - np.abs(a - b), 0) / .018
        return np.minimum(a, b) - h * h * .0045 - .0085 * ear * r1 - .0065 * fringe * r2
    base, deep, light = rgb('#d4934f'), rgb('#a8642c'), rgb('#f2cf9d')
    def paint(p, n):
        x, y, z = p.T; a = np.abs(x); ear, fringe, r1, r2 = curls(p); w = noise(p, 8, 2); fine = noise(p, 60, 4); c = mix(np.tile(base, (len(p), 1)), light, np.clip(.16 + .22 * w + .12 * fine, 0, 1))
        c = mix(c, deep, np.clip(ear * (.42 - .42 * r1) + .25 * ear + fringe * (.2 - .3 * r2), 0, .9)); c = mix(c, light, np.clip(ear * step(.3, 1, r1) * .5 * step(.7, .5, y) + .5 * step(.62, .4, y) * step(.05, .14, z) * step(.15, .03, a) + .45 * step(.11, .05, y) * (z > .1), 0, .8))
        head = (y > .68) & (a < .16); c = mix(c, light, head * .5 * step(.16, .24, z) * step(.83, .78, y)); c = mix(c, rgb('#fff3e0'), head * (1 - step(.006, .016, a)) * step(.84, .9, y) * step(.0, .07, z) * .85)
        c = mix(c, deep, head * .35 * step(.07, .05, np.hypot(a - .066, y - .872)) * (z > .1)); return mix(c, rgb('#3a1c16'), ((y < .735) & (y > .692) & (z > .15) & (a < .07) & (n[:, 1] * (1 if True else 0) > -.9)) * step(.738, .722, y) * .9)
    extra = [ball((0, .822, .338), (.037, .029, .026), '#171212'), ball((0, .717, .235), (.046, .018, .075), '#5a1f20'), ball((0, .7, .283), (.03, .011, .05), '#e9788a', turn(x=.45)), ball((0, .655, .322), (.032, .047, .011), '#ee8193', turn(x=-.12))]
    for s in (-1, 1): extra += eye(f, (s * .064, .873, .178), (.029, .03, .02), '#3b2014', (.62, .62), turn(y=s * .26, x=-.12))
    return f, paint, extra, 15000

def salchicha(body, back, warm, fire):
    """Salchicha de pelo corto, de pie: cuerpo largo y bajo, hocico largo, orejas caídas y patas cortas. Sin ropa."""
    flap = lambda s: ell((s * .142, .6, .375), (.024, .135, .082), turn(z=s * .17, x=-.1))
    f = join([(0, cap((0, .315, -.34), (0, .33, .18), .122, .135)), (.08, ell((0, .31, .225), (.128, .15, .145))), (.06, ell((0, .32, -.36), (.122, .128, .125))), (.05, ell((0, .25, .3), (.06, .08, .07))),
        (.1, cap((0, .4, .25), (0, .6, .35), .108, .095)), (.07, ell((0, .695, .385), (.122, .11, .135))), (.06, cap((0, .68, .47), (0, .632, .66), .072, .043)), *both(.03, lambda s: ell((s * .024, .625, .6), (.034, .032, .07))),
        *both(.05, lambda s: cap((s * .09, .27, .22), (s * .096, .06, .245), .064, .043)), *both(.03, lambda s: ell((s * .098, .034, .275), (.049, .034, .064))), *[(.01, ell((s * .098 + t * .027, .028, .325 - abs(t) * .01), (.017, .024, .02))) for s in (-1, 1) for t in (-1, 0, 1)],
        *both(.06, lambda s: ell((s * .092, .235, -.35), (.062, .125, .1))), *both(.04, lambda s: cap((s * .1, .17, -.39), (s * .1, .055, -.405), .045, .036)), *both(.03, lambda s: ell((s * .1, .032, -.375), (.044, .032, .062))),
        *chain(.03, [(0, .375, -.45), (0, .4, -.58), (0, .47, -.7)], [.04, .026, .012]), *both(.016, flap)])
    B, D, W = rgb(body), rgb(back), rgb(warm)
    def paint(p, n):
        x, y, z = p.T; a = np.abs(x); w = noise(p, 7, 1); fine = noise(p, 55, 2); c = mix(np.tile(B, (len(p), 1)), D, np.clip(step(-.1, .9, n[:, 1]) * .55 + .18 * w + .12 * fine, 0, 1)); flaps = np.minimum(flap(-1)(p), flap(1)(p)) < .012; c = mix(c, D, flaps * .6)
        spot = lambda u, v, k, r: step(r, r * .55, np.hypot(np.hypot(a - u, y - v), z - k))
        if fire:
            m = np.maximum.reduce([step(.5, .56, z) * step(.665 - .18 * 0, .645, y + .0 * z) * (y > .5), spot(.05, .765, .475, .036), spot(.085, .64, .47, .05), spot(.062, .33, .34, .062), step(.16, .1, y + .02 * w), step(.2, .13, y) * (a < .09) * .8, spot(0, .31, -.47, .05)]) * ~flaps
            c = mix(c, W, np.clip(m * (.95 + .1 * fine), 0, 1))
        else:
            m = np.maximum.reduce([step(.13, .05, y) * .7, spot(0, .3, .36, .12) * .55, step(.5, .6, z) * (y > .5) * .25]); c = mix(c, W, m); c = mix(c, rgb('#4a2413'), np.maximum(spot(.06, .722, .49, .05) * .55, step(.64, .7, z) * .6))
        return mix(c, rgb('#1c1210'), np.exp(-((y - .618 + .12 * (z - .6)) / .006) ** 2) * (z > .53) * (y > .5) * .75)
    extra = [ball((0, .66, .705), (.034, .027, .026), '#141010')]
    for s in (-1, 1): extra += eye(f, (s * .073, .722, .482), (.027, .027, .018), '#5c3219', (.5, .5), turn(y=s * .5, x=-.15))
    return f, paint, extra, 11000

def perro_miel():
    """Perro fuerte de pelo corto color miel, de pie: cabeza ancha, hocico corto café, orejas dobladas, ojos ámbar, nariz rosada y puntas de los dedos blancas."""
    fold = lambda s: [(0, cap((s * .15, .97, .36), (s * .222, .978, .375), .05, .04, (1, 1.5, 1))), (.04, cap((s * .218, .97, .385), (s * .245, .855, .43), .044, .016, (1.5, 1, 1)))]
    f = join([(0, ell((0, .56, -.3), (.165, .165, .22))), (.15, ell((0, .565, -.02), (.165, .17, .3))), (.12, ell((0, .55, .2), (.185, .2, .18))), (.06, ell((0, .45, .27), (.12, .12, .1))), (.12, cap((0, .63, .2), (0, .8, .31), .15, .13)),
        (.08, ell((0, .87, .37), (.185, .15, .155))), *both(.06, lambda s: ell((s * .11, .83, .42), (.095, .092, .092))), (.06, cap((0, .825, .46), (0, .8, .575), .1, .082)), *both(.03, lambda s: ell((s * .054, .775, .565), (.058, .058, .064))), (.03, ell((0, .745, .535), (.05, .03, .06))),
        *both(.07, lambda s: cap((s * .125, .48, .17), (s * .125, .28, .19), .085, .056)), *both(.04, lambda s: cap((s * .125, .28, .19), (s * .128, .07, .2), .052, .042)), *both(.03, lambda s: ell((s * .13, .035, .235), (.056, .037, .072))), *[(.01, ell((s * .13 + t * .031, .03, .292 - abs(t) * .012), (.019, .027, .024))) for s in (-1, 1) for t in (-1, 0, 1)],
        *both(.08, lambda s: ell((s * .115, .44, -.34), (.078, .17, .125))), *both(.05, lambda s: cap((s * .125, .33, -.36), (s * .128, .2, -.45), .062, .04)), *both(.03, lambda s: cap((s * .128, .2, -.45), (s * .13, .06, -.42), .038, .036)), *both(.03, lambda s: ell((s * .132, .034, -.385), (.05, .036, .07))), *[(.01, ell((s * .132 + t * .028, .03, -.33 - abs(t) * .012), (.017, .025, .022))) for s in (-1, 1) for t in (-1, 0, 1)],
        *chain(.04, [(0, .63, -.5), (0, .52, -.6), (0, .4, -.66), (0, .33, -.72)], [.045, .036, .026, .014]), *both(.02, lambda s: join(fold(s)))])
    base, top, brown, white = rgb('#bd8a55'), rgb('#8a6a4c'), rgb('#7d4e33'), rgb('#f3ebe0')
    def paint(p, n):
        x, y, z = p.T; a = np.abs(x); w = noise(p, 7, 1); fine = noise(p, 60, 2); head = step(.72, .8, y) * step(.2, .28, z); c = mix(np.tile(base, (len(p), 1)), top, np.clip(step(.2, .95, n[:, 1]) * (.6 + .25 * fine) * (1 - .6 * head) + .12 * w, 0, 1))
        c = mix(c, rgb('#d7ab78'), np.clip(step(.1, .8, -n[:, 1]) * .5 + step(.1, .03, a) * (z > .2) * (y < .62) * (y > .35) * .45, 0, 1))
        c = mix(c, brown, np.clip(step(.47, .57, z) * (y > .68) * .7 + head * .16 + step(.3, .1, y) * .3 + .45 * (np.minimum(join(fold(-1))(p), join(fold(1))(p)) < .012), 0, .9)); c = mix(c, top, head * line_(x, .014) * (y > .88) * .6)
        c = mix(c, rgb('#b58e78'), step(.79, .74, y) * (z > .5) * (y > .68) * .55); toes = step(.05, .03, y) * np.maximum(step(.275, .295, z), (z < -.3) * step(-.345, -.325, z)); c = mix(c, white, toes * .9)
        return mix(c, rgb('#2c1712'), np.exp(-((y - .772 + .5 * (a - .03).clip(0) ) / .0065) ** 2) * (z > .5) * (y > .7) * .8)
    extra = [ball((0, .835, .663), (.044, .032, .026), '#a8646a')] + [ball((s * .018, .831, .687), (.008, .007, .005), '#4a2226', None, (8, 6)) for s in (-1, 1)]
    for s in (-1, 1): extra += eye(f, (s * .098, .888, .5), (.028, .024, .018), '#b9802f', (.5, .5), turn(y=s * .4, x=-.08))
    return f, paint, extra, 14500

line_ = lambda d, r: 1 - step(r * .4, r, np.abs(d))
PETS = {'perroMiel': perro_miel, 'gatoAtigrado': gato_atigrado, 'cocker': cocker, 'salchichaCanela': lambda: salchicha('#a9592a', '#7c3c1b', '#c98148', False), 'salchichaNegra': lambda: salchicha('#1d1a1a', '#100e0f', '#b9682f', True)}
def build(name):
    f, paint, extra, faces = PETS[name](); v, t = surface(f, (-.4, -.05, -.84), (.4, 1.15, .84), .0085, faces); n = grad(f, v)
    shade = np.mean([np.clip(f(v + n * h) / h, 0, 1) for h in (.03, .07, .13)], 0); c = paint(v, n) * (.52 + .48 * shade)[:, None]; parts = [(v, t, c), *extra]; at = 0; T = []
    for q, tri, _ in parts: T.append(tri + at); at += len(q)
    v, t, c = np.vstack([p[0] for p in parts]), np.vstack(T), np.vstack([p[2] for p in parts]); a = v[t]; out = np.einsum('ij,ij->', a[:, 0], np.cross(a[:, 1], a[:, 2])); assert out > 0, 'malla al revés'
    v = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1); lo, hi = v.min(0), v.max(0); o = (lo + hi) / 2; o[2] = lo[2]
    data = struct.pack('<II', len(v), len(t)) + np.rint((v - o) / (hi - lo).max() * 32767).astype('<i2').tobytes() + t.astype('<u2').tobytes() + np.clip(np.rint(c), 0, 255).astype('u1').tobytes()
    (ROOT / f'tres/modelos/{name}.bin').write_bytes(data); print(name, len(v), 'vértices', len(t), 'caras', len(data), 'bytes', (hi - lo).round(2))

TURN = lambda name: -.62 if 'salchicha' in name or name == 'perroMiel' else -.24 # igual que en figuras.js
def photos(names, sheet=None):
    """Miniaturas con la luz del juego; sheet: hoja de revisión con varios ángulos."""
    import base64, threading, http.server, functools
    from playwright.sync_api import sync_playwright
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='msedge', args=['--enable-unsafe-swiftshader']); page = browser.new_page(viewport={'width': 1240, 'height': 310 * len(names)}); page.goto(f'http://127.0.0.1:{server.server_port}/fichas.js')
            page.evaluate("""async () => { document.body.innerHTML = ''; document.body.style = 'background:#dfe6e2;margin:0;line-height:0'; const { THREE: T, loadModel } = await import('/tres/escena.js');
              window.draw = async (name, turn, size, lift = 1) => { const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(size, size); const s = new T.Scene(), c = new T.OrthographicCamera(-.6, .6, .6, -.6, .01, 20), m = new T.Mesh(await loadModel(name), new T.MeshStandardMaterial({ vertexColors: true, roughness: .7 })); m.rotation.y = turn; s.add(m);
                const l = new T.DirectionalLight(0xfff5ed, 2.25); l.position.set(-3, 5, 4); s.add(l, new T.HemisphereLight(0xf6faff, 0xffe7e1, 1.75)); const v = new T.Box3().setFromObject(m).getCenter(new T.Vector3()); c.position.copy(v).add(new T.Vector3(0, lift, 4)); c.lookAt(v); r.render(s, c); const i = document.createElement('img'); i.src = r.domElement.toDataURL(); document.body.append(i); await i.decode(); r.dispose(); r.forceContextLoss(); return i.src; }; }""")
            if sheet:
                for name in names:
                    for a in (TURN(name), 0, -1.57, 2.6): page.evaluate('([n, a]) => draw(n, a, 310)', [name, a])
                page.screenshot(path=sheet)
            else:
                for name in names: (ROOT / f'huella/{name}.png').write_bytes(base64.b64decode(page.evaluate('([n, a]) => draw(n, a, 144)', [name, TURN(name)]).split(',')[1]))
            browser.close()
    finally: server.shutdown()

if __name__ == '__main__':
    args = sys.argv[1:]; names = [a for a in args if a in PETS] or list(PETS)
    for name in names: build(name)
    if '--fotos' in args: photos(names)
    if '--hoja' in args: photos(names, args[args.index('--hoja') + 1])
