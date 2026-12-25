// Orqa qanotlar:  npm run wings            (hamma mashina)
//                 npm run wings -- matiz   (faqat shu mashina, boshqalarniki o'zgarmaydi)
// Kuzov yuzasini o'lchaydi → Blender yasaydi (tools/blender/make_wings.py) → public/parts/<id>.glb. JSON'lar src/parts/list da, qo'lda.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP, measureCar, site } from './model/lib.mjs'

const run = (cmd) => spawnSync(cmd, { stdio: 'inherit', shell: true }).status && process.exit(1)
const only = process.argv.slice(2)
const start = Date.now()
const src = join(TMP, ['wings', ...only].join('-')).replaceAll('\\', '/')
const out = 'models/parts/qanotlar'
mkdirSync(src, { recursive: true })
for (const car of (await site()).CARS.filter((c) => c.url && (!only.length || only.includes(c.id)))) {
  const { shell } = await measureCar(car)
  writeFileSync(join(src, `${car.id}.bin`), Buffer.concat(shell.map((t) => Buffer.from(t.v.buffer, t.v.byteOffset, t.v.byteLength))))
}
run(`node tools/blender/run.mjs make_wings.py -- ${src} ${out}`)
for (const f of readdirSync(out)) if (f.endsWith('.glb') && statSync(join(out, f)).mtimeMs >= start) run(`npx gltf-transform draco ${out}/${f} public/parts/${f} --quantize-position 14`)
