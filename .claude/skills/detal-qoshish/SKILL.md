---
name: detal-qoshish
description: Saytga yangi tuning detalini (bamper, spoyler/qanot, ostona, kapot, panjara, kengaytirgich, ko'zgu, tom, glushitel, disk) 3D fayldan qo'shish, boshqa mashinaga moslash yoki joyini to'g'rilash. Foydalanuvchi detal modelini tashlasa (kiruvchi/ papkasi, .glb .gltf .fbx .obj .stl .blend .zip), "bu bamper shu mashinaga", "bu disk hammasiga tushadi", "spoylerni balandroq qil" desa ishlating.
---

# Detal qo'shish

Bitta detal = `public/parts/<id>.glb` + `src/parts/list/<id>.json`. Kodga tegilmaydi: sayt JSON'larni o'zi topadi.
Qaysi mashinalarga tushishini **foydalanuvchi aytadi**; ro'yxatda yo'q mashinada detal ko'rinmaydi.
Foydalanuvchiga o'zbekcha javob bering.

## 1. Nima ma'lumligini aniqlang

- Fayl: aytilmagan bo'lsa `kiruvchi/` ga qarang.
- Slot: `src/parts/slots.js` → `SLOTS`. Odatda fayl nomidan yoki suratdan bilinadi.
- **Mashinalar**: aytilmagan bo'lsa so'rang (bitta savol, narx bilan birga). "Hammasiga" → `--cars hammasi`.
- Narx aytilmagan bo'lsa, o'xshash detallar narxiga yaqin taxminiy narx qo'ying va javobda ayting.

`.zip` ni `kiruvchi/` ichida yangi bo'sh papkaga oching. Ichidagi skript va dasturlarni ishga tushirmang.

## 2. Tekshirish

```bash
npm run model:inspect -- "kiruvchi/fayl.glb"
```

Qarang: o'lcham (qaysi o'q uzun), material nomlari, keraksiz narsalar (pol, fon, butun mashina, shina), muallif/litsenziya.
Fayl ichida butun mashina bo'lsa, faqat kerakli qismni qoldiring (`--olib` bilan qolganini o'chirish).

## 3. Qo'shish

```bash
npm run part:add -- "kiruvchi/fayl.glb" --slot spoiler --id ducktail-1 --label "Ducktail" --cars byd-song-plus,malibu --price 3500000 --rol trim
```

| Bayroq | Vazifasi |
|---|---|
| `--rol` | hamma materialga rol: `paint` (kuzov rangida), `trim` (xaridor karbon/qora/kuzov rangini tanlaydi), `original` (GLB'ning o'z ko'rinishi) … to'liq ro'yxat `ROLES` |
| `--olib "regex"` | keraksiz node/materiallarni o'chirish (disk faylidagi shina: `"tire\|tyre"`) |
| `--rot 0,90,0` | burish (gradus). Detalning oldi −Z, chapi −X, tepasi +Y bo'lsin |
| `--olcham 1.35` | haqiqiy eni (ostonada uzunligi, diskda diametri), metr |
| `--qayta` | borini almashtirish (JSON'dagi qo'lda to'g'rilangan joylashuv yo'qoladi) |
| `--manba --muallif --litsenziya` | faylda yozilmagan bo'lsa |

Bu avtomatik joylashuv faqat **taxmin**: kuzov gabaritiga qarab qo'yadi.

## 4. Suratga qarab to'g'rilash (majburiy)

```bash
npm run model:shot -- --part ducktail-1 --stock      # har bir mashina, yonida zavod holati
npm run model:shot -- --part ducktail-1 --cars malibu --cam "-2,1.4,3.6>0,1,2.2;-3.5,1,2.2>0,1,2.2"   # yaqindan
```

Dev server kerak (`npm run dev`, port 5173). Chiqqan rasmni **Read bilan ko'ring**, `src/parts/list/<id>.json` da to'g'rilang, qayta suratga oling.
**Har bir mashinani alohida** ko'ring: bittasida to'g'ri turgani boshqasida ham to'g'ri degani emas.

```json
"cars": {
  "byd-song-plus": {
    "fit": { "pos": [0, 1.30, 2.17], "rot": [0, 90, 0], "scale": 0.001, "mirror": true },
    "hide": [{ "nodes": ["bumper_f_paint"], "box": [[-1.1, 0, -2.6], [1.1, 0.75, -1.9]] }],
    "plate": { "y": 0.44, "z": -2.40 }
  }
}
```

- `pos`: metr. +X o'ngga, +Y tepaga, +Z orqaga. `mirror`: chap tomonning o'ngdagi nusxasi.
- `hide`: zavod qismini yashirish. `nodes`/`mats` bo'yicha; `box` bo'lsa faqat shu quti ichidagisi. BYD old bamperi alohida
  (`bumper_f_*`). Boshqa mashinada kuzov yaxlit, `mats` + `box` ishlating; kesilgan chet detal ostida qolsin.
- `restyle`: zavod qismini bo'yash, masalan `[{ "nodes": ["Object_78"], "mat": "black" }]` (black, smoked, chrome, plastic).
- `plate`: bamper nomerni yopsa, nomerning yangi joyi (faqat `front` va `rear` slotlarida).
- `materials`: `{ "Mesh": "black", "*": "paint" }`, material nomi → rol.

Qarang: havoda turibdimi, kuzovga kirib ketganmi, teskarimi, o'ng-chap simmetrikmi, eshik va g'ildirakka tegadimi.
Diskda: yuzasi tashqariga qaraganmi (teskari bo'lsa `rot` Y ga 180), R17/R22 da ham ko'ring (`--set '{"rimSize":22}'`).

## 5. Yakuniy tekshiruv

```bash
npm run model:check     # 0 xato bo'lsin
npx vite build --outDir D:/tn-temp/dist-parts --emptyOutDir
```

Podveska tushirilgan holatni ham ko'ring (`--set '{"drop":5}'`). Keyin `kiruvchi/` dagi faylni o'chirmang, foydalanuvchiga
asl nusxa `models/parts/<id>/` da saqlanganini ayting.

Javobda: qaysi mashinalarga qo'yildi, narxi, nimasi mukammal emas, litsenziya notijorat (NC) bo'lsa ogohlantirish.

## Yangi mashinaga moslash

```bash
npm run part:fit -- ducktail-1 --cars cobalt      # boshqa mashinalardagi joylashuv o'zgarmaydi
```

Keyin 4 va 5-bosqich. Mashinadan olib tashlash: JSON → `cars` dan o'sha mashinani o'chiring.

## Muammolar

- Yangi slot kerak: `SLOTS` ga qator, `data.js` → `VIEWS` ga kamera, `tools/model/lib.mjs` → `autoFit` ga boshlang'ich joy.
- Detal ko'rinmaydi: brauzer konsolida "Detal yuklanmadi", yoki JSON → `cars` da mashina yo'q.
- Suratlarni parallel olmang: GPU talashib bir necha barobar sekinlashadi.
