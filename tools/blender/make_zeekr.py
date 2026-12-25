"""Zeekr 001 modelini saytga tayyorlash:  npm run zeekr
FBX (3ds Max) → tozalash, material nomlari → models/zeekr-001/zeekr-001-raw.glb.
Tuzatiladi: surilib qolgan orqa eshiklar, adashgan nuqtalar, kuzov/disk bitta materialda ekani,
to'q sariq "pishirilgan" o'rindiq rasmi (kulrangga — rangni sayt beradi)."""
import os
import sys
import bpy
import numpy as np
from mathutils import Vector

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
MAPS = os.path.join(os.path.dirname(os.path.abspath(src)), 'maps')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=os.path.abspath(src))
CX = 0.143  # mashina o'qi (modelda markazdan surilgan)
meshes = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}

# ── 1. Geometriya ──
bpy.data.objects.remove(meshes.pop('zeekr0079'))  # tom ustida muallaq turgan belgi
for name, d in (('zeekr0042', (0.060, 0, 0)), ('zeekr0035', (-0.042, 0.016, 0))):  # orqa eshiklar: chap, o'ng
    o = bpy.data.objects[name]
    o.matrix_world.translation += Vector(d)
bpy.context.view_layer.update()
for o in meshes.values():  # hech bir yuzaga kirmagan nuqtalar gabaritni buzadi
    me = o.data
    used = np.zeros(len(me.vertices), bool)
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    used[li] = True
    if not used.all():
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(me)
        bm.free()


def box(o):
    p = np.array([o.matrix_world @ v.co for v in o.data.vertices])
    return p.min(0), p.max(0)


# ── 2. Rasmlar ──
def image(file, size, gray=False):
    im = bpy.data.images.load(os.path.join(MAPS, file))
    if max(im.size) > size:
        im.scale(size, size)
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(-1, 4)
    a[:, 3] = 1
    if gray:  # rang olib tashlanadi, yorqinlik (burma, soya, tikuv) qoladi; eng yorqin charm ≈ 0.95
        L = a[:, :3].max(1)
        L = np.clip(L / np.percentile(L[L > 0.3], 90) * 0.92, 0, 1)
        a[:, :3] = L[:, None]
    n = bpy.data.images.new(os.path.splitext(file)[0], im.size[0], im.size[1])
    n.pixels.foreach_set(a.ravel())
    n.pack()
    return n


# ── 3. Materiallar: eski nom → (yangi nom, rang, metallik, g'adir-budurlik, qo'shimcha) ──
hexc = lambda h: [((int(h[i:i + 2], 16) / 255) + 0.055) ** 2.4 / 1.055 ** 2.4 if int(h[i:i + 2], 16) > 10 else 0.002 for i in (1, 3, 5)]
M = {
    '01': ('Glass', '#20242a', 0, 0.05, {'alpha': 0.35}),
    '03': ('DoorInlay', '#ffffff', 0, 0.6, {'map': ('zeekr0001.jpg', 2048)}),
    '04': ('Chrome', '#c4c8cc', 1, 0.22, {}),
    '05': ('DoorDeco', '#ffffff', 0, 0.5, {'map': ('zeekr0002.jpg', 1108)}),
    '06': ('DashDeco', '#ffffff', 0, 0.5, {'map': ('zeekr0003.jpg', 1708)}),
    '07': ('TrimLeather', '#a9582c', 0, 0.55, {}),
    '08': ('DashLeather', '#262f3b', 0, 0.62, {}),
    '09': ('RedPlastic', '#a01010', 0, 0.4, {}),
    '10': ('Belt', '#2a2b2d', 0, 0.8, {}),
    '11': ('SeatLeather', '#b8683a', 0, 0.55, {'map': ('zeekr0006.jpg', 2048), 'gray': True}),
    '12': ('Liner', '#ffffff', 0, 0.8, {'map': ('zeekr0007.jpg', 1024)}),
    '13': ('LampChrome', '#d9dde2', 1, 0.12, {}),
    '14': ('BlackTrim', '#0b0c0d', 0, 0.38, {}),
    '15': ('CarPaint', '#d9dcdf', 0, 0.3, {}),
    '16': ('LampGlass', '#c9d2da', 0, 0.04, {'alpha': 0.16}),
    '18': ('CabinPlastic', '#ffffff', 0, 0.65, {'map': ('zeekr0008.jpg', 2048)}),
    '19': ('DarkMetal', '#1a1c1f', 0.6, 0.4, {}),
    '20': ('GreyPlastic', '#4a4e54', 0.2, 0.45, {}),
    '21': ('DarkGloss', '#14161a', 0, 0.12, {}),
    '22': ('Headliner', '#c9c7c2', 0, 0.9, {}),
    '23': ('HeadLED', '#ffffff', 0, 0.25, {'map': ('zeekr0010.jpg', 1024)}),
    '24': ('Mirror', '#c8ced4', 1, 0.03, {}),
    '26': ('DoorSpeaker', '#ffffff', 0.3, 0.5, {'map': ('zeekr0011.jpg', 899)}),
    '27': ('DarkGloss', '#14161a', 0, 0.12, {}),
    '28': ('Chrome', '#c4c8cc', 1, 0.22, {}),
    '29': ('BlackTrim', '#0b0c0d', 0, 0.38, {}),
    '31': ('TailStrip', '#8a1216', 0.1, 0.25, {}),
    '32': ('RedPlastic', '#a01010', 0, 0.4, {}),
    '33': ('TailLens', '#c43a3a', 0, 0.06, {'alpha': 0.35}),
    '34': ('TailHousing', '#0d0e10', 0, 0.15, {}),
    '35': ('TailLens', '#c43a3a', 0, 0.06, {'alpha': 0.35}),
    '37': ('Chrome', '#c4c8cc', 1, 0.22, {}),
    '38': ('TailHousing', '#0d0e10', 0, 0.15, {}),
    '40': ('Screen', '#ffffff', 0, 0.12, {'map': ('zeekr0008.jpg', 2048), 'glow': True}),
    '41': ('Icons', '#eef2f5', 0, 0.4, {}),
    '42': ('RedPlastic', '#a01010', 0, 0.4, {}),
    '43': ('Pedals', '#ffffff', 0.5, 0.45, {'map': ('zeekr0013.jpg', 473)}),
    '44': ('Carpet', '#d8d8d8', 0, 0.95, {'map': ('zeekr0075_Color Correction.tga', 512)}),
    '45': ('BlackTrim', '#0b0c0d', 0, 0.38, {}),
    '46': ('TailRed', '#8a0c10', 0, 0.2, {}),
    '48': ('TailSmoke', '#1a0a0b', 0, 0.06, {'alpha': 0.5}),
    '49': ('Liner', '#ffffff', 0, 0.8, {'map': ('zeekr0007.jpg', 1024)}),
    '50': ('Brake', '#e0e0e0', 0.6, 0.4, {'map': ('zeekr0015.jpg', 1024)}),
    '53': ('Tire', '#ffffff', 0, 0.85, {'map': ('zeekr0016.png', 1024)}),
}
images, made = {}, {}


def material(name, color, metal, rough, extra):
    if name in made:
        return made[name]
    m = made[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*hexc(color), 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if 'alpha' in extra:
        p.inputs['Alpha'].default_value = extra['alpha']
    if 'map' in extra:
        key = (*extra['map'], extra.get('gray', False))
        if key not in images:
            images[key] = image(*key)
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = images[key]
        if color == '#ffffff':
            t.links.new(n.outputs[0], p.inputs['Base Color'])
        else:  # rang × rasm → glTF baseColorFactor
            mix = t.nodes.new('ShaderNodeMix')
            mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
            mix.inputs[0].default_value = 1
            t.links.new(n.outputs[0], mix.inputs[6])
            mix.inputs[7].default_value = (*hexc(color), 1)
            t.links.new(mix.outputs[2], p.inputs['Base Color'])
        if extra.get('glow'):
            t.links.new(n.outputs[0], p.inputs['Emission Color'])
            p.inputs['Emission Strength'].default_value = 0.9
    return m


black = M['14']
for o in meshes.values():
    lo, hi = box(o)
    c = (lo + hi) / 2
    wheel = hi[2] < 0.82 and lo[2] < 0.42 and abs(c[0] - CX) > 0.6 and (hi - lo)[1] < 0.85 and (abs(c[1] + 1.665) < 0.06 or abs(c[1] - 1.18) < 0.06)
    if wheel:
        o.name = 'Wheel_' + o.name[5:]
    me = o.data
    old = [s.material.name if s.material else '' for s in o.material_slots]
    code = [n[7:9] if n.startswith('zeekr00') and ' Slot' not in n else '14' for n in old]
    if '52' in code:  # protektor: bitta "Tire" materialiga, rasmning tekis qora joyiga
        k = {i for i, q in enumerate(code) if q == '52'}
        for p in me.polygons:
            if p.material_index in k:
                for l in p.loop_indices:
                    me.uv_layers.active.data[l].uv = (0.2, 0.9)
        code = ['53' if q == '52' else q for q in code]
    names = []
    for q in code:
        spec = M.get(q, black)
        if wheel and q == '15':
            spec = ('RimFace', '#9da2a8', 0.9, 0.3, {})
        if wheel and q == '19':
            spec = ('RimDark', '#1a1c1f', 0.7, 0.38, {})
        if wheel and q == '04':
            spec = ('RimEdge', '#d5d9dd', 1, 0.15, {})
        names.append(spec)
    idx = [p.material_index for p in me.polygons]
    if '23' in code:  # bitta mesh'da: old LED, orqa qaytargichlar va ikkala nomer
        names += [('TailLED', '#ffffff', 0, 0.25, {'map': ('zeekr0010.jpg', 1024)}), ('Plate', '#ffffff', 0, 0.4, {})]
        for i, p in enumerate(me.polygons):
            q = o.matrix_world @ p.center
            if abs(q.x - CX) < 0.28 and 0.4 < q.z < 0.75 and (q.y < -2.3 or q.y > 1.95):
                idx[i] = len(names) - 1
            elif q.y > 0:
                idx[i] = len(names) - 2
    # bitta materialdagi har xil joylar: ko'zgu qopqog'i kuzov rangida, asboblar soyaboni panel charmida, shift alohida
    def recolor(src_name, spec, test):
        ks = {i for i, n in enumerate(names) if n[0] == src_name}
        hit = [i for i, p in enumerate(me.polygons) if idx[i] in ks and test(o.matrix_world @ p.center)]
        if hit:
            names.append(spec)
            for i in hit:
                idx[i] = len(names) - 1
    if o.name in ('zeekr0019', 'zeekr0028'):
        recolor('BlackTrim', M['15'], lambda q: abs(q.x - CX) > 0.85 and q.z > 1)
    recolor('Headliner', M['08'], lambda q: abs(q.x - CX) < 0.6 and q.z < 1.2)
    if o.name == 'zeekr0179':
        recolor('DashLeather', ('RoofLiner', '#262f3b', 0, 0.9, {}), lambda q: True)
    me.materials.clear()
    uniq = list(dict.fromkeys(n[0] for n in names))
    for u in uniq:
        me.materials.append(material(*next(n for n in names if n[0] == u)))
    me.polygons.foreach_set('material_index', [uniq.index(names[i][0]) for i in idx])
    me.update()

lo = np.min([box(o)[0] for o in meshes.values()], 0)
hi = np.max([box(o)[1] for o in meshes.values()], 0)
print('GABARIT', (hi - lo).round(3), 'min', lo.round(3), "g'ildirak bo'laklari", sorted(o.name for o in meshes.values() if o.name.startswith('Wheel_')))
bpy.ops.export_scene.gltf(filepath=os.path.abspath(out), export_format='GLB', export_apply=True, export_animations=False, export_image_format='AUTO')
