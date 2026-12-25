import { SHOP } from '../data'

// Shaxsiy ma'lumotlar haqida: ro'yxatdan o'tishda va Multiplayer oynasida ochiladi.
// Bazaga yangi maydon qo'shilsa (server/db.mjs), shu matnga ham yoziladi.
export function Privacy({ onBack }) {
  const contact = [SHOP.telegram && `Telegram @${SHOP.telegram}`, SHOP.phone].filter(Boolean).join(', ')
  return (
    <div className="ac-info">
      <h2 id="ac-t">Ma'lumotlaringiz</h2>
      <dl>
        <dt>Nima saqlanadi</dt>
        <dd>Ism, familiya, telefon raqami, kod yuboriladigan Telegram suhbati, do'stlaringiz, oxirgi mashinangiz, ro'yxatdan o'tgan va oxirgi kirgan vaqtingiz.</dd>
        <dt>Nima uchun</dt>
        <dd>Akkauntga kirish, do'stlarni topish va birga poyga qilish uchun. Reklamaga ishlatilmaydi, boshqalarga berilmaydi.</dd>
        <dt>Kim ko'radi</dt>
        <dd>Ismingiz va mashinangizni hamma o'yinchilar, telefon raqamingiz va onlayn ekaningizni faqat do'stlaringiz.</dd>
        <dt>Boshqa xizmatlar</dt>
        <dd>Kirish kodi Telegram orqali yuboriladi, saytning harflari Google serveridan yuklanadi.</dd>
        <dt>O'chirish</dt>
        <dd>Multiplayer oynasidagi «Akkauntni o'chirish» hammasini darrov o'chiradi. Zaxira nusxalarda yana 14 kungacha turadi.</dd>
        {contact && <><dt>Savollar</dt><dd>{contact}</dd></>}
      </dl>
      <div className="tn-buttons"><button type="button" className="main" autoFocus onClick={onBack}>Tushunarli</button></div>
    </div>
  )
}
