"""
Chevrolet Malibu — aero detallar: old splitter, yon ostona, orqa diffuzor. Ikki daraja: street va race. O'zimizning dizayn.
Kuzov yuzasi (uchburchaklar, mashina koordinatalarida) tools/aero-malibu.mjs dan keladi:  npm run aero:malibu
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aero_common import *

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS.update({
    'trim': material('trim', (0.03, 0.03, 0.035), 0.2, 0.3), 'black': material('black', (0.01, 0.01, 0.01), 0.1, 0.12),
    'chrome': material('chrome', (0.8, 0.8, 0.82), 1.0, 0.1), 'drl': material('drl', (0.85, 0.88, 0.92), 0, 0.25),
    'tail': material('tail', (0.6, 0.01, 0.01), 0, 0.3),
})
A = np.fromfile(SRC, '<f4').reshape(-1, 3)
solid = BVHTree.FromPolygons([Vector(p) for p in A], [(i, i + 1, i + 2) for i in range(0, len(A), 3)])


def ray(p, d, tree=solid):
    hit, n, _, _ = tree.ray_cast(Vector(p), Vector(d))
    return (np.array(hit), np.array(n)) if hit else (None, None)


setup(ray, solid, 1.82)


def half_line(front, y, z_stop):
    """Bamperning y balandlikdagi tashqi chizig'i: markazdan g'ildirak arkasigacha (o'ng yarmi), 1 sm qadam."""
    sg = -1 if front else 1
    pts = []
    for th in np.radians(np.arange(0, 86, 0.5)):
        d = np.array([math.sin(th), 0, sg * math.cos(th)])
        hit, _ = ray(np.array([0, y, 1.5 * sg]) + d * 1.7, -d)
        if hit is None or abs(hit[2]) < z_stop:
            if pts and th > math.radians(30): break
            continue
        pts.append(hit)
    P = np.array(pts)
    P = smooth(P, 8)
    s = arclen(P)
    t = np.arange(0, s[-1], 0.01)
    P = np.stack([np.interp(t, s, P[:, j]) for j in range(3)], 1)
    P = smooth(P, 12)
    P[0, 0] = 0
    L = P[::-1].copy()
    L[:, 0] *= -1
    P = np.concatenate([L[:-1], P])
    N = unit(smooth(outward(P), 12))
    s = arclen(P)
    return P, N, np.minimum(s, s[-1] - s), np.abs(P[:, 0])


def lamp(g, z1, t, b, w):
    for nm, m, d, e in (('lamp_box', 'black', 0.0, 0.010), ('lamp', 'tail', 0.006, 0.0)):
        c = [(-w - e, t + e * .6), (w + e, t + e * .6), (w * .75 + e, b - e), (-w * .75 - e, b - e)]
        v = np.array([[a, q, z1 - 0.05] for a, q in c] + [[a, q, z1 + d] for a, q in c])
        f = [[3, 2, 1, 0], [4, 5, 6, 7]] + [[a, (a + 1) % 4, 4 + (a + 1) % 4, 4 + a] for a in range(4)]
        add(g, nm, v, f, [[(0, 0), (0.05, 0), (0.05, 0.05), (0, 0.05)]] * 6, m, 20)


def front(level):
    g = group(f'malibu-old-{level}')
    race = level == 'race'
    P, N, end, ax = half_line(True, 0.236, 1.86)
    P[:, 1] = 0.231
    corner = smoothstep(0.45, 0.8, ax)
    v, f, uv = blade(P, N, 0.018 + 0.008 * corner - 0.012 * (1 - smoothstep(0, 0.1, end)), 0.010, 0.10)
    add(g, 'upper', v, f, uv, 'trim')
    gap = 0.044 if race else 0.030
    reach = (0.085 if race else 0.05) + (0 if race else 0.01) * corner
    Q = P.copy()
    Q[:, 1] -= gap
    r = np.full(len(P), reach) * (0.35 + 0.65 * smoothstep(0, 0.16, end))
    v, f, uv = blade(Q, N, r, 0.012, 0.11, droop=0.04)
    add(g, 'lower', v, f, uv, 'trim')
    bars(g, 'bar', Q, N, spaced(P, 0.14 if race else 0.2, 0.26), -0.05, np.full(len(P), reach * 0.7), -0.004, gap - 0.006, 0.007)
    v, f, uv = wall(Q, N, np.full(len(P), -0.03), 0.006, np.full(len(P), -0.011), np.full(len(P), gap + 0.004))
    add(g, 'back', v, f, uv, 'black')
    i = np.where((P[:, 0] > 0) & (end < (0.36 if race else 0.24)))[0]
    k = np.linspace(0, 1, len(i))
    h = (0.12 if race else 0.07) * smoothstep(0, 0.75, k) + 0.012
    off = r[i] - 0.012
    off = off + (0.012 - off) * 0.55 * smoothstep(0.2, 1, k)
    v, f, uv = wall(Q[i], N[i], off, 0.007, np.full(len(i), -0.011), h)
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    if race:
        # tuman chirog'i ustida, bamper burchagida
        canard(g, 'canard_low', True, 0.495, 0.535, 40, 74, 0.052, tip=0.024)
        canard(g, 'canard_high', True, 0.555, 0.60, 46, 74, 0.042, tip=0.018)
        i = np.where((ax > 0.40) & (ax < 0.68) & (P[:, 0] > 0))[0]
        v, f, uv = sweep(P[i] - UP * 0.016, N[i], np.tile(UP, (len(i), 1)), [[(0.002, 0), (0.014, 0), (0.014, 0.006), (0.002, 0.006)]] * len(i))
        add(g, 'led', v, f, uv, 'drl', twin=True)
    return g


def side(level):
    g = group(f'malibu-ostona-{level}')
    race = level == 'race'
    z = np.arange(-1.02, 1.0, 0.01)
    x = np.array([(lambda h: h[0] if h is not None else np.nan)(ray((1.8, 0.226, q), (-1, 0, 0))[0]) for q in z])
    ok = ~np.isnan(x)
    x = smooth(np.interp(z, z[ok], x[ok])[:, None], 40)[:, 0]
    P = np.stack([x, np.full(len(z), 0.213), z], 1)
    N = np.tile([1.0, 0, 0], (len(z), 1))
    k = np.linspace(0, 1, len(z))
    ends = smoothstep(0, 0.09, k) * smoothstep(0, 0.05, 1 - k)
    flare = smoothstep(0.62, 0.9, k)
    if not race:
        v, f, uv = blade(P, N, 0.014 + (0.032 + 0.022 * flare) * ends, 0.024, 0.09, droop=0.10)
        add(g, 'blade', v, f, uv, 'trim', twin=True)
        for j, q in enumerate((-0.70, 0.62, 0.74, 0.86)):
            v, f, uv = fin([(q - 0.055, 0.192), (q + 0.05, 0.192), (q + 0.035, 0.158), (q - 0.01, 0.158)], float(np.interp(q, z, x)) + 0.016, 0.007)
            add(g, f'fin_{j}', v, f, uv, 'trim', 20, twin=True)
        return g
    v, f, uv = blade(P, N, 0.010 + 0.022 * ends, 0.011, 0.09)
    add(g, 'upper', v, f, uv, 'trim', twin=True)
    Q = P.copy()
    Q[:, 1] = 0.170 + 0.026 * (1 - smoothstep(0, 0.1, k)) + 0.012 * smoothstep(0.93, 1, k)
    reach = 0.014 + (0.05 + 0.028 * flare) * ends
    v, f, uv = blade(Q, N, reach, 0.012, 0.09, droop=0.05)
    add(g, 'lower', v, f, uv, 'trim', twin=True)
    v, f, uv = wall(Q, N, np.full(len(z), -0.012), 0.006, np.full(len(z), -0.011), 0.216 - Q[:, 1])
    add(g, 'back', v, f, uv, 'black', twin=True)
    at = [int(np.argmin(abs(z - q))) for q in np.arange(-0.72, 0.52, 0.24)]
    bars(g, 'bar_r', Q, N, at, -0.05, np.full(len(z), 0.042), -0.004, 0.036, 0.008)
    Ql = Q * [-1, 1, 1]
    bars(g, 'bar_l', Ql, -N, at, -0.05, np.full(len(z), 0.042), -0.004, 0.036, 0.008)
    i = np.where(z > 0.58)[0]
    kk = np.linspace(0, 1, len(i))
    v, f, uv = wall(Q[i], N[i], reach[i] - 0.010, 0.007, np.full(len(i), -0.011), 0.004 + (0.085 + 0.213 - Q[i, 1]) * smoothstep(0, 0.7, kk))
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    return g


def rear(level):
    g = group(f'malibu-orqa-{level}')
    race = level == 'race'
    P, N, end, ax = half_line(False, 0.345, 1.86)
    P[:, 1] = 0.338
    corner = smoothstep(0.5, 0.78, ax)
    reach = ((0.062 if race else 0.042) + (0.022 if race else 0.014) * corner) * (0.3 + 0.7 * smoothstep(0, 0.14, end))
    v, f, uv = blade(P, N, reach, 0.012, 0.13, droop=0.04)
    add(g, 'blade', v, f, uv, 'trim')
    m = len(P) // 2
    yc, zc = float(P[m, 1]), float(P[m, 2])
    R = P[P[:, 0] >= 0]
    zat = lambda q: float(np.interp(q, R[:, 0], R[:, 2]))
    drop = 0.125 if race else 0.085
    for j, q in enumerate((0.12, 0.23, 0.34, 0.45) if race else (0.14, 0.40)):
        z1 = zat(q) + reach[m] * (0.95 if race else 0.6)
        top = yc - 0.006
        poly = [(z1 - 0.38, top - 0.045), (z1, top), (z1 - 0.012, top - drop * 0.55), (z1 - 0.05, top - drop), (z1 - 0.27, top - drop * 0.98)]
        v, f, uv = fin(poly, q, 0.009, lean=0.12 if race else 0)
        add(g, f'fin_{j}', v, f, uv, 'trim', 20, twin=True)
    zz = np.linspace(zc - 0.33, zc + 0.012, 16)
    k = np.linspace(0, 1, 16)
    Q = np.stack([np.zeros(16), yc - 0.012 - drop * 0.92 * (1 - k) ** 1.35, zz], 1)
    hw = 0.45 if race else 0.40
    v, f, uv = sweep(Q, np.tile([1.0, 0, 0], (16, 1)), np.tile(UP, (16, 1)), [[(-hw, 0), (hw, 0), (hw, 0.012), (-hw, 0.012)]] * 16)
    add(g, 'tunnel', v, f, uv, 'black')
    i = np.where((P[:, 0] > 0) & (end < (0.30 if race else 0.2)))[0]
    i = i[np.argsort(P[i, 2])[::-1]]
    k = np.linspace(0, 1, len(i))
    v, f, uv = wall(P[i], N[i], reach[i] - 0.01, 0.007, -0.012 - 0.04 * reach[i], (0.085 if race else 0.045) * smoothstep(0, 0.7, k) + 0.01)
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    if race:
        for j, q in enumerate((0.525, 0.63)):
            v, f, uv, cap = tube(q, yc - 0.062, zat(q) - 0.2, zat(q) + 0.05, 0.048, 0.006)
            add(g, f'tip_{j}', v, f, uv, 'chrome', twin=True)
            add(g, f'plug_{j}', cap, [list(range(len(cap)))], [[(0, 0)] * len(cap)], 'black', twin=True)
        lamp(g, zc + reach[m] * 0.85 + 0.004, yc - 0.022, yc - 0.06, 0.05)
    return g


export_parts([make(level) for make in (front, side, rear) for level in ('street', 'race')], OUT)
