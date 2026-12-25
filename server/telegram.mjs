import { setTimeout as sleep } from 'node:timers/promises'

// Telegram Bot API bilan aloqa: yangi xabarlarni o'zi so'rab turadi (long polling), shuning uchun domen va https shart emas.
// Token manzil ichida ketadi — xato matnlarida manzil chiqarilmaydi.
export function createTelegram({ token, api = 'https://api.telegram.org', log = console.log, pause = 1000 }) {
  const stop = new AbortController()
  const tg = { username: null, onMessage: null, send, start, stop: () => stop.abort() }

  async function call(method, body = {}, ms = 15_000) {
    const res = await fetch(`${api}/bot${token}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.any([stop.signal, AbortSignal.timeout(ms)]),
    })
    const data = await res.json()
    if (data.ok) return data.result
    throw Object.assign(new Error(data.description), { code: data.error_code, wait: data.parameters?.retry_after })
  }

  // 'ok' | 'blocked' (odam botni to'xtatgan) | 'fail'
  async function send(chat, text, markup) {
    try {
      await call('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', ...(markup && { reply_markup: markup }) })
      return 'ok'
    } catch (e) {
      if (e.code === 403 || (e.code === 400 && /chat not found/i.test(e.message))) return 'blocked'
      if (!stop.signal.aborted) log(`Telegram: xabar yuborilmadi (${e.code ?? e.cause?.code ?? e.name})`)
      return 'fail'
    }
  }

  async function start() {
    let offset = 0
    let wait = pause
    let said = ''
    while (!stop.signal.aborted) {
      try {
        if (!tg.username) {
          const me = await call('getMe')
          await call('deleteWebhook')
          tg.username = me.username
          log(`Telegram bot ulandi: @${me.username}`)
        }
        const list = await call('getUpdates', { offset, timeout: 50, allowed_updates: ['message'] }, 65_000)
        wait = pause
        said = ''
        for (const u of list) {
          offset = u.update_id + 1
          // bitta xabardagi xato qolganlarini to'xtatmasin
          if (u.message) await tg.onMessage?.(u.message).catch((e) => log(`Telegram: xabarga javob berishda xato (${e.message})`))
        }
      } catch (e) {
        if (stop.signal.aborted) return
        if (e.code === 401 || e.code === 404) {
          tg.username = null
          log("Telegram: token noto'g'ri. server/.env dagi TELEGRAM_TOKEN ni tekshirib, serverni qayta ishga tushiring.")
          return
        }
        const why = e.code === 409 ? 'shu bot boshqa joyda ham ishlab turibdi, bittasini to\'xtating' : `aloqa yo'q (${e.code ?? e.cause?.code ?? e.name})`
        if (why !== said) log(`Telegram: ${(said = why)}. Qayta urinaman.`)
        await sleep(e.wait ? e.wait * 1000 : wait, null, { signal: stop.signal }).catch(() => {})
        wait = Math.min(wait * 2, 30_000)
      }
    }
  }
  return tg
}
