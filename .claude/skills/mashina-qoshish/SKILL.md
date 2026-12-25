---
name: mashina-qoshish
description: Saytga yangi mashinaning 3D modelini qo'shish (Cobalt, Gentra, Nexia, Lacetti, Spark, Damas va boshqalar). Foydalanuvchi butun mashina modelini tashlasa yoki "shu mashinani qo'sh" desa ishlating. Alohida detal uchun — detal-qoshish.
---

# Mashina qo'shish

Foydalanuvchiga o'zbekcha javob bering. `.zip` ni `kiruvchi/` ichida yangi bo'sh papkaga oching, ichidagi dasturlarni ishga tushirmang.

1. **Tekshirish:** `npm run model:inspect -- "kiruvchi/fayl.glb"`. Material va node nomlari, qismlar ajratilganmi, litsenziya.
2. **Siqish:** `npm run car:add -- "kiruvchi/fayl.glb" --id cobalt --uzunlik 4.479` (haqiqiy zavod uzunligi, metr).
   Asl fayl `models/<id>/` da saqlanadi, saytdagisi `public/models/<id>.glb`. 7 MB va 400 ming uchburchakdan oshmasin.
   Kuzovi bitta bo'lak yoki juda og'ir bo'lsa — avval alohida skript bilan ajratiladi: namuna `tools/nexia.mjs` (bo'lak o'rni va o'lchamiga qarab material).
3. **Sozlama:** buyruq chiqargan namunani `src/data.js` ga yozing, `CARS` dagi "3D MODEL KERAK" qatorini shunga almashtiring.
   Namuna sifatida `MALIBU` ga qarang. Taxmin qilingan nomlarni tekshiring.
   Poyga uchun kuchi, vazni va uzatmalarini `src/race/specs.js` ga qo'shing (yozilmasa umumiy qiymat ishlatiladi): turi (`kind`)
   va haqiqiy sinov raqami (`real`) bilan. `eff` ni `npm run race:check` 0 xato berguncha moslang.
   Klassi (D–S) 1000 m vaqtidan o'zi chiqadi: to'g'riligini ko'rib, `tools/race-check.mjs` → `AGREED` ga yozing.
4. **Suratga olish** (`model:shot` ni bittalab ishga tushiring: 3 ta sahifa birga ochilsa, yuklanish cho'zilib surat chiqmaydi)**:** `npm run model:shot -- --car cobalt --view home,part_side,part_rear,plate,plate_rear,interior --set '{"paint":"#b5121b"}'`,
   chiqqan rasmni Read bilan ko'ring. Tekshiring:
   - oldi to'g'ri tomondami (`normalize.flip`), g'ildiraklar yerdami va to'rttasi ham aylanish markazidami;
   - bo'yoq faqat kuzovga tushganmi; oyna, fara, orqa chiroq to'g'ri topilganmi; asl nomer yashiringanmi;
   - nomerlar joyidami (`plates`), kamera burchaklari (`views`);
   - podveska: `--set '{"drop":5,"camber":4}'`.
5. **Detallar:** `npm run model:check` universal detallardan qaysi biri moslanmaganini aytadi.
   Har biriga `npm run part:fit -- <id> --cars cobalt`, keyin `detal-qoshish` skill'idagi 4-bosqich.
6. **Disk va bo'yoq:** `MALIBU` dagidek `wheelKit` (disk/balon chegaralari, arkani o'lchab), `panels` (kapot, tom, ko'zgu joylari) va `vinylY` ni yozing,
   suratda tekshiring: `--set '{"rimModel":"ysplit","vinyl":"center","panels":{"hood":"carbon"}}'`.
7. **Litsenziya:** `src/licences.js` ga mashina id si va turini yozing (`by`, `nc`, noma'lum bo'lsa `yoq`): internetdagi saytga chiqishi shunga bog'liq.
8. **Yakun:** `npx vite build --outDir D:/tn-temp/dist-parts --emptyOutDir`, README → "Modellar va litsenziyalar" ga qator.

Hozircha faqat BYD'da bor va kontur/o'lchamlari unga xos: ochiladigan eshiklar (`doors`), tiniq salon (`cabin`), rul shakllari (`steer`), yukxona audiosi (`audio`).
Bularni boshqa mashinaga o'z-o'zidan yoqmang; kerak bo'lsa alohida ish sifatida taklif qiling.
