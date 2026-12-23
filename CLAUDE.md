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
src/scene/CarParts.jsx    detallarni mashinaga o'rnatish
tools/model/              inspect, part:add, part:fit, car:add, model:shot, model:check
```

## Qoidalar

- Koordinatalar: metr, oldi −Z, chap −X, yer y=0.
- Detal qo'shish uchun kod o'zgartirilmaydi, faqat JSON. Umumiy kamchilik bo'lsa vositaning o'zini tuzating.
- "Joyida turibdi" deyishdan oldin `npm run model:shot` rasmini ko'ring va `npm run model:check` ni o'tkazing.
- Vaqtinchalik fayllar `D:\tn-temp` ga (C: disk to'la). Dev server (5173) odatda ishlab turadi, uni to'xtatmang.
- Bir vaqtda boshqa Claude suhbatlari ham shu papkada ishlashi mumkin: faylni butunlay qayta yozmang, aniq joyini o'zgartiring.
