import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Scene } from './scene/Scene'
import { Hud } from './ui/Hud'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Scene />
    <Hud />
  </StrictMode>,
)
