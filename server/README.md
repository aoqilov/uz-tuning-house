# O'yin serveri

Akkaunt (Telegram bot yuboradigan 6 xonali kod bilan), do'stlar, kim onlaynligi va onlayn poyga (2–4 kishi).
Qo'shimcha dastur kerak emas: Node 24 va uning ichidagi SQLite yetadi.

## Ishga tushirish

O'yin (`npm run dev`) ishlab turganda, ikkinchi terminalda:

```bash
npm run server         # http://localhost:8787
npm run server:check   # hamma qoidani soxta Telegram bilan tekshiradi, internet kerak emas
npm run wifi           # saytni yig'ib, serverni shu Wi-Fi'dagi hammaga ochadi
```

Token yozilmagan bo'lsa server **sinov rejimida** ishlaydi: kod Telegramga bormaydi, o'yin oynasida ko'rinadi.

## Bitta Wi-Fi'da o'ynash

1. `npm run server` ishlab turgan bo'lsa, uni to'xtating (Ctrl + C) va `npm run wifi` ni ishga tushiring.
2. Terminalda `http://192.168.…:8787` ko'rinishidagi manzil chiqadi. Do'stingiz o'z kompyuterida brauzerda shuni ochadi, siz ham.
3. Ikkalangiz akkauntga kirasiz, do'st bo'lasiz, keyin **Do'stlarim → Poygaga chaqirish**.

Manzil ochilmasa: ikkala kompyuter bitta Wi-Fi'dami, Windows xavfsizlik devori Node'ga ruxsat berganmi, router mehmon tarmog'i emasmi — shularni tekshiring.
Bu paytda shu Wi-Fi'dagi har kim saytni ocha oladi, shuning uchun begona (kafe, mehmonxona) tarmog'ida yoqib qoldirmang.
Kod o'zgarsa, `npm run wifi` ni qayta ishga tushiring: sayt o'sha paytda yig'iladi.

## Botni ulash

1. Telegramda [@BotFather](https://t.me/BotFather) ni oching va `/newbot` yozing.
2. Bot nomini yozing (masalan, `DragSpeed42`), keyin `bot` bilan tugaydigan manzilini.
3. BotFather bergan tokenni `server/.env` faylidagi `TELEGRAM_TOKEN=` dan keyin qo'ying va saqlang.
4. Server terminalida Ctrl + C, keyin yana `npm run server`. `Telegram bot ulandi: @…` yozuvi chiqsa, tayyor.

Token — botning paroli: chatga, skrinshotga va git'ga tushmasin (`server/.env` git'ga kirmaydi). Tarqalib ketsa, BotFather'da `/revoke` bilan yangisini oling.
Bitta tokenni ikki joyda birga ishlatib bo'lmaydi: internetdagi serverga va shu kompyuterga alohida bot kerak.

## Kirish qanday ishlaydi

Telegram botga birinchi bo'lib yozishga ruxsat bermaydi, shuning uchun birinchi marta odam botni o'zi ochib, «Raqamni yuborish» ni bosadi.
Bot raqam aynan shu odamniki ekanini tekshiradi. Keyingi safar kod darrov keladi.

| Qoida | Qiymat |
|---|---|
| Kod amal qilishi | 5 daqiqa, bir marta |
| Xato urinish | 5 marta, keyin kod bekor bo'ladi |
| Yangi kod so'rash | 60 soniyada bir |
| Bitta raqamga | soatiga 8 ta, kuniga 20 ta kod |
| Akkauntda qolish | oxirgi kirishdan 90 kun |

Qiymatlar `auth.mjs` → `LIMITS` da.

## Shaxsiy ma'lumotlar

- Ro'yxatdan o'tishda rozilik belgisi shart, vaqti bazada saqlanadi (`users.agreed`). Nimalar saqlanishi — `src/ui/Privacy.jsx`; bazaga yangi maydon qo'shilsa, o'sha matnga ham yozing.
- Multiplayer oynasidagi «Akkauntni o'chirish» akkaunt, sessiyalar, do'stlik yozuvlari va Telegram ulanishini darrov o'chiradi.

## Do'stlar

- Ism bo'yicha qidirish: ism yoki familiyaning boshidan kamida 2 ta harf. Raqam bo'yicha: faqat to'liq raqam.
- Telefon raqami faqat do'stlarga ko'rinadi, begonalarga ism va mashina.
- So'rovni ikkinchi tomon qabul qilsa, do'st bo'lishadi; ikkalasi ham so'rasa — darrov.
- Rad etilgan odam bir haftadan keyin qayta so'ray oladi.
- O'yin ochiq bo'lsa, odam do'stlariga onlayn ko'rinadi. Yopilgach 4–5 soniyada, Wi-Fi birdan uzilsa bir daqiqagacha oflayn bo'ladi.

## Onlayn poyga

- Xonaga faqat do'st chaqira oladi, taklif 60 soniya turadi. Karta va masofani xona egasi tanlaydi; u chiqsa, egalik keyingi odamga o'tadi.
- Mashinalar qoidasini ham xona egasi tanlaydi: **Erkin** (cheklovsiz), **Klass** (masalan C: faqat C va undan sekin klasslar, kuchaytirish hisobga olinadi, nitro hammada kichik ballon) yoki **Teng** (hammaga bitta mashina, zavod holatida). Mos kelmagan mashina bilan tayyor bo'lib ham, start olib ham bo'lmaydi: server tekshiradi.
- Hammada karta va mashinalar yuklanib, mehmonlar «Tayyorman» demaguncha start yo'q. Yashil chiroq vaqtini server aytadi.
- Tarmoqqa mashina o'rni emas, faqat tugmalar yuboriladi. Server poygani o'zi qayta hisoblab, vaqt va o'rinni o'zi chiqaradi: o'yinchi yuborgan natijaga ishonilmaydi.
- Aloqa uzilsa, 15 soniya kutiladi va poyga davom etadi. Birinchi mashina marraga yetgach, qolganlarga 30 soniya beriladi.
- Xonalar faqat xotirada: server qayta ishga tushsa, ochiq xonalar yopiladi, akkaunt va do'stlar qoladi.

Muddatlar `rooms.mjs` → `W` da.

## Internetga chiqarish

Server, domen, https, zaxira nusxa — [deploy/README.md](../deploy/README.md).

## Fayllar

```
index.mjs     ishga tushirish, sozlamalarni .env dan o'qish
app.mjs       HTTP: /api/… so'rovlari va tayyor sayt (dist/)
auth.mjs      ro'yxatdan o'tish, kod, sessiya qoidalari
bot.mjs       botdagi suhbat matnlari
telegram.mjs  Telegram bilan aloqa
friends.mjs   do'stlar: qidirish, so'rov, qabul qilish, o'chirish
live.mjs      ochiq o'yinlar bilan doimiy aloqa (WebSocket): kim onlayn, ro'yxat yangilanishi
rooms.mjs     poyga xonalari: taklif, tayyorlik, start, natija (hisobi — src/race/netsim.js)
db.mjs        baza jadvallari; tuzilish o'zgarsa, STEPS ga qadam qo'shiladi
data/uz.db    baza (git'ga kirmaydi): ism, familiya, telefon, do'stlar, sessiyalar
backup.mjs    bazaning zaxira nusxasi (internetdagi serverda har kecha ishlaydi)
check.mjs     tekshiruv
```
