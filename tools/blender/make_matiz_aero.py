"""
Chevrolet Matiz — aero detallar: old lab, yon ostona, orqa diffuzor. Ikki daraja: street va race. O'zimizning dizayn.
Kuzov yuzasi (uchburchaklar, mashina koordinatalarida) tools/aero-matiz.mjs dan keladi:  npm run aero:matiz
Mashina kichik (eni 1,5 m), shuning uchun hamma chiqiq Malibu'nikidan kaltaroq va yupqaroq.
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


CENTRE = 1.05  # g'ildirak o'qlari yaqinida
setup(ray, solid, 1.42, CENTRE)


def front(level):
    g = group(f'matiz-old-{level}')
    race = level == 'race'
    P, N, end, ax = half_line(True, 0.205, 1.43, CENTRE)
    P[:, 1] = 0.200
    corner = smoothstep(0.35, 0.62, ax)
    v, f, uv = blade(P, N, 0.014 + 0.006 * corner - 0.009 * (1 - smoothstep(0, 0.08, end)), 0.009, 0.07)
    add(g, 'upper', v, f, uv, 'trim')
    gap = 0.036 if race else 0.025
    reach = (0.068 if race else 0.040) + (0 if race else 0.008) * corner
    Q = P.copy()
    Q[:, 1] -= gap
    r = np.full(len(P), reach) * (0.35 + 0.65 * smoothstep(0, 0.13, end))
    v, f, uv = blade(Q, N, r, 0.010, 0.08, droop=0.04)
    add(g, 'lower', v, f, uv, 'trim')
    bars(g, 'bar', Q, N, spaced(P, 0.12 if race else 0.17, 0.2), -0.04, np.full(len(P), reach * 0.7), -0.004, gap - 0.005, 0.006)
    v, f, uv = wall(Q, N, np.full(len(P), -0.025), 0.005, np.full(len(P), -0.009), np.full(len(P), gap + 0.004))
    add(g, 'back', v, f, uv, 'black')
    i = np.where((P[:, 0] > 0) & (end < (0.29 if race else 0.19)))[0]
    k = np.linspace(0, 1, len(i))
    h = (0.095 if race else 0.055) * smoothstep(0, 0.75, k) + 0.010
    off = r[i] - 0.010
    off = off + (0.010 - off) * 0.55 * smoothstep(0.2, 1, k)
    v, f, uv = wall(Q[i], N[i], off, 0.006, np.full(len(i), -0.009), h)
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    if race:
        # tuman chirog'i ustida, bamper burchagida
        canard(g, 'canard_low', True, 0.385, 0.425, 41, 63, 0.042, tip=0.020)
        canard(g, 'canard_high', True, 0.450, 0.495, 45, 63, 0.034, tip=0.015)
        i = np.where((ax > 0.30) & (ax < 0.55) & (P[:, 0] > 0))[0]
        v, f, uv = sweep(P[i] - UP * 0.014, N[i], np.tile(UP, (len(i), 1)), [[(0.002, 0), (0.012, 0), (0.012, 0.005), (0.002, 0.005)]] * len(i))
        add(g, 'led', v, f, uv, 'drl', twin=True)
    return g


def side(level):
    g = group(f'matiz-ostona-{level}')
    race = level == 'race'
    z = np.arange(-0.75, 0.925, 0.01)
    x = np.array([(lambda h: h[0] if h is not None else np.nan)(ray((1.5, 0.185, q), (-1, 0, 0))[0]) for q in z])
    ok = ~np.isnan(x)
    x = smooth(np.interp(z, z[ok], x[ok])[:, None], 40)[:, 0]
    P = np.stack([x, np.full(len(z), 0.180), z], 1)
    N = np.tile([1.0, 0, 0], (len(z), 1))
    n = len(z)
    k = np.linspace(0, 1, n)
    ends = smoothstep(0, 0.09, k) * smoothstep(0, 0.05, 1 - k)
    flare = smoothstep(0.62, 0.9, k)
    if not race:
        v, f, uv = blade(P, N, 0.012 + (0.026 + 0.018 * flare) * ends, 0.019, 0.07, droop=0.10)
        add(g, 'blade', v, f, uv, 'trim', twin=True)
        for j, q in enumerate((-0.50, 0.56, 0.66, 0.76)):
            v, f, uv = fin([(q - 0.045, 0.164), (q + 0.04, 0.164), (q + 0.028, 0.137), (q - 0.008, 0.137)], float(np.interp(q, z, x)) + 0.012, 0.006)
            add(g, f'fin_{j}', v, f, uv, 'trim', 20, twin=True)
        return g
    v, f, uv = blade(P, N, 0.009 + 0.017 * ends, 0.009, 0.07)
    add(g, 'upper', v, f, uv, 'trim', twin=True)
    Q = P.copy()
    Q[:, 1] = 0.146 + 0.020 * (1 - smoothstep(0, 0.1, k)) + 0.010 * smoothstep(0.93, 1, k)
    reach = 0.012 + (0.040 + 0.022 * flare) * ends
    v, f, uv = blade(Q, N, reach, 0.010, 0.07, droop=0.05)
    add(g, 'lower', v, f, uv, 'trim', twin=True)
    v, f, uv = wall(Q, N, np.full(n, -0.010), 0.005, np.full(n, -0.009), 0.182 - Q[:, 1])
    add(g, 'back', v, f, uv, 'black', twin=True)
    at = [int(np.argmin(abs(z - q))) for q in np.arange(-0.52, 0.45, 0.2)]
    for nm, s in (('bar_r', 1), ('bar_l', -1)):
        bars(g, nm, Q * [s, 1, 1], N * s, at, -0.04, np.full(n, 0.034), -0.004, 0.029, 0.007)
    i = np.where(z > 0.54)[0]
    kk = np.linspace(0, 1, len(i))
    v, f, uv = wall(Q[i], N[i], reach[i] - 0.008, 0.006, np.full(len(i), -0.009), 0.004 + (0.066 + 0.180 - Q[i, 1]) * smoothstep(0, 0.7, kk))
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    return g


def rear(level):
    """Zavod bamperining o'rtasi pastdan o'yilgan (qora qovurg'alar va ikki quvur). Shu o'yiqni qora panel va qanotchalar to'ldiradi."""
    g = group(f'matiz-orqa-{level}')
    race = level == 'race'
    P, N, end, ax = half_line(False, 0.345, 1.565, CENTRE)
    P = P - N * 0.038  # pastki lab bamperning eng bo'rtgan joyidan shuncha ichkarida
    y0 = 0.246
    P[:, 1] = y0
    corner = smoothstep(0.40, 0.64, ax)
    reach = ((0.076 if race else 0.058) + (0.014 if race else 0.008) * corner) * (0.45 + 0.55 * smoothstep(0, 0.12, end))
    v, f, uv = blade(P, N, reach, 0.010, 0.11, droop=0.04)
    add(g, 'blade', v, f, uv, 'trim')
    m = len(P) // 2
    zc = float(P[m, 2])
    R = P[P[:, 0] >= 0]
    zat = lambda q: float(np.interp(q, R[:, 0], R[:, 2]))
    i = np.where(ax < 0.49)[0]
    v, f, uv = wall(P[i], N[i], np.full(len(i), -0.022), 0.008, np.full(len(i), -0.008), np.full(len(i), 0.108))
    add(g, 'panel', v, f, uv, 'black')
    low = 0.176 if race else 0.196
    for j, q in enumerate((0.105, 0.20, 0.295) if race else (0.0, 0.10, 0.20, 0.30)):
        z0, z1 = zat(q), zat(q) + reach[m] * (0.95 if race else 0.75)
        poly = [(z0 - 0.02, 0.350), (z0 + 0.030, 0.338), (z1, y0 + 0.004), (z1 - 0.010, (y0 + low) / 2), (z1 - 0.045, low), (z0 - 0.20, low + 0.004), (z0 - 0.27, y0 - 0.022), (z0 - 0.02, y0 - 0.004)]
        v, f, uv = fin(poly, q, 0.008, lean=0.10 if race and q > 0.25 else 0)
        add(g, f'fin_{j}', v, f, uv, 'trim', 20, twin=q > 0)
    zz = np.linspace(zc - 0.28, zc + 0.012, 16)
    k = np.linspace(0, 1, 16)
    Q = np.stack([np.zeros(16), y0 - 0.010 - (y0 - 0.010 - low) * 0.9 * (1 - k) ** 1.35, zz], 1)
    v, f, uv = sweep(Q, np.tile([1.0, 0, 0], (16, 1)), np.tile(UP, (16, 1)), [[(-0.42, 0), (0.42, 0), (0.42, 0.010), (-0.42, 0.010)]] * 16)
    add(g, 'tunnel', v, f, uv, 'black')
    i = np.where((P[:, 0] > 0) & (end < (0.25 if race else 0.17)))[0]
    i = i[np.argsort(P[i, 2])[::-1]]
    k = np.linspace(0, 1, len(i))
    v, f, uv = wall(P[i], N[i], reach[i] - 0.008, 0.006, -0.010 - 0.04 * reach[i], (0.095 if race else 0.050) * smoothstep(0, 0.7, k) + 0.008)
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    if race:
        v, f, uv, cap = tube(0.395, 0.293, zat(0.395) - 0.10, zat(0.395) + 0.068, 0.038, 0.005)
        add(g, 'tip', v, f, uv, 'chrome', twin=True)
        add(g, 'plug', cap, [list(range(len(cap)))], [[(0, 0)] * len(cap)], 'black', twin=True)
        lamp(g, zc + 0.030, 0.322, 0.276, 0.050)
    return g


export_parts([make(level) for make in (front, side, rear) for level in ('street', 'race')], OUT)
