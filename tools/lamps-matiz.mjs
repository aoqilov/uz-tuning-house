// Matiz fara dizaynlari:  npm run lamps:matiz
// Zavod shishasi va atrofidagi kuzovni o'lchaydi → Blender yasaydi (tools/blender/make_matiz_lamps.py) → public/parts/<id>.glb. JSON'lar src/parts/list da, qo'lda.
import { spawnSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TMP, measureCar, site } from './model/lib.mjs'

const run = (cmd) => spawnSync(cmd, { stdio: 'inherit', shell: true }).status && process.exit(1)
const out = 'models/parts/matiz-fara'
const { shell } = await measureCar((await site()).CARS.find((c) => c.id === 'matiz'))
// faqat o'ng fara atrofidagi uchburchaklar (tuman chirog'i va nomer chirog'i shishasi ham HeadGlass, ular pastroqda / orqada)
const near = (mats) => {
  const list = []
  for (const t of shell) {
    if (!mats.includes(t.mat)) continue
    for (let i = 0; i < t.v.length; i += 9) {
      const c = [0, 1, 2].map((k) => (t.v[i + k] + t.v[i + 3 + k] + t.v[i + 6 + k]) / 3)
      if (c[0] > 0.25 && c[1] > 0.55 && c[2] < -1.1) list.push(...t.v.slice(i, i + 9))
    }
  }
  return new Float32Array(list)
}
const files = [['matiz-fara-glass.bin', near(['HeadGlass'])], ['matiz-fara-skin.bin', near(['HeadGlass', 'CarPaint', 'HoodPaint'])], ['matiz-fara-chrome.bin', near(['LampChrome'])]].map(([name, v]) => {
  const f = join(TMP, name).replaceAll('\\', '/')
  writeFileSync(f, Buffer.from(v.buffer))
  return f
})
run(`node tools/blender/run.mjs make_matiz_lamps.py -- ${files.join(' ')} ${out}`)
for (const f of readdirSync(out)) if (f.endsWith('.glb')) run(`npx gltf-transform draco ${out}/${f} public/parts/${f} --quantize-position 14`)
