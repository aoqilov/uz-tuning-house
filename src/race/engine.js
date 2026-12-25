import { noise, noiseBuffer, sfxBus, tone } from '../sound'

// ─────────────────────────────────────────────────────────────────────────────
//  Poyga tovushlari: dvigatel aylanishga (rpm) ergashadi, elektro — ingichka chiyillash, shina, shamol, nitro.
//  Hammasi Web Audio bilan yasaladi, tayyor yozuv yo'q.
// ─────────────────────────────────────────────────────────────────────────────

const SMOOTH = 0.03

// Yumshoq "tirnash": dvigatel ovozi sof tondan dag'alroq chiqadi
let grit
const gritCurve = () => {
  if (grit) return grit
  grit = new Float32Array(1024)
  for (let i = 0; i < 1024; i++) {
    const x = (i / 511.5 - 1) * 2.6
    grit[i] = Math.tanh(x + 0.35 * x * x) * 0.8
  }
  return grit
}

class Engine {
  constructor({ ctx, out }, voice) {
    this.ctx = ctx
    this.voice = voice
    this.nodes = []
    const gain = (v, to) => {
      const g = ctx.createGain()
      g.gain.value = v
      g.connect(to)
      return g
    }
    const osc = (type, to) => {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = 40
      o.connect(to)
      o.start()
      this.nodes.push(o)
      return o
    }
    const loop = (to) => {
      const s = ctx.createBufferSource()
      s.buffer = noiseBuffer(ctx)
      s.loop = true
      s.connect(to)
      s.start()
      this.nodes.push(s)
    }
    const filter = (type, f, q, to) => {
      const b = ctx.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      b.connect(to)
      return b
    }
    this.out = gain(0, out)

    // ichki yonuv: ikki "arra", past ton va kirish shovqini
    this.cut = filter('lowpass', 600, 1.2, this.out)
    const shape = ctx.createWaveShaper()
    shape.curve = gritCurve()
    this.ice = gain(0, this.cut)
    shape.connect(this.ice)
    this.main = osc('sawtooth', gain(0.42, shape))
    this.half = osc('sawtooth', gain(0.34, shape))
    this.sub = osc('triangle', gain(0.5, shape))
    this.intake = gain(0, this.cut)
    loop(filter('bandpass', 900, 0.8, this.intake))

    // elektro: invertor chiyillashi
    this.ev = gain(0, this.out)
    this.whine = osc('sine', gain(0.5, this.ev))
    this.whine2 = osc('triangle', gain(0.16, this.ev))

    this.windOut = gain(0, this.out)
    this.wind = filter('bandpass', 500, 0.5, this.windOut)
    loop(this.wind)
    this.tireOut = gain(0, this.out)
    this.tire = filter('bandpass', 1100, 5, this.tireOut)
    loop(this.tire)
    this.nosOut = gain(0, this.out)
    loop(filter('highpass', 3200, 0.7, this.nosOut))
  }

  // s — { rpm, redline, load 0..1, v m/s, slip, nos, limiter }
  set(s, volume) {
    const t = this.ctx.currentTime
    const to = (p, v, k = SMOOTH) => p.setTargetAtTime(v, t, k)
    const { cyl, ev } = this.voice
    const k = s.rpm / s.redline
    to(this.out.gain, volume, 0.08)
    if (cyl) {
      const f = Math.max(18, (s.rpm / 60) * (cyl / 2)) // yonish chastotasi
      to(this.main.frequency, f)
      to(this.half.frequency, f / 2)
      to(this.sub.frequency, f / (cyl > 4 ? 4 : 2) + 0.7)
      to(this.cut.frequency, 380 + k * (cyl > 4 ? 5200 : 3000) * (0.45 + 0.55 * s.load))
      // chegarada (limiter) uzuq-yuluq "ta-ta-ta"
      const pop = s.limiter ? (Math.floor(t * 28) % 2 ? 0.25 : 1) : 1
      to(this.ice.gain, (0.2 + 0.32 * s.load) * (1 - ev * 0.55) * pop, 0.012)
      to(this.intake.gain, 0.16 * k * s.load * (1 - ev * 0.5))
    }
    if (ev) {
      to(this.whine.frequency, 90 + (cyl ? s.v * 34 : k * 3100))
      to(this.whine2.frequency, 180 + (cyl ? s.v * 51 : k * 4700))
      to(this.ev.gain, ev * (0.05 + 0.2 * s.load) * Math.min(1, 0.25 + k * 1.5))
    }
    to(this.wind.frequency, 300 + s.v * 14)
    to(this.windOut.gain, Math.min(0.5, (s.v / 85) ** 2 * 0.6), 0.1)
    to(this.tire.frequency, 900 + s.slip * 500)
    to(this.tireOut.gain, s.slip > 0.06 ? 0.25 + s.slip * 0.7 : 0, 0.05)
    to(this.nosOut.gain, s.nos ? 0.32 : 0, 0.05)
  }

  stop() {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05)
    setTimeout(() => {
      for (const n of this.nodes) n.stop()
      this.out.disconnect()
    }, 400)
  }
}

// Mashinalar ovozi (0 — siz). Tovush keyin yoqilsa ham (yoki brauzer ruxsati kechiksa) o'zi ulanadi
export function createEngines() {
  const list = []
  return {
    update(i, voice, state, volume) {
      const bus = sfxBus()
      if (!bus) {
        list[i]?.stop()
        list[i] = null
        return
      }
      if (list[i] && list[i].voice !== voice) {
        list[i].stop()
        list[i] = null
      }
      list[i] ??= new Engine(bus, voice)
      list[i].set(state, volume)
    },
    stop() {
      list.forEach((e, i) => {
        e?.stop()
        list[i] = null
      })
    },
  }
}

/* ── Yomg'ir ── shitirlash doim eshitiladi; tezlikda nam balon shovqini va shamol uni bosib ketadi ── */

class Rain {
  constructor({ ctx, out }) {
    this.ctx = ctx
    this.src = ctx.createBufferSource()
    this.src.buffer = noiseBuffer(ctx)
    this.src.loop = true
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.out.connect(out)
    const band = (type, f, q) => {
      const [b, g] = [ctx.createBiquadFilter(), ctx.createGain()]
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      g.gain.value = 0
      this.src.connect(b).connect(g).connect(this.out)
      return { f: b.frequency, gain: g.gain }
    }
    this.fall = band('highpass', 3400, 0.4) // yerga urilayotgan tomchilar
    this.roof = band('bandpass', 760, 0.7) // tomga urilishi
    this.tyre = band('bandpass', 2300, 0.45) // nam balon "shshsh"
    this.wash = band('lowpass', 420, 0.6) // qanot ostiga urilgan suv
    this.src.start()
  }
  set({ v, skid, inside }, volume) {
    const t = this.ctx.currentTime
    const to = (p, x, k = 0.08) => p.setTargetAtTime(x, t, k)
    const k = Math.min(1, v / 60)
    to(this.out.gain, volume, 0.15)
    to(this.fall.gain, 0.055 + 0.03 * k)
    to(this.roof.gain, (inside ? 0.12 : 0.05) + 0.1 * k)
    to(this.tyre.gain, 0.42 * k ** 1.25 + skid * 0.12)
    to(this.tyre.f, 1700 + v * 34 + skid * 700)
    to(this.wash.gain, 0.5 * k ** 1.6 + skid * 0.16)
  }
  stop() {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12)
    setTimeout(() => (this.src.stop(), this.out.disconnect()), 700)
  }
}
export function createRain() {
  let rain = null
  const stop = () => (rain?.stop(), (rain = null))
  return {
    /** s — { v m/s, skid, inside } yoki false: yomg'ir yo'q */
    update(s, volume) {
      const bus = s && sfxBus()
      if (!bus) return stop()
      rain ??= new Rain(bus)
      rain.set(s, volume)
    },
    stop,
  }
}

/* ── Bir martalik tovushlar ── */

const FX = {
  beep: (c, o, t) => tone(c, o, t, { type: 'square', f: 440, d: 0.16, peak: 0.16, cut: [2200, 900] }),
  go: (c, o, t) => tone(c, o, t, { type: 'square', f: 880, d: 0.5, peak: 0.2, cut: [4200, 900] }),
  shift: (c, o, t) => {
    noise(c, o, t, { d: 0.05, peak: 0.4, f: 1800, q: 1.5 })
    tone(c, o, t, { f: 120, f2: 50, d: 0.1, peak: 0.4 })
  },
  // a'lo almashtirish: glushitelda "paq"
  perfect: (c, o, t) => {
    noise(c, o, t, { d: 0.09, peak: 0.9, type: 'lowpass', f: 1500, f2: 200, q: 1 })
    tone(c, o, t, { f: 160, f2: 45, d: 0.16, peak: 0.6 })
    tone(c, o, t + 0.03, { type: 'triangle', f: 1320, f2: 1760, d: 0.14, peak: 0.12 })
  },
  // ko'lmakka kirish: past "guv" va keng sachrash
  puddle: (c, o, t) => {
    noise(c, o, t, { d: 0.5, peak: 0.9, type: 'lowpass', f: 1300, f2: 240, q: 0.7 })
    noise(c, o, t + 0.02, { d: 0.7, peak: 0.42, type: 'highpass', f: 1800, f2: 3600, q: 0.5 })
  },
  win: (c, o, t) => [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.12, { type: 'sawtooth', f, d: i === 3 ? 0.7 : 0.16, peak: 0.16, cut: [3600, 900] })),
  lose: (c, o, t) => [392, 330, 262].forEach((f, i) => tone(c, o, t + i * 0.18, { type: 'sawtooth', f, d: i === 2 ? 0.7 : 0.2, peak: 0.14, cut: [1800, 400] })),
}
export function raceSfx(name) {
  const bus = sfxBus()
  if (bus) FX[name]?.(bus.ctx, bus.out, bus.ctx.currentTime + 0.005)
}
