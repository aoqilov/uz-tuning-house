# DragSpeed42

3D mashina tuning konfiguratori (React Three Fiber + Vite). Foydalanuvchi bilan, izohlarda va hujjatlarda — o'zbekcha (lotin).

## Yangi model kelganda

Foydalanuvchi modellarni bittalab `kiruvchi/` ga tashlaydi va qaysi mashinalarga tushishini aytadi.
- Detal (bamper, qanot, disk…): `detal-qoshish` skill'i
- Butun mashina: `mashina-qoshish` skill'i

## Papkalar

```
kiruvchi/                 foydalanuvchi tashlagan xom fayllar
models/                   asl fayllar: models/<mashina>/, models/parts/<detal>/ (saytga kirmaydi)
public/models/            siqilgan mashinalar
public/parts/<id>.glb     siqilgan detallar
src/parts/list/<id>.json  detal: slot, narx, material rollari, cars → har bir mashinadagi joylashuvi
src/parts/slots.js        detal turlari (SLOTS) va material rollari (ROLES)
src/data.js               mashinalar, ranglar, narxlar, kameralar
src/menu.js               tuning menyusi daraxti (Kuzov, Bo'yoq, Maxsus, Salon, Kuchaytirish); ko'rinishi — src/ui/Tune.jsx
src/ui/Title.jsx, MainMenu.jsx  start ekrani va asosiy menyu (Friends.jsx, Settings.jsx); ekranlar — store.js → screen
src/system.js             tizim talablari (NEEDS), grafika sifati (QUALITY), brauzer xotirasi
server/                   o'yin serveri (Node, SQLite): akkaunt, Telegram bot orqali 6 xonali kod, do'stlar, onlayn holat (WebSocket, live.mjs) va poyga xonalari (rooms.mjs: start va natija serverda); `npm run server` (8787), bitta Wi-Fi uchun `npm run wifi`, tekshirish `npm run server:check`; sozlash va qoidalar — server/README.md. Token faqat server/.env da
deploy/                   internetga chiqarish: `npm run deploy` (avval `npm run deploy -- sinov`), `npm run deploy:setup`; qo'llanma — deploy/README.md, sirlar faqat deploy/.env da
src/licences.js           qaysi mashina internetdagi saytga chiqadi (SITE: uy, notijoriy, tijoriy); yangi mashina shu yerga ham yoziladi
src/net/                  serverga so'rovlar (account.js), doimiy aloqa va server soati (socket.js), do'stlar (friends.js), poyga xonasi va takliflar (room.js), maydonlarni tekshirish (fields.js — server ham shuni ishlatadi); oynalari — src/ui/Account.jsx, Online.jsx, Invite.jsx
src/sound.js              tovush va musiqa (o'z trekingiz — src/music/*.mp3)
src/scene/CarParts.jsx    detallarni mashinaga o'rnatish
src/scene/bodypaint.js    qismlarni alohida bo'yash va vinillar (mashinada: panels, vinylY)
src/scene/popup.js        yashirin faralar: chiroq yonganda ko'tariladi (mashinada: popup)
src/scene/NightStreet.jsx  asosiy muhit "Tungi ko'cha" (fon kamera bilan buriladi; yorug'lik vertex rangida)
src/scene/CityMall.jsx    "Tashkent City" muhiti: savdo markazi maydoni (burilishi NightStreet dagi StreetYaw bilan bir xil)
src/scene/wheels.js       disk modellari (o'lcham chegarasi: mashinaning wheelKit maydoni)
src/scene/TrunkAudio.jsx  yukxona audiosi (BYD)
src/race/                 drag poyga (402/1000 m, 2–4 mashina): tracks.js — trassalar, polosalar, reklama matnlari; Street.jsx — Islom Karimov ko'chasi (karimov.json ← tools/kocha.mjs), buildings.js — undagi binolar, Highway.jsx — kunduzgi Yangi O'zbekiston yo'li (yangi.json ← tools/magistral.mjs; binolari olympic.js, quyosh va yer balandligi day.js), Pass.jsx — Qamchiq dovoni (qamchiq.json va tog' rasmlari ← tools/qamchiq.mjs; tunneli tunnel.js, quyoshi moods.js), Avenue.jsx — yomg'irli Bunyodkor shoh ko'chasi (bunyodkor.json ← tools/bunyodkor.mjs; binolari stadium.js, yorug'lik va nam yo'l wet.js, yomg'ir Rain.jsx, mashinadagi tomchilar drops.js), Track.jsx — eski tungi trassa; sim.js — fizika (sof JS), specs.js — mashina turi/kuchi/vazni (haqiqiy raqamlarga mos: `npm run race:check`), power.js — kuchaytirish, gears.js — kuchni uzatmalarga bo'lish, klass.js — klasslar (D–S, 1000 m vaqtidan), race.js — holat, boshqaruv va klass bo'yicha raqiblar; onlayn: netsim.js — brauzer va server uchun umumiy hisob (tarmoqqa faqat tugmalar boradi), modes.js — xona qoidasi (Erkin, Klass, Teng; server ham ishlatadi), online.js — xona → sahna va raqiblar, Lobby.jsx — xona va natija
tools/nexia.mjs           Nexia 2 modelini tayyorlash: qismlarga ajratish va yengillashtirish (npm run nexia)
tools/leapmotor.mjs       Leapmotor C10 modelini tayyorlash: material va salon qismlarini ajratish (npm run leapmotor)
tools/skyline.mjs         Nissan Skyline R34 modelini tayyorlash: materiallar, tormoz (npm run skyline)
tools/supra.mjs           Toyota Supra A80 modelini tayyorlash: materiallar, bo'yaladigan salon charmi (npm run supra)
tools/rx7.mjs             Mazda RX-7 FD modelini tayyorlash: materiallar, yashirin faralar, tormoz (npm run rx7)
tools/k5.mjs              Kia K5 modelini tayyorlash: begona bo'laklar, rul, ekran (npm run k5)
tools/matiz.mjs           Matiz Best modelini tayyorlash: materiallar, tom va salon qismlari, g'ildirak o'lchami (npm run matiz)
tools/blender/make_spark.py  Chevrolet Spark'ni yig'ish: noldan yasalgan detallar (models/spark/spark-parts.npz) → .blend va sayt modeli (npm run spark)
tools/model/split.mjs     ikkalasining umumiy yordamchisi: modelni bo'laklarga ajratib material berish
tools/usta.mjs            usta paketi: chizma, 1:1 andoza, STL → usta/<detal>/ (npm run usta -- <detal>)
tools/model/              inspect, part:add, part:fit, car:add, model:shot, model:check
```

## Qoidalar

- Koordinatalar: metr, oldi −Z, chap −X, yer y=0.
- Detal qo'shish uchun kod o'zgartirilmaydi, faqat JSON. Umumiy kamchilik bo'lsa vositaning o'zini tuzating.
- "Joyida turibdi" deyishdan oldin `npm run model:shot` rasmini ko'ring va `npm run model:check` ni o'tkazing.
- Vaqtinchalik fayllar `D:\tn-temp` ga (C: disk to'la). Dev server (5173) odatda ishlab turadi, uni to'xtatmang.
- Bir vaqtda boshqa Claude suhbatlari ham shu papkada ishlashi mumkin: faylni butunlay qayta yozmang, aniq joyini o'zgartiring.
