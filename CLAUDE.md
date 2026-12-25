# UZ Tuning House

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
src/friends.js            "Do'stlarim" — hozircha namuna ma'lumot
src/sound.js              tovush va musiqa (o'z trekingiz — src/music/*.mp3)
src/scene/CarParts.jsx    detallarni mashinaga o'rnatish
src/scene/bodypaint.js    qismlarni alohida bo'yash va vinillar (mashinada: panels, vinylY)
src/scene/popup.js        yashirin faralar: chiroq yonganda ko'tariladi (mashinada: popup)
src/scene/NightStreet.jsx  asosiy muhit "Tungi ko'cha" (fon kamera bilan buriladi; yorug'lik vertex rangida)
src/scene/CityMall.jsx    "Tashkent City" muhiti: savdo markazi maydoni (burilishi NightStreet dagi StreetYaw bilan bir xil)
src/scene/wheels.js       disk modellari (o'lcham chegarasi: mashinaning wheelKit maydoni)
src/scene/TrunkAudio.jsx  yukxona audiosi (BYD)
src/race/                 drag poyga (402/1000 m, 2–4 mashina): tracks.js — trassalar, polosalar, reklama matnlari; Street.jsx — Islom Karimov ko'chasi (karimov.json ← tools/kocha.mjs), buildings.js — undagi binolar, Highway.jsx — kunduzgi Yangi O'zbekiston yo'li (yangi.json ← tools/magistral.mjs; binolari olympic.js, quyosh va yer balandligi day.js), Pass.jsx — Qamchiq dovoni (qamchiq.json va tog' rasmlari ← tools/qamchiq.mjs; tunneli tunnel.js, quyoshi moods.js), Avenue.jsx — yomg'irli Bunyodkor shoh ko'chasi (bunyodkor.json ← tools/bunyodkor.mjs; binolari stadium.js, yorug'lik va nam yo'l wet.js, yomg'ir Rain.jsx, mashinadagi tomchilar drops.js), Track.jsx — eski tungi trassa; sim.js — fizika (sof JS), specs.js — mashina turi/kuchi/vazni (haqiqiy raqamlarga mos: `npm run race:check`), power.js — kuchaytirish, gears.js — kuchni uzatmalarga bo'lish, race.js — holat va boshqaruv
tools/nexia.mjs           Nexia 2 modelini tayyorlash: qismlarga ajratish va yengillashtirish (npm run nexia)
tools/leapmotor.mjs       Leapmotor C10 modelini tayyorlash: material va salon qismlarini ajratish (npm run leapmotor)
tools/skyline.mjs         Nissan Skyline R34 modelini tayyorlash: materiallar, tormoz (npm run skyline)
tools/supra.mjs           Toyota Supra A80 modelini tayyorlash: materiallar, bo'yaladigan salon charmi (npm run supra)
tools/rx7.mjs             Mazda RX-7 FD modelini tayyorlash: materiallar, yashirin faralar, tormoz (npm run rx7)
tools/k5.mjs              Kia K5 modelini tayyorlash: begona bo'laklar, rul, ekran (npm run k5)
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
