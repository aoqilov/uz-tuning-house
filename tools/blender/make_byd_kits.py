"""
BYD Song Plus (Seal U) — old bamper tyuning to'plamlari (kit). Detallar bamper yuzasidan o'lchab yasaladi
(nurlar bilan: pastki qirra, burchaklar, havo olgichlar), shuning uchun aynan joyiga tushadi.

Ishga tushirish (Blender 4.2+ / 5.x, oynasiz):
  node tools/blender/run.mjs make_byd_kits.py -- models/byd-seal-u-split.glb models/byd-kits-raw.glb [render=papka]

Kirish — tools/split-bumper.mjs natijasi (bamper qismlari bumper_f_* node'larida).
Natija (GLB, koordinatalar asl glTF sahnasi bilan bir xil — saytda mashina ichiga to'g'ridan-to'g'ri qo'yiladi):
  kit_lip  — "Sport lab": bamper ostidagi yupqa splitter (lab)
  kit_gt   — "Sport GT": katta splitter va yon havo olgichlardagi DRL (yuqori tish ustida gorizontal,
             pastki qirra bo'ylab qiya — chizmadagidek). Panjara va tishlarni qora qilish saytda (restyle).
Material nomlari — rol: kit_trim (karbon / qora / kuzov rangi — saytda tanlanadi), kit_black (qora yaltiroq),
kit_drl (faralar bilan yonadigan LED). Saytdagi materiallar nom bo'yicha almashtiriladi (src/scene/Car.jsx).
UV — metrda (karbon to'qimasi hamma detalda bir xil o'lchamda chiqadi).

Mashina koordinatalari (saytdagidek): metr, oldi −Z, chap −X, yer y=0.
"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = args[0], args[1]
OPTS = dict(a.split('=', 1) for a in args[2:] if '=' in a)
LENGTH = 4.775

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH']

# ── Mashina koordinatalari ─────────────────────────────────────
A = np.array([list(o.matrix_world @ Vector(c)) for o in meshes for c in o.bound_box])
MN, MX = A.min(0), A.max(0)
CX, CY, ZMIN = (MN[0] + MX[0]) / 2, (MN[1] + MX[1]) / 2, MN[2]
S = LENGTH / max(MX[0] - MN[0], MX[1] - MN[1])


def to_b(p):  # mashina → Blender dunyo
    return Vector((CX - p[0] / S, CY + p[2] / S, ZMIN + p[1] / S))


def to_c(v):  # Blender dunyo → mashina
    return np.array([-(v[0] - CX) * S, (v[2] - ZMIN) * S, (v[1] - CY) * S])


def dir_b(d):
    return Vector((-d[0], d[2], d[1]))


def dir_c(v):
    d = np.array([-v[0], v[2], v[1]])
    return d / np.linalg.norm(d)


# ── Bamper yuzasi (nurlar uchun) ───────────────────────────────
FASCIA = {'CarPaint', 'Black_Plastic_Map_B', 'Metal_Map_B', 'Blask_Shine_Map_B'}


def bvh_of(objs):
    verts, polys = [], []
    for o in objs:
        mw = o.matrix_world
        base = len(verts)
        verts += [mw @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


fascia = bvh_of([o for o in meshes if o.active_material and o.active_material.name in FASCIA])
# faqat bo'yalgan sirt (DRL uchun): havo olgichdagi "tishlar" va panjara plastinkalari hisobga olinmaydi
paint = bvh_of([o for o in meshes if o.active_material and o.active_material.name == 'CarPaint'
                and not o.name.startswith(('bumper_f_fins', 'bumper_f_blades'))])


def ray(p, d, tree=fascia):
    loc, nrm, _, _ = tree.ray_cast(to_b(p), dir_b(d))
    if loc is None:
        return None, None
    n = dir_c(nrm)
    return to_c(loc), n if np.dot(n, d) < 0 else -n


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def outline(y, z_stop, x_max=0.96):
    """Bamperning y balandlikdagi tashqi chizig'i (o'ng yarmi, markazdan g'ildirak arkasigacha).
    Nurlar tashqaridan ichkariga: 0° — to'g'ri oldindan, 90° — yondan."""
    O = np.array([0.0, y, -1.55])
    pts = []
    for th in np.radians(np.arange(0, 88, 0.5)):
        d = np.array([math.sin(th), 0, -math.cos(th)])
        hit, _ = ray(O + d * 1.6, -d)
        if hit is None or hit[2] > z_stop or hit[0] > x_max:
            if pts and th > math.radians(30):
                break
            continue
        pts.append(hit)
    P = np.array(pts)
    # tekislash va bir xil qadam (1 sm) bilan qayta tanlash
    for _ in range(3):
        P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], 0.01)
    P = np.stack([np.interp(t, s, P[:, j]) for j in range(3)], 1)
    P[0, 0] = 0.0
    return P


def mirror(P):
    """O'ng yarmidan butun chiziq: chap uchidan o'ng uchigacha."""
    L = P[::-1].copy()
    L[:, 0] *= -1
    return np.concatenate([L[:-1], P])


def normals2d(P):
    """Chiziqqa tashqi normal (gorizontal): markazda −Z (oldinga), yonda ±X."""
    T = np.gradient(P, axis=0)
    T[:, 1] = 0
    T /= np.linalg.norm(T, axis=1)[:, None]
    return np.stack([T[:, 2], np.zeros(len(T)), -T[:, 0]], 1), T


def arclen(P):
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])


# ── Sweep: profilni chiziq bo'ylab tortish ─────────────────────
def sweep(P, U, V, profiles, caps=True):
    """P[i] — nuqta, U[i]/V[i] — profil o'qlari, profiles[i] — [(u, v), ...] yopiq kontur.
    UV: u — chiziq bo'ylab uzunlik, v — kontur bo'ylab uzunlik (metr)."""
    n, m = len(P), len(profiles[0])
    verts = [P[i] + U[i] * a + V[i] * b for i in range(n) for a, b in profiles[i]]
    along = arclen(P)
    faces, uvs = [], []
    for i in range(n - 1):
        ring = np.array(profiles[i])
        acc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([ring, ring[:1]]), axis=0), axis=1))])
        for k in range(m):
            k2 = (k + 1) % m
            faces.append([i * m + k, (i + 1) * m + k, (i + 1) * m + k2, i * m + k2])
            uvs.append([(along[i], acc[k]), (along[i + 1], acc[k]), (along[i + 1], acc[k + 1]), (along[i], acc[k + 1])])
    if caps:
        for i, rev in ((0, True), (n - 1, False)):
            ring = list(range(i * m, i * m + m))
            faces.append(ring[::-1] if rev else ring)
            uvs.append([tuple(np.array(profiles[i][k]) * [1, 1]) for k in (range(m - 1, -1, -1) if rev else range(m))])
    return np.array(verts), faces, uvs


def make_object(name, verts, faces, uvs, mat, parent, smooth_angle=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata([to_b(v) for v in verts], [], faces)
    uv = me.uv_layers.new(name='UVMap')
    li = 0
    for f, fuv in zip(me.polygons, uvs):
        for k, l in enumerate(f.loop_indices):
            uv.data[l].uv = fuv[k]
    me.validate()
    bm = bmesh.new()  # yuzlar tashqariga qarasin (ko'zgu tomonida aylanish yo'nalishi teskari bo'ladi)
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[mat])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.parent = parent
    bpy.context.view_layer.objects.active = ob
    for o in scene.objects: o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
    return ob


def material(name, color, metal=0.0, rough=0.4, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 1.0
    m.diffuse_color = (*color, 1)
    return m


MATS = {
    'kit_trim': material('kit_trim', (0.03, 0.03, 0.035), 0.2, 0.3),
    'kit_black': material('kit_black', (0.01, 0.01, 0.01), 0.1, 0.12),
    'kit_drl': material('kit_drl', (0.85, 0.88, 0.92), 0.0, 0.25, emit=(0.9, 0.95, 1.0)),
}


def group(name):
    g = bpy.data.objects.new(name, None)
    scene.collection.objects.link(g)
    return g


# ── Splitter (lab) ─────────────────────────────────────────────
Y_EDGE = 0.32  # bamper old yuzasi shu balandlikda o'lchanadi
Y_TOP = 0.308  # splitter ustki yuzasi (bamper ostiga 2–3 mm kirib turadi)


def splitter(name, parent, reach, corner_reach, end_reach, thick, back=0.075, droop=0.0):
    P = mirror(outline(Y_EDGE, z_stop=-1.84))
    N, _ = normals2d(P)
    P[:, 1] = Y_TOP
    s = arclen(P)
    s_end = np.minimum(s, s[-1] - s)  # uchigacha masofa
    ax = np.abs(P[:, 0])
    side = smoothstep(0.86, 0.93, ax) * (N[:, 0] ** 2)  # yon tomonga o'tgan qism
    r = reach + (corner_reach - reach) * smoothstep(0.45, 0.85, ax)
    r = r + (end_reach - r) * np.maximum(side, 1 - smoothstep(0.0, 0.12, s_end))
    rr = thick / 2
    U = N
    V = np.tile([0.0, 1.0, 0.0], (len(P), 1))
    profiles = []
    for i in range(len(P)):
        ri = max(r[i], rr * 1.2)
        d = droop * (ri / reach)  # oldingi qirra biroz pastga egilgan
        prof = [(-back, 0.0), (ri - rr, -d * 0.6)]
        for a in np.radians(np.linspace(80, -80, 7)):  # yumaloq oldingi qirra
            prof.append((ri - rr + rr * math.cos(a), -rr - d + rr * math.sin(a)))
        prof += [(ri - rr * 1.5, -thick - d), (-back, -thick * 0.8)]
        profiles.append(prof)
    v, f, uv = sweep(P, U, V, profiles)
    return make_object(name, v, f, uv, 'kit_trim', parent)


# ── DRL (GT) — chizmadagidek: yon havo olgichda yuqori "tish" ustidagi gorizontal LED
#    va havo olgichning pastki qirrasi bo'ylab qiya LED. Havo olgich (o'ng): x 0.785–0.875, y 0.51–0.79
def rounded(w, h, lift, k=3):
    """Uchlari yumaloq to'rtburchak kesim: w — eni (sirt bo'ylab), h — qalinligi (sirtdan), lift — sirtdan balandlik."""
    pr = []
    for cx, a0 in ((w / 2 - h / 2, -90), (-(w / 2 - h / 2), 90)):
        for a in np.radians(np.linspace(a0, a0 + 180, k + 2)):
            pr.append((cx + h / 2 * math.cos(a), lift + h / 2 + h / 2 * math.sin(a)))
    return pr


def resample(xy, step):
    xy = np.asarray(xy, float)
    s = arclen(xy)
    t = np.arange(0, s[-1] + 1e-9, step)
    return np.stack([np.interp(t, s, xy[:, j]) for j in range(xy.shape[1])], 1)


def smooth(A, passes):
    A = A.copy()
    for _ in range(passes):
        A[1:-1] = (A[:-2] + 2 * A[1:-1] + A[2:]) / 4
    return A


def led_strip(name, parent, P, N, side, width, depth, shift=0.0, housing=None):
    """P — sirtdagi nuqtalar (o'ng tomon), N — tashqi normal. shift — sirt bo'ylab yon tomonga surish."""
    N = smooth(N, 8)
    N /= np.linalg.norm(N, axis=1)[:, None]
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    B = np.cross(T, N)
    B /= np.linalg.norm(B, axis=1)[:, None]
    P = P + B * shift
    if side < 0:
        P, N, B = P * [-1, 1, 1], N * [-1, 1, 1], B * [-1, 1, 1]
    out = []
    if housing:
        v, f, uv = sweep(P, B, N, [rounded(housing[0], housing[1], -0.002)] * len(P))
        out.append(make_object(name + '_housing', v, f, uv, 'kit_black', parent, smooth_angle=50))
    v, f, uv = sweep(P, B, N, [rounded(width, depth, 0.002 if housing else 0.003)] * len(P))
    out.append(make_object(name, v, f, uv, 'kit_drl', parent, smooth_angle=50))
    return out


front_parts = bvh_of([o for o in meshes if o.active_material and o.active_material.name in FASCIA | {'Chrome_Map_B'}])


def drl_top(name, parent, side):
    """Yuqori tishning old qirrasi: har bir x da eng oldingi nuqta (y 0.685–0.72 oralig'ida)."""
    pts = []
    for x in np.arange(0.858, 0.776, -0.003):
        best = None
        for y in np.arange(0.685, 0.722, 0.002):
            hit, _ = ray((x, y, -3.0), (0, 0, 1), tree=front_parts)
            if hit is not None and hit[2] < -1.85 and (best is None or hit[2] < best[2]):
                best = hit
        if best is not None:
            pts.append(best)
    P = np.array(pts)
    for j in (1, 2):  # tish qirrasi to'g'ri chiziqqa yaqin — 2-darajali egri chiziq bilan tekislanadi
        P[:, j] = np.polyval(np.polyfit(P[:, 0], P[:, j], 2), P[:, 0])
    N = np.tile([0.0, 0.0, -1.0], (len(P), 1))  # tish old yuzasi oldinga qaragan — strip buralmaydi
    P = P + N * 0.003
    return led_strip(name, parent, P, N, side, width=0.010, depth=0.006)


def drl_diag(name, parent, side):
    """Havo olgichning pastki qirrasi (ichkari-yuqoridan tashqari-pastga) — panel sirtida, qirraga yaqin."""
    a, b = np.array([0.785, 0.62]), np.array([0.87, 0.51])
    d = (b - a) / np.linalg.norm(b - a)
    away = np.array([-d[1], d[0]])  # teshikdan panel tomonga: kichikroq x, pastroq y
    if away[0] > 0:
        away = -away
    xy = resample([a + (b - a) * 0.1 + away * 0.012, a + (b - a) * 0.93 + away * 0.012], 0.003)
    pts = []
    for x, y in xy:
        hit, _ = ray((x, y, -3.0), (0, 0, 1), tree=paint)
        if hit is not None and hit[2] < -1.85:
            pts.append(hit)
    P = np.array(pts)
    for _ in range(3):  # silliqlab, sirtga qayta yopishtirish
        P = smooth(P, 12)
        N = []
        for i, p in enumerate(P):
            loc, n, _, _ = paint.find_nearest(to_b(p))
            P[i] = to_c(loc)
            N.append(dir_c(n))
        N = np.array(N)
    N *= np.sign((N * [1, 0, -1]).sum(1))[:, None]  # tashqariga (oldinga/yonga)
    return led_strip(name, parent, P, N, side, width=0.011, depth=0.006, housing=(0.02, 0.006))


# ── Yig'ish ───────────────────────────────────────────────────
kit_lip = group('kit_lip')
splitter('kit_lip_splitter', kit_lip, reach=0.038, corner_reach=0.028, end_reach=0.01, thick=0.011)

kit_gt = group('kit_gt')
splitter('kit_gt_splitter', kit_gt, reach=0.075, corner_reach=0.05, end_reach=0.014, thick=0.016, back=0.085, droop=0.006)
for side, tag in ((1, 'r'), (-1, 'l')):
    drl_top(f'kit_gt_drl_top_{tag}', kit_gt, side)
    drl_diag(f'kit_gt_drl_diag_{tag}', kit_gt, side)

kits = [kit_lip, kit_gt]
for k in kits:
    print(k.name, [c.name for c in k.children], sum(len(c.data.polygons) for c in k.children), 'faces')

# ── Tekshiruv rasmlari ─────────────────────────────────────────
if 'render' in OPTS:
    outdir = OPTS['render']
    os.makedirs(outdir, exist_ok=True)
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.cavity_type = 'BOTH'
    for m in bpy.data.materials:
        if not m.name.startswith('kit_'): m.diffuse_color = (0.72, 0.72, 0.74, 1)
    MATS['kit_trim'].diffuse_color = (0.08, 0.08, 0.1, 1)
    MATS['kit_drl'].diffuse_color = (0.3, 0.9, 1.0, 1)
    scene.render.resolution_x, scene.render.resolution_y = 1200, 800
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam); scene.camera = cam
    views = {
        'front34': ((-3.0, 1.0, -5.0), (-0.25, 0.5, -1.95), 28),
        'corner': ((-2.0, 0.55, -3.4), (-0.75, 0.5, -1.95), 34),
        'low': ((-1.3, 0.12, -4.0), (-0.2, 0.38, -2.15), 34),
        'front': ((0.0, 0.6, -7.0), (0.0, 0.5, -2.2), 18),
    }
    for kit in kits:
        for k in kits:
            for c in k.children: c.hide_render = k is not kit
        for name, (pos, tgt, fov) in views.items():
            p, t = to_b(pos), to_b(tgt)
            cam.location = p
            cam.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler()
            cam.data.angle = math.radians(fov); cam.data.clip_start = 0.01 / S
            scene.render.filepath = os.path.join(outdir, f'{kit.name}_{name}.png')
            bpy.ops.render.render(write_still=True)
    for k in kits:
        for c in k.children: c.hide_render = False

# ── Eksport: faqat kit'lar ─────────────────────────────────────
for o in scene.objects: o.select_set(False)
for k in kits:
    k.select_set(True)
    for c in k.children: c.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
    export_animations=False, export_cameras=False, export_lights=False, export_extras=False,
)
print('EXPORTED', OUT)
