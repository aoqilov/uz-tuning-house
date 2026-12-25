import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { SITES, fileAllowed } from './src/licences.js'

// video-music/ dagi qo'shiqlar faqat shu kompyuterda (npm run dev) chalinadi: git'ga ham, tayyor saytga (build) ham kirmaydi
const localMusic = () =>
  existsSync('video-music') ? readdirSync('video-music').filter((f) => /\.(mp3|m4a|ogg)$/i.test(f)).map((f) => `/video-music/${encodeURIComponent(f)}`) : []

// Sayt turi (src/licences.js): SITE yozilmasa — uydagi to'liq sayt, internetga npm run deploy o'zi tanlaydi
const site = process.env.SITE || 'uy'
if (!Object.hasOwn(SITES, site)) throw new Error(`SITE noto'g'ri: "${site}". Mumkin: ${Object.keys(SITES).join(', ')}`)

// dist/build.json — nashr raqami va turi. Server uni o'yinlarga aytadi: eski nashri ochiq qolgan odam sahifani yangilaydi.
// Shu saytga chiqmaydigan mashinalarning modellari dist'dan olib tashlanadi
const build = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')
const release = () => {
  let out
  return {
    name: 'uz-nashr', apply: 'build',
    configResolved: (c) => void (out = resolve(c.root, c.build.outDir)),
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ build, site }) }) },
    closeBundle() {
      for (const dir of ['models', 'parts'].map((d) => join(out, d)).filter(existsSync))
        for (const f of readdirSync(dir)) if (!fileAllowed(f, site)) rmSync(join(dir, f))
    },
  }
}

export default defineConfig(({ command }) => ({
  define: { __LOCAL_MUSIC__: JSON.stringify(command === 'serve' ? localMusic() : []), __SITE__: JSON.stringify(site), __BUILD__: JSON.stringify(command === 'serve' ? '' : build) },
  plugins: [react(), release()],
  // /api va /ws — o'yin serveri (npm run server). 127.0.0.1: "localhost" ba'zan IPv6 ga ketib qoladi; changeOrigin yo'q — server so'rov qaysi saytdan kelganini tekshiradi
  server: { port: 5173, proxy: { '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false }, '/ws': { target: 'ws://127.0.0.1:8787', ws: true, changeOrigin: false } } },
  build: { chunkSizeWarningLimit: 2000 },
}))
