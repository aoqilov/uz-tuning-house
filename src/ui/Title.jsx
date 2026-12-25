import { useEffect, useState } from 'react'
import { play } from '../sound'
import { useStore } from '../store'
import { NEEDS, QUALITY, cpuText, gpuAdvice, ramText } from '../system'
import { useLoading } from './loading'
import './menu.css'

// Start ekrani: tizim talablari va START. Modellar shu ekran ortida yuklanadi
export function Title() {
  const openMenu = useStore((s) => s.openMenu)
  const gpu = useStore((s) => s.gpu)
  const quality = useStore((s) => s.quality)
  const { active, progress } = useLoading()
  const advice = gpu && gpuAdvice(gpu)
  const rows = [
    ['Videokarta', NEEDS.gpu, gpu],
    ['Protsessor', NEEDS.cpu, cpuText()],
    ['Operativ xotira', NEEDS.ram, ramText()],
  ]
  const start = () => {
    if (active) return
    play('open')
    openMenu()
  }

  // yuklanish cho'zilib ketsa — nima qilish kerakligi aytiladi
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!active) return setSlow(false)
    const id = setTimeout(() => setSlow(true), 25000)
    return () => clearTimeout(id)
  }, [active])

  // mashina tayyor bo'lgach, sekin aylanib turadi (menyuga o'tganda to'g'rilanadi)
  useEffect(() => {
    if (!active && !matchMedia('(prefers-reduced-motion: reduce)').matches) useStore.setState({ autoRotate: true })
  }, [active])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Enter' || e.repeat || e.target.tagName === 'BUTTON') return
      e.preventDefault()
      start()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className={`tt${active ? ' wait' : ''}`}>
      <h1><b>UZ</b> Tuning House</h1>
      <div className="tt-low">
        <section className="tt-need" aria-labelledby="tt-need">
          <h2 id="tt-need">Ogohlantirish: barqaror ishlashi uchun tizim talablari</h2>
          <dl>
            {rows.map(([name, [need, extra], own]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{need}<small>{extra}</small></dd>
                <dd className="own">Sizda: {own ?? 'aniqlanmadi'}</dd>
              </div>
            ))}
          </dl>
          {advice ? <p className="warn">{advice} Hozirgi grafika sifati: {QUALITY[quality].label}.</p> : <p>Kompyuteringiz kuchsizroq bo'lsa, Sozlamalarda grafika sifatini pasaytiring.</p>}
        </section>
        <button className="tt-start" disabled={active} onClick={start}>
          <i style={{ transform: `scaleX(${active ? progress / 100 : 1})` }} />
          <span>{!active ? 'Start' : progress < 100 ? `Yuklanmoqda ${progress}%` : 'Tayyorlanmoqda…'}</span>
        </button>
        <p className="tt-key">{active ? (slow ? "Yuklanish cho'zilyapti. Foiz o'zgarmay qolsa, sahifani yangilang (F5)" : '\u00a0') : <><kbd>Enter</kbd> ham boshlaydi</>}</p>
      </div>
    </div>
  )
}
