import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync, readdirSync } from 'node:fs'

// video-music/ dagi qo'shiqlar faqat shu kompyuterda (npm run dev) chalinadi: git'ga ham, tayyor saytga (build) ham kirmaydi
const localMusic = () =>
  existsSync('video-music') ? readdirSync('video-music').filter((f) => /\.(mp3|m4a|ogg)$/i.test(f)).map((f) => `/video-music/${encodeURIComponent(f)}`) : []

export default defineConfig(({ command }) => ({
  define: { __LOCAL_MUSIC__: JSON.stringify(command === 'serve' ? localMusic() : []) },
  plugins: [react()],
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 2000 },
}))
