// Rul shakllari (sport, yoke, round):  npm run steering:shapes   → public/models/byd-steering-<shakl>.glb
import { spawn } from 'node:child_process'
const run = (cmd) => new Promise((ok) => spawn(cmd, { stdio: 'inherit', shell: true }).on('close', (c) => (c ? process.exit(1) : ok())))
await Promise.all(['sport', 'yoke', 'round'].map(async (s) => {
  const raw = `models/byd-steering-${s}-raw.glb`
  await run(`node tools/blender/run.mjs make_byd_steering.py -- ${raw} shape=${s}`)
  await run(`npx gltf-transform draco ${raw} public/models/byd-steering-${s}.glb --quantize-position 14 --quantize-normal 12 --quantize-texcoord 14`)
}))
