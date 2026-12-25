import { create } from 'zustand'
import { recall, remember } from '../system'

// Akkaunt (server/ papkasidagi server bilan). state: idle | loading | ready | offline; user: { id, first, last, phone } yoki null
// stale — serverda yangi nashr turibdi, bu oynadagisi eski (socket.js aytadi)
export const useAccount = create(() => ({ state: 'idle', user: null, stale: false }))

const OFF = {
  key: 'offline',
  text: import.meta.env.DEV ? "O'yin serveri ishlamayapti. Yangi terminalda «npm run server» ni ishga tushiring." : "O'yin serveri bilan aloqa yo'q. Birozdan keyin qayta urinib ko'ring.",
}

// Server rad etsa ham, umuman javob bermasa ham bir xil shakldagi xato: { key, text }
export async function api(path, body) {
  let data
  try {
    const res = await fetch(`/api/${path}`, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    data = await res.json()
  } catch {
    throw OFF
  }
  if (data?.error === 'login') useAccount.setState({ user: null }) // sessiya boshqa joyda yopilgan
  if (data?.error) throw { key: data.error, text: data.text }
  return data
}

// Aloqa vaqtincha uzilsa, odam akkauntdan "chiqib qolmaydi": user o'z joyida qoladi
export async function loadMe() {
  if (useAccount.getState().state !== 'ready') useAccount.setState({ state: 'loading' })
  try {
    const { user } = await api('me')
    useAccount.setState({ state: 'ready', user })
  } catch {
    useAccount.setState({ state: 'offline' })
  }
}

export const startAuth = (form) => api('auth/start', form)
export const authStatus = (ticket) => api('auth/status', { ticket })
export const resendCode = (ticket) => api('auth/resend', { ticket })
export async function verifyCode(ticket, code) {
  const { user } = await api('auth/verify', { ticket, code })
  useAccount.setState({ state: 'ready', user })
  return user
}
export async function logout() {
  await api('auth/logout', {})
  useAccount.setState({ user: null })
}
export async function deleteAccount() {
  await api('auth/delete', {})
  useAccount.setState({ user: null })
}

// Oldin kirgan odam o'yinni ochishi bilan onlayn bo'ladi; hech qachon kirmagan bo'lsa, server bezovta qilinmaydi
const KEY = 'uz-tuning-akkaunt'
useAccount.subscribe((s, was) => { if (s.user !== was.user) remember(KEY, { in: !!s.user }) })
export const resume = () => { if (recall(KEY).in) loadMe() }
