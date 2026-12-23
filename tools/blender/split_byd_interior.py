"""
BYD Seal U DM-i (Song Plus) saloni — bitta "interior_Map" atlasidagi meshni zonalarga ajratish.

Ishga tushirish (Blender 4.2+ / 5.x, oynasiz):
  blender -b --factory-startup --python tools/blender/split_byd_interior.py -- \
      models/2024_byd_seal_u_dm-i.glb models/byd-salon-raw.glb [blend=models/byd-salon.blend] [render=papka]

Natija:
  • GLB: har bir zona alohida obyekt — int_seats, int_dash, int_doors, int_console, int_steering,
    int_headliner, int_floor, int_trim, int_screens, int_misc. Koordinatalar asl glTF sahnasi bilan bir xil,
    shuning uchun saytda asl modelning ichiga to'g'ridan-to'g'ri qo'yiladi.
  • Har bir obyektda (glTF extras → three.js userData): zone, refBase, refLight — tekstura yorqinligining
    o'rtachasi (chiziqli). Shader bo'yaganda soya/chok/teshikchalar saqlanib qolishi uchun kerak.
  • blend=: Blender fayli (butun mashina + SALON kolleksiyasi) — qo'lda tahrirlash uchun.
  • render=: zonalar turli rangga bo'yalgan tekshiruv rasmlari.

Mashina koordinatalari (saytdagidek): oldi −Z, chap −X, yer y=0, metr.
"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, kdtree

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = args[0], args[1]
OPTS = dict(a.split('=', 1) for a in args[2:] if '=' in a)
LENGTH = 4.775  # haqiqiy uzunlik, m
ATLAS = 'interior_Map'

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in scene.objects if o.type == 'MESH']

# ── Mashina koordinatalari ─────────────────────────────────────
A = np.array([list(o.matrix_world @ Vector(c)) for o in meshes for c in o.bound_box])
MN, MX = A.min(0), A.max(0)
CX, CY, ZMIN = (MN[0] + MX[0]) / 2, (MN[1] + MX[1]) / 2, MN[2]
S = LENGTH / max(MX[0] - MN[0], MX[1] - MN[1])


def to_car(P):  # Blender dunyo (N,3) → mashina (N,3)
    return np.stack([-(P[:, 0] - CX) * S, (P[:, 2] - ZMIN) * S, (P[:, 1] - CY) * S], 1)


def to_blender(p):  # mashina → Blender dunyo
    return Vector((CX - p[0] / S, CY + p[2] / S, ZMIN + p[1] / S))


# ── Atlas tekstura (chiziqli rang) ─────────────────────────────
def atlas_image(objs):
    for o in objs:
        for sl in o.material_slots:
            if sl.material and sl.material.name == ATLAS and sl.material.node_tree:
                for n in sl.material.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image:
                        return n.image


objs = [o for o in meshes if any(sl.material and sl.material.name == ATLAS for sl in o.material_slots)]
img = atlas_image(objs)
W, H = img.size
PX = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, img.channels)[:, :, :3]
PX = np.where(PX <= 0.04045, PX / 12.92, ((PX + 0.055) / 1.055) ** 2.4)  # sRGB → chiziqli


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def masks(c):  # shader bilan aynan bir xil (src/scene/salon.js)
    lum = c @ np.array([0.2126, 0.7152, 0.0722])
    sat = c.max(-1) - c.min(-1)
    glow = smooth(0.15, 0.35, sat) * smooth(0.03, 0.12, lum)
    light = smooth(0.05, 0.18, lum) * (1 - smooth(0.04, 0.12, sat))
    return lum, glow, light


# ── Mesh tahlili: bo'laklar va UV orollari ─────────────────────
class Part:
    pass


def analyse(o):
    me = o.data
    nv, nl, nf = len(me.vertices), len(me.loops), len(me.polygons)
    co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    mw = np.array(o.matrix_world)
    W3 = co @ mw[:3, :3].T + mw[:3, 3]
    car = to_car(W3)
    lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    tot = np.empty(nf, np.int32); me.polygons.foreach_get('loop_total', tot)
    assert (tot == 3).all(), 'faqat uchburchaklar kutiladi'
    F = lv.reshape(-1, 3)
    uv = np.empty(nl * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv)
    UV = uv.reshape(-1, 3, 2)

    # bir xil joydagi vertekslar (glTF'da choklar bo'ylab takrorlangan) — bitta "nuqta"
    q = np.round(car / 2e-4).astype(np.int64)
    _, pid = np.unique(q, axis=0, return_inverse=True)
    pid = pid.reshape(-1)
    FP = pid[F]

    parent = list(range(nf))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a

    def union(a, b):
        a, b = find(a), find(b)
        if a != b: parent[b] = a

    first = {}
    for f in range(nf):
        for p in FP[f]:
            g = first.setdefault(int(p), f)
            if g != f: union(g, f)
    loose = np.array([find(f) for f in range(nf)])

    # UV orollari: qirra ikki tomonida UV bir xil bo'lsa — bitta orol
    parent = list(range(nf))
    edges = {}
    uvq = np.round(UV * 4096).astype(np.int64)
    for f in range(nf):
        for k in range(3):
            a, b = int(FP[f, k]), int(FP[f, (k + 1) % 3])
            ua, ub = tuple(uvq[f, k]), tuple(uvq[f, (k + 1) % 3])
            key, val = ((a, b), (ua, ub)) if a < b else ((b, a), (ub, ua))
            for g, gv in edges.get(key, []):
                if gv == val and loose[g] == loose[f]: union(g, f)
            edges.setdefault(key, []).append((f, val))
    island = np.array([find(f) for f in range(nf)])

    tri = car[F]  # (nf,3,3)
    cen = tri.mean(1)
    nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(nrm, axis=1) / 2
    nrm = nrm / (2 * area[:, None] + 1e-12)  # to_car — aylantirish (det=+1), normal yo'nalishi to'g'ri
    return dict(F=F, car=car, UV=UV, loose=loose, island=island, cen=cen, nrm=nrm, area=area)


def group_stats(d, ids):  # ids — har bir yuz uchun guruh raqami, −1 — hisobga olinmaydi
    out = {}
    for g in np.unique(ids):
        if g < 0: continue
        m = ids == g
        P = d['car'][d['F'][m].reshape(-1)]
        a = d['area'][m]
        n = (d['nrm'][m] * a[:, None]).sum(0); n /= np.linalg.norm(n) + 1e-12
        uv = d['UV'][m].reshape(-1, 2)
        px = np.clip((uv % 1.0) * [W, H], 0, [W - 1, H - 1]).astype(int)
        lum = (PX[px[:, 1], px[:, 0]] @ np.array([0.2126, 0.7152, 0.0722])).mean()
        p = Part()
        p.mask, p.tris, p.area = m, int(m.sum()), float(a.sum())
        p.min, p.max, p.ctr = P.min(0), P.max(0), (P.min(0) + P.max(0)) / 2
        p.n, p.lum = n, float(lum)
        # UV piksel koordinatalari (yuqori-chap boshlanish)
        p.uvmin = np.array([uv[:, 0].min() * W, (1 - uv[:, 1].max()) * H])
        p.uvmax = np.array([uv[:, 0].max() * W, (1 - uv[:, 1].min()) * H])
        out[int(g)] = p
    return out


def uv_inside(p, x0, y0, x1, y1):
    return p.uvmin[0] >= x0 and p.uvmin[1] >= y0 and p.uvmax[0] <= x1 and p.uvmax[1] <= y1


STEER_X = -0.397  # rul o'qi (chap tomonda — haydovchi)

# ── Bo'laklarni zonalarga ajratish qoidalari ───────────────────


def classify_loose(p):
    x, y, z = p.ctr
    if p.area > 8: return 'SHELL'  # pol + shift + yon devorlar + yukxona (bitta qobiq)
    if p.area > 2.5: return 'DASH'  # old panel + konsol + ekran (bitta bo'lak)
    if p.tris > 1500 and x < -0.15 and z < -0.2: return 'steering'
    if y > 1.42 and z < -0.3: return 'misc'  # oyna oldi: ko'zgu, shift chirog'i
    if z < -0.4 and x > 0.55: return 'trim'  # o'ng deflektor plastinkalari
    if z < -0.4 and abs(x - STEER_X) < 0.06: return 'misc'  # rul ustuni qobig'i
    if -0.56 < z < -0.45 and 1.05 < y < 1.18 and x < -0.15: return 'trim'  # klaster yonidagi deflektorlar
    if abs(x) < 0.08 and z < -0.45 and y > 1.0:
        return 'misc' if p.lum < 0.02 else 'screens'  # markaziy ekran / uning ushlagichi
    if abs(x) < 0.06 and y < 0.9 and -0.2 < z < 0.4: return 'console'  # tirsaktayanch
    return 'seats'


def classify_shell(p):
    nx, ny, nz = p.n
    if p.area < 0.01: return 'headliner'
    if ny > 0.9 and p.max[1] < 0.5: return 'floor'
    if ny < -0.7: return 'headliner'
    if abs(nx) > 0.8: return 'doors'
    return 'floor'  # yukxona va motor qalqoni (oyoq ostidagi gilam bilan bir xil)


def classify_dash(p):
    if uv_inside(p, 50, 165, 175, 218): return 'screens'  # asboblar paneli (klaster)
    if uv_inside(p, 68, 218, 145, 266): return 'misc'  # oyna puflagich panjarasi
    if uv_inside(p, 240, 165, 350, 218): return 'trim'  # pastki markaziy deflektorlar
    if uv_inside(p, 318, 240, 365, 378): return 'console'  # konsol usti (selektor, tugmalar)
    if uv_inside(p, 430, 255, 455, 378): return 'trim'  # paneldagi bezak chizig'i
    if p.area < 0.02 and p.ctr[0] < -0.45: return 'trim'  # haydovchi tomondagi deflektor
    if p.area < 0.001: return 'dash'
    return 'DASHFACES'  # qolganlari yuzma-yuz: konsol yonlari / panel


def classify_dash_face(tri):  # tri: uchburchakning 3 uchi (mashina koordinatalari)
    x, y, z = tri[:, 0], tri[:, 1], tri[:, 2]
    if (abs(x) < 0.215).all() and (z > -0.52).all() and (y < 0.9).all(): return 'console'
    return 'dash'


ZONES = ['seats', 'dash', 'doors', 'console', 'steering', 'headliner', 'floor', 'trim', 'screens', 'misc']

data = {}
for o in objs:
    d = analyse(o)
    zone = np.empty(len(d['F']), dtype=object)
    for lp in group_stats(d, d['loose']).values():
        z = classify_loose(lp)
        if z in ('SHELL', 'DASH'):
            for ip in group_stats(d, np.where(lp.mask, d['island'], -1)).values():
                iz = classify_shell(ip) if z == 'SHELL' else classify_dash(ip)
                if iz == 'DASHFACES':
                    for f in np.where(ip.mask)[0]: zone[f] = classify_dash_face(d['car'][d['F'][f]])
                else:
                    zone[ip.mask] = iz
        else:
            zone[lp.mask] = z
    d['zone'] = zone
    data[o.name] = d
    print('ZONES', o.name, {z: int((zone == z).sum()) for z in ZONES})

# ── Zona bo'yicha tekstura yorqinligi (shader uchun ref qiymatlar) ──
rng = np.random.default_rng(7)
acc = {z: np.zeros(4) for z in ZONES}  # Σw_base·lum, Σw_base, Σw_light·lum, Σw_light
for d in data.values():
    for f in range(len(d['F'])):
        uv = d['UV'][f]
        uva = abs(np.cross(uv[1] - uv[0], uv[2] - uv[0])) / 2 * W * H
        n = int(np.clip(uva / 3, 4, 96))
        r = rng.random((n, 2)); flip = r.sum(1) > 1; r[flip] = 1 - r[flip]
        pts = uv[0] + r[:, :1] * (uv[1] - uv[0]) + r[:, 1:] * (uv[2] - uv[0])
        px = np.clip((pts % 1.0) * [W, H], 0, [W - 1, H - 1]).astype(int)
        c = PX[px[:, 1], px[:, 0]]
        lum, glow, light = masks(c)
        wa = d['area'][f] / n
        wb, wl = (1 - light) * (1 - glow) * wa, light * (1 - glow) * wa
        acc[d['zone'][f]] += [(wb * lum).sum(), wb.sum(), (wl * lum).sum(), wl.sum()]
REF = {}
for z, (bl, bw, ll, lw) in acc.items():
    REF[z] = (round(float(bl / bw), 5) if bw > 0 else 0.05, round(float(ll / lw), 5) if lw > 0 else 0.4,
              round(float(lw / (bw + lw + 1e-12)), 3))
    print('REF', z, 'base=%.4f light=%.4f lightShare=%.3f' % REF[z])

# ── Ajratish: zona → material slot → "separate by material" ────
base_mat = bpy.data.materials[ATLAS]
zone_mats = {}
for z in ZONES:
    m = base_mat.copy(); m.name = 'int_' + z
    zone_mats[z] = m

bpy.ops.object.select_all(action='DESELECT')
parts = {z: [] for z in ZONES}
for o in objs:
    d = data[o.name]
    # ota-node'lardan ajratib, dunyo transformatsiyasini vertekslarga o'tkazamiz
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    if o.data.users > 1: o.data = o.data.copy()
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials.clear()
    for z in ZONES: o.data.materials.append(zone_mats[z])
    idx = np.array([ZONES.index(z) for z in d['zone']], np.int32)
    o.data.polygons.foreach_set('material_index', idx)
    o.data.update()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in list(bpy.context.selected_objects):
        used = {p.data.materials[i].name for i in set(pp.material_index for pp in p.data.polygons)}
        z = next(iter(used))[4:]
        # bo'sh slotlarni tozalash — har bir bo'lakda bitta material
        mat = zone_mats[z]
        p.data.materials.clear(); p.data.materials.append(mat)
        for pp in p.data.polygons: pp.material_index = 0
        parts[z].append(p)
    bpy.ops.object.select_all(action='DESELECT')

coll = bpy.data.collections.new('SALON')
scene.collection.children.link(coll)
result = {}
for z, lst in parts.items():
    if not lst: continue
    bpy.ops.object.select_all(action='DESELECT')
    for p in lst: p.select_set(True)
    bpy.context.view_layer.objects.active = lst[0]
    if len(lst) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = 'int_' + z
    for c in list(ob.users_collection): c.objects.unlink(ob)
    coll.objects.link(ob)
    ob['zone'] = z
    ob['refBase'], ob['refLight'], ob['lightShare'] = REF[z]
    result[z] = ob
    print('PART', ob.name, len(ob.data.polygons))

# ── Yuqori aniqlikdagi tekstura (o'rindiqlar) ──────────────────
# Atlasda o'rindiqlar 512 px tasvirning bir qismini egallaydi. Yangi UV'da ular butun 2048 px maydonni
# to'ldiradi (~5x ko'p piksel), tekstura Cycles bilan "bake" qilinadi (bikubik), so'ng keskinlashtiriladi
# va charmning mayda donadorligi qo'shiladi. Saytda qo'shimcha takrorlanuvchi charm normal xaritasi bor.


def box_blur(a, r, axis):
    pad = [(r + 1, r) if i == axis else (0, 0) for i in range(a.ndim)]
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def gauss(a, sigma):  # 3 marta box blur ≈ Gauss
    r = max(1, int(round((math.sqrt(4 * sigma * sigma + 1) - 1) / 2)))
    for _ in range(3):
        a = box_blur(box_blur(a, r, 0), r, 1)
    return a


def lin2srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def srgb2lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def guided(I, p, r, eps):  # guided filter (He va boshq.): I — yo'naltiruvchi, p — silliqlanadigan
    box = lambda a: box_blur(box_blur(a, r, 0), r, 1)
    mI, mp = box(I), box(p)
    a = (box(I * p) - mI * mp) / (box(I * I) - mI * mI + eps)
    b = mp - a * mI
    return box(a) * I + box(b)


def make_hd(ob, size, png_path):
    me = ob.data
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob

    # 1) choklardagi takror vertekslar birlashtiriladi — UV orollari butun holda aniqlanadi.
    #    Birlashtirish normallarni buzadi (yorug'likda uchburchak dog'lar) — shuning uchun asl burchak
    #    normallari oldin yozib olinib, keyin yuz markazi + vertex joyi bo'yicha qaytariladi.
    n0 = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n0)
    n0 = n0.reshape(-1, 3)
    centers0 = [p.center.copy() for p in me.polygons]
    corners0 = [[(me.vertices[me.loops[li].vertex_index].co.copy(), n0[li]) for li in p.loop_indices] for p in me.polygons]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0002 / S)
    bpy.ops.object.mode_set(mode='OBJECT')
    kd = kdtree.KDTree(len(centers0))
    for i, c in enumerate(centers0): kd.insert(c, i)
    kd.balance()
    restored = np.zeros((len(me.loops), 3), np.float32)
    for p in me.polygons:
        _, i, _ = kd.find(p.center)
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            restored[li] = min(corners0[i], key=lambda cn: (cn[0] - co).length_squared)[1]
    me.normals_split_custom_set([tuple(v) for v in restored])
    n1 = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n1)
    diff = np.degrees(np.arccos(np.clip((n1.reshape(-1, 3) * restored).sum(1), -1, 1)))
    print('HD normallar: yuzlar %d → %d, farq o\'rtacha %.3f°, maks %.2f°' % (len(centers0), len(me.polygons), diff.mean(), diff.max()))

    # 2) yangi UV: asl UV nusxasi → orollar butun maydonga joylanadi (bir xil masshtab)
    src_uv = me.uv_layers.active.name
    hd_uv = me.uv_layers.new(name='UV_hd', do_init=True)
    me.uv_layers.active = hd_uv
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')

    # metr / UV birligi — saytda charm donachalari to'g'ri o'lchamda chiqishi uchun
    # edit mode'dan keyin eski havola (hd_uv) eskiradi — nomidan qayta olinadi
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['UV_hd'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 3, 2)
    uv_area = np.abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])).sum() / 2
    area3d = sum(p.area for p in me.polygons) * S * S
    ob['uvScale'] = round(math.sqrt(area3d / uv_area), 4)
    print('HD uvScale %.3f m, UV to\'lishi %.0f%%' % (ob['uvScale'], uv_area * 100))

    # 3) bake: atlas (asl UV, bikubik) → yangi tasvir (yangi UV)
    bake = bpy.data.images.new(ob.name + '_bake', size, size, alpha=False, float_buffer=True)
    mat = bpy.data.materials.new('bake_tmp'); mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear()
    uvn = nt.nodes.new('ShaderNodeUVMap'); uvn.uv_map = src_uv
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Cubic'
    em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(uvn.outputs['UV'], tex.inputs['Vector'])
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    dst = nt.nodes.new('ShaderNodeTexImage'); dst.image = bake
    nt.nodes.active = dst
    zone_mat = me.materials[0]
    me.materials.clear(); me.materials.append(mat)
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 4
    scene.render.bake.margin = 16
    scene.render.bake.margin_type = 'EXTEND'
    bpy.ops.object.bake(type='EMIT', uv_layer='UV_hd', use_clear=True)

    # 4) tozalash + tikuv chiziqlarini tiklash + yengil keskinlashtirish (sRGB'da)
    lin = np.array(bake.pixels[:], np.float32).reshape(size, size, 4)[..., :3]
    srgb = lin2srgb(lin).astype(np.float32)
    W3 = np.array([0.2126, 0.7152, 0.0722], np.float32)
    lum = srgb @ W3
    sc = size / 2048
    # a) ingichka qora chiziqlar (tikuvlar): DoG — 1 px shovqin va katta bloklar bu oraliqqa kirmaydi
    lines = np.maximum(gauss(lum, 4.0 * sc) - gauss(lum, 1.2 * sc) - 0.006, 0)
    # b) guided filter (yo'naltiruvchi — yorqinlik): 512 px JPEG shovqini va bloklari kattalashib
    #    "qum"/"bulut" bo'lib qolmasligi uchun tekis joylar silliqlanadi, kontrast chegaralar saqlanadi
    srgb = np.clip(np.dstack([guided(lum, srgb[..., c], int(round(8 * sc)), 0.04 ** 2) for c in range(3)]), 0, 1)
    lum2 = srgb @ W3
    # c) tikuvlar qayta chuqurlashtiriladi (ingichka va aniq), so'ng yengil keskinlashtirish.
    #    Charm donadorligi teksturaga qo'shilmaydi — u saytdagi normal xaritada (yorug'likka javob beradi)
    sharp = lum2 - 1.6 * gauss(lines, 0.6 * sc)
    sharp = sharp + 0.45 * (sharp - gauss(sharp, 1.5 * sc))
    k = np.clip(sharp, 0, 1) / np.maximum(lum2, 1e-4)
    final = np.clip(srgb * np.minimum(k, 3)[..., None], 0, 1)

    # d) alfa kanal — "och qatlam" niqobi (o'rindiq o'rtasi). Shader buni har piksel uchun yorqinlikdan
    #    hisoblasa, chegara atrofidagi joylar va qolgan JPEG bloklari ikki rangga bo'linib "kamuflyaj"
    #    bo'ladi. Bu yerda xuddi shu formula + chegarani saqlovchi silliqlash: hududlar butun, chegarasi aniq.
    #    Kodlash 0.5..1 (alfa=0.5 + 0.5·niqob): alfa hech qachon 0 emas — WebP shaffof joy rangini
    #    o'chirmaydi, brauzer premultiply qilsa ham rang aniqligi yo'qolmaydi. Shader: lightM = 2a − 1.
    _, _, light = masks(srgb2lin(final))
    mask = np.clip(guided(final @ W3, light.astype(np.float32), int(round(12 * sc)), 0.06 ** 2), 0, 1)
    alpha = 0.5 + 0.5 * mask

    # e) ref qiymatlar yangi tekstura va niqob bo'yicha qayta (yuza bo'yicha tasodifiy nuqtalar).
    #    Eski ref "och qatlam"ga faqat eng och piksellarni olgan — endi niqobga soyadagi qismlar ham
    #    kiradi, eski ref bilan bo'yalgan vstavka juda to'q chiqadi.
    rng = np.random.default_rng(7)
    r = rng.random((len(uv), 32, 2)); flip = r.sum(-1) > 1; r[flip] = 1 - r[flip]
    pts = uv[:, :1] + r[..., :1] * (uv[:, 1:2] - uv[:, :1]) + r[..., 1:] * (uv[:, 2:3] - uv[:, :1])
    px = np.clip((pts * size).astype(int), 0, size - 1)
    lum_s, glow_s, _ = masks(srgb2lin(final[px[..., 1], px[..., 0]]))
    m_s = mask[px[..., 1], px[..., 0]]
    wa = np.array([p.area for p in me.polygons])[:, None] * (1 - glow_s)
    wb, wl = wa * (1 - m_s), wa * m_s
    ob['refBase'] = round(float((wb * lum_s).sum() / wb.sum()), 5)
    ob['refLight'] = round(float((wl * lum_s).sum() / max(wl.sum(), 1e-12)), 5)
    ob['lightShare'] = round(float(wl.sum() / wa.sum()), 3)
    print('HD REF base=%.4f light=%.4f lightShare=%.3f' % (ob['refBase'], ob['refLight'], ob['lightShare']))

    hd = bpy.data.images.new(ob.name + '_' + str(size), size, size, alpha=True)
    hd.colorspace_settings.name = 'sRGB'
    hd.alpha_mode = 'CHANNEL_PACKED' # alfa — ma'lumot (niqob), rangga aralashtirilmaydi
    hd.pixels.foreach_set(np.dstack([final, alpha]).ravel())
    hd.filepath_raw = os.path.abspath(png_path)
    hd.file_format = 'PNG'
    hd.save()
    hd.pack()

    # 5) eksport uchun: faqat yangi UV, material — zona materialining nusxasi, rasmi HD
    me.uv_layers.remove(me.uv_layers[src_uv])
    me.uv_layers['UV_hd'].name = 'UVMap'
    hd_mat = zone_mat.copy(); hd_mat.name = zone_mat.name + '_hd'
    for n in hd_mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE': n.image = hd
    me.materials.clear(); me.materials.append(hd_mat)
    bpy.data.materials.remove(mat)
    bpy.data.images.remove(bake)
    ob['hd'] = size
    print('HD', ob.name, size, png_path)


HD = dict(kv.split(':') for kv in OPTS.get('hd', 'seats:2048').split(',') if ':' in kv)
for z, size in HD.items():
    if z in result:
        make_hd(result[z], int(size), os.path.join(os.path.dirname(os.path.abspath(OUT)), f'byd-{z}-{size}.png'))

# ── Tekshiruv rasmlari ─────────────────────────────────────────
COLORS = {
    'seats': (0.85, 0.25, 0.2), 'dash': (0.2, 0.45, 0.9), 'doors': (0.95, 0.75, 0.15), 'console': (0.2, 0.8, 0.35),
    'steering': (0.9, 0.3, 0.85), 'headliner': (0.55, 0.55, 0.6), 'floor': (0.45, 0.3, 0.2),
    'trim': (0.1, 0.9, 0.9), 'screens': (1, 1, 1), 'misc': (0.08, 0.08, 0.08),
}
if 'render' in OPTS:
    outdir = OPTS['render']; os.makedirs(outdir, exist_ok=True)
    for o in scene.objects:
        o.hide_render = o.type == 'MESH' and o.name not in [r.name for r in result.values()]
    for z, ob in result.items(): ob.color = (*COLORS[z], 1)
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'OBJECT'
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 960, 640
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam); scene.camera = cam
    views = {
        'haydovchi': ((-0.36, 1.27, 0.12), (-0.15, 0.98, -0.7), 80, []),
        'orqadan': ((0.0, 1.5, 1.95), (0.0, 0.9, -0.6), 75, []),
        'tepadan': ((0.0, 4.2, 0.45), (0.0, 0.0, 0.40), 45, ['headliner']),
        'chap_eshik': ((0.3, 1.3, -0.3), (-0.8, 0.85, 0.3), 85, []),
        'konsol': ((0.0, 1.35, 0.4), (0.0, 0.85, -0.55), 60, []),
        'shift': ((0.0, 0.9, 0.3), (0.0, 1.6, 0.0), 95, ['seats']),
    }
    for name, (pos, tgt, fov, hide) in views.items():
        for z, ob in result.items(): ob.hide_render = z in hide
        p, t = to_blender(pos), to_blender(tgt)
        cam.location = p
        cam.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = math.radians(fov); cam.data.clip_start = 0.01 / S
        scene.render.filepath = os.path.join(outdir, name + '.png')
        bpy.ops.render.render(write_still=True)
    for z, ob in result.items(): ob.hide_render = False
    cam.hide_render = True

# ── Eksport ────────────────────────────────────────────────────
bpy.ops.object.select_all(action='DESELECT')
for ob in result.values(): ob.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True, export_extras=True, export_yup=True,
    export_apply=False, export_animations=False, export_cameras=False, export_lights=False,
)
print('EXPORTED', OUT)
if 'blend' in OPTS:
    # asl salon obyektlari endi bo'sh — SALON kolleksiyasidagi zonalar ishlatiladi
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(OPTS['blend']), compress=True)
    print('SAVED', OPTS['blend'])
