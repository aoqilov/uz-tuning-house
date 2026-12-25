# Reja: saytni internetga chiqarish

Holat: 2026-12-25. Kod tayyor va shu kompyuterdagi soxta serverda sinalgan, haqiqiy serverda hali ishga tushirilmagan.
Sayt turi tanlangan: **notijoriy** (8 ta mashina, buyurtma va pulli reklama yo'q). Batafsil qo'llanma — [README.md](README.md).

## Tayyor

- [x] Akkaunt, Telegram kodi, do'stlar, onlayn poyga (2–4 kishi), bitta Wi-Fi'da o'ynash
- [x] Rozilik belgisi va akkauntni o'chirish
- [x] Serverga qo'yish, eski nashrga qaytish, kunlik zaxira va undan tiklash skriptlari

## 1-qadam. Sotib olish va tayyorlash (siz)

- [ ] Server: Toshkent, bo'sh Ubuntu 24.04 yoki yangiroq, 2 yadro, 2 GB xotiradan, root SSH, alohida IPv4
- [ ] Domen
- [ ] Domenning A yozuvi server IP siga qaratildi
- [ ] @BotFather'da yangi bot. O'yinchilar uning nomini ko'radi, shuning uchun chiroyli nom tanlang; u internetga ketadi, hozirgi bot shu kompyuterda qoladi
- [ ] Saytda ko'rinadigan aloqa: Telegram nomi yoki telefon

Chatga yoziladi: IP manzil, domen, aloqa. **Yozilmaydi:** server paroli, bot tokeni.

## 2-qadam. Sozlash (birga)

- [ ] Claude: aloqani `src/data.js` → `SHOP` ga yozadi, `deploy/.env` ni IP va domen bilan tayyorlaydi
- [ ] Siz: yangi bot tokenini `deploy/.env` dagi `TELEGRAM_TOKEN=` ga qo'yasiz
- [ ] Siz: `npm run deploy:setup` ni ishga tushirib, server parolini bir marta yozasiz
- [ ] Claude: chiqqan xatolar bo'lsa, tuzatadi

## 3-qadam. Birinchi nashr (birga)

- [ ] `npm run deploy`
- [ ] Sayt domenda https bilan ochiladi, `www` ham
- [ ] Ro'yxatdan o'tish: kod yangi botdan keladi
- [ ] Do'stingiz o'z uyidan, boshqa internetdan kiradi va birga poyga qilasiz
- [ ] `npm run deploy -- zaxira` nusxani shu kompyuterga yuklaydi
- [ ] Server qayta yoqilganda sayt o'zi ishga tushadi
- [ ] `README.md` dagi "hali sinalmagan" eslatmasi o'chiriladi

## 4-qadam. Ochilgandan keyin

- [ ] Haftada bir marta: `npm run deploy -- zaxira` va `npm run deploy -- holat`
- [ ] Do'stlaringizning kompyuterlarida tezligi qanday, shuni so'rash; kuchsizlarida sekin bo'lsa, grafikani yengillashtirish
- [ ] Yangi nashrni odam kam paytda qo'yish

## Alohida hal qilinadi

- [ ] **Git:** multiplayer va serverga qo'yish kodi faqat shu kompyuterda, git'ga saqlanmagan. Saqlashda Zeekr modeli va xom model papkalari (KIA, NISSAN, …) kirmasin
- [ ] **GitHub ochiq:** `aoqilov/uz-tuning-house` ni hamma ko'ra oladi, unda litsenziyasi noma'lum `ferrari.glb` turibdi. Yo repozitoriyni yopiq qilish, yo faylni olib tashlash kerak
