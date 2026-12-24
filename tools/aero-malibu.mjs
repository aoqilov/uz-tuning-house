// Malibu aero detallari:  npm run aero:malibu
// Tashqi qobiqni o'lchaydi → Blender yasaydi (tools/blender/make_malibu_aero.py) → public/parts/<id>.glb. JSON'lar src/parts/list da, qo'lda.
import { spawnSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP, measureCar, site } from './model/lib.mjs'

const run = (cmd) => spawnSync(cmd, { stdio: 'inherit', shell: true }).status && process.exit(1)
const src = join(TMP, 'malibu-shell.bin').replaceAll('\\', '/')
const out = 'models/parts/malibu-aero'
const { shell } = await measureCar((await site()).CARS.find((c) => c.id === 'malibu'))
writeFileSync(src, Buffer.concat(shell.filter((t) => !/^Int/.test(t.node) && t.mat !== 'Plate').map((t) => Buffer.from(t.v.buffer, t.v.byteOffset, t.v.byteLength))))
run(`node tools/blender/run.mjs make_malibu_aero.py -- ${src} ${out}`)
for (const f of readdirSync(out)) if (f.endsWith('.glb')) run(`npx gltf-transform draco ${out}/${f} public/parts/${f} --quantize-position 14`)
