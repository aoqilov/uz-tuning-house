# FBX / OBJ / STL / DAE / PLY / BLEND → GLB:  node tools/blender/run.mjs to_glb.py -- kirish.fbx chiqish.glb
import os
import sys
import bpy

src, out = sys.argv[sys.argv.index("--") + 1:][:2]
ext = os.path.splitext(src)[1].lower()
if ext == ".blend":
    bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)  # fayl ichidagi skriptlar ishga tushmaydi
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=src)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=src)
    elif ext == ".stl":
        bpy.ops.wm.stl_import(filepath=src)
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=src)
    elif ext == ".dae":
        bpy.ops.wm.collada_import(filepath=src)  # Blender 5 da olib tashlangan bo'lishi mumkin
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_animations=False)
