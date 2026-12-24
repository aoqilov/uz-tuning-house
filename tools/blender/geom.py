"""Detal yasash uchun umumiy geometriya (mashinaga bog'liq emas). Koordinatalar: metr, oldi −Z, chap −X, yer y=0."""
import bpy, bmesh, os, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MATS = {}  # nom → material: har bir skript o'zinikini qo'shadi
UP = np.array([0.0, 1.0, 0.0])
gltf = lambda p: Vector((p[0], -p[2], p[1]))  # eksportdan keyin aynan mashina koordinatalari


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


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


def make_object(name, verts, faces, uvs, mat, parent, smooth_angle=35, conv=gltf):
    me = bpy.data.meshes.new(name)
    me.from_pydata([conv(v) for v in verts], [], faces)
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
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.scene.objects: o.select_set(False)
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


def group(name):
    g = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(g)
    return g


def unit(A):
    return A / np.linalg.norm(A, axis=1)[:, None]


def smooth(A, n):
    A = A.copy()
    for _ in range(n):
        A[1:-1] = (A[:-2] + 2 * A[1:-1] + A[2:]) / 4
    return A


def blade(P, N, reach, thick, back, droop=0.0, edge=5):
    """Gorizontal plastinka: ustki yuzasi P balandligida, oldingi qirrasi yumaloq. reach — massiv."""
    r2 = thick / 2
    prof = []
    for r in reach:
        r = max(r, r2 * 1.3)
        pr = [(-back, 0.0), (r - r2, -droop * r)]
        for a in np.radians(np.linspace(75, -75, edge)):
            pr.append((r - r2 + r2 * math.cos(a), -r2 - droop * r + r2 * math.sin(a)))
        pr += [(r - r2, -thick - droop * r), (-back, -thick)]
        prof.append(pr)
    return sweep(P, N, np.tile(UP, (len(P), 1)), prof)


def wall(P, N, off, thick, low, high):
    """Tik plastinka (chet qanotcha): sirtdan off uzoqlikda, low..high — P ga nisbatan balandlik (massivlar)."""
    b = min(thick * 0.35, 0.003)
    prof = [[(o, lo), (o + thick, lo), (o + thick, hi - b), (o + thick - b, hi), (o + b, hi), (o, hi - b)]
            for o, lo, hi in zip(off, low, np.maximum(high, low + 0.004))]
    return sweep(P, N, np.tile(UP, (len(P), 1)), prof)


def fin(poly, x, thick, lean=0.0):
    """Bo'ylama tik plastinka: poly — [(z, y), ...], x — markazi. lean — pastki qirrasi yonga og'adi."""
    y_top = max(y for _, y in poly)
    ring = lambda s: [np.array([x + s * thick / 2 + lean * (y_top - y), y, z]) for z, y in poly]
    n = len(poly)
    v = np.array(ring(-1) + ring(1))
    f = [list(range(n))[::-1], list(range(n, 2 * n))]
    uv = [[poly[i] for i in range(n)][::-1], list(poly)]
    for i in range(n):
        j = (i + 1) % n
        f.append([i, j, n + j, n + i])
        uv.append([(0, 0), (0.05, 0), (0.05, thick), (0, thick)])
    return v, f, uv


def export_parts(groups, out):
    """Har bir guruh — alohida <out>/<nom>.glb; bir xil materialli bo'laklar bitta mesh bo'ladi."""
    os.makedirs(out, exist_ok=True)
    for g in groups:
        for o in bpy.context.scene.objects: o.select_set(False)
        for c in g.children: c.select_set(True)
        g.select_set(True)
        if len(g.children) > 1:  # bitta material — bitta mesh: saytda chizish arzon
            for m in {c.active_material.name for c in g.children}:
                for o in bpy.context.scene.objects: o.select_set(False)
                same = [c for c in g.children if c.active_material.name == m]
                for c in same: c.select_set(True)
                bpy.context.view_layer.objects.active = same[0]
                if len(same) > 1: bpy.ops.object.join()
                same[0].name = m
        for o in bpy.context.scene.objects: o.select_set(o.parent is g or o is g)
        A = np.array([(v.co.x, v.co.z, -v.co.y) for c in g.children for v in c.data.vertices])
        print('DETAL', g.name, [c.name for c in g.children], 'min', A.min(0).round(3), 'max', A.max(0).round(3))
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, g.name + '.glb'), export_format='GLB', use_selection=True, export_yup=True,
                                  export_apply=True, export_animations=False, export_cameras=False, export_lights=False, export_extras=False)
