"""
BYD Song Plus (Seal U) — rul. Butunlay kodda yasaladi (begona model yoki rasm ishlatilmaydi).

  node tools/blender/run.mjs make_byd_steering.py -- models/byd-steering-raw.glb [blend=models/byd-steering.blend] [render=papka]
  shape=sport | yoke | round — boshqa chambar shakllari (npm run steering:shapes)

Koordinatalar — rulning o'ziniki: metr, x o'ngga, y yuqoriga (rul tekisligida), z haydovchiga; 0 — chambar markazi.
Saytda src/scene/SteeringWheel.jsx uni mashinadagi rul o'rniga qo'yadi (joyi — src/data.js → steer).

Organik qismlar (charm chambar, yaltiroq kegaylar) — masofa funksiyasi (SDF): to'r yuzaga aniq "o'tqaziladi",
normallar formuladan olinadi, shuning uchun aks va yog'dular silliq. Zonalar chegarasi (chok) to'rga kesib kiritiladi.

Material nomi — rol (saytda shu nom bo'yicha almashtiriladi):
  steer_grip    yon va pastki charm            steer_top     ustki charm + pastki burchaklar
  steer_stitch  tikuv                          steer_marker  "soat 12" belgisi
  steer_trim    kegaylar (bezak)               steer_insert  pastki kegay o'rtasi
  steer_hub     yostiq (airbag)                steer_back    orqa g'ilof
  steer_ring    emblema halqasi                steer_emblem  emblema foni,  steer_logo — belgi
  steer_button  tugmalar, steer_roller — g'ildirakchalar, steer_icons — belgilar, steer_decal — AIRBAG yozuvi
  steer_paddle  uzatma lepestkalari (ixtiyoriy)
UV — metrda (charm donasi, perforatsiya va karbon hamma joyda bir xil); belgi/yozuvlarda 0..1.
"""
import bpy, sys, os, math
import numpy as np
import time

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
OPTS = dict(a.split('=', 1) for a in args[1:] if '=' in a)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
RAD = math.pi / 180
T0 = time.time()

# ── Yordamchilar ───────────────────────────────────────────────
PREVIEW = {
    'steer_grip': ('1d3a7d', .5, 0), 'steer_top': ('0c0d0e', .6, 0), 'steer_stitch': ('c9ced6', .7, 0),
    'steer_marker': ('c01020', .6, 0), 'steer_trim': ('040405', .08, 0), 'steer_insert': ('24272a', .35, .3),
    'steer_hub': ('17191b', .62, 0), 'steer_back': ('0b0c0d', .7, 0), 'steer_ring': ('dfe3e6', .12, 1),
    'steer_emblem': ('050506', .1, 0), 'steer_logo': ('c9d0d3', .25, .9), 'steer_button': ('141618', .5, 0),
    'steer_roller': ('1d2023', .4, .2), 'steer_icons': ('141618', .5, 0), 'steer_decal': ('17191b', .62, 0),
    'steer_paddle': ('2a2d30', .3, .8),
}


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    h, r, me = PREVIEW[name]
    c = [(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = r
    b.inputs['Metallic'].default_value = me
    return m


def to_bl(a):  # rul (x, y, z) → Blender (z yuqoriga); glTF eksporti qaytarib beradi
    a = np.asarray(a, float)
    return np.c_[a[:, 0], -a[:, 2], a[:, 1]]


class Part:
    """Bir rolga tegishli bo'laklar yig'indisi → bitta obyekt"""
    all = {}

    def __init__(self, name):
        self.V, self.N, self.F, self.UV, self.n = [], [], [], [], 0
        Part.all[name] = self

    def add(self, V, N, F, uv):  # uv: (F,3,2) burchak bo'yicha yoki (V,2)
        F = np.asarray(F, int)
        uv = np.asarray(uv, float)
        if uv.ndim == 2:
            uv = uv[F]
        # yo'nalish: uchburchak normali berilgan normalga mos bo'lsin
        V, N = np.asarray(V, float), np.asarray(N, float)
        g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        bad = (g * N[F].sum(1)).sum(1) < 0
        F, uv = F.copy(), uv.copy()
        F[bad] = F[bad][:, ::-1]
        uv[bad] = uv[bad][:, ::-1]
        ok = np.linalg.norm(g, axis=1) > 1e-13
        self.V.append(V); self.N.append(N); self.F.append(F[ok] + self.n); self.UV.append(uv[ok])
        self.n += len(V)


def part(name):
    return Part.all.get(name) or Part(name)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def grad(f, P, e=2e-5):
    return np.stack([(f(P + d) - f(P - d)) / (2 * e) for d in np.eye(3) * e], -1)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def surface(f, lo, hi, h):
    """Surface nets: f = 0 yuzasi → uchburchaklar, keyin nuqtalar yuzaga aniq tushiriladi"""
    ax = [np.arange(lo[i] - 2 * h, hi[i] + 3 * h, h) for i in range(3)]
    sh = [len(a) for a in ax]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = f(G).reshape(sh)
    s = D < 0
    acc = np.zeros([n - 1 for n in sh] + [3])
    cnt = np.zeros([n - 1 for n in sh])
    corner = lambda A, o: A[o[0]:sh[0] - 1 + o[0], o[1]:sh[1] - 1 + o[1], o[2]:sh[2] - 1 + o[2]]
    for a in range(3):
        for i in (0, 1):
            for j in (0, 1):
                o = [0, 0, 0]
                o[(a + 1) % 3], o[(a + 2) % 3] = i, j
                q = o.copy(); q[a] = 1
                d0, d1 = corner(D, o), corner(D, q)
                x = (d0 < 0) != (d1 < 0)
                t = np.where(x, d0 / np.where(x, d0 - d1, 1), 0)
                p = np.stack([np.full(d0.shape, float(c)) for c in o], -1)
                p[..., a] = t
                acc += p * x[..., None]
                cnt += x
    act = cnt > 0
    idx = -np.ones(act.shape, int)
    idx[act] = np.arange(act.sum())
    cell = np.argwhere(act)
    V = (cell + acc[act] / cnt[act][:, None]) * h + np.array([a[0] for a in ax])
    F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        s0 = np.take(s, range(sh[a] - 1), a)
        s1 = np.take(s, range(1, sh[a]), a)
        e = np.argwhere(s0 != s1)
        e = e[(e[:, b] > 0) & (e[:, c] > 0) & (e[:, b] < sh[b] - 1) & (e[:, c] < sh[c] - 1)]
        B, C = np.eye(3, dtype=int)[b], np.eye(3, dtype=int)[c]
        q = [idx[tuple((e - k).T)] for k in (0 * B, B, B + C, C)]
        F += [np.c_[q[0], q[1], q[2]], np.c_[q[0], q[2], q[3]]]
    F = np.concatenate(F)
    for _ in range(4):
        g = grad(f, V)
        step = f(V)[:, None] * g / np.maximum((g * g).sum(1), .05)[:, None]
        L = np.linalg.norm(step, axis=1, keepdims=True)
        V = V - step * np.minimum(1, h * .5 / np.maximum(L, 1e-12))
    return V, F


def cut(V, F, fn, level, jump, project, eps=1.2e-4):
    """To'rga fn = level chizig'ini kesib kiritadi. jump — burchak uzilishini (±180°) o'tkazib yuborish chegarasi"""
    val = fn(V) - level
    val[np.abs(val) < eps] = 0
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    U, inv = np.unique(E, axis=0, return_inverse=True)
    inv = inv.reshape(3, -1)
    a, b = val[U[:, 0]], val[U[:, 1]]
    x = (a * b < 0) & (np.abs(a - b) < jump)
    new = -np.ones(len(U), int)
    new[x] = len(V) + np.arange(x.sum())
    t = (a[x] / (a[x] - b[x]))[:, None]
    W = project(V[U[x, 0]] * (1 - t) + V[U[x, 1]] * t)
    m = new[inv].T  # (F,3): qirra 01, 12, 20 dagi yangi nuqta
    k = (m >= 0).sum(1)
    out = [F[k == 0]]
    for r in range(3):
        a0, b0, c0 = F[:, r], F[:, (r + 1) % 3], F[:, (r + 2) % 3]
        ab, bc, ca = m[:, r], m[:, (r + 1) % 3], m[:, (r + 2) % 3]
        q = (k == 1) & (ab >= 0)
        out += [np.c_[a0, ab, c0][q], np.c_[ab, b0, c0][q]]
        q = (k == 2) & (bc < 0)
        out += [np.c_[a0, ab, ca][q], np.c_[ab, b0, c0][q], np.c_[ab, c0, ca][q]]
    return np.concatenate([V, W]), np.concatenate(out)


# ── 1. Chambar ─────────────────────────────────────────────────
R_OUT, RC = .195, .1775  # tashqi radius, o'q chizig'i radiusi
SHAPE = OPTS.get('shape', 'stock')
# tekislangan qism (o'q): pasti, usti (None — dumaloq)
FLAT, FLAT_TOP = {'stock': (-.1655, None), 'sport': (-.151, .15), 'yoke': (-.151, None), 'round': (-.1775, None)}[SHAPE]
Y_CUT = .088 if SHAPE == 'yoke' else None  # yoke: chambar shu balandlikda tugaydi


def ring2(x, y):  # o'q chizig'idan tekislikdagi masofa (tashqariga +)
    d = smax(np.hypot(x, y) - RC, FLAT - y, .045)
    return d if FLAT_TOP is None else smax(d, y - FLAT_TOP, .06)


# θ → o'q nuqtasi va yoy uzunligi
TH = np.linspace(-math.pi, math.pi, 4001)
lo, hi = np.full(TH.shape, .1), np.full(TH.shape, .25)
for _ in range(50):
    mid = (lo + hi) / 2
    inside = ring2(mid * np.cos(TH), mid * np.sin(TH)) < 0
    lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
AX = np.c_[lo * np.cos(TH), lo * np.sin(TH)]
ARC = np.r_[0, np.cumsum(np.hypot(*np.diff(AX, axis=0).T))]
LEN = ARC[-1]


def arc(P):
    return np.interp(np.arctan2(P[:, 1], P[:, 0]), TH, ARC)


def tube_axes(P):
    """Kesim yarim o'lchamlari: (tekislikda, chuqurlikda). Ushlagichlar yo'g'onroq, bosh barmoq joyi ichkariga bo'rtgan"""
    t = np.degrees(np.arctan2(P[:, 1], np.abs(P[:, 0])))  # -90..90, ikki tomon simmetrik
    grip = 1 / (1 + np.exp(-(38 - t) / 4)) * (1 / (1 + np.exp(-(t + 58) / 6)))
    a = .0166 + .0016 * grip
    thumb = .0062 * np.exp(-((t - 30) / 9.5) ** 2) + .003 * np.exp(-((t + 30) / 9) ** 2)
    return a, thumb, .0178 + .0014 * grip


def leather(P):
    a, thumb, b = tube_axes(P)
    d = ring2(P[:, 0], P[:, 1])
    a = a + thumb * np.clip(-d / .012, 0, 1) ** 1.5
    tube = (np.hypot(d / a, P[:, 2] / b) - 1) * a
    # yon kegayga o'tadigan charm "bo'yin"
    q = np.abs(np.c_[np.abs(P[:, 0]) - .156, P[:, 1] + .008, P[:, 2] + .001]) - np.array([.008, .024, .002])
    neck = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - .0098
    d = smin(tube, neck, .02)
    return d if Y_CUT is None else smax(d, P[:, 1] - Y_CUT, .024)  # uchi yumaloq


def on_leather(V):
    for _ in range(3):
        g = grad(leather, V)
        V = V - leather(V)[:, None] * g / np.maximum((g * g).sum(1), .05)[:, None]
    return V


def phi(P):  # chambar kesimidagi burchak: 0 — tashqariga, 90° — haydovchiga, ±180° — markazga
    return np.arctan2(P[:, 2], ring2(P[:, 0], P[:, 1]))


Y_TOP = .046 if SHAPE == 'yoke' else .1  # ustki charm shu balandlikdan boshlanadi


def zone_raw(P):
    """> 0 — ustki charm (perforatsiya), < 0 — ushlagich charmi"""
    f1 = (P[:, 1] - Y_TOP) + .10 * (np.hypot(P[:, 0], P[:, 1]) - RC)
    # pastki burchaklardagi "yaproq": tashqi tomonda, uchlari o'tkir
    t = np.degrees(np.arctan2(P[:, 1], np.abs(P[:, 0])))
    u = (t + 42.5) / 32.5  # -10° … -75°
    f2 = (100 * (1 - u * u) - np.degrees(np.abs(phi(P)))) * RAD * .018
    return np.maximum(f1, f2)


def zone(P):  # taxminan metrdagi masofa
    g = np.linalg.norm(grad(zone_raw, P), axis=1)
    return zone_raw(P) / np.clip(g, .6, 3)


PHI_S = 142 * RAD  # ichki tikuv chizig'i (haydovchiga ko'rinadigan tomonda)


def seam(P):
    return (phi(P) - PHI_S) * .018


def seam_mask(P):  # yon kegaylar va pastki kegay oldida tikuv yo'q
    t = np.degrees(np.arctan2(P[:, 1], np.abs(P[:, 0])))
    step = lambda x: 1 / (1 + np.exp(-x / .8))
    m = step(t - 14) + step(-20 - t) * step(t + 71)
    return m if Y_CUT is None else m * step((Y_CUT - .02 - P[:, 1]) * 400)


def groove(P):
    z = zone(P)
    return .0011 * np.exp(-(z / .00085) ** 2) + .0008 * np.exp(-(seam(P) / .0008) ** 2) * seam_mask(P)


print('chambar...')
V, F = surface(leather, [-.2, -.19, -.025], [.2, .2, .025], .0026)
for lv in (0, -.0009, .0009, -.002, .002):
    V, F = cut(V, F, zone, lv, .02, on_leather)
for lv in (0, -.0009, .0009, -.002, .002):
    V, F = cut(V, F, seam, lv, .02, on_leather)
n = unit(grad(leather, V))
gh = grad(groove, V, 1e-4)
gh -= (gh * n).sum(1, keepdims=True) * n
N = unit(n + np.clip(gh, -1.6, 1.6))
VV = V - n * groove(V)[:, None]
# UV: yoy bo'ylab va kesim bo'ylab (metr); uchburchak ichida uzilish bo'lmasin
TILE = .048  # surfaces.js dagi charm/perforatsiya/karbon katagi: aylana butun songa karrali, tutash joyi pastki kegay ostida
SU = round(LEN / TILE) * TILE
su, ph = ((arc(V) - np.interp(-math.pi / 2, TH, ARC)) % LEN) * SU / LEN, phi(V)
uu, vv = su[F], ph[F]
uu = uu - np.round((uu - uu[:, :1]) / SU) * SU
vv = vv - np.round((vv - vv[:, :1]) / (2 * math.pi)) * 2 * math.pi
UV = np.stack([uu, vv * .0179], -1)
top = zone_raw(V[F].mean(1)) > 0
for name, k in (('steer_top', top), ('steer_grip', ~top)):
    used, f = np.unique(F[k], return_inverse=True)
    part(name).add(VV[used], N[used], f.reshape(-1, 3), UV[k])
print('  uchburchak:', len(F))

# "Soat 12" belgisi: charm ustidagi yupqa tasma
t = np.linspace(-.0085, .0085, 9)
p = np.linspace(-math.pi, math.pi, 65)
T, Q = np.meshgrid(t, p, indexing='ij')
a0, b0 = tube_axes(np.array([[0, RC, 0]]))[0][0], tube_axes(np.array([[0, RC, 0]]))[2][0]
lift = .0007 * (1 - (T / .0085) ** 8)
ang = math.pi / 2 - T / RC
r = RC + (a0 + lift) * np.cos(Q)
V = np.stack([r * np.cos(ang), r * np.sin(ang), (b0 + lift) * np.sin(Q)], -1).reshape(-1, 3)
if FLAT_TOP is not None:  # ustki tekis qismda belgi ham tekis
    V = np.stack([T, np.interp(math.pi / 2, TH, AX[:, 1]) + (a0 + lift) * np.cos(Q), (b0 + lift) * np.sin(Q)], -1).reshape(-1, 3)
V = np.array(V)
base = on_leather(V)
nn = unit(grad(leather, base))
V = base + nn * lift.reshape(-1, 1)


def grid_faces(nu, nv):
    i = (np.arange(nu - 1)[:, None] * nv + np.arange(nv - 1)[None]).ravel()
    return np.concatenate([np.c_[i, i + nv, i + nv + 1], np.c_[i, i + nv + 1, i + 1]])


if Y_CUT is None: part('steer_marker').add(V, nn, grid_faces(len(t), len(p)), np.c_[T.ravel(), Q.ravel() * .0179])


# ── 2. Tikuv ───────────────────────────────────────────────────
def capsule(p0, p1, r, seg=7):
    d = p1 - p0
    L = np.linalg.norm(d); d = d / L
    u = unit(np.cross(d, [0, 0, 1.0]) if abs(d[2]) < .9 else np.cross(d, [1.0, 0, 0]))
    w = np.cross(d, u)
    a = np.linspace(0, 2 * math.pi, seg + 1)
    c = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w
    V, N = [], []
    for z, k, nz in ((0, .25, -.95), (r * .6, .85, -.4), (L * .5, 1, 0), (L - r * .6, .85, .4), (L, .25, .95)):
        V.append(p0 + d * z + c * r * k)
        N.append(unit(c * max(.05, 1 - abs(nz)) + d * nz))
    V, N = np.concatenate(V), np.concatenate(N)
    return V, N, grid_faces(5, seg + 1), np.zeros((len(V), 2))


def on_ring(s, ph_, h=0):
    """Yoy uzunligi va kesim burchagi (massivlar) bo'yicha charm yuzasidagi nuqtalar; h — balandligi"""
    s, ph_ = np.broadcast_arrays(np.atleast_1d(np.asarray(s, float)), ph_)
    at = lambda q_: np.c_[np.interp(q_, ARC, AX[:, 0]), np.interp(q_, ARC, AX[:, 1])]
    c = np.c_[at(s), np.zeros(len(s))]
    t_ = at(s + 1e-3) - at(s - 1e-3)
    o = unit(np.c_[t_[:, 1], -t_[:, 0], np.zeros(len(s))])
    d = o * np.cos(ph_)[:, None] + np.array([0, 0, 1]) * np.sin(ph_)[:, None]
    lo_, hi_ = np.full(len(s), .004), np.full(len(s), .034)  # nur bo'ylab yuzani topish
    for _ in range(18):
        m_ = (lo_ + hi_) / 2
        in_ = leather(c + d * m_[:, None]) < 0
        lo_, hi_ = np.where(in_, m_, lo_), np.where(in_, hi_, m_)
    P = c + d * lo_[:, None]
    return P + unit(grad(leather, P)) * h


print('tikuv...', round(time.time() - T0))
st = part('steer_stitch')
step = .0052
k = int(LEN / step)
s = (np.arange(k) + .5) * LEN / k
s = s[seam_mask(on_ring(s, PHI_S)) > .5]
# "sport" tikuv: chok ustidan qiya o'tadigan ip
for A, B in zip(on_ring(s - .0011, PHI_S - .135, .0002), on_ring(s + .0011, PHI_S + .135, .0002)):
    st.add(*capsule(A, B, .00052))
# zonalar chegarasi yonidagi qator (ustki charm tomonda)
for sx in (-1, 1):
    q = np.linspace(-110, 128, 260) * RAD
    lo_, hi_ = np.full(len(q), 24 * RAD), np.full(len(q), 48 * RAD)  # chegaradan 2.7 mm narida
    for _ in range(14):
        th = (lo_ + hi_) / 2
        s = np.interp(th if sx > 0 else math.pi - th, TH, ARC)
        over = zone(on_ring(s, q)) > .0027
        lo_, hi_ = np.where(over, lo_, th), np.where(over, th, hi_)
    pts = on_ring(s, q, .0002)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    at = lambda x: np.array([np.interp(x, L, pts[:, j]) for j in range(3)])
    m_ = int(L[-1] / .0038)
    for i in range(m_):
        c = (i + .5) * L[-1] / m_
        st.add(*capsule(at(c - .0013), at(c + .0013), .00045))

# ── 3. Kegaylar ────────────────────────────────────────────────
PX = .195 / 274  # mo'ljal rasmdagi piksel → metr


def px(pts):  # chap yarmi pikselda → o'ng yarmi metrda
    return np.array([[(289 - x) * PX, (281 - y) * PX] for x, y in pts])


def chaikin(P, n=2):
    for _ in range(n):
        Q = np.roll(P, -1, 0)
        P = np.stack([P * .75 + Q * .25, P * .25 + Q * .75], 1).reshape(-1, 2)
    return P


def poly_sdf(poly):
    A, B = poly, np.roll(poly, -1, 0)

    def f(x, y):
        d2 = np.full(x.shape, 1e9)
        ins = np.zeros(x.shape, bool)
        for (ax, ay), (bx, by) in zip(A, B):
            ex, ey = bx - ax, by - ay
            if ex * ex + ey * ey < 1e-14: continue
            wx, wy = x - ax, y - ay
            t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
            d2 = np.minimum(d2, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
            if ay != by:
                ins ^= ((ay > y) != (by > y)) & (x < ex * (y - ay) / (by - ay) + ax)
        return np.where(ins, -1, 1) * np.sqrt(d2)
    return f


# yarim kontur (chapda, pikselda): yon kegay + pastki oyoq; o'rtadagi teshik — alohida
half = px([(56, 262), (68, 249), (100, 243), (150, 241), (200, 236), (289, 236)])
low = px([(289, 512), (232, 512), (236, 486), (230, 450), (214, 410), (190, 378), (158, 358), (118, 347), (78, 341), (62, 330), (55, 300)])
mir = lambda q_: (q_ * [-1, 1])[::-1]
full = np.concatenate([half, mir(half)[1:], mir(low)[:-1], low])
hole = px([(236, 404), (250, 432), (268, 447), (289, 449)])
hole = np.concatenate([hole, (hole * [-1, 1])[::-1][1:], [[0, .006 - .0785]]])
spoke2, hole2 = poly_sdf(chaikin(full)), poly_sdf(chaikin(hole))


def z_front(x, y):  # kegaylarning old yuzasi: chambarda baland, yostiq tomon botiq
    return .0182 - .15 * (.16 - np.hypot(x, y))


def leg(y):  # pastki oyoq uzunligi chambarning pastki qismiga moslanadi
    return y if SHAPE == 'stock' else np.where(y < -.09, -.09 + (y + .09) * .0755 / (-FLAT - .09), y)


def spokes(P):
    x, y, z = P[:, 0], leg(P[:, 1]), P[:, 2]
    d = smax(spoke2(x, y), -hole2(x, y), .004)
    zf = z_front(x, y)
    # orqa tomoni chetga qarab yupqalashadi
    return smax(smax(d, z - zf, .0065), (zf - .021) - z, .008)


print('kegaylar...', round(time.time() - T0))
V, F = surface(spokes, [-.168, -.168 if SHAPE != 'round' else -.18, -.03], [.168, .04, .022], .0025)
part('steer_trim').add(V, unit(grad(spokes, V)), F, V[:, :2])

ins2 = poly_sdf(chaikin(np.concatenate([p_ := px([(289, 455), (274, 455), (268, 470), (262, 488), (250, 509), (289, 509)]), (p_ * [-1, 1])[::-1][1:-1]]), 2))


def insert(P):
    x, y, z = P[:, 0], leg(P[:, 1]), P[:, 2]
    zf = z_front(x, y) + .0012
    return smax(smax(ins2(x, y), z - zf, .0025), (zf - .008) - z, .002)


V, F = surface(insert, [-.032, -.166 if SHAPE != 'round' else -.18, -.012], [.032, -.12, .022], .0014)
part('steer_insert').add(V, unit(grad(insert, V)), F, V[:, :2])

# ── 4. Yostiq va emblema (aylanma jismlar) ─────────────────────
HUB = (0, -.0157)
R_HUB = .0776


def lathe(name, prof, c, seg=128, uv=None):
    """prof: [(r, z)] — tashqaridan markazga; normallar profildan"""
    prof = np.array(prof, float)
    d = np.gradient(prof, axis=0)
    nr, nz = -d[:, 1], d[:, 0]
    if (nz.sum() < 0): nr, nz = -nr, -nz
    a = np.linspace(0, 2 * math.pi, seg + 1)
    V = np.stack([c[0] + prof[:, :1] * np.cos(a), c[1] + prof[:, :1] * np.sin(a), np.repeat(prof[:, 1:], seg + 1, 1)], -1).reshape(-1, 3)
    N = unit(np.stack([nr[:, None] * np.cos(a), nr[:, None] * np.sin(a), np.repeat(nz[:, None], seg + 1, 1)], -1).reshape(-1, 3))
    part(name).add(V, N, grid_faces(len(prof), seg + 1), V[:, :2])


ZH = .0165  # yostiq tepasi
q = np.linspace(0, 1, 40)
dome = lambda r: ZH - .0085 * (r / R_HUB) ** 3.2
edge = [(R_HUB - .006 + .006 * math.cos(a), dome(R_HUB - .006) - .0065 + .0065 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 12)]
lathe('steer_hub', [(R_HUB - .0005, -.024)] + [(R_HUB, -.012)] + edge + [(r, dome(r)) for r in (R_HUB - .006) * (1 - q[1:])], HUB)
# orqa g'ilof: rul ustuniga kiradigan konus
lathe('steer_back', [(.052, -.069), (.0535, -.0675), (.06, -.055), (.068, -.036), (.0725, -.024), (.0735, -.018)], HUB)

EMB = (0, -.0072)
R_E = .047
zr = ZH + .0004
lathe('steer_ring', [(R_E, zr - .006), (R_E, zr - .001)] + [(R_E - .0021 + .0021 * math.cos(a), zr - .001 + .0024 * math.sin(a)) for a in np.linspace(.15, math.pi, 14)] + [(R_E - .0043, zr - .002)], EMB, 160)
lathe('steer_emblem', [(R_E - .0035, zr - .0006 - .0008), (R_E - .008, zr - .0002)] + [(r, zr + .0004 - .0006 * (r / .04) ** 2) for r in np.linspace(.036, 0, 8)], EMB)


def quad(name, c, w, h, z):
    x, y = c
    V = np.array([[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]])
    part(name).add(V, np.tile([0, 0, 1.0], (4, 1)), [[0, 1, 2], [0, 2, 3]], [[0, 0], [1, 0], [1, 1], [0, 1]])


quad('steer_logo', EMB, .062, .0194, zr + .0008)


# AIRBAG yozuvi — yostiq egriligiga yopishgan
def drape(name, c, w, h, zf, nx=16, ny=8, lift=.00025, mirror=1):
    X, Y = np.meshgrid(np.linspace(-.5, .5, nx), np.linspace(-.5, .5, ny), indexing='ij')
    x, y = c[0] + X.ravel() * w, c[1] + Y.ravel() * h
    e = 1e-4
    z = zf(x, y)
    N = unit(np.c_[-(zf(x + e, y) - z) / e, -(zf(x, y + e) - z) / e, np.ones_like(x)])
    part(name).add(np.c_[x, y, z + lift], N, grid_faces(nx, ny), np.c_[X.ravel() + .5, Y.ravel() + .5])


drape('steer_decal', (0, HUB[1] - .0605), .026, .013, lambda x, y: dome(np.hypot(x - HUB[0], y - HUB[1])))


# ── 5. Tugmalar ────────────────────────────────────────────────
def rounded(poly, r, n=6):
    """Burchaklari yoy bilan yumaloqlangan ko'pburchak (soat miliga teskari)"""
    out = []
    P = np.array(poly, float)
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        u, v = unit(a - b), unit(c - b)
        half_ = math.acos(np.clip(u @ v, -1, 1)) / 2
        t_ = r / math.tan(half_)
        o = b + unit(u + v) * (r / math.sin(half_))
        s, e = b + u * t_ - o, b + v * t_ - o
        a0 = math.atan2(s[1], s[0]); da = (math.atan2(e[1], e[0]) - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [o + r * np.array([math.cos(a0 + da * k / n), math.sin(a0 + da * k / n)]) for k in range(n + 1)]
    return np.array(out)


def slab(name, poly, h0, h1, bevel, zf, crown=0.0):
    """zf yuzasidan h0..h1 balandlikdagi taxtacha, ustki qirrasi yumaloq, usti sal qavariq"""
    P = np.array(poly)
    if np.cross(np.c_[P, np.zeros(len(P))], np.c_[np.roll(P, -1, 0), np.zeros(len(P))])[:, 2].sum() < 0: P = P[::-1]
    T_ = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    O = np.c_[T_[:, 1], -T_[:, 0]]
    c = P.mean(0)
    V, N = [], []
    ring_ = lambda Q, h, no, nz: (V.append(np.c_[Q, zf(Q[:, 0], Q[:, 1]) + h]), N.append(unit(np.c_[O * no, np.full(len(P), nz)])))
    ring_(P, h0, 1, 0)
    for a in np.linspace(0, math.pi / 2, 5):
        ring_(P - O * bevel * (1 - math.cos(a)), h1 - bevel + bevel * math.sin(a), math.cos(a), math.sin(a) + 1e-3)
    Q0 = P - O * bevel
    for k_ in (.75, .5, .25, 0):
        ring_(c + (Q0 - c) * k_, h1 + crown * (1 - k_ ** 2), .12 * crown / .0004 * k_, 1)
    V, N = np.concatenate(V), np.concatenate(N)
    m_ = len(P)
    F_ = []
    for r_ in range(len(V) // m_ - 1):
        i = np.arange(m_); j = (i + 1) % m_
        F_ += [np.c_[r_ * m_ + i, r_ * m_ + j, (r_ + 1) * m_ + j], np.c_[r_ * m_ + i, (r_ + 1) * m_ + j, (r_ + 1) * m_ + i]]
    # zf qiyaligi normalga ham ta'sir qiladi
    e = 1e-4
    sl = np.c_[(zf(V[:, 0] + e, V[:, 1]) - zf(V[:, 0], V[:, 1])) / e, (zf(V[:, 0], V[:, 1] + e) - zf(V[:, 0], V[:, 1])) / e]
    N = unit(np.c_[N[:, 0] - sl[:, 0] * N[:, 2], N[:, 1] - sl[:, 1] * N[:, 2], N[:, 2]])
    part(name).add(V, N, np.concatenate(F_), V[:, :2])


print('tugmalar...', round(time.time() - T0))
# panel (chap, pikselda): 3 qator × 2 ustun, o'rtada g'ildirakcha
X0, X1, X2 = 77, 118, 158
ROWS = [(249, 273), (274.5, 298.5), (300, 325)]
G = .9  # tirqish yarmi, piksel
shapes = [
    [(X0 + 5, ROWS[0][0] + 1), (X1 - G, ROWS[0][0] - 1), (X1 - G, ROWS[0][1] - G), (X0 + 1, ROWS[0][1] - G)],
    [(X1 + G, ROWS[0][0] - 1), (X2 - 4, ROWS[0][0] - 2), (X2, ROWS[0][1] - G), (X1 + G, ROWS[0][1] - G)],
    [(X0 + .5, ROWS[1][0] + G), (X1 - 13, ROWS[1][0] + G), (X1 - 13, ROWS[1][1] - G), (X0 + .5, ROWS[1][1] - G)],
    [(X1 + 13, ROWS[1][0] + G), (X2 + .5, ROWS[1][0] + G), (X2 + .5, ROWS[1][1] - G), (X1 + 13, ROWS[1][1] - G)],
    [(X0 + 1, ROWS[2][0] + G), (X1 - G, ROWS[2][0] + G), (X1 - G, ROWS[2][1] + 1), (X0 + 6, ROWS[2][1] - 1)],
    [(X1 + G, ROWS[2][0] + G), (X2, ROWS[2][0] + G), (X2 - 5, ROWS[2][1] + 2), (X1 + G, ROWS[2][1] + 1)],
]
bed = [(X0 + 1, 246), (X2 - 3, 243.5), (X2 + 4, 286), (X2 - 3, 330), (X0 + 3, 327), (X0 - 3, 286)]
for sx in (-1, 1):  # -1 chap, 1 o'ng
    m2 = lambda poly: px(poly) * [sx, 1]
    slab('steer_back', rounded(m2(bed), .0045), -.003, .0006, .0005, z_front)
    for i, sh in enumerate(shapes):
        slab('steer_button', rounded(m2(sh), .0016 if i in (2, 3) else .0021), -.001, .0024, .0007, z_front, .0004)
    # belgilar: butun panel ustidan bitta shaffof tasvir (chap/o'ng — teksturaning yarmi)
    c = m2([((X0 + X2) / 2, 287)])[0]
    w, h = (X2 - X0 + 6) * PX, 84 * PX
    before = len(part('steer_icons').UV)
    drape('steer_icons', c, w, h, z_front, 20, 20, .0031)
    uv = part('steer_icons').UV[before]
    uv[..., 0] = uv[..., 0] * .5 + (0 if sx < 0 else .5)
    # g'ildirakcha: o'qi gorizontal, tishli
    rc = m2([(X1, 286.5)])[0]
    zc = z_front(*rc) - .0022
    seg = 112
    a = np.linspace(0, 2 * math.pi, seg + 1)
    tooth = .0066 + .00028 * np.sign(np.sin(a * 28)) * np.minimum(1, np.abs(np.sin(a * 28)) * 2)
    xs = np.array([-.0066, -.0062, -.0022, -.0018, .0018, .0022, .0062, .0066])
    rr = np.array([.86, 1, 1, .88, .88, 1, 1, .86])
    VV_, NN_ = [], []
    for x_, k_ in zip(xs, rr):
        rad = tooth * k_ if k_ == 1 else np.full(seg + 1, .0066 * k_)
        VV_.append(np.c_[np.full(seg + 1, rc[0] + x_), rc[1] + rad * np.cos(a), zc + rad * np.sin(a)])
        NN_.append(np.c_[np.full(seg + 1, 0.0), np.cos(a), np.sin(a)])
    part('steer_roller').add(np.concatenate(VV_), np.concatenate(NN_), grid_faces(len(xs), seg + 1), np.concatenate(VV_)[:, :2])

# ── 6. Lepestkalar (rul orqasida, yon kegay ustida ko'rinib turadi) ──
for sx in (-1, 1):
    blade = np.array([[.078, -.006], [.128, -.010], [.139, .012], [.140, .040], [.134, .066], [.122, .086], [.112, .088], [.108, .076], [.108, .052], [.098, .034], [.082, .022]]) * [sx, 1]
    slab('steer_paddle', chaikin(blade, 2), -.0022, .0022, .0014, lambda x, y: -.017 + .06 * (np.hypot(x, y) - .1), .0003)

# ── Obyektlar ──────────────────────────────────────────────────
total = 0
for name, p in Part.all.items():
    V, N, F, UV = (np.concatenate(x) for x in (p.V, p.N, p.F, p.UV))
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_bl(V).tolist(), [], F.tolist())
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV.reshape(-1).astype('f'))
    me.materials.append(material(name))
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(to_bl(N).tolist())
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    total += len(F)
    print(f'  {name:14s} {len(F):6d}')
print('jami uchburchak:', total, f'· {time.time() - T0:.0f} s')

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_animations=False)
if 'blend' in OPTS:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OPTS['blend']))

if 'render' in OPTS:
    os.makedirs(OPTS['render'], exist_ok=True)
    from mathutils import Vector
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .78, .82, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .55
    for loc, e, s in (((-.7, -1.1, 1.0), 26, .5), ((.9, -.9, .3), 10, .3), ((0, -.7, 1.3), 14, .9)):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s
        o = bpy.data.objects.new('l', l); scene.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); scene.collection.objects.link(co); scene.camera = co
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 20; scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = scene.render.resolution_y = 850
    only = OPTS.get('views', 'front,grip,hub').split(',')
    if bpy.data.objects.get('steer_icons'): bpy.data.objects['steer_icons'].hide_render = True
    for nm, pos, tgt, lens in (('front', (0, -1.6, 0), (0, 0, 0), 125), ('grip', (-.32, -.42, .12), (-.13, 0, .02), 62), ('hub', (.12, -.42, .1), (.02, 0, -.03), 60)):
        if nm not in only: continue
        co.location = pos; cam.lens = lens
        co.rotation_euler = (Vector(tgt) - co.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(os.path.abspath(OPTS['render']), f'{nm}.png')
        bpy.ops.render.render(write_still=True)
