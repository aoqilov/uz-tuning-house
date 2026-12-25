"""Aero detallar (splitter, ostona, diffuzor) uchun umumiy shakllar — BYD va Malibu skriptlari ishlatadi.
Avval setup(ray, solid, zmin) chaqiriladi: ray(p, d, daraxt) → (nuqta, normal), mashina koordinatalarida."""
from geom import *

CFG = {}


def setup(ray, solid, zmin, centre=1.55):
    """centre — burchakni aylanib o'lchash markazi (|z|): g'ildirak o'qi atrofida; kalta mashinada kichikroq."""
    CFG.update(ray=ray, solid=solid, zmin=zmin, centre=centre)


def add(parent, name, v, f, uv, mat, angle=35, twin=False):
    make_object(name, v, f, uv, mat, parent, angle)
    if twin:
        make_object(name + '_l', v * [-1, 1, 1], f, uv, mat, parent, angle)


def corner_path(front, y0, y1, a0, a1, step=0.01):
    """Kuzov burchagi bo'ylab chiziq (o'ng tomon): burchak a0→a1 (0 — markaz, 90 — yon), balandlik y0→y1."""
    sg = -1 if front else 1
    O = np.array([0.0, 0.0, CFG['centre'] * sg])
    pts = []
    for k in np.linspace(0, 1, 160):
        th = math.radians(a0 + (a1 - a0) * k)
        d = np.array([math.sin(th), 0, sg * math.cos(th)])
        hit, _ = CFG['ray'](O + d * 1.7 + UP * (y0 + (y1 - y0) * k), -d, CFG['solid'])
        if hit is not None and abs(hit[2]) > CFG['zmin']:
            pts.append(hit)
    P = np.array(pts)
    s = arclen(P)
    t = np.arange(0, s[-1], step)
    P = np.stack([np.interp(t, s, P[:, j]) for j in range(3)], 1)
    return smooth(P, 25)


def half_line(front, y, z_stop, centre=1.5):
    """Bamperning y balandlikdagi tashqi chizig'i: markazdan g'ildirak arkasigacha (o'ng yarmi), 1 sm qadam."""
    sg = -1 if front else 1
    pts = []
    for th in np.radians(np.arange(0, 86, 0.5)):
        d = np.array([math.sin(th), 0, sg * math.cos(th)])
        hit, _ = CFG['ray'](np.array([0, y, centre * sg]) + d * 1.7, -d, CFG['solid'])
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
    """O'rtadagi tuman (yomg'ir) chirog'i: qora quti ichida qizil trapetsiya."""
    for nm, m, d, e in (('lamp_box', 'black', 0.0, 0.010), ('lamp', 'tail', 0.006, 0.0)):
        c = [(-w - e, t + e * .6), (w + e, t + e * .6), (w * .75 + e, b - e), (-w * .75 - e, b - e)]
        v = np.array([[a, q, z1 - 0.05] for a, q in c] + [[a, q, z1 + d] for a, q in c])
        f = [[3, 2, 1, 0], [4, 5, 6, 7]] + [[a, (a + 1) % 4, 4 + (a + 1) % 4, 4 + a] for a in range(4)]
        add(g, nm, v, f, [[(0, 0), (0.05, 0), (0.05, 0.05), (0, 0.05)]] * 6, m, 20)


def outward(P):
    T = np.gradient(P, axis=0)
    N = np.stack([-T[:, 2], np.zeros(len(P)), T[:, 0]], 1)
    N = unit(N)
    return N * np.sign((N * [P[:, 0].mean(), 0, P[:, 2].mean() - np.sign(P[:, 2].mean()) * 1.4]).sum(1).mean())


def underside(P, N, inset):
    """Bamper pastki yuzasining balandligi (chiziqdan inset ichkarida), silliqlangan."""
    ys = []
    for p, n in zip(P, N):
        q = p - n * inset
        hit, _ = CFG['ray']((q[0], -0.2, q[2]), UP, CFG['solid'])
        ys.append(hit[1] if hit is not None else np.nan)
    ys = np.array(ys)
    ok = ~np.isnan(ys)
    ys = np.interp(np.arange(len(ys)), np.arange(len(ys))[ok], ys[ok])
    return smooth(np.minimum(ys, p_max)[:, None], 60)[:, 0]


p_max = 0.46


def bars(parent, name, P, N, at, r0, r1, low, high, thick=0.007):
    """Ikki qavat orasidagi tik ustunchalar: chiziqning at indekslarida, sirtdan r0..r1 gacha."""
    for k, i in enumerate(at):
        T = np.cross(N[i], UP)
        c = [P[i] + N[i] * a + UP * b for a, b in ((r0, low), (r1[i], low), (r1[i] - 0.012, high), (r0, high))]
        v = np.array([q - T * thick / 2 for q in c] + [q + T * thick / 2 for q in c])
        f = [[3, 2, 1, 0], [4, 5, 6, 7]] + [[a, (a + 1) % 4, 4 + (a + 1) % 4, 4 + a] for a in range(4)]
        add(parent, f'{name}_{k}', v, f, [[(0, 0), (0.05, 0), (0.05, 0.04), (0, 0.04)]] * 6, 'trim', 20)


def spaced(P, gap, margin):
    s = arclen(P)
    n = int((s[-1] / 2 - margin) / gap)
    return [int(np.argmin(abs(s - s[-1] / 2 - k * gap))) for k in range(-n, n + 1)]


def canard(parent, name, front, y0, y1, a0, a1, width, tip=0.0):
    """Burchakdagi "mo'ylov" qanotcha: kuzov bo'ylab ko'tariladi, eni uchiga qarab ochiladi. tip — chetidagi tik lab."""
    P = corner_path(front, y0, y1, a0, a1)
    N = smooth(outward(P), 10)
    N = unit(N)
    k = np.linspace(0, 1, len(P))
    w = width * smoothstep(0, 0.55, k) * (1 - 0.35 * smoothstep(0.8, 1, k)) + 0.006
    v, f, uv = blade(P, N, w, 0.006, 0.02, droop=-0.18, edge=3)
    add(parent, name, v, f, uv, 'trim', twin=True)
    if tip:
        i = len(P) // 3
        v, f, uv = wall(P[i:], N[i:], w[i:] - 0.004, 0.005, 0.18 * w[i:] - 0.004, tip * smoothstep(0, 0.6, k[i:] - k[i]) + 0.18 * w[i:])
        add(parent, name + '_tip', v, f, uv, 'trim', twin=True)


def tube(x, y, z0, z1, r, wall_t, n=36):
    """Glushitel uchi: qalin devorli truba, uchi qiya kesilgan."""
    ring = lambda rad, z, slant=0.0: [np.array([x + rad * math.cos(a), y + rad * math.sin(a), z + slant * math.sin(a) * rad]) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    loops = [ring(r, z0), ring(r, z1 - 0.004, 0.25), ring(r - 0.003, z1, 0.25), ring(r - wall_t, z1 - 0.002, 0.25), ring(r - wall_t, z0 + 0.02)]
    v = np.array([p for l in loops for p in l])
    f, uv = [], []
    for l in range(len(loops) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append([l * n + i, l * n + j, (l + 1) * n + j, (l + 1) * n + i])
            uv.append([(0, 0), (0.01, 0), (0.01, 0.05), (0, 0.05)])
    plug = [len(v) - n + i for i in range(n)]
    return v, f, uv, v[plug]
