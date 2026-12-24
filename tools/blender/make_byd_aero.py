"""
BYD Song Plus (Seal U) — aero detallar: old splitter, yon ostona, orqa diffuzor. Ikki daraja: street va race.
O'zimizning dizayn; joyi va egriligi kuzov yuzasidan nurlar bilan o'lchanadi.

  node tools/blender/run.mjs make_byd_aero.py -- models/byd-seal-u-split.glb models/parts/byd-aero

Natija: <papka>/<id>.glb — har bir detal alohida, koordinatalar mashinaniki (metr, oldi −Z, chap −X, yer y=0), fit kerak emas.
Material nomlari — rol: trim, black, chrome, drl, tail (src/parts/slots.js → ROLES).
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from byd_common import *
from aero_common import *

MATS.update({
    'trim': material('trim', (0.03, 0.03, 0.035), 0.2, 0.3), 'black': material('black', (0.01, 0.01, 0.01), 0.1, 0.12),
    'chrome': material('chrome', (0.8, 0.8, 0.82), 1.0, 0.1), 'drl': material('drl', (0.85, 0.88, 0.92), 0, 0.25),
    'tail': material('tail', (0.6, 0.01, 0.01), 0, 0.3),
})
solid = bvh_of([o for o in meshes if o.active_material and o.active_material.name in
                FASCIA | {'Under', 'Chrome_Map_B', 'Map_C', 'red_glass'}])


setup(ray, solid, 1.79)


# ── OLD ───────────────────────────────────────────────────────
def front(level):
    g = group(f'byd-old-{level}')
    race = level == 'race'
    P = mirror(outline(0.32, z_stop=-1.84))
    N, _ = normals2d(P)
    ax = np.abs(P[:, 0])
    s = arclen(P)
    end = np.minimum(s, s[-1] - s)
    P[:, 1] = 0.308
    corner = smoothstep(0.45, 0.8, ax)
    # ustki qavat — bamperga yopishgan yupqa lab
    v, f, uv = blade(P, N, 0.022 + 0.008 * corner - 0.018 * (1 - smoothstep(0, 0.1, end)), 0.01, 0.08)
    add(g, 'upper', v, f, uv, 'trim')
    # pastki qavat — oldinga chiqqan, burchakda ko'tarilib ustki qavatga yaqinlashadi
    gap = 0.052 if race else 0.036
    reach = (0.095 if race else 0.06) + (0.0 if race else 0.01) * corner
    Q = P.copy()
    Q[:, 1] -= gap
    v, f, uv = blade(Q, N, np.full(len(P), reach) * (0.35 + 0.65 * smoothstep(0, 0.16, end)), 0.013, 0.09, droop=0.05)
    add(g, 'lower', v, f, uv, 'trim')
    bars(g, 'bar', Q, N, spaced(P, 0.15 if race else 0.21, 0.28), -0.05, reach * 0.72, -0.004, gap - 0.006, 0.007)
    v, f, uv = wall(Q, N, np.full(len(P), -0.03), 0.006, np.full(len(P), -0.012), np.full(len(P), gap + 0.004))  # ortidagi qora devor
    add(g, 'back', v, f, uv, 'black')
    # burchakdagi tik qanotcha
    i = np.where((P[:, 0] > 0) & (end < (0.40 if race else 0.26)))[0]
    k = np.linspace(0, 1, len(i))
    h = (0.135 if race else 0.075) * smoothstep(0, 0.75, k) + 0.012
    off = (reach[i] * (0.35 + 0.65 * smoothstep(0, 0.16, end[i]))) - 0.012
    off = off + (0.012 - off) * 0.55 * smoothstep(0.2, 1, k)
    v, f, uv = wall(Q[i], N[i], off, 0.007, np.full(len(i), -0.012), h)
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    if race:
        canard(g, 'canard_low', True, 0.395, 0.47, 36, 80, 0.062, tip=0.03)
        canard(g, 'canard_high', True, 0.485, 0.565, 42, 80, 0.055, tip=0.024)
        i = np.where((ax > 0.42) & (ax < 0.70) & (P[:, 0] > 0))[0]  # ustki qavat ostidagi LED
        v, f, uv = sweep(P[i] - UP * 0.016, N[i], np.tile(UP, (len(i), 1)), [[(0.004, 0), (0.017, 0), (0.017, 0.007), (0.004, 0.007)]] * len(i))
        add(g, 'led', v, f, uv, 'drl', twin=True)
    return g


# ── YON ───────────────────────────────────────────────────────
def side(level):
    g = group(f'byd-ostona-{level}')
    race = level == 'race'
    z = np.arange(-0.90, 0.901, 0.01)
    x = []
    for q in z:
        hit, _ = ray((1.8, 0.305, q), (-1, 0, 0), solid)
        x.append(hit[0] if hit is not None else np.nan)
    x = np.array(x)
    ok = ~np.isnan(x)
    x = smooth(np.interp(z, z[ok], x[ok])[:, None], 40)[:, 0]
    P = np.stack([x, np.full(len(z), 0.29), z], 1)
    N = np.tile([1.0, 0, 0], (len(z), 1))
    k = (z + 0.9) / 1.8
    ends = smoothstep(0, 0.09, k) * smoothstep(0, 0.05, 1 - k)
    flare = smoothstep(0.62, 0.9, k)  # orqa g'ildirak oldida kengayadi
    if not race:
        v, f, uv = blade(P, N, 0.012 + (0.032 + 0.022 * flare) * ends, 0.013, 0.09, droop=0.06)
        add(g, 'blade', v, f, uv, 'trim', twin=True)
        for j, q in enumerate((-0.62, 0.56, 0.68, 0.80)):
            r = float(np.interp(q, z, x)) + 0.02
            v, f, uv = fin([(q - 0.055, 0.279), (q + 0.05, 0.279), (q + 0.035, 0.243), (q - 0.01, 0.243)], r, 0.007)
            add(g, f'fin_{j}', v, f, uv, 'trim', 20, twin=True)
        return g
    v, f, uv = blade(P, N, 0.010 + 0.024 * ends, 0.011, 0.09)
    add(g, 'upper', v, f, uv, 'trim', twin=True)
    Q = P.copy()
    Q[:, 1] = 0.243 + 0.03 * (1 - smoothstep(0, 0.1, k)) + 0.012 * smoothstep(0.93, 1, k)
    reach = 0.014 + (0.052 + 0.03 * flare) * ends
    v, f, uv = blade(Q, N, reach, 0.013, 0.09, droop=0.05)
    add(g, 'lower', v, f, uv, 'trim', twin=True)
    v, f, uv = wall(Q, N, np.full(len(z), -0.012), 0.006, np.full(len(z), -0.012), 0.294 - Q[:, 1])
    add(g, 'back', v, f, uv, 'black', twin=True)
    for j, q in enumerate(np.arange(-0.60, 0.50, 0.27)):
        r = float(np.interp(q, z, x))
        for sg, tag in ((1, 'r'), (-1, 'l')):
            c = [(r - 0.05, 0.24), (r + 0.045, 0.24), (r + 0.022, 0.283), (r - 0.05, 0.283)]
            v = np.array([[a * sg, b, q - 0.004] for a, b in c] + [[a * sg, b, q + 0.004] for a, b in c])
            f = [[3, 2, 1, 0], [4, 5, 6, 7]] + [[a, (a + 1) % 4, 4 + (a + 1) % 4, 4 + a] for a in range(4)]
            add(g, f'bar_{j}_{tag}', v, f, [[(0, 0), (0.05, 0), (0.05, 0.04), (0, 0.04)]] * 6, 'trim', 20)
    i = np.where(z > 0.50)[0]  # orqa g'ildirak oldidagi qanotcha (eshik ochilganda tegmaydi: 0.30 dan past)
    kk = np.linspace(0, 1, len(i))
    v, f, uv = wall(Q[i], N[i], reach[i] - 0.010, 0.007, np.full(len(i), -0.012), 0.004 + (0.292 - Q[i, 1]) * smoothstep(0, 0.6, kk))
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    return g


# ── ORQA ──────────────────────────────────────────────────────
def rear(level):
    g = group(f'byd-orqa-{level}')
    race = level == 'race'
    R = corner_path(False, 0.43, 0.40, 0, 86)
    R[0, 0] = 0
    P = mirror(R)
    N = unit(smooth(outward(P), 20))
    s = arclen(P)
    end = np.minimum(s, s[-1] - s)
    ax = np.abs(P[:, 0])
    P[:, 1] = underside(P, N, 0.035) + 0.004
    corner = smoothstep(0.55, 0.8, ax)
    reach = (0.045 if race else 0.03) + (0.03 if race else 0.022) * corner
    reach = reach * (0.3 + 0.7 * smoothstep(0, 0.14, end))
    v, f, uv = blade(P, N, reach, 0.013, 0.16, droop=0.04)
    add(g, 'blade', v, f, uv, 'trim')
    yc = float(P[len(P) // 2, 1])
    zc = float(P[len(P) // 2, 2])
    # diffuzor qanotchalari: old uchi past, orqa uchi bamper chetigacha
    drop = 0.135 if race else 0.085
    xs = (0.13, 0.245, 0.36, 0.475) if race else (0.15, 0.44)
    for j, x in enumerate(xs):
        z1 = float(np.interp(x, P[P[:, 0] >= 0][:, 0], P[P[:, 0] >= 0][:, 2])) + reach[len(P) // 2] * (0.95 if race else 0.6)
        top = yc - 0.006
        poly = [(z1 - 0.40, top - 0.045), (z1, top), (z1 - 0.012, top - drop * 0.55), (z1 - 0.05, top - drop), (z1 - 0.27, top - drop * 0.98)]
        v, f, uv = fin(poly, x, 0.009, lean=0.12 * (x > 0) * (1 if race else 0))
        add(g, f'fin_{j}', v, f, uv, 'trim', 20, twin=x > 0)
    # diffuzor kanali: orqaga ko'tariladigan qora panel
    zz = np.linspace(zc - 0.34, zc + 0.012, 16)
    k = np.linspace(0, 1, 16)
    low = drop * 0.92
    Q = np.stack([np.zeros(16), yc - 0.012 - low * (1 - k) ** 1.35, zz], 1)
    hw = 0.475 if race else 0.44
    v, f, uv = sweep(Q, np.tile([1.0, 0, 0], (16, 1)), np.tile(UP, (16, 1)), [[(-hw, 0), (hw, 0), (hw, 0.012), (-hw, 0.012)]] * 16)
    add(g, 'tunnel', v, f, uv, 'black')
    # burchakdagi tik qanotcha
    i = np.where((P[:, 0] > 0) & (end < (0.34 if race else 0.22)))[0]
    i = i[np.argsort(P[i, 2])[::-1]]
    k = np.linspace(0, 1, len(i))
    h = (0.10 if race else 0.05) * smoothstep(0, 0.7, k) + 0.01
    v, f, uv = wall(P[i], N[i], reach[i] - 0.01, 0.007, -0.012 - 0.04 * reach[i], h)
    add(g, 'winglet', v, f, uv, 'trim', twin=True)
    if race:
        canard(g, 'canard', False, 0.455, 0.50, 42, 78, 0.04)
        for j, x in enumerate((0.555, 0.665)):  # ikkitadan glushitel uchi
            z_e = float(np.interp(x, P[P[:, 0] >= 0][:, 0], P[P[:, 0] >= 0][:, 2]))
            y_e = float(np.interp(x, P[P[:, 0] >= 0][:, 0], P[P[:, 0] >= 0][:, 1])) - 0.066
            v, f, uv, cap = tube(x, y_e, z_e - 0.22, z_e + 0.055, 0.052, 0.006)
            add(g, f'tip_{j}', v, f, uv, 'chrome', twin=True)
            n = len(cap)
            add(g, f'plug_{j}', cap, [list(range(n))], [[(0, 0)] * n], 'black', twin=True)
        # o'rtadagi uchburchak tuman chirog'i (sport mashinalardagidek)
        z1 = zc + reach[len(P) // 2] * 0.85 + 0.004
        t, b, w = yc - 0.022, yc - 0.078, 0.042
        for nm, m, d, e in (('lamp_box', 'black', 0.0, 0.010), ('lamp', 'tail', 0.006, 0.0)):
            c = [(-w - e, t + e * .6), (w + e, t + e * .6), (e * .8, b - e), (-e * .8, b - e)] if e else [(-w, t), (w, t), (0.004, b), (-0.004, b)]
            v = np.array([[a, q, z1 - 0.05] for a, q in c] + [[a, q, z1 + d] for a, q in c])
            f = [[3, 2, 1, 0], [4, 5, 6, 7]] + [[a, (a + 1) % 4, 4 + (a + 1) % 4, 4 + a] for a in range(4)]
            add(g, nm, v, f, [[(0, 0), (0.05, 0), (0.05, 0.05), (0, 0.05)]] * 6, m, 20)
    return g


groups = [make(level) for make in (front, side, rear) for level in ('street', 'race')]
export_parts(groups, OUT)
