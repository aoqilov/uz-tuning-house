// ─────────────────────────────────────────────────────────────────────────────
//  Ovozlar va musiqa. Hammasi shu yerda, Web Audio bilan yasaladi — tayyor yozuv ishlatilmaydi.
//  O'z trekingiz: src/music/ ga .mp3/.ogg/.m4a tashlang — kodda yasalgan musiqa o'rniga o'shalar navbat bilan chalinadi.
//  Brauzer qoidasi: ovoz faqat birinchi bosish/tugmadan keyin boshlanadi (unlock).
// ─────────────────────────────────────────────────────────────────────────────

// __LOCAL_MUSIC__ — video-music/ papkasi, faqat dev serverda (vite.config.js)
const TRACKS = [...__LOCAL_MUSIC__, ...Object.values(import.meta.glob('./music/*.{mp3,ogg,m4a}', { eager: true, query: '?url', import: 'default' }))]
const KEY = 'uz-tuning-ovoz'
// sfx, music — yoqilganmi; sfxVol, musicVol — balandligi, 0…1
const DEFAULTS = { sfx: true, music: true, sfxVol: 1, musicVol: 1 }
const load = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }
  } catch {
    return { ...DEFAULTS }
  }
}
export const audio = load()
let ctx, sfxOut, musicOut

/* ── Yasovchilar: hammasi (ctx, chiqish, vaqt) oladi — tekshiruvda OfflineAudioContext bilan ham ishlaydi ── */

const noiseCache = new WeakMap()
function noiseBuffer(c) {
  if (!noiseCache.has(c)) {
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    noiseCache.set(c, b)
  }
  return noiseCache.get(c)
}
const env = (c, out, t, a, d, peak) => {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  g.connect(out)
  return g
}
function noise(c, out, t, { a = 0.002, d = 0.1, peak = 0.3, type = 'bandpass', f = 2000, f2 = f, q = 1 }) {
  const s = c.createBufferSource()
  s.buffer = noiseBuffer(c)
  s.loop = true
  const fl = c.createBiquadFilter()
  fl.type = type
  fl.Q.value = q
  fl.frequency.setValueAtTime(f, t)
  fl.frequency.exponentialRampToValueAtTime(f2, t + a + d)
  s.connect(fl).connect(env(c, out, t, a, d, peak))
  s.start(t, Math.random())
  s.stop(t + a + d + 0.02)
}
function tone(c, out, t, { a = 0.002, d = 0.1, peak = 0.2, type = 'sine', f = 440, f2 = f, cut, q = 1 }) {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(f2, t + a + d)
  let n = o
  if (cut) {
    const fl = c.createBiquadFilter()
    fl.type = 'lowpass'
    fl.Q.value = q
    fl.frequency.setValueAtTime(cut[0], t)
    fl.frequency.exponentialRampToValueAtTime(cut[1], t + a + d)
    n = o.connect(fl)
  }
  n.connect(env(c, out, t, a, d, peak))
  o.start(t)
  o.stop(t + a + d + 0.02)
}

const clank = (c, out, t, k = 1) => [523, 1187, 1893, 2741].forEach((f, i) => tone(c, out, t, { type: 'triangle', f: f * k, d: 0.22 - i * 0.04, peak: 0.12 / (i + 1) }))

export const SFX = {
  move: (c, o, t) => (noise(c, o, t, { d: 0.04, peak: 0.7, f: 3200, q: 2 }), tone(c, o, t, { type: 'square', f: 1250, f2: 900, d: 0.035, peak: 0.12 })),
  option: (c, o, t) => tone(c, o, t, { type: 'triangle', f: 880, f2: 1320, d: 0.06, peak: 0.22 }),
  open: (c, o, t) => (noise(c, o, t, { a: 0.05, d: 0.18, peak: 0.6, f: 500, f2: 4200, q: 1.4 }), tone(c, o, t + 0.04, { type: 'sawtooth', f: 110, f2: 220, d: 0.16, peak: 0.12, cut: [400, 2400] })),
  back: (c, o, t) => noise(c, o, t, { a: 0.02, d: 0.16, peak: 0.7, f: 3600, f2: 380, q: 1.4 }),
  no: (c, o, t) => [0, 0.09].forEach((d) => tone(c, o, t + d, { type: 'square', f: 150, d: 0.06, peak: 0.25, cut: [900, 300] })),
  // pnevmatik kalit: qisqa zarbalar, oxirida metall taqillash
  wrench: (c, o, t) => {
    for (let i = 0; i < 15; i++) {
      const at = t + i * 0.03
      noise(c, o, at, { d: 0.02, peak: 0.34, f: 2300 + (i % 3) * 300, q: 3 })
      tone(c, o, at, { type: 'sawtooth', f: 190 + i * 7, d: 0.022, peak: 0.14, cut: [1800, 500] })
    }
    noise(c, o, t, { a: 0.03, d: 0.45, peak: 0.1, type: 'highpass', f: 4500 })
    clank(c, o, t + 0.5)
    tone(c, o, t + 0.5, { f: 130, f2: 52, d: 0.18, peak: 0.45 })
  },
  // purkagich: shardaqlash va ikki marta purkash
  spray: (c, o, t) => {
    for (const d of [0, 0.07, 0.15]) noise(c, o, t + d, { d: 0.025, peak: 0.25, f: 5200, q: 6 })
    noise(c, o, t + 0.24, { a: 0.05, d: 0.32, peak: 0.26, f: 6400, f2: 4800, q: 0.7 })
    noise(c, o, t + 0.62, { a: 0.05, d: 0.42, peak: 0.26, f: 5200, f2: 6800, q: 0.7 })
  },
  // salon: charm ishqalanishi va qulf
  soft: (c, o, t) => {
    noise(c, o, t, { a: 0.06, d: 0.2, peak: 0.24, f: 700, f2: 1500, q: 1.2 })
    noise(c, o, t + 0.24, { d: 0.03, peak: 0.3, f: 2600, q: 3 })
    tone(c, o, t + 0.25, { f: 210, f2: 95, d: 0.09, peak: 0.3 })
  },
  neon: (c, o, t) => {
    for (const d of [0, 0.06, 0.17]) noise(c, o, t + d, { d: 0.03, peak: 0.24, type: 'highpass', f: 5000 })
    tone(c, o, t + 0.2, { a: 0.06, d: 0.7, type: 'sawtooth', f: 100, peak: 0.14, cut: [900, 1500], q: 6 })
  },
}

/* ── Musiqa: 96 BPM, e-moll, 32 taktlik aylanish (intro → bit → avj → tinch) ── */

const BPM = 96
const STEP = 60 / BPM / 4
const hz = (m) => 440 * 2 ** ((m - 69) / 12)
const ROOTS = [28, 28, 31, 26, 28, 28, 24, 26] // E E G D E E C D
const KICK = ['x..x..x...x.....', 'x..x......x..x..']
const BASS = ['x..x..x.x..x..x.', 'x.x...x.x..xx.x.']
const RIFF = [0, null, 7, null, 10, null, 7, 12, null, 10, null, 7, 5, null, 3, null]

export function musicBus(c, out) {
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -16
  comp.ratio.value = 5
  comp.connect(out)
  const pump = c.createGain() // zarbada bas va fon pasayadi
  pump.connect(comp)
  const echo = c.createDelay(1)
  echo.delayTime.value = STEP * 3
  const fb = c.createGain()
  fb.gain.value = 0.38
  const wet = c.createGain()
  wet.gain.value = 0.35
  echo.connect(fb).connect(echo)
  echo.connect(wet).connect(pump)
  return { drums: comp, pump, echo }
}

export function musicStep(c, bus, n, t) {
  const bar = Math.floor(n / 16) % 32
  const s = n % 16
  const root = ROOTS[bar % 8]
  const beat = bar >= 4 && bar % 16 !== 15
  const high = (bar >= 12 && bar < 16) || (bar >= 20 && bar < 28)
  const { drums, pump, echo } = bus
  if (beat && KICK[bar % 2][s] === 'x') {
    tone(c, drums, t, { f: 150, f2: 42, d: 0.22, peak: 0.85 })
    pump.gain.cancelScheduledValues(t)
    pump.gain.setValueAtTime(0.35, t)
    pump.gain.linearRampToValueAtTime(1, t + 0.2)
  }
  if (beat && (s === 4 || s === 12)) {
    noise(c, drums, t, { d: 0.16, peak: 0.5, f: 1900, q: 0.6 })
    tone(c, drums, t, { type: 'triangle', f: 230, f2: 150, d: 0.09, peak: 0.35 })
  }
  if (bar % 16 === 15 && s >= 8) noise(c, drums, t, { d: 0.07, peak: 0.1 + (s - 8) * 0.045, f: 1900, q: 0.7 }) // to'ldirish
  if (bar >= 2 && s % 2 === 0) noise(c, drums, t, { d: s % 8 === 6 ? 0.13 : 0.035, peak: s % 4 === 2 ? 0.16 : 0.09, type: 'highpass', f: 7800 })
  if (high && s % 2) noise(c, drums, t, { d: 0.02, peak: 0.05, type: 'highpass', f: 9000 })
  if (bar >= 4 && BASS[bar % 2][s] === 'x') {
    const up = s === 14 ? 12 : 0
    tone(c, pump, t, { type: 'sawtooth', f: hz(root + 12 + up), d: STEP * 1.7, peak: 0.3, cut: [high ? 1500 : 850, 140], q: 7 })
    tone(c, pump, t, { f: hz(root + 12), d: STEP * 1.8, peak: 0.32 })
  }
  // fon akkordi: har taktda
  if (s === 0)
    for (const [i, k] of [0, 7, 12, 15].entries())
      for (const det of [-0.06, 0.06]) tone(c, pump, t, { a: 0.25, d: STEP * 15, type: 'sawtooth', f: hz(root + 24 + (k === 15 && root !== 28 ? 16 : k) + det), peak: 0.032 - i * 0.004, cut: [500, bar < 4 ? 1700 : 1000], q: 1 })
  // gitaraga o'xshash riff
  if (high && RIFF[s] !== null) {
    const f = hz(root + 36 + RIFF[s])
    tone(c, pump, t, { type: 'square', f, d: 0.16, peak: 0.055, cut: [3200, 700], q: 3 })
    tone(c, echo, t, { type: 'square', f, d: 0.12, peak: 0.05, cut: [2400, 800] })
  }
  if (!high && bar % 4 === 3 && [2, 5, 8, 11].includes(s)) tone(c, echo, t, { type: 'triangle', f: hz(root + 48 + [0, 7, 3, 10][(s - 2) / 3]), d: 0.2, peak: 0.13 })
}

/* ── Ijro ── */

let bus, step = 0, next = 0, timer, el, track = 0
function setVolumes() {
  if (sfxOut) sfxOut.gain.value = 0.9 * audio.sfxVol
  if (musicOut) musicOut.gain.value = 0.34 * audio.musicVol
  if (el) el.volume = 0.22 * audio.musicVol // tayyor qo'shiqlar baland yozilgan — menyu tovushlari eshitilib tursin
}
function startMusic() {
  if (!ctx || timer) return
  if (el) return void el.play().catch(() => {}) // o'chirib yoqilsa — to'xtagan joyidan
  if (TRACKS.length) {
    el = new Audio(TRACKS[track % TRACKS.length])
    setVolumes()
    el.onended = () => ((el = null), track++, audio.music && startMusic())
    el.onerror = () => ((el = null), (TRACKS.length = 0), audio.music && startMusic()) // fayl ochilmasa — kodda yasalgani
    el.play().catch(() => {})
    return
  }
  bus ??= musicBus(ctx, musicOut)
  next = ctx.currentTime + 0.08
  const tick = () => {
    // yashirin oynada taymer sekinlashadi — qolib ketgan qadamlarni quvib chalmaymiz
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05
    while (next < ctx.currentTime + 0.2) musicStep(ctx, bus, step++, next), (next += STEP)
  }
  tick()
  timer = setInterval(tick, 60)
}
export function stopMusic() {
  clearInterval(timer)
  timer = null
  el?.pause()
}

function unlock() {
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext
    if (!AC) return
    ctx = new AC()
    sfxOut = ctx.createGain()
    sfxOut.connect(ctx.destination)
    musicOut = ctx.createGain()
    musicOut.connect(ctx.destination)
    setVolumes()
  }
  ctx.resume()
  if (audio.music) startMusic()
}

export function initAudio() {
  const onHide = () => ctx && (document.hidden ? (ctx.suspend(), el?.pause()) : (ctx.resume(), audio.music && el?.play().catch(() => {})))
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
  document.addEventListener('visibilitychange', onHide)
  return () => {
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
    document.removeEventListener('visibilitychange', onHide)
    stopMusic()
  }
}

// Poyga dvigatellari uchun (race/engine.js): tovush hali ochilmagan yoki o'chirilgan bo'lsa — null
export const sfxBus = () => (audio.sfx && ctx?.state === 'running' ? { ctx, out: sfxOut } : null)
export { noise, noiseBuffer, tone }

export const play = (name) => audio.sfx && ctx?.state === 'running' && SFX[name]?.(ctx, sfxOut, ctx.currentTime + 0.005)

export function setAudio(patch) {
  Object.assign(audio, patch)
  try {
    localStorage.setItem(KEY, JSON.stringify(audio))
  } catch {}
  setVolumes()
  if (audio.music) startMusic()
  else stopMusic()
  return { ...audio }
}
