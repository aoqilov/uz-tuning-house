import { cleanPhone } from '../src/net/fields.js'
import { Refusal } from './auth.mjs'

// Botdagi suhbat. Telegram qoidasi: bot birinchi bo'lib yoza olmaydi, raqamni ham faqat odamning o'zi tugma bilan yuboradi.
const ASK = {
  keyboard: [[{ text: '📱 Raqamni yuborish', request_contact: true }]],
  resize_keyboard: true, one_time_keyboard: true,
}
const HIDE = { remove_keyboard: true }

export const createDialog = ({ auth, tg }) => async (m) => {
  if (m.chat?.type !== 'private' || !m.from) return
  const chat = m.chat.id
  const say = (text, markup) => tg.send(chat, text, markup)

  try {
    if (m.contact) {
      // birovning raqamini (kontaktlar ro'yxatidan) yuborib bo'lmaydi
      const phone = m.contact.user_id === m.from.id && cleanPhone(m.contact.phone_number)
      if (!phone) return say("Bu sizning raqamingiz emas. Pastdagi «📱 Raqamni yuborish» tugmasini bosing.", ASK)
      const r = await auth.botContact(chat, phone)
      if (r === 'already') return say("Kod yuqoridagi xabarda. Uni o'yin oynasiga yozing.", HIDE)
      if (r === 'mismatch') return say(`Telegramdagi raqamingiz ${auth.phoneOf(chat)}, o'yinda esa boshqa raqam yozilgan. O'yinda orqaga qaytib, shu raqamni yozing.`, HIDE)
      if (r === 'linked') return say("Raqamingiz ulandi. Endi o'yinda Multiplayer bo'limiga kiring, kod shu yerga keladi.", HIDE)
      return
    }
    const [, ticket] = /^\/start(?:\s+([\w-]{10,64}))?\s*$/.exec(m.text ?? '') ?? []
    if (!ticket && !/^\/start\b/.test(m.text ?? '')) return say("Bu bot DragSpeed42 o'yiniga kirish kodini yuboradi. Kod olish uchun o'yinda Multiplayer bo'limiga kiring.")
    const r = await auth.botStart(chat, ticket)
    if (r === 'ask') return say("Salom! O'yinga kirish kodini olish uchun pastdagi «📱 Raqamni yuborish» tugmasini bosing.", ASK)
    if (r === 'already') return say("Kod yuqoridagi xabarda. Uni o'yin oynasiga yozing.")
    if (r === 'expired') return say("Bu havola eskirgan. O'yinda Multiplayer bo'limidan qaytadan boshlang.")
    if (r === 'linked') return say(`Raqamingiz ulangan: ${auth.phoneOf(chat)}. Kod kerak bo'lsa, o'yinda Multiplayer bo'limiga kiring.`)
  } catch (e) {
    if (!(e instanceof Refusal)) throw e
    await say(e.message)
  }
}
