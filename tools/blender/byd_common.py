"""BYD detallari skriptlari uchun umumiy: modelni ochish, mashina koordinatalari, nurlar bilan o'lchash, profil tortish.
Ikkinchi argument (OUT) va qolganlari — chaqirgan skriptniki."""
import bpy, bmesh, sys, os, math
import geom
from geom import *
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


def make_object(name, verts, faces, uvs, mat, parent, smooth_angle=35, conv=to_b):
    return geom.make_object(name, verts, faces, uvs, mat, parent, smooth_angle, conv)
