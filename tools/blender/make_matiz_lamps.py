"""
Chevrolet Matiz — old fara dizaynlari: qora linza, angel eyes, LED matritsa, kiprik, tonirovka. O'zimizning dizayn.
Zavod shishasi va kuzov yuzasi tools/lamps-matiz.mjs dan keladi:  npm run lamps:matiz

Fara og'zi — old tomondan qaraganda doira, lekin tekisligi ~40° orqaga qiya. Hamma ichki shakl og'iz markazi atrofida
(rho, burchak) bilan beriladi: rho = 1 — shisha cheti. Avval o'ng fara (+X) yasaladi, chapi — ko'zgu nusxa.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geom import *
from collections import Counter

GLASS, SKIN, CHROME, OUT = sys.argv[sys.argv.index('--') + 1:][:4]
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS.update({
    'black': material('black', (0.01, 0.01, 0.01), 0.1, 0.12), 'plastic': material('plastic', (0.02, 0.02, 0.02), 0, 0.7),
    'chrome': material('chrome', (0.8, 0.8, 0.82), 1.0, 0.1), 'smoked': material('smoked', (0.1, 0.11, 0.12), 1.0, 0.2),
    'drl': material('drl', (0.85, 0.88, 0.92), 0, 0.25), 'paint': material('paint', (0.6, 0.6, 0.6), 0, 0.3),
    'lens': material('lens', (0.35, 0.48, 0.62), 0, 0.02), 'smoke': material('smoke', (0.004, 0.004, 0.005), 0, 0.04),
    'clear': material('clear', (0.01, 0.01, 0.012), 0, 0.03),  # zavod shishasi oqish: ichi qora farani kulrang qilib qo'yadi
})
for nm, a in (('lens', 0.32), ('smoke', 0.78), ('clear', 0.14)):  # shaffof: saytda GLB'dagi o'z materiali qoladi (rol: original)
    MATS[nm].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = a
    MATS[nm].surface_render_method = 'BLENDED'

tris = lambda f: np.fromfile(f, '<f4').reshape(-1, 3).astype(float)
bvh = lambda a: BVHTree.FromPolygons([Vector(p) for p in a], [(i, i + 1, i + 2) for i in range(0, len(a), 3)])
G = tris(GLASS)
skin = bvh(tris(SKIN))

# ── Og'iz: shisha chetining konturi va tekisligi ──────────────
key = [tuple(p) for p in np.round(G, 4)]
edges = Counter(tuple(sorted((key[i + a], key[i + (a + 1) % 3]))) for i in range(0, len(key), 3) for a in range(3))
rim = np.array(sorted({p for e, n in edges.items() if n == 1 for p in e}))
C0 = rim.mean(0)
NRM = np.linalg.svd(rim - C0)[2][2]
NRM = NRM * -np.sign(NRM[2])
cx, cy = (rim.min(0) + rim.max(0))[:2] / 2
SX, SY = -NRM[0] / NRM[2], -NRM[1] / NRM[2]
plane = lambda x, y: C0[2] + (x - C0[0]) * SX + (y - C0[1]) * SY
ang = np.arctan2(rim[:, 1] - cy, rim[:, 0] - cx)
o = np.argsort(ang)
TH, RR = ang[o], np.hypot(rim[o, 0] - cx, rim[o, 1] - cy)
radius = lambda th: np.interp(th, TH, RR, period=2 * math.pi)
ZC = float(plane(cx, cy))
print('fara markazi', round(cx, 4), round(cy, 4), 'z', round(ZC, 4), 'R', RR.min().round(4), RR.max().round(4), 'qiyalik', round(SX, 3), round(SY, 3))

def welded(a):
    """Uchburchaklar ro'yxati → umumiy nuqtali mesh (silliq soya uchun)."""
    ids = {}
    idx = [ids.setdefault(tuple(p), len(ids)) for p in np.round(a, 4)]
    return np.array(list(ids)), [t for t in (idx[i:i + 3] for i in range(0, len(idx), 3)) if len(set(t)) == 3]


# zavod xrom kosasining faqat oldingi halqasi: shisha cheti bilan kuzov orasini yopib turadi
R3 = tris(CHROME).reshape(-1, 3, 3)
LIP = R3[((R3[:, :, 2] - plane(R3[:, :, 0], R3[:, :, 1])) < 0.0045).all(1)].reshape(-1, 3)
lip_rho = np.hypot(LIP[:, 0] - cx, LIP[:, 1] - cy) / radius(np.arctan2(LIP[:, 1] - cy, LIP[:, 0] - cx))
print('halqa', len(LIP) // 3, 'rho', lip_rho.min().round(3), lip_rho.max().round(3))

M = 72
T = np.linspace(0, 2 * math.pi, M, endpoint=False)
DEEP, TILT = 0.044, 0.55  # ichki yuza: og'iz markazidan shuncha ichkarida va og'izdan kamroq qiya
inner = lambda x, y, d=0.0: ZC + DEEP + (x - cx) * SX * TILT + (y - cy) * SY * TILT + d


def add(parent, name, v, f, mat, angle=35):
    uv = [[(0, 0)] * len(q) for q in f]
    make_object(name, v, f, uv, mat, parent, angle)
    make_object(name + '_l', v * [-1, 1, 1], f, uv, mat, parent, angle)


def loft(loops, cap=False):
    """Yopiq halqalar orasidagi yuza; cap — oxirgi halqa yopiladi."""
    n = len(loops[0])
    v = np.concatenate(loops)
    f = [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(len(loops) - 1) for k in range(n)]
    if cap: f.append([(len(loops) - 1) * n + k for k in range(n)])
    return v, f


def ring_rim(rho, d):
    """Og'iz tekisligidan d ichkaridagi halqa."""
    x, y = cx + rho * radius(T) * np.cos(T), cy + rho * radius(T) * np.sin(T)
    return np.stack([x, y, plane(x, y) + d], 1)


def ring_in(r, d=0.0, px=0.0, py=0.0, flat=None):
    """Ichki yuzadagi r radiusli doira (metr). flat — berilsa, z shu tekislikda (linza kabi oldinga qaragan)."""
    x, y = cx + px + r * np.cos(T), cy + py + r * np.sin(T)
    return np.stack([x, y, inner(x, y, d) if flat is None else np.full(M, flat)], 1)


def bucket(g, hole, step=True, mat='plastic'):  # mat: yaltiroq qora qiya yuzada yorug' devorni aks ettirib, kulrang ko'rinadi
    """Qora kosa: shisha chetidan ichkariga devor, keyin hole radiusigacha tekis yuza (bir pog'onali)."""
    def bottom(rho):
        x, y = cx + rho * radius(T) * np.cos(T), cy + rho * radius(T) * np.sin(T)
        return np.stack([x, y, np.maximum(inner(x, y), plane(x, y) + 0.006)], 1)
    loops = [ring_rim(0.985, 0.002), ring_rim(0.955, 0.004), bottom(0.93), bottom(0.90)]
    if step: loops += [ring_in(0.088, 0.0), ring_in(0.0875, 0.005), ring_in(hole + 0.006, 0.005)]
    loops.append(ring_in(hole, 0.005 if step else 0.0))
    v, f = loft(loops, cap=hole < 0.002)
    add(g, 'bucket', v, f, mat, 30)
    add(g, 'lip', *welded(LIP), 'smoked', 40)
    add(g, 'glass', *welded(G), 'clear', 60)


def torus(g, name, r, w, mat, lift=-0.004, a0=0, a1=360, n=10):
    """Yorug'lik halqasi: ichki yuza ustida, a0..a1 gradus."""
    full = a1 - a0 >= 360
    th = np.radians(np.linspace(a0, a1, 97))[:-1 if full else None]
    x, y = cx + r * np.cos(th), cy + r * np.sin(th)
    P = np.stack([x, y, inner(x, y, lift)], 1)
    out = np.stack([np.cos(th), np.sin(th), np.zeros(len(th))], 1)
    q = np.linspace(0, 2 * math.pi, n, endpoint=False)
    v = np.array([p + e * w * math.cos(a) + np.array([0, 0, -1]) * w * math.sin(a) for p, e in zip(P, out) for a in q])
    m = len(P)
    f = [[i * n + k, i * n + (k + 1) % n, ((i + 1) % m) * n + (k + 1) % n, ((i + 1) % m) * n + k] for i in range(m if full else m - 1) for k in range(n)]
    if not full: f += [list(range(n)), [(m - 1) * n + k for k in range(n)][::-1]]
    add(g, name, v, f, mat, 60)


def projector(g, a, z, hole, shroud, px=0.0, py=0.0):
    """Linza: oldinga qaragan shisha gumbaz, atrofida shroud halqasi, ichida yonadigan disk."""
    v, f = loft([ring_in(hole + 0.001, 0.004, px, py), ring_in((hole + a) / 2 + 0.003, px=px, py=py, flat=z + 0.004), ring_in(a + 0.0035, px=px, py=py, flat=z - 0.003),
                 ring_in(a + 0.0010, px=px, py=py, flat=z - 0.003), ring_in(a, px=px, py=py, flat=z + 0.004)])
    add(g, 'shroud', v, f, shroud, 30)
    v, f = loft([ring_in(a, px=px, py=py, flat=z + 0.004), ring_in(a * 0.94, px=px, py=py, flat=z + 0.020), ring_in(a * 0.79, px=px, py=py, flat=z + 0.024)])
    add(g, 'cup', v, f, 'smoked', 30)
    v, f = loft([ring_in(a * 0.80, px=px, py=py, flat=z + 0.0235), ring_in(a * 0.3, px=px, py=py, flat=z + 0.021)], cap=True)
    add(g, 'glow', v, f, 'drl', 60)
    dome = [ring_in(a * math.cos(q), px=px, py=py, flat=z - 0.42 * a * math.sin(q)) for q in np.radians([0, 12, 25, 40, 55, 70, 84])]
    v, f = loft(dome, cap=True)
    add(g, 'dome', v, f, 'lens', 60)


def linza():
    g = group('matiz-fara-linza')
    bucket(g, 0.058)
    projector(g, 0.041, ZC + 0.016, 0.058, 'chrome')
    return g


def angel():
    g = group('matiz-fara-angel')
    bucket(g, 0.046)
    projector(g, 0.031, ZC + 0.016, 0.046, 'smoked')
    torus(g, 'halo', 0.0765, 0.0052, 'drl', -0.001)
    torus(g, 'halo_in', 0.0535, 0.0030, 'drl', 0.001)
    return g


def matritsa():
    """Yetti olti burchakli LED uyacha, tashqarisida pastdan ochiq yoy."""
    g = group('matiz-fara-matritsa')
    bucket(g, 0.001, step=False)
    torus(g, 'arc', 0.0815, 0.0038, 'drl', -0.004, -62, 242)
    def hexa(px, py, r, d, rot=30):
        a = np.radians(np.arange(6) * 60 + rot)
        x, y = cx + px + r * np.cos(a), cy + py + r * np.sin(a)
        return np.stack([x, y, inner(cx + px, cy + py, d) + (x - cx - px) * SX * 0.25 + (y - cy - py) * SY * 0.25], 1)
    p = 0.0475
    for j, (px, py) in enumerate([(0, 0)] + [(p * math.cos(a), p * math.sin(a)) for a in np.radians(np.arange(6) * 60)]):
        v, f = loft([hexa(px, py, 0.0255, 0.012), hexa(px, py, 0.0255, -0.010), hexa(px, py, 0.0235, -0.012), hexa(px, py, 0.0175, 0.000)])
        add(g, f'cell_{j}', v, f, 'smoked', 20)
        v, f = loft([hexa(px, py, 0.0178, -0.0005), hexa(px, py, 0.010, -0.003)], cap=True)
        add(g, f'led_{j}', v, f, 'drl', 20)
    return g


def kiprik():
    """Faraning tepasini yopadigan "qosh": kuzov rangida, ichki uchi past (jahldor ko'rinish). Shakl shisha va kuzov yuzasidan olinadi."""
    g = group('matiz-fara-kiprik')
    U = unit(np.cross(NRM, UP)[None])[0]
    U = U * np.sign(U[0])  # markazdan tashqariga
    V = np.cross(U, NRM)
    V = V * np.sign(V[1])
    L = np.stack([(rim - C0) @ U, (rim - C0) @ V], 1)
    a = np.arctan2(L[:, 1], L[:, 0])
    i = np.argsort(a)
    rad_ = lambda th: np.interp(th, a[i], np.linalg.norm(L[i], axis=1), period=2 * math.pi)
    n, m = 60, 18
    k = np.linspace(0, 1, n)
    th = np.radians(181 + (36 - 181) * k)  # ichki uch (pastroq) → tashqi uch
    top = np.stack([np.cos(th), np.sin(th)], 1) * (rad_(th) + 0.009)[:, None]
    low = top[0] * (1 - k)[:, None] + top[-1] * k[:, None]
    low = low + np.array([0, 1.0]) * (0.010 * np.sin(k * math.pi))[:, None]  # pastki qirrasi deyarli to'g'ri
    t = np.linspace(0, 1, m)
    grid = low[:, None] * (1 - t)[None, :, None] + top[:, None] * t[None, :, None]
    h = np.full((n, m), np.nan)
    for p in range(n):
        for q in range(m):
            w = C0 + U * grid[p, q, 0] + V * grid[p, q, 1]
            hit = skin.ray_cast(Vector(w + NRM * 0.12), Vector(-NRM), 0.2)[0]
            if hit: h[p, q] = (np.array(hit) - C0) @ NRM
    print('kiprik: tegmagan nuqta', int(np.isnan(h).sum()))
    for q in range(m):
        ok = ~np.isnan(h[:, q])
        h[:, q] = np.interp(k, k[ok], h[ok, q])
    big = np.pad(h, 1, mode='edge')  # atrofidagi eng baland nuqta: shisha bilan kuzov orasidagi tirqish izi qolmasin, kuzov teshib chiqmasin
    h = np.max([big[1 + i:n + 1 + i, 1 + j:m + 1 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)], 0)
    for _ in range(10):
        h[1:-1] = (h[:-2] + 2 * h[1:-1] + h[2:]) / 4
        h[:, 1:-1] = (h[:, :-2] + 2 * h[:, 1:-1] + h[:, 2:]) / 4
    lift = 0.0030 + 0.0035 * (smoothstep(0, 0.12, k) * smoothstep(0, 0.12, 1 - k))[:, None] * (1 - smoothstep(0.55, 1, t))[None]
    W = lambda p, q, e: C0 + U * grid[p, q, 0] + V * grid[p, q, 1] + NRM * (h[p, q] + e)
    rows = [[W(p, 0, -0.004) for p in range(n)]] + [[W(p, 0, lift[p, 0] - 0.0015) for p in range(n)]]
    rows += [[W(p, q, lift[p, q]) - V * (0.0 if q else -0.001) for p in range(n)] for q in range(m)]
    rows += [[W(p, m - 1, -0.006) for p in range(n)]]
    v = np.array([p for r in rows for p in r])
    f = [[r * n + p, r * n + p + 1, (r + 1) * n + p + 1, (r + 1) * n + p] for r in range(len(rows) - 1) for p in range(n - 1)]
    add(g, 'lid', v, f, 'paint', 50)
    return g


def tonirovka():
    """Zavod shishasining o'zi, faqat qoraytirilgan."""
    g = group('matiz-fara-tonirovka')
    add(g, 'glass', *welded(G), 'smoke', 60)
    return g


export_parts([make() for make in (linza, angel, matritsa, kiprik, tonirovka)], OUT)
