import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Scene } from './scene/Scene'
import { Hud } from './ui/Hud'
import './styles.css'
import { recall, remember } from './system'

// Yangi nashr chiqqanda eski bo'laklar serverda qolmaydi: ochiq turgan o'yin uni topa olmasa, sahifa o'zi yangilanadi (bir daqiqada bir martadan ko'p emas)
window.addEventListener('vite:preloadError', (e) => {
  const now = Date.now()
  if (now - (recall('uz-nashr').at ?? 0) < 60_000) return
  remember('uz-nashr', { at: now })
  if (recall('uz-nashr').at !== now) return // brauzer xotirasi yopiq: takror yangilanib qolmasin
  e.preventDefault()
  location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Scene />
    <Hud />
  </StrictMode>,
)
