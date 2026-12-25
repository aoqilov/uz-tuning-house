import { useCallback, useEffect, useState } from 'react'
import { authStatus, loadMe, resendCode, startAuth, useAccount, verifyCode } from '../net/account'
import { cleanPhone, phoneText } from '../net/fields'
import { play } from '../sound'
import { useStore } from '../store'
import { Privacy } from './Privacy'

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// Raqam yozilayotganda bo'laklanadi; o'rtasidan tuzatilayotganda yoki o'chirilayotganda tegilmaydi.
// "+" siz yozilsa, to'liq bo'lganda +998 qo'shiladi ("99 8…" bilan boshlangan mahalliy raqam ham bor, shuning uchun oldinroq emas)
function typePhone(e, old) {
  const v = e.target.value
  const d = v.replace(/\D/g, '')
  if (e.target.selectionStart !== v.length || (v.length < old.length && old.startsWith(v))) return v
  if (v.startsWith('+')) return d.startsWith('998') && d.length <= 12 ? phoneText(d) : v
  return d.length === 9 || (d.length === 12 && d.startsWith('998')) ? phoneText(cleanPhone(d)) : v
}

function Form({ mode, form, setForm, onSent, onMode, onInfo, onBack }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const signUp = mode === 'register'
  const send = async (e) => {
    e.preventDefault()
    if (busy) return
    if (!cleanPhone(form.phone) && (!signUp || (form.first.trim() && form.last.trim()))) return setError({ key: 'phone', text: "Telefon raqamini to'liq yozing. Masalan: +998 90 123 45 67" })
    setBusy(true)
    setError(null)
    try {
      onSent(await startAuth({ ...form, mode }))
    } catch (err) {
      play('no')
      setError(err)
      setBusy(false)
    }
  }
  const field = (key, label, more) => (
    <label>{label}
      <input className="fr-find" required value={form[key]} aria-invalid={error?.key === key || undefined}
        onChange={(e) => setForm({ ...form, [key]: key === 'phone' ? typePhone(e, form.phone) : e.target.value })} {...more} />
    </label>
  )
  const other = signUp ? 'login' : 'register'
  return (
    <form onSubmit={send} key={mode}>
      <h2 id="ac-t">{signUp ? "Ro'yxatdan o'tish" : 'Akkauntga kirish'}</h2>
      {signUp && <div className="ac-two">
        {field('first', 'Ism', { autoFocus: true, autoComplete: 'given-name', maxLength: 30 })}
        {field('last', 'Familiya', { autoComplete: 'family-name', maxLength: 30 })}
      </div>}
      {field('phone', 'Telegram ulangan telefon raqami', { type: 'tel', autoFocus: !signUp, autoComplete: 'tel', maxLength: 22 })}
      <p className="ac-hint">Tasdiqlash kodi shu raqamning Telegramiga keladi.</p>
      {signUp && <div className="ac-agree">
        <label><input type="checkbox" required checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })} />Ma'lumotlarim saqlanishiga roziman.</label>
        <button type="button" onClick={onInfo}>Nimalar saqlanadi?</button>
      </div>}
      <p className="ac-err" role="alert">{error?.text}</p>
      <div className="tn-buttons">
        <button type="button" onClick={onBack}>Orqaga</button>
        <button className="main" disabled={busy}>{busy ? 'Yuborilmoqda…' : 'Kod olish'}</button>
      </div>
      <p className="ac-or">{signUp ? 'Akkauntingiz bormi?' : "Akkauntingiz yo'qmi?"} <button type="button" onClick={() => { play('option'); setError(null); onMode(other) }}>{signUp ? 'Kirish' : "Ro'yxatdan o'tish"}</button></p>
    </form>
  )
}

function Confirm({ first, onBack }) {
  const [t, setT] = useState(() => ({ ...first, at: Date.now() })) // server javobi va u kelgan vaqt
  const [code, setCode] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const left = (s) => Math.max(0, s - Math.floor((now - t.at) / 1000))
  const codeIn = left(t.codeIn)
  const resendIn = left(t.resendIn)
  const got = useCallback((v) => (setNow(Date.now()), setT({ ...v, at: Date.now() })), [])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  // odam botda raqamini yuborguncha holat so'rab turiladi; Telegramdan qaytganda — darrov
  const waiting = t.state === 'wait' && error?.key !== 'expired'
  useEffect(() => {
    if (!waiting) return
    let alive = true
    const ask = () => authStatus(first.ticket).then(
      (v) => { if (alive && v.state !== 'wait') { play('option'); setError(null); got(v) } },
      (e) => alive && setError(e),
    )
    const id = setInterval(ask, 2000)
    window.addEventListener('focus', ask)
    return () => { alive = false; clearInterval(id); window.removeEventListener('focus', ask) }
  }, [waiting, first.ticket, got])

  const verify = async (digits) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const user = await verifyCode(t.ticket, digits)
      play('open')
      useStore.getState().showToast(`Xush kelibsiz, ${user.first}!`)
    } catch (e) {
      play('no')
      setError(e)
      setCode('')
      setBusy(false)
      if (e.key === 'spent') setT((v) => ({ ...v, state: 'spent' }))
    }
  }
  const type = (e) => {
    const d = e.target.value.replace(/\D/g, '').slice(0, 6)
    setCode(d)
    if (d.length === 6 && d !== code) verify(d)
  }
  const again = async () => {
    play('option')
    setError(null)
    setCode('')
    try { got(await resendCode(t.ticket)) } catch (e) { setError(e) }
  }

  if (t.state === 'wait')
    return (
      <div>
        <h2 id="ac-t">Telegramni ulang</h2>
        <ol>
          <li>Telegramda <b>@{t.bot}</b> botini oching. Telefondan bo'lsa, shu nomni qidiruvga yozing.</li>
          <li><b>START</b>, keyin <b>Raqamni yuborish</b> tugmasini bosing.</li>
          <li>Bot 6 xonali kod yuboradi, bu yerda uni yozadigan joy ochiladi.</li>
        </ol>
        <p className="ac-err" role="alert">{error?.text}</p>
        <div className="tn-buttons">
          <button onClick={onBack}>Orqaga</button>
          <a className="main" href={t.link} target="_blank" rel="noopener noreferrer" autoFocus>Telegramni ochish</a>
        </div>
      </div>
    )
  if (t.state === 'mismatch')
    return (
      <div>
        <h2 id="ac-t">Raqam to'g'ri kelmadi</h2>
        <p>Bu yerda {phoneText(t.phone)} yozilgan, Telegramingiz esa boshqa raqamga ulangan. Telegramdagi raqamingizni yozing.</p>
        <div className="tn-buttons"><button className="main" autoFocus onClick={onBack}>Raqamni to'g'rilash</button></div>
      </div>
    )
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6) verify(code) }}>
      <h2 id="ac-t">Kodni yozing</h2>
      {t.demo
        ? <p className="fr-demo">Sinov rejimi: Telegram bot hali ulanmagan. Kodingiz: <b>{t.demoCode}</b></p>
        : <p>6 xonali kod {phoneText(t.phone)} raqamining Telegramiga yuborildi (@{t.bot}).</p>}
      <input className="fr-find ac-code" autoFocus inputMode="numeric" autoComplete="one-time-code" aria-label="6 xonali kod" placeholder="······"
        value={code} onChange={type} readOnly={busy} disabled={t.state === 'spent' || !codeIn} />
      <p className="ac-err" role="alert">{error?.text ?? (codeIn ? '' : 'Kod eskirdi. Yangi kod oling.')}</p>
      <p className="ac-hint">{t.state === 'sent' && codeIn > 0 ? `Kod yana ${clock(codeIn)} amal qiladi.` : '\u00a0'}</p>
      <div className="tn-buttons">
        <button type="button" onClick={onBack}>Orqaga</button>
        <button type="button" className={codeIn && t.state === 'sent' ? '' : 'main'} disabled={resendIn > 0} onClick={again}>{resendIn > 0 ? `Yangi kod (${resendIn})` : 'Yangi kod'}</button>
      </div>
    </form>
  )
}

// "Multiplayer" ga akkauntsiz kirilganda: taklif → ism, familiya, telefon → Telegramdagi 6 xonali kod
export function Account({ onBack }) {
  const state = useAccount((a) => a.state)
  const [mode, setMode] = useState(null) // 'register' | 'login'
  const [form, setForm] = useState({ first: '', last: '', phone: '+998 ', agree: false })
  const [ticket, setTicket] = useState(null)
  const [info, setInfo] = useState(false) // "Nimalar saqlanadi?"

  const back = () => {
    if (!mode) return onBack()
    play('back')
    if (info) setInfo(false)
    else if (ticket) setTicket(null)
    else setMode(null)
  }
  const choose = (m) => { play('open'); setMode(m) }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      back()
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="tn-shade">
      <div className="ac" role="dialog" aria-modal="true" aria-labelledby="ac-t">
        {info ? <Privacy onBack={back} />
          : ticket ? <Confirm key={ticket.ticket} first={ticket} onBack={back} />
          : mode ? <Form mode={mode} form={form} setForm={setForm} onSent={(t) => { play('open'); setTicket(t) }} onMode={setMode} onInfo={() => { play('option'); setInfo(true) }} onBack={back} />
          : state === 'offline' ? (
            <div>
              <h2 id="ac-t">Server bilan aloqa yo'q</h2>
              <p>{import.meta.env.DEV ? <>Yangi terminalda <b>npm run server</b> ni ishga tushiring.</> : "Internetni tekshirib, qayta urinib ko'ring."}</p>
              <div className="tn-buttons"><button onClick={onBack}>Orqaga</button><button className="main" autoFocus onClick={() => { play('option'); loadMe() }}>Qayta urinish</button></div>
            </div>
          ) : state !== 'ready' ? <p className="ac-wait" id="ac-t">Tekshirilmoqda…</p> : (
            <div>
              <h2 id="ac-t">Avval ro'yxatdan o'ting</h2>
              <p>Do'stlar bilan onlayn o'ynash uchun akkaunt kerak. Ism, familiya va telefon raqamingizni yozasiz, raqam Telegram orqali tasdiqlanadi.</p>
              <div className="tn-buttons">
                <button onClick={onBack}>Orqaga</button>
                <button onClick={() => choose('login')}>Akkauntim bor</button>
                <button className="main" autoFocus onClick={() => choose('register')}>Ro'yxatdan o'tish</button>
              </div>
            </div>
          )}
      </div>
    </div>
  )
}
