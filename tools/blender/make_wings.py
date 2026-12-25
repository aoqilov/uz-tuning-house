"""
Orqa qanotlar — har bir mashinaga uch xil: lip, duck (BYD'da ikki qavatli tom qanoti), gt. O'zimizning dizayn.
Kuzov yuzasi (uchburchaklar, mashina koordinatalarida) tools/wings.mjs dan keladi; orqa qirra va oyoqlar joyi shundan o'lchanadi.

  npm run wings        (tools/wings.mjs: o'lchash → shu skript → siqish)

Yangi mashina: CARS ga qator qo'shing. edge_y — shu balandlikdan yuqoridagi eng orqa nuqta qirra hisoblanadi, half — qanotning yarim eni.
  edge_drop — qirra chetga qarab pasaysa (m / m²), z0 — qidirish shu z dan boshlanadi (kalta mashinada kichikroq).
  dual — ikki qavatli tom qanotining o'lchami (1 — BYD niki), gt.s — GT oyog'i va chet plastinkalari o'lchami.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geom import *

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
CARS = {
    'byd-song-plus': dict(id='byd', edge_y=1.50, half=0.565, lip=(0.13, 0.016, 0.05), duck=None, dual=1.0,
                          gt=dict(span=1.24, chord=0.25, y=1.835, z=2.00, leg_x=0.36, foot=1.70)),
    'malibu': dict(id='malibu', edge_y=0.95, half=0.70, lip=(0.09, 0.024, 0.018), duck=(0.20, 0.075, 0.055),
                   gt=dict(span=1.52, chord=0.27, y=1.375, z=2.36, leg_x=0.42, foot=2.12)),
    'ferrari': dict(id='ferrari', edge_y=0.88, half=0.60, lip=(0.08, 0.024, 0.02), duck=(0.17, 0.075, 0.05),
                    gt=dict(span=1.62, chord=0.28, y=1.245, z=2.10, leg_x=0.40, foot=1.92)),
    'matiz': dict(id='matiz', edge_y=1.389, edge_drop=0.088, z0=0.9, half=0.50, lip=(0.085, 0.014, 0.045), duck=None, dual=0.76,
                  gt=dict(span=1.06, chord=0.19, y=1.615, z=1.34, leg_x=0.30, foot=1.10, s=0.72)),
}
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS.update({'trim': material('trim', (0.03, 0.03, 0.035), 0.2, 0.3), 'black': material('black', (0.01, 0.01, 0.01), 0.1, 0.12)})


def add(parent, name, v, f, uv, mat='trim', angle=35, twin=False):
    make_object(name, v, f, uv, mat, parent, angle)
    if twin:
        make_object(name + '_l', v * [-1, 1, 1], f, uv, mat, parent, angle)


class Body:
    def __init__(self, car, edge_y, half, edge_drop=0.0, z0=1.4, **_):
        a = np.fromfile(os.path.join(SRC, car + '.bin'), '<f4').reshape(-1, 3)
        self.tree = BVHTree.FromPolygons([Vector(p) for p in a], [(i, i + 1, i + 2) for i in range(0, len(a), 3)])
        self.x = np.linspace(-half, half, 57)
        z = []
        for x in self.x:
            zs = [q for q in np.arange(z0, 2.6, 0.002) if min(self.top(x, q), self.top(-x, q)) > edge_y - edge_drop * x * x]
            z.append(max(zs))
        self.z = smooth(np.array(z)[:, None], 6)[:, 0]

    def top(self, x, z):
        hit = self.tree.ray_cast(Vector((x, 2.6, z)), Vector((0, -1, 0)))[0]
        return hit[1] if hit else 0.0


def tail(body, length, height, over, thick=0.008, flat=0.0):
    """Orqa qirra bo'ylab lab: osti kuzovga yopishgan, usti silliq ko'tariladi. length — oldinga, over — orqaga chiqishi."""
    n = 7
    k = np.abs(body.x) / body.x[-1]
    e = 1 - smoothstep(0.80, 1.0, k)
    prof = []
    d = np.linspace(1, 0, n)
    base = np.array([[body.top(x, z - 0.012 - length * q) for q in d] for x, z in zip(body.x, body.z)])
    base = (base + base[::-1]) / 2
    base = smooth(base, 3)
    for i, z in enumerate(body.z):
        h = height * (0.12 + 0.88 * e[i]) * (1 - flat * (1 - k[i]) ** 2)
        o = over * (0.15 + 0.85 * e[i])
        z0, y0, ye = z - 0.012 - length, base[i, 0], base[i, -1]
        tip = (z + o, ye + h)
        pr = [(z - 0.012 - length * q, y - 0.005) for q, y in zip(d, base[i])]
        pr += [(z + o * 0.5, ye + h * 0.35 - thick), (tip[0] - 0.002, tip[1] - thick), tip]
        for t in np.linspace(0.12, 1, 9):  # ustki egri: uchida tik, oldida kuzovga urinma
            q = (1 - t) ** 1.9
            zz = tip[0] + (z0 - tip[0]) * t
            yb = np.interp(zz, z - 0.012 - length * d, base[i])
            pr.append((zz, yb + 0.0015 + (tip[1] - ye) * q))
        prof.append(pr)
    P = np.stack([body.x, np.zeros(57), np.zeros(57)], 1)
    return sweep(P, np.tile([0, 0, 1.0], (57, 1)), np.tile(UP, (57, 1)), prof)


def foil(chord, thick=0.115, camber=0.055, m=12):
    """Teskari samolyot qanoti kesimi: (orqaga, tepaga), old qirrasi 0 da."""
    s = (1 - np.cos(np.linspace(0, math.pi, m))) / 2
    t = 5 * thick * (0.2969 * np.sqrt(s) - 0.126 * s - 0.3516 * s ** 2 + 0.2843 * s ** 3 - 0.1036 * s ** 4)
    c = -4 * camber * s * (1 - s)
    up = np.stack([s, c + t], 1)[::-1]
    lo = np.stack([s, c - t], 1)[1:]
    ring = np.vstack([up, lo])
    ring[-1, 1] -= 0.012  # orqa qirra qalinligi
    return ring * chord


def wing(span, chord, y, z, pitch, mid_pitch=None, bow=0.0, mid_chord=1.0):
    """Gorizontal qanot. pitch — orqasi ko'tarilgan burchak (gradus), mid_pitch — o'rtasida."""
    x = np.linspace(-span / 2, span / 2, 41)
    k = smoothstep(0.35, 0.75, np.abs(x) / (span / 2))
    prof = []
    for q in k:
        a = math.radians((mid_pitch if mid_pitch is not None else pitch) * (1 - q) + pitch * q)
        r = foil(chord * (mid_chord * (1 - q) + q)) - [chord / 2, 0]
        prof.append([(u * math.cos(a) - v * math.sin(a), u * math.sin(a) + v * math.cos(a) - bow * q) for u, v in r])
    P = np.stack([x, np.full(41, y), np.full(41, z)], 1)
    return sweep(P, np.tile([0, 0, 1.0], (41, 1)), np.tile(UP, (41, 1)), prof)


def ribbon(pts, widths, steps=22):
    """Egri lenta konturi (z, y): Bezier markaz chizig'i va eni — oyoq shakli uchun."""
    pts = np.array(pts, float)
    t = np.linspace(0, 1, steps)[:, None]
    a, b, c, d = pts
    C = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.stack([-T[:, 1], T[:, 0]], 1)
    w = (widths[0] * (1 - t) + widths[1] * t) / 2
    return C + N * w, C - N * w


def plate(L, R, x, thick):
    """Ikki chiziq orasidagi tik plastinka (lenta bo'lgani uchun botiq shaklda ham to'g'ri chiqadi)."""
    n = len(L)
    v = np.array([[x + s * thick / 2, y, z] for s in (-1, 1) for side in (L, R) for z, y in side])
    f, uv = [], []
    q = [(0, 0), (0.02, 0), (0.02, 0.02), (0, 0.02)]
    for i in range(n - 1):
        for o, rev in ((0, 0), (2 * n, 1)):
            r = [o + i, o + i + 1, o + n + i + 1, o + n + i]
            f.append(r[::-1] if rev else r)
        f += [[i, 2 * n + i, 2 * n + i + 1, i + 1], [n + i + 1, 3 * n + i + 1, 3 * n + i, n + i]]
        uv += [q] * 4
    f += [[0, n, 3 * n, 2 * n], [n - 1, 3 * n - 1, 4 * n - 1, 2 * n - 1]]
    return v, f, uv + [q] * 2


def gt_wing(g, body, span, chord, y, z, leg_x, foot, s=1.0):
    v, f, uv = wing(span, chord, y, z, 9, 4, bow=0.012, mid_chord=1.1)
    add(g, 'wing', v, f, uv, angle=40)
    a = math.radians(9)
    # orqa qirradagi tik "Gurney" planka
    v, f, uv = wing(span * 0.985, 0.022, y + math.sin(a) * chord * 0.5 + 0.004, z + chord * 0.49, 84, 84)
    add(g, 'gurney', v, f, uv, 'black')
    # chet plastinkalar
    x = span / 2 + 0.003
    c = chord
    pl = [(z - c * 0.62, y - 0.035 * s), (z - c * 0.50, y + 0.030 * s), (z + c * 0.10, y + 0.075 * s), (z + c * 0.66, y + 0.095 * s),
          (z + c * 0.72, y + 0.02 * s), (z + c * 0.52, y - 0.075 * s), (z - c * 0.10, y - 0.095 * s), (z - c * 0.50, y - 0.085 * s)]
    v2, f2, uv2 = fin(pl, x, 0.007)
    add(g, 'end', v2, f2, uv2, angle=20, twin=True)
    # "oqqush bo'yni" oyoqlar: kuzovdan oldinga ko'tarilib, qanotni ustidan ushlaydi
    y0 = body.top(leg_x, foot)
    L, R = ribbon([(foot, y0 - 0.012), (foot - 0.05 * s, y0 + (y - y0) * 0.75), (z - c * 0.62, y + 0.115 * s), (z + c * 0.02, y + 0.012)], (0.105 * s, 0.05 * s))
    v, f, uv = plate(L, R, leg_x, 0.012)
    add(g, 'leg', v, f, uv, 'black', 20, twin=True)
    # tovon: kuzov yuzasiga yopishgan plastinka
    zz = np.linspace(foot - 0.085 * s, foot + 0.085 * s, 8)
    prof = [[(-0.026, -0.006), (0.026, -0.006), (0.026, 0.006), (0.022, 0.009), (-0.022, 0.009), (-0.026, 0.006)]] * 8
    P = np.array([[leg_x, body.top(leg_x, q), q] for q in zz])
    slope = np.array([[1.0, (body.top(leg_x + 0.026, q) - body.top(leg_x - 0.026, q)) / 0.052, 0] for q in zz])
    v, f, uv = sweep(P, unit(slope), np.tile(UP, (8, 1)), prof)
    add(g, 'foot', v, f, uv, 'black', 30, twin=True)
    print('oyoq', round(y0, 3), 'qanot', y)


def dual(g, body, s=1.0):
    """Tom qanoti: uzaytirilgan lab ustida ikkinchi plastinka, orasida ustunchalar va yon qanotchalar. s — o'lcham."""
    v, f, uv = tail(body, 0.16 * s, 0.022 * s, 0.115 * s, thick=0.012)
    add(g, 'base', v, f, uv)
    m = len(body.x) // 2
    z, y = body.z[m], body.top(0.1, body.z[m] - 0.02)
    # ustki plastinka kuzov qirrasining egriligiga ergashadi
    k = np.abs(body.x) / body.x[-1]
    P = np.stack([body.x, [body.top(abs(x) * 0.97, q - 0.03) for x, q in zip(body.x, body.z)], body.z + 0.055 * s], 1)
    P[:, 1] = smooth(P[:, 1:2], 12)[:, 0] + 0.088 * s - 0.03 * s * smoothstep(0.75, 1, k)
    ch = 0.17 * s * (1 - 0.25 * smoothstep(0.7, 1, k))
    prof = []
    for c in ch:
        a = math.radians(9)
        prof.append([(u * math.cos(a) - w * math.sin(a), u * math.sin(a) + w * math.cos(a)) for u, w in foil(c, 0.1, 0.03) - [c / 2, 0]])
    v, f, uv = sweep(P, np.tile([0, 0, 1.0], (57, 1)), np.tile(UP, (57, 1)), prof)
    add(g, 'upper', v, f, uv, angle=40)
    for j, x in enumerate((0.13 * s, 0.36 * s)):
        zp, yp = np.interp(x, body.x, P[:, 2]), np.interp(x, body.x, P[:, 1])
        yb = body.top(x, zp - 0.085 * s)
        v, f, uv = fin([(zp - 0.12 * s, yb - 0.004), (zp + 0.05 * s, yb - 0.004), (zp + 0.035 * s, yp - 0.002), (zp - 0.05 * s, yp - 0.002)], x, 0.009)
        add(g, f'post_{j}', v, f, uv, 'black', 20, twin=True)
    x = body.x[-1]
    zp, yp = P[-1, 2], P[-1, 1]
    v, f, uv = fin([(zp + a * s, yp + b * s) for a, b in ((-0.15, -0.075), (-0.075, 0.012), (0.09, 0.035), (0.10, -0.02), (0.02, -0.10), (-0.10, -0.10))], x + 0.002, 0.008)
    add(g, 'side', v, f, uv, 'trim', 20, twin=True)


groups = []
for car, c in CARS.items():
    if not os.path.exists(os.path.join(SRC, car + '.bin')):
        continue
    body = Body(car, **c)
    print(car, 'qirra z', body.z[[0, 14, 28]].round(3))
    g = group(c['id'] + '-qanot-lip')
    v, f, uv = tail(body, *c['lip'])
    add(g, 'lip', v, f, uv)
    groups.append(g)
    g = group(c['id'] + '-qanot-duck')
    if c['duck']:
        v, f, uv = tail(body, *c['duck'], thick=0.012, flat=0.12)
        add(g, 'duck', v, f, uv)
    else:
        dual(g, body, c['dual'])
    groups.append(g)
    g = group(c['id'] + '-qanot-gt')
    gt_wing(g, body, **c['gt'])
    groups.append(g)
export_parts(groups, OUT)
