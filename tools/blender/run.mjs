// Blender'ni topib, skriptni oynasiz (headless) ishga tushiradi:
//   node tools/blender/run.mjs <skript.py> [-- argumentlar...]
// Blender boshqa joyda bo'lsa: BLENDER muhit o'zgaruvchisiga to'liq yo'lni yozing.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER
  const list = ['D:/blender-program/blender.exe']
  for (const root of ['C:/Program Files/Blender Foundation', 'D:/Program Files/Blender Foundation']) {
    if (existsSync(root)) for (const d of readdirSync(root).sort().reverse()) list.push(join(root, d, 'blender.exe'))
  }
  list.push('/Applications/Blender.app/Contents/MacOS/Blender')
  return list.find((p) => existsSync(p)) ?? 'blender' // PATH'dagi blender
}

const [script, ...rest] = process.argv.slice(2)
const here = dirname(fileURLToPath(import.meta.url))
const blender = findBlender()
console.log(`Blender: ${blender}`)
const r = spawnSync(blender, ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', join(here, script), ...rest], { stdio: 'inherit' })
process.exit(r.status ?? 1)
