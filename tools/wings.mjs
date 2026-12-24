// Orqa qanotlar:  npm run wings
// Kuzov yuzasini o'lchaydi → Blender yasaydi (tools/blender/make_wings.py) → public/parts/<id>.glb. JSON'lar src/parts/list da, qo'lda.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP, measureCar, site } from './model/lib.mjs'

const run = (cmd) => spawnSync(cmd, { stdio: 'inherit', shell: true }).status && process.exit(1)
const src = join(TMP, 'wings').replaceAll('\\', '/')
const out = 'models/parts/qanotlar'
mkdirSync(src, { recursive: true })
for (const car of (await site()).CARS.filter((c) => c.url)) {
  const { shell } = await measureCar(car)
  writeFileSync(join(src, `${car.id}.bin`), Buffer.concat(shell.map((t) => Buffer.from(t.v.buffer, t.v.byteOffset, t.v.byteLength))))
}
run(`node tools/blender/run.mjs make_wings.py -- ${src} ${out}`)
for (const f of readdirSync(out)) if (f.endsWith('.glb')) run(`npx gltf-transform draco ${out}/${f} public/parts/${f} --quantize-position 14`)
