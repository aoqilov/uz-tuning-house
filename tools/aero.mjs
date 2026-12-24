// BYD aero detallari:  npm run aero:byd
// Blender yasaydi (tools/blender/make_byd_aero.py) → siqib public/parts/<id>.glb ga qo'yadi. JSON'lar src/parts/list da, qo'lda.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
const run = (cmd) => spawnSync(cmd, { stdio: 'inherit', shell: true }).status && process.exit(1)
const dir = 'models/parts/byd-aero'
run(`node tools/blender/run.mjs make_byd_aero.py -- models/byd-seal-u-split.glb ${dir}`)
for (const f of readdirSync(dir)) if (f.endsWith('.glb')) run(`npx gltf-transform draco ${dir}/${f} public/parts/${f} --quantize-position 14`)
