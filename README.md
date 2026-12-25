# DragSpeed42 — 3D tuning va drag poyga (demo)

React Three Fiber asosidagi mashina tuning demo: bo'yoq (yaltiroq, metallik, mat, perlamutr, xameleon), disklar, old bamper to'plamlari, tonirovka, podveska (pasaytirish, camber, kenglik), neon, salon, rul, so'mdagi smeta, o'yindagidek tuning menyusi (ovoz va musiqa bilan), foto rejim, o'yindagidek start ekrani va asosiy menyu (Mashina tanlash, Drag poyga, Multiplayer, Tuning, Do'stlarim, Sozlamalar, Chiqish), klasslarga (D–S) ajratilgan "Mashina tanlash" ekrani, olti xil muhit (tungi ko'cha, Underground zali, neon garaj, uy garaji, studiya, shom) va havola orqali ulashish.

## Ishga tushirish

```bash
npm install
npm run dev      # http://localhost:5173
npm run wifi     # bitta Wi-Fi'da do'st bilan o'ynash: saytni yig'adi va manzilini aytadi (server/README.md)
npm run server   # akkaunt va Telegram bot serveri, "Multiplayer" uchun (alohida terminalda; server/README.md)
npm run build    # production build → dist/
```

Internetga chiqarish (server, domen, https, zaxira): [deploy/README.md](deploy/README.md).

## Tuzilma

```
public/models/      GLB mashina modellari (+ soya teksturasi)
public/draco/       Draco dekoder (siqilgan GLB uchun, internet kerak emas)
src/data.js         Mashinalar, ranglar, narxlar, kamera burchaklari
src/store.js        Holat (zustand) + URL orqali ulashish
src/scene/Car.jsx   Modelni yuklash, materiallar, podveska, neon, faralar
src/scene/glass.js  Oyna va chiroq qopqoqlari (three.js "transmission" o'rniga — pastdagi "Tezlik" bo'limi)
src/scene/optimize.js  Chizishni yengillashtirish: mayda qismlarni yig'ish, salon qatlami
src/scene/CabinDetail.jsx, cabin.js  BYD salonining tiniq detallari (ekran, deflektor, selektor, eshiklar)
src/scene/salon.js  Salon zonalarini bo'yash shaderi
src/scene/Garage.jsx  Muhitlar: yorug'lik (Lightformer), aks ettiruvchi pol, neon fon, shift, logo, pol belgilari
src/scene/HomeGarage.jsx  "Uy garaji" xonasi — devorlar, rolstavni, ish stoli, javon (hammasi kodda)
src/scene/UndergroundHall.jsx  "Underground" zali — podium, ustunlar, katakli pol, shinalar (hammasi kodda)
src/ui/Title.jsx    Start ekrani: tizim talablari (ro'yxati — src/system.js → NEEDS) va START; modellar shu paytda yuklanadi
src/ui/MainMenu.jsx  Asosiy menyu; bo'limlari — Online.jsx, Friends.jsx, Settings.jsx
src/ui/Account.jsx  Ro'yxatdan o'tish va kirish oynasi (Telegramdagi kod bilan); so'rovlari — src/net/account.js
server/             O'yin serveri: akkaunt, Telegram bot, do'stlar, poyga xonalari, baza (server/README.md)
src/net/socket.js   Server bilan doimiy aloqa (WebSocket) va server soati: o'yin ochiq bo'lsa — odam onlayn
src/net/friends.js  Do'stlar ro'yxati
src/net/room.js     Poyga xonasi va takliflar; sahna bilan bog'lanishi — src/race/online.js, oynalari — src/race/Lobby.jsx, src/ui/Invite.jsx
src/system.js       Videokartani aniqlash, grafika sifati darajalari (QUALITY), brauzer xotirasi
src/scene/Mirror.jsx  Aks ettiruvchi pol ("Past" sifatda aks o'chadi)
src/ui/CarSelect.jsx  "Mashina tanlash" ekrani
src/scene/Scene.jsx   Canvas, kamera animatsiyasi, Bloom/ToneMapping
src/ui/Hud.jsx      Interfeys (menyu, panellar, statlar, smeta)
src/ui/Order.jsx    Buyurtma varag'i (PDF, Telegram, nusxalash); do'kon telefoni va Telegrami — data.js → SHOP
tools/split-bumper.mjs  Old bamperni kuzovdan ajratish (gltf-transform, Blender'siz)
tools/blender/      Blender skriptlari (salonni zonalarga ajratish, bamper to'plamlari)
```

## Sketchfab modelini qo'shish (Blender'siz)

BYD Song Plus shu yo'l bilan qo'shilgan:

1. Sketchfab'dan **GLB (2k)** yuklab, `models/` papkasiga qo'ying (asl fayl — git'ga kirmaydi).
2. Siqish (nomlar va qismlar saqlanadi): `npm run optimize:byd` (boshqa model uchun shu buyruqni nusxalang).
   28 MB → 2 MB (Draco geometriya + WebP teksturalar). BYD uchun buyruq avval old bamperni kuzovdan ajratadi
   (pastdagi "Old bamper to'plamlari" bo'limiga qarang).
3. `src/data.js` → `CARS` ga konfiguratsiya qo'shing. Qismlarni **material nomi** bo'yicha ko'rsatish mumkin:
   ```js
   parts: { body: { mats: ['CarPaint'] }, rims: { mats: ['Chrome_Rim'] }, glass: { nodes: [/^f_glss_\d+$/] } }
   normalize: { length: 4.775, flip: true }   // masshtab (metr) va yo'nalish avtomatik to'g'rilanadi
   wheels: { split: ['tire', 'Chrome_Rim', ...], hub: 'tire' } // 4 g'ildirak bitta mesh'da bo'lsa
   ```
   Material va node nomlarini bilish uchun modelni https://gltf.report da ochib ko'ring.

Havola bilan to'g'ridan-to'g'ri ochish: `?mashina=ferrari&bolim=interior/seats` (yo'l — `src/menu.js` dagi id'lar), aniq kamera burchagi bilan: `?bolim=interior&kamera=salon_doors`.

## Salon zonalari (Blender)

BYD modelida butun salon bitta 512 px tekstura atlasidagi bitta mesh edi. Uni Blender skripti
**10 ta zonaga** ajratadi va har birini alohida bo'yash mumkin bo'ladi:

| Zona | Nima kiradi |
|---|---|
| `seats` (+ `inserts`) | o'rindiqlar, bosh tayanchlari; och o'rtasi alohida rang (shader qatlami) |
| `dash` | old panel: ust, old yuza, pastki qism, asboblar qopqog'i |
| `doors` | eshik panellari (yon devorlar) |
| `console` | markaziy konsol, tirsaktayanch |
| `steering` | rul (saytda o'rniga alohida model qo'yiladi — "Rul" bo'limiga qarang) |
| `headliner` | shift va ustunlar |
| `floor` | pol gilami, yukxona |
| `trim` | bezak chizig'i, deflektorlar |
| `screens`, `misc` | ekranlar (nur chiqaradi), ko'zgu/rul ustuni — o'zgarmaydi |

```bash
npm run salon:byd   # Blender (oynasiz) → models/byd-salon-raw.glb + models/byd-salon.blend → public/models/byd-seal-u-salon.glb (~585 KB)
```

### O'rindiqlar — alohida 2048 px tekstura (`hd=seats:2048`)

Atlasda o'rindiqlarga ~512×200 px tegadi, yaqindan qaraganda xira va JPEG bloklari ko'rinadi. Skript o'rindiq
zonasiga alohida tekstura yasaydi:

1. Choklardagi takror vertekslar birlashtiriladi (asl normallar qaytariladi, yorug'likda dog' chiqmaydi), UV orollari
   butun 2048² maydonga qayta joylanadi — piksel zichligi ~4.6 barobar.
2. Atlas Cycles bilan yangi UV'ga "bake" qilinadi (bikubik).
3. Tozalash: guided filter (JPEG shovqini/bloklari silliqlanadi, chegaralar saqlanadi), tikuv chiziqlari DoG bilan
   qayta chuqurlashtiriladi, yengil keskinlashtirish.
4. **Alfa kanal = och qatlam niqobi** (`0.5 + 0.5·niqob`, silliqlangan). Shader `uMaskA` bilan niqobni pikseldan emas,
   alfadan oladi — bo'yalganda vstavka/yon qism chegarasi bloklarga bo'linmaydi. `refBase/refLight` shu niqob bo'yicha
   qayta hisoblanadi, `uvScale` (1 UV birligi necha metr) yoziladi.
5. Saytda charm donachalari — kodda yasalgan normal xarita (`salon.js` → `leatherNormal`, `GRAIN_MM`), teksturaga
   "chizilmaydi", yorug'likka javob beradi.

Boshqa zona uchun: `hd=seats:2048,doors:1024`. Siqish tartibi muhim: avval `gltf-transform webp --quality 92`, keyin
`optimize --texture-compress false` (aksincha qilinsa Draco tushib qoladi, standart WebP sifati esa teksturani xiralashtiradi).
Manba atlasi baribir 512 px — yangi detal (masalan, haqiqiy charm teshikchalari) kerak bo'lsa, `models/byd-seats-2048.png`
ni qo'lda yoki AI-upscale bilan qayta chizib, Blender'da `int_seats_hd` materialiga qo'yish mumkin.

- Skript `tools/blender/split_byd_interior.py` meshni bo'laklarga (loose parts) va UV orollariga ajratadi, keyin
  joylashuv/normal/UV hududi bo'yicha zonalarni aniqlaydi. Qoidalar fayl ichida — boshqa model uchun shularni o'zgartirasiz.
- Har bir zonaga tekstura o'rtacha yorqinligi (`refBase`, `refLight`) yoziladi. Saytdagi shader rangni shu nisbatda
  qo'llaydi, shuning uchun choklar, burmalar va teshikchalar bo'yalganda ham saqlanadi.
- Tekshirish uchun rangli rasmlar: skriptga `render=papka` argumentini qo'shing.
- Qo'lda tuzatish: `models/byd-salon.blend` ni oching, **SALON** kolleksiyasidagi `int_*` obyektlar orasida
  yuzalarni ko'chiring (Edit Mode → P → Selection, keyin Ctrl+J). Keyin faqat shu obyektlarni tanlab,
  glTF (+Y up, "Custom Properties" yoqilgan) qilib `models/byd-salon-raw.glb` ga eksport qiling va `npm run optimize:byd-salon`.
- Blender topilmasa: `BLENDER` muhit o'zgaruvchisiga `blender.exe` yo'lini yozing.

Yangi zona yoki rang qo'shish: `src/data.js` → `SALON_ZONES`, `SALON_COLORS`, `SALON_PRESETS`, mashinaning `zones`
va `views.salon_*` (kamera).

## Tiniq salon (BYD)

Modeldagi salon 512 px rasm bilan qoplangan, shuning uchun ekran, tugmalar va deflektorlar xira edi. Endi ular kodda
yasaladi (`src/scene/cabin.js` — chizma va materiallar, `CabinDetail.jsx` — geometriya, `doors.js` — hajmli eshik panellari): markaziy ekran, asboblar paneli,
deflektor, kristall selektor, stakan joylari, rul tugmalari, eshik paneli, tirsaklik tikuvi. Yo'lovchi oldidagi nurli
chiziqlar ambient rangida yonadi. Ko'rinish uchun mo'ljal — haqiqiy BYD Seal U saloni; begona model yoki uning rasmi ishlatilmagan.

- `src/data.js` → mashinaning `cabin` ro'yxati: shu zonalarning zavod rangi `zoneStock` dan bo'yaladi.
- Yangi zonalar: `lower` (panelning pastki yarmi, konsol yonlari, eshikning och qismi), `piping` (kant va tikuv).
  Panel va konsol yuklashda bo'laklarga ajratiladi (`Car.jsx` → `prepareCabin`).

### O'rindiqlar

Modeldagi o'rindiqlar yashiriladi, o'rniga kodda yasalgan hajmli o'rindiqlar qo'yiladi: `src/scene/seatGeometry.js` (yostiqlar shakli —
`FRONT`, `REAR`, `MIDDLE`; choklar, kant, tikuv yo'llari), `Seats.jsx` (sahna, asos, kamar qulfi). O'lchamlar asl modeldan olingan.
Eski tekstura (`byd-seats.webp`, `npm run seats:byd`) endi saytda ishlatilmaydi.

### Qoplama materiallari

Charm, nappa, teshikli charm, romb tikuv, alkantara, timsoh, mato, karbon — har bir zonaga alohida tanlanadi (`build.salonMat`).
Teksturalar `src/scene/surfaces.js` da kodda yasaladi (relyef, rang, yaltiroqlik; o'lchami millimetrda).
Yangi material: `surfaces.js` → `DEFS` ga yozuv, `src/data.js` → `SALON_MATS` ga nom va narx ulushi (`k`). Zavod materiali — `MAT_STOCK`.
Boshqa mashinada yoqish uchun `salonMats: true` yetarli emas: mesh'larda metrdagi UV va `surfaceLayer` kerak.

## Rul (BYD)

Asl rul yashirilib, o'rniga kodda yasalgan yangi model qo'yiladi. "Salon → Rul" bo'limida almashadi: tayyor uslublar,
ushlagich rangi va materiali, ustki qism (rang, material), tikuv, «soat 12» belgisi, kegaylar, emblema halqasi, uzatma lepestkalari.

```bash
npm run steering:byd   # tools/blender/make_byd_steering.py → models/byd-steering.blend → public/models/byd-steering.glb (~550 KB)
```

- Shakl: skriptdagi `R_OUT`, `FLAT` (pastki tekis qism), `tube_axes` (yo'g'onlik), `zone_raw` (charm chegaralari), `outline` (kegaylar).
- Tanlovlar va narxlar: `src/steering.js`. Materiallar: `src/scene/SteeringWheel.jsx` (mesh nomi — rol, masalan `steer_trim`).
- Joyi va qiyaligi: `src/data.js` → mashinaning `steer`. Bu maydon yo'q mashinada rul sozlamalari ko'rinmaydi.

## Ochiladigan eshiklar (BYD)

«Eshiklar» tugmasi to'rttalasini, eshik ustiga bosish esa bittasini ochadi/yopadi. Modelda kuzov yaxlit bo'lgani uchun
`src/scene/hinges.js` yuklashda uni eshik konturi (`FRONT`, `REAR` — yon ko'rinish, metr) bo'ylab kesadi, oyna, ko'zgu va
tutqichni butunicha eshikka o'tkazadi, eshik qalinligi, o'yiq, ostona va ustunni qo'shadi. Kontur faqat shu modelga mos.

## Old bamper to'plamlari

Mo'ljal — `reference-model-byd/` dagi chizma. "Bamper" bo'limida uch variant:

| To'plam | Nima o'zgaradi |
|---|---|
| Standart | zavod bamperi |
| Sport lab | bamper ostiga yupqa splitter (lab) |
| Sport GT | katta splitter; panjara plastinkalari, havo olgich tishlari va pastki himoya qora, xrom — qoraytirilgan; yon havo olgichlarda DRL (yuqori tish ustida gorizontal, pastki qirra bo'ylab qiya) |

Splitter qoplamasi: karbon (kodda chizilgan 2×2 twill), qora yaltiroq yoki kuzov rangida (rang va qoplama kuzovga ergashadi).
DRL «Faralar» tugmasi bilan birga yonadi.

**1. Bamperni kuzovdan ajratish** — `tools/split-bumper.mjs` (`npm run optimize:byd` ichida ishlaydi). Modelda kuzov
bo'yog'i oldidan orqasigacha bitta mesh, shuning uchun bamper hududidagi (faralar ostidan, g'ildirak arkasidan oldinda)
uchburchaklar alohida node'larga ko'chiriladi: `bumper_f_paint`, `bumper_f_blades` (panjaradagi kuzov rangli plastinkalar),
`bumper_f_fins` (havo olgich tishlari), `bumper_f_<Material>`. Mayda qismlar keskin qirralar bo'yicha topiladi;
qutilarni boshqa model uchun tanlashda `DEBUG=1` yordam beradi. Qolgan hamma narsa o'zgarmaydi.

**2. To'plam detallari** — `npm run kits:byd` (Blender, `tools/blender/make_byd_kits.py`). Detallar bamper yuzasidan
nurlar bilan o'lchab yasaladi (pastki qirra, burchak, havo olgich qirralari), shuning uchun aynan joyiga tushadi.
Natija: `public/models/byd-kits.glb` (~40 KB), ildizida `kit_lip` va `kit_gt` guruhlari. Material nomi — rol:
`kit_trim` (tanlangan qoplama), `kit_black`, `kit_drl`. Tekshiruv rasmlari: buyruqqa `render=papka` qo'shing.

**3. Saytda** — `src/data.js` → mashinaning `kits` (fayl, to'plam guruhi, `restyle`: zavod qismlariga qora/qoraytirilgan
material), `FRONT_KITS` (nomi, narxi), `KIT_TRIMS`. To'plam fayli bo'lim ochilganda oldindan yuklanadi.
Yangi to'plam: skriptga `kit_<nom>` guruhini qo'shing → `kits.front` ga yozing → `FRONT_KITS` ga nom va narx.
Hozirgi ikkala to'plam zavod bamperi ustiga qo'yiladi. Bamperni butunlay almashtiradigan to'plam (masalan, dizayner
qo'lda yasagani) uchun `bumper_f_*` qismlarini yashirish qo'shilishi kerak — bu hali yo'q.

## Disk modellari va balon o'lchami (hamma mashina)

`src/scene/wheels.js` — disklar kodda yasaladi (GLB kerak emas), rangi "Disk rangi" bo'limidan olinadi.
- Yangi model: `DESIGNS` ga shakl (`spoke`, `lathe` yordamida), `src/data.js` → `RIM_MODELS` ga nom va narx. Tugmadagi rasm o'zi chiziladi.
- O'lcham chegaralari har mashinada o'ziniki: `src/data.js` → `wheelKit`. Balon kattalashsa, kuzov radius farqicha ko'tariladi.
- `rimSize` va `tireD` da 0 — shu mashinaning zavod o'lchami.
- Yangi mashinada arkani o'lchab, `wheelKit` ga chegaralar va mesh nomlarini yozing.

## Qo'shimcha detallar (tayyor 3D modellardan)

Fayl `kiruvchi/` ga tashlanadi, vosita uni siqib, mashinaga moslaydi. Kod o'zgarmaydi: `public/parts/<id>.glb` + `src/parts/list/<id>.json`.
Bitta detal bir nechta mashinaga tushishi mumkin, har birida o'z joylashuvi bo'ladi (`cars`). Ro'yxatda yo'q mashinada ko'rinmaydi.

```bash
npm run model:inspect -- fayl.glb                       # ichida nima bor
npm run part:add -- fayl.glb --slot spoiler --id nomi --label "Nomi" --cars hammasi --price 3500000 --rol trim
npm run part:fit -- nomi --cars cobalt                  # keyin qo'shilgan mashinaga moslash
npm run model:shot -- --part nomi --stock               # suratga olib solishtirish (dev server kerak)
npm run model:check                                     # hamma detalni tekshirish
npm run car:add -- fayl.glb --id cobalt --uzunlik 4.479 # yangi mashina
```

To'liq tartib: `.claude/skills/detal-qoshish/SKILL.md` va `.claude/skills/mashina-qoshish/SKILL.md`.

## BYD aero to'plami (Street / Race)

Old splitter, yon ostona, orqa diffuzor. O'zimizning dizayn (g'oya bozordagi Seal U obveslaridan), kodda yasaladi:
`npm run aero:byd` → `tools/blender/make_byd_aero.py` kuzov yuzasini nurlar bilan o'lchab yasaydi, natija `public/parts/byd-*.glb`.
Shaklni o'zgartirish: skriptdagi `front`, `side`, `rear` funksiyalari. Nomi, narxi, qorayadigan zavod qismlari: `src/parts/list/byd-*.json`.

Malibu uchun xuddi shunday to'plam: `npm run aero:malibu` → `tools/blender/make_malibu_aero.py`. Umumiy funksiyalar — `aero_common.py`.
Matiz uchun: `npm run aero:matiz` → `tools/blender/make_matiz_aero.py` (kichik mashina uchun yupqaroq; orqa diffuzor zavod qovurg'alarini, Race'da quvurlarni ham yashiradi).

## Alohida bo'yash, vinil, fara rangi

- `src/scene/bodypaint.js` — kapot, tom, ko'zgu, yukxona qopqog'ini alohida rang yoki karbon qiladi va vinil chizadi (tekstura fayli yo'q, hammasi shaderda).
- `src/data.js`: `PANELS`, `VINYLS`, `LAMPS` — nomlar va narxlar; mashinaning `panels` va `vinylY` maydonlari — qismlar joyi.

## Rul shakllari va yukxona audiosi (BYD)

- Rul: zavod, dumaloq, sport, yoke. `npm run steering:shapes` → `public/models/byd-steering-*.glb`; ro'yxat — `src/steering.js` → `STEER_SHAPES`.
- Audio: `src/scene/TrunkAudio.jsx`, uchta to'plam (`AUDIO`). Bo'limga kirilganda yukxona o'zi ochiladi (`src/scene/hinges.js` → `buildTail`), musiqa chalinsa karnaylar tebranadi.

## Usta paketi (detalni haqiqatda yasash uchun)

`npm run usta -- byd-old-street` (dev server ishlab tursin) → `usta/<detal>/`: `chizma.pdf` (A3, 5 varaq), `andoza-a4.pdf` va `andoza-katta.pdf` (1:1), `stl/` (mm).
O'lchamlar 3D modeldan olinadi, zavod o'lchami emas: usta 5-varaqdagi tekshiruvni haqiqiy mashinada to'ldirib tasdiqlaydi. Hozircha faqat splitterda sinalgan.

## Fara dizaynlari

Detal turi — `lights` (Kuzov → Faralar), rangi esa alohida: Maxsus → Fara rangi. Hozircha Matiz'da: kiprik, tonirovkali, qora linza, angel eyes, LED matritsa.
`npm run lamps:matiz` → `tools/lamps-matiz.mjs` zavod shishasini o'lchaydi, `tools/blender/make_matiz_lamps.py` yasaydi. Yonadigan joyi `drl` rolida,
shaffof shishasi `original` (GLB'dagi o'z materiali). Zavod kosasi va shishasi JSON'dagi `hide` bilan yashiriladi.

## Orqa qanotlar

Har mashinaga uchtadan: lip, ducktail (BYD va Matiz'da ikki qavatli tom qanoti), GT qanot. `npm run wings` (faqat bittasi: `npm run wings -- matiz`) → `tools/wings.mjs` kuzovni o'lchaydi,
`tools/blender/make_wings.py` yasaydi (`public/parts/*-qanot-*.glb`). Yangi mashina: skriptdagi `CARS` ga qator va `src/parts/list/` ga JSON.

## Tuning menyusi va ovoz

- `src/menu.js` — menyu daraxti: Kuzov, Bo'yoq, Maxsus, Salon (ichida Rul). Yangi detal o'z bandiga o'zi tushadi.
- `src/ui/Tune.jsx` — ko'rinishi, `src/ui/icons.jsx` — ikonkalar (o'zimiz chizgan).
- Klaviatura: ← → band, ↑ ↓ variant, Enter — kirish / o'rnatish, Esc — orqaga.
- Variant avval kiydirib ko'riladi (`preview`), "O'rnatish" bosilganda saqlanadi (`install`). O'rnatmay chiqilsa — so'raladi. Havolaga faqat o'rnatilgani yoziladi.
- `src/sound.js` — tovushlar va fon musiqasi kodda yasaladi. O'z trekingiz: `src/music/` ga `.mp3` tashlang (faqat huquqi bor musiqa).
  `video-music/` dagi qo'shiqlar esa faqat dev serverda chalinadi: git'ga va build'ga kirmaydi.

## Mashina tanlash ekrani

Asosiy menyudagi birinchi band (yana: tuning va poyga ekranlaridan). Tanlangan mashina tuning, drag poyga va multiplayer'da ishlatiladi
va brauzerda eslab qolinadi. **Har mashinaning tuningi o'ziniki**: `store.js` → `garage`, saqlanishi — `system.js` → `GARAGE`
(eski bitta umumiy tuning oxirgi tanlangan mashinaga o'tadi). Klaviatura: ← → mashina, ↑ ↓ bo'lim, Enter — tanlash, Esc — orqaga.
3D modeli yo'q mashinada podium bo'sh, "Tanlash" o'chiq bo'ladi.
Yangi mashinaga `src/data.js` → `CARS` da `brand`, `model` va `shape` (`suv | sedan | sport | hatch | van`) yozing.

**Klasslar** (`src/race/klass.js`) 1000 m vaqtidan o'zi hisoblanadi (quruq yo'l, nitrosiz, xatosiz haydalganda):

| Klass | 1000 m | Zavod holatida |
|---|---|---|
| D | 31 s dan sekin | Matiz Best, Nexia 2, Spark |
| C | 26–31 s | Song Plus, Malibu 2, K5, Leapmotor C10 |
| B | 22–26 s | Skyline R34, RX-7, Supra, Zeekr 001 |
| A | 19–22 s | Ferrari 458 |
| S | 19 s dan tez | hozircha faqat kuchaytirilgan Ferrari |

Kuchaytirilgan mashina yuqoriroq klassga o'tadi, uzatmalarni yomon sozlab pastga tushib bo'lmaydi. Elektro klass emas: alohida belgi va
bo'lim. Bo'limlar — `CAR_FILTERS`, belgisi — `src/ui/Klass.jsx`. Zavod klasslari `npm run race:check` da tekshiriladi (yangi mashina `AGREED` ga yoziladi).

## Drag poyga (402 va 1000 m, 2–4 mashina)

Tuning yoki "Mashina tanlash" ekranidagi **Drag poyga** tugmasi, yoki havola: `?poyga&mashina=ferrari`.
Boshqaruv: `↑`/`W` — gaz, bo'sh joy/`→` — uzatma, `Shift`/`N` — nitro, `C` — kamera, `Esc` — chiqish.

| Fayl (`src/race/`) | Vazifasi |
|---|---|
| `specs.js` | mashinalarning turi, kuchi, vazni, uzatmalari, haqiqiy sinov raqamlari va raqib darajalari. Yozilmagan mashina umumiy qiymat bilan chiqadi |
| `power.js` | kuchaytirish qismlari: qaysi turga tushadi, qancha qo'shadi, narxi |
| `gears.js` | kuchni uzatmalarga bo'lish: qoidalar, chegaralar, avtomatik taqsimot (paneli — `src/ui/GearPanel.jsx`) |
| `sim.js` | fizika: React va three'siz, qadam doim 1/120 s, tasodif yo'q (bir xil kirish → bir xil natija) |
| `race.js` | bosqichlar, tugmalar, rekordlar (localStorage), klass bo'yicha raqiblar va ularning tuningi |
| `klass.js` | klasslar: chegaralari va mashinaning klassini hisoblash |
| `bake.js` | poyga uchun mashinani material bo'yicha bir nechta mesh'ga yig'adi (kadr tezligi uchun shart) |
| `tracks.js` | trassalar, masofalar, polosalar, to'siqlarning o'rni va reklama matnlari (`ADS`, `BOARDS`) |
| `buildings.js` | shu ko'chadagi binolar: devor teksturalari kodda chizilgan (fotosurat va brend belgisi yo'q), taniqlilari — `LANDMARKS` |
| `Street.jsx`, `karimov.json` | "Islom Karimov ko'chasi" trassasi. Binolar rejasi — `npm run kocha` (OpenStreetMap, © mualliflari, ODbL: manba ko'rsatilishi shart) |
| `Highway.jsx`, `olympic.js`, `day.js`, `yangi.json` | "Yangi O'zbekiston yo'li" trassasi (kunduzi): yo'l, park, tunnel; Olimpiya shaharchasi va monument; quyosh, osmon, yer balandligi. Joylar rejasi — `npm run magistral` (OpenStreetMap, © mualliflari, ODbL) |
| `Pass.jsx`, `tunnel.js`, `qamchiq.json`, `moods.js` | "Qamchiq dovoni" trassasi (kechga yaqin): qoya, jarlik, dovon tunneli. Tog'lar — `npm run qamchiq` (balandliklar NASA SRTM, yo'l va elektr minoralari OpenStreetMap). `moods.js` — kunduzgi kartalarning quyoshi va tumani |
| `Avenue.jsx`, `stadium.js`, `bunyodkor.json` | "Bunyodkor shoh ko'chasi" trassasi (yomg'irli kech): yo'l, Cho'ponota ko'prigi, qarshi yo'ldagi mashinalar; Milliy stadion, piyodalar ko'prigi va uylar. Joylar rejasi — `npm run bunyodkor` (OpenStreetMap, © mualliflari, ODbL) |
| `wet.js`, `Rain.jsx`, `drops.js`, `../scene/RainLens.jsx` | yomg'ir: chiroqlar formulasi va nam yo'l shaderi; tomchilar, sachrash, balon suvi, aks; kuzov va oynadagi tomchilar; linzadagi tomchi va tezlik effekti |
| `Track.jsx`, `RaceScene.jsx`, `RaceHud.jsx`, `engine.js` | yo'lak, sahna va kamera, interfeys, dvigatel va yomg'ir ovozi |

**Tezlanish haqiqiy mashinaga moslangan.** `specs.js` dagi `real` — sinov yoki pasport raqami; `npm run race:check` hisobni shu bilan
solishtiradi (farq 3% dan oshmasin) va har bir kuchaytirish mashinani haqiqatan tezlashtirishini tekshiradi.

| Mashina | Turi | 0–100, hisobda / haqiqiy | Manba |
|---|---|---|---|
| BYD Song Plus DM-i | gibrid | 9.0 / 8.9 s | Seal U DM-i FWD pasporti (auto-data.net) |
| Malibu 2 (1.5T) | turbo | 0–60 mil: 8.3 / 8.2 s, 402 m: 16.4 / 16.4 s | Car and Driver, 2016 |
| Nexia 2 (1.6) | atmosfera | 11.0 / 11.0 s | Nexia N150 1.6 16V pasporti (auto-data.net); uzatma nisbatlari taxminiy |
| Chevrolet Matiz Best (1.0) | atmosfera | 15.2 / 15.2 s | Matiz 1.0 MT Best pasporti ([drom.ru](https://www.drom.ru/catalog/daewoo/matiz/186912/)), «За рулём» sinovida 15.9 s; uzatma nisbatlari taxminiy |
| Chevrolet Spark (1.2) | atmosfera | 0–60 mil: 11.5 / 11.3 s, 402 m: 18.4 / 18.2 s | [MotorWeek](https://motorweek.org/car_of_the_month/2013_chevrolet_spark) sinovi, 2013, 5MT; quvvati 84 o.k. ([auto.ru](https://auto.ru/catalog/cars/chevrolet/spark/6498230/6504362/specifications/6504362__20390408/)); uzatma nisbatlari taxminiy |
| Leapmotor C10 | elektro | 7.4 / 7.5 s | 218 o.k. elektro versiya pasporti (auto-data.net); reduktor nisbati taxminiy |
| Kia K5 (2.5 GDI) | atmosfera | 8.6 / 8.6 s | 194 o.k. GT Line, auto.ru katalogi; uzatma nisbatlari 1.6T versiyasiniki (2.5 niki topilmadi) |
| Nissan Skyline GT-R (R34) | turbo | 4.8 / 4.9 s, 402 m: 13.3 / 13.1 s | V-Spec sinovi (whichcar.com.au); nam yo'l qoidalariga moslash uchun balon ilashishi 0.95 |
| Toyota Supra (A80) | turbo | 0–97 km/soat: 4.6 / 4.6 s, 0–161: 11.2 / 11.1, 0–209: 20.0 / 19.9, 0–241: 29.4 / 29.6 s, 402 m: 13.2 / 13.1 s, chegarasi 257 km/soat | Car and Driver, 1993-yil mart ([supercars.net dagi nusxasi](https://www.supercars.net/blog/1993-toyota-supra-guide-history-specifications-performance/)): Turbo, 6 pog'onali, 320 o.k. Bosh uzatma 3.133 — egalar forumidan |
| Mazda RX-7 (FD) | turbo (rotor) | 0–97 km/soat: 5.0 / 5.1 s, 402 m: 13.6 / 13.4 s | 0–97 — Type RS, 280 o.k. ([AutoZine](https://blog.autozine.org/Archive/Mazda/old/RX7.html)); 402 m — [Best Car](https://bestcarweb.jp/feature/column/944078?prd=2) sinovi, 1991-yilgi 255 o.k. versiyasi |
| Ferrari 458 | atmosfera | 3.3 / 3.3 s, 1000 m: 19.6 / 19.8 s | Quattroruote |
| Zeekr 001 AWD | elektro | 3.8 / 3.8 s | pasport |

**Kuchni uzatmalarga bo'lish** (`gears.js`, Tuning → Kuchaytirish → Kuchni uzatmalarga bo'lish). Uzatma yangi kuch bermaydi, borini
bo'ladi. Uch qoida tekshiriladi: 1-uzatma kuchi balon ushlay oladiganidan 12% dan ko'p oshmasin (va 15% dan ko'p kam bo'lmasin);
almashtirganda dvigatel kuchining kamida 80% i qolsin; oxirgi uzatma marradagi tezlikka yetsin. "Avtomatik" shu qoidalar ichida
1000 metr vaqti eng kam bo'ladigan nisbatlarni topadi. Build'da `gears: 'malibu:3.33,2.35,…'`, boshqa mashinada hisobga olinmaydi.
Chegaralar va narx — taxminiy. BYD gibridida pog'onali quti yo'q: u yerda faqat o'yin uchun, narxsiz. Zeekr va Leapmotor bitta uzatmali, ularda bu bo'lim yo'q.

**Kuchaytirish** (`power.js`, menyuda Tuning → Kuchaytirish): chip, kirish va chiqarish, turbina/nadduv/kuch elektronikasi, uzatmalar qutisi,
balon, yengillashtirish, nitro; har birida ikki bosqich. Ro'yxat va foyda mashina turiga (`kind`) bog'liq. Smetaga tushadi, narxlar taxminiy.
Torti kichik elektromobilda (Leapmotor, zavod holatidagi Zeekr) poyga baloni vaqtni deyarli o'zgartirmaydi — do'konda shu izoh chiqadi.
Poygada raqiblar siz bilan bir klassdan va 1000 m vaqti sizniki bilan yaqin qilib tanlanadi, nitrosi ham siznikidek (boshqa klassni qo'lda tanlasa bo'ladi). BYD'da haqiqatda pog'onali quti yo'q, o'yin uchun 6 pog'ona berilgan.

**Karta tanlash.** Poyga shu ekrandan boshlanadi (`RaceHud.jsx` → `MapSelect`): ← → karta, Enter — tanlash. Yangi karta — `tracks.js` → `TRACKS` ga yozuv,
`RaceScene.jsx` da komponenti va `public/maps/<id>.webp` (640 × 360, o'yindan olingan kadr). `day: true` — kunduzgi: quyosh, ochiq tuman, mashina
chiroqlari o'chiq (`lights: true` — baribir yoniq). `osm: true` — reja OpenStreetMap'dan, manbasi ekranda chiqadi. `fly` — karta ekranidagi kamera yo'li.
Karta shaderlari orqa fonda yig'iladi (`RaceScene.jsx` → `Reveal`, holati — `laid`), trassa narsalari `dispose={null}` bilan saqlanadi: aks holda karta almashganda ekran 2–6 s qotadi.
**Qabr, maqbara yoki qabriston yonidan o'tadigan yo'l karta qilinmaydi** (foydalanuvchi qoidasi).

**Yangi O'zbekiston yo'li.** Haqiqiy ko'chadan farqi: yo'l to'g'rilangan (tunnel oldida chapga buriladi), 3 o'rniga 4 polosa, monument va tunnel
orasidagi bo'lak 400 m ga qisqartirilgan (`tools/magistral.mjs` → `CUT`) — ikkalasi ham 1000 m ichiga sig'sin. Tunnelning yopiq qismi ~90 m, 806–896-metrlarda.
Yo'l doim tekis: tushish `day.js` → `rise` da atrofdagi yerni ko'tarib ko'rsatiladi, fizikaga ta'siri yo'q. Olimpiya halqalari qo'yilmagan: himoyalangan belgi.

**Qamchiq dovoni.** A373 ning Qizilsoy tunneli oldidagi haqiqatan to'g'ri bo'lagi, 2198 m balandlikda. Tog'lar shakli haqiqiy; tunnel asl uzunligida (415 m), 440–856-metrlarda.
402 m poygada marra tunnel og'zida, tormozlash ichida. Haqiqiydan farqi: tunnel ikki polosali, bu yerda to'rtta; tunneldan keyin yo'l buriladi, o'yinda to'g'ri;
yo'lning nishabi yo'q. Tunnel og'zi va ichi foydalanuvchi bergan ikki kadrga *qarab* yasalgan (`tunnel.js`): oq devor, ko'k hoshiya, bayroqli baland qism, qorovulxona; ichida metall shift, po'lat ramalar,
quvurlar, oq panellar. O'yinda tunnel nomi — "Qamchiq dovoni" (foydalanuvchi tanlovi); joyi va uzunligi xaritadagi Qizilsoy tunneliniki. `tools/qamchiq.mjs` uchta fayl yozadi: `qamchiq.json`, `maps/qamchiq-yer.webp` (tepadan, quyosh va
soyasi bilan) va `maps/qamchiq-ufq.webp` (uzoqdagi tizmalar). Rang va qor shu vositadagi `albedo` da, quyosh o'zgarsa (`moods.js` → `GOLD`) vositani qayta ishlating.

**Bunyodkor shoh ko'chasi (yomg'ir).** Start Milliy stadion oldida, yo'l Cho'ponota ko'prigidan o'tib, markazga boradi. Stadion, uylar, piyodalar ko'prigi, metro va
bekatlarning o'rni haqiqiy (OpenStreetMap), ko'prik uzunligi 676 m (president.uz). Ko'rinishi Wikimedia Commons, president.uz va afisha.uz dagi suratlarga *qarab* kodda yasalgan, suratning o'zi
ishlatilmagan. Haqiqiydan farqi: yo'l to'g'rilangan va kengroq, ko'prik tekis (atrofdagi yer pastga tushadi: `wet.js` → `level`), do'kon yozuvlari umumiy, uylarning devori taxminiy.
`TRACKS` da `wet: true` hammasini yoqadi: `sim.js` → `WET` (ilashish 30% kam; shataksirasa yana kamayadi; 6 ta ko'lmakda 72 km/soatdan boshlab balon suv ustida sirpanadi, hamma polosada
bir xil), rekord alohida saqlanadi (`~nam`), pastroq kamera, tomchilar, tovush. Gazni oxirigacha bosib turgan yutqazadi, g'ildirak shataksiraganda bir lahza qo'yib bosgan yutadi — `race:check` shuni ham tekshiradi.
"Past" sifatda aks va linza effekti yo'q, tomchi kam. Rangni o'zgartirsangiz: `wet.js` → `pre` — ekrandagi rang tuzatgich to'q ranglarni qoraytirishini hisobga oladi.
Fayl nomida `rain.js` va `Rain.jsx` birga turmasin: Windows ularni bitta deb biladi.

**Polosa va reklama.** To'rtala haqiqiy yo'l kartasi (Islom Karimov ko'chasi, Yangi O'zbekiston yo'li, Qamchiq dovoni, Bunyodkor shoh ko'chasi) doim 4 polosali. O'yinchi soniga qarab faqat reklama to'siqlari suriladi: 2 mashinada o'rtadagi
ikki polosa, 3 tada chapga yana bittasi ochiladi, 4 tada hammasi. Siz doim eng o'ngdasiz. Brend topilsa, `tracks.js` → `ADS` ga matni va ranglari yoziladi.
"Tungi trassa" 2 polosali, u yerda faqat 2 mashina.

**Onlayn poyga.** Kompyuter raqib o'rnida do'stlar: xona (`Lobby.jsx`) xona egasi tanlagan karta va masofada ochiladi, start hammada bir paytda beriladi. Tarmoqqa faqat tugmalar boradi
(`netsim.js`): fizika bir xil kirishda bir xil natija bergani uchun har bir brauzer ham, server ham o'sha poygani o'zi hisoblaydi, vaqtlar oxirgi raqamigacha bir xil chiqadi.
Shuning uchun `sim.js`, `specs.js` yoki `power.js` o'zgarsa, server ham qayta ishga tushirilishi va hamma sahifani yangilashi kerak. Qoidalari — server/README.md.
Mashinalar qoidasi (`modes.js`): Erkin, Klass, Teng. "Teng" da sahnaga garajdagi mashina emas, `useRace` → `own` chiqadi (faqat rangi va nomeri o'ziniki); garajga tegilmaydi.

## Tezlik

Yangi narsa qo'shganda shu qoidalar buzilmasin:

- **`transmission` ishlatilmaydi.** Bunday material sahnada bittasi bo'lsa ham butun sahna har kadrda ikki marta chiziladi
  (poldagi aksda ham). O'rniga `glass.js`: `createGlass()`; modeldagi tayyorlarini `thinGlass()` o'zi almashtiradi.
- **Salon ichi — `INNER_LAYER` qatlamida** (`optimize.js`): asosiy kamera ko'radi, poldagi aks chizmaydi. Model qismlari
  avtomatik belgilanadi (`markInner`), kodda yasalgan qismlarga `ref={toInner}` qo'yiladi.
- **Mayda qimirlamaydigan qismlar** `<Merged>` ichida turadi (`CabinDetail.jsx`): material soniga teng chizishda chiqadi.
- **Shaderlar** mashina ko'rinishidan oldin birga yig'iladi (`Scene.jsx` → `Warmup`), yuklash belgisi shungacha turadi.
- **Grafika sifati** (`system.js` → `QUALITY`): og'ir effekt qo'shilsa, "Past" va "O'rta"da o'chsin. Intel UHD da (1920×950, BYD, menyu)
  Yuqori 8–10, O'rta 18–21, Past 40 kadr/s; RTX 4060 da hammasi 100 dan yuqori. Kuchsiz videokartada sayt "Past"dan boshlanadi.
- Ko'p nur otish kerak bo'lsa `THREE.Raycaster` emas, `hinges.js` dagi `caster` (nur faqat o'z katagidagi uchburchaklarni tekshiradi).

## Muhitlar

"Muhit" tugmasi aylantiradi; havola orqali: `?muhit=kocha|underground|garaj|uy|studiya|shom`. Sozlamalar — `src/data.js` → `MOODS`.

| Muhit | Nimasi bor |
|---|---|
| Tungi ko'cha (asosiy) | `src/scene/NightStreet.jsx`: qizil g'ishtli ustaxona, neon, garaj, bug', shahar manzarasi, sariq-qora podium. Fon kamera bilan buriladi — mashina podiumda aylangandek ko'rinadi; salon ichida ko'cha qotib turadi |
| Underground | dumaloq podium, katakli pol, yoritilgan ustunlar, qovurg'ali temir shift, shinalar, plakatlar |
| Garaj | shiftda olti burchakli chiroq to'ri (kuzovda ham aks etadi), neon "DRAGSPEED42" logo, platforma atrofida qiya chiziqli chegara, kirish yo'lagi va "UZ-01", sekin "nafas oluvchi" neon panellar |
| Uy garaji | beton pol (moy dog'lari, g'ildirak izlari, kesiklar), bo'yalgan blok devor, rolstavni darvoza, lyuminestsent chiroqlar (bittasi ba'zan lip-lip qiladi), ish stoli + asboblar taxtasi, asboblar shkafi, javon, qishki shinalar, deraza va uyga eshik |
| Studiya | oq, tekis yorug'lik |
| Shom | iliq past quyosh, to'q sariq neon logo |

Muhit bayroqlari: `ceiling: 'hex'`, `logo`, `marks`, `pulse`, `ring: false` (platforma halqasisiz), `fog`,
`room` (yopiq xona: o'lchami, kameraning eng uzoq masofasi va ko'rish burchagiga qo'shimcha). `sun` — soya tashlovchi
asosiy nur; `radius` va `shadow` bilan soya cheti va to'qligi sozlanadi (och polda katta radius "nuqtali" chet beradi).

Uy garajida hech qanday fayl yuklanmaydi: teksturalar (beton, blok, rolstavni, asboblar taxtasi) canvas'da chiziladi.
Kamera xona ichida qoladi; devordan tashqariga chiqsa o'sha devor va undagi buyumlar ko'rinmaydi ("qo'g'irchoq uyi" kesimi).

## O'z mashinangizni qo'shish (Blender)

1. Modelni oching (Sketchfab'dan CC-BY/CC0 litsenziyali yoki o'zingiz yasagan).
2. Qismlarga ajrating va **nomlang** (Outliner'da):
   - `body` — bo'yaladigan kuzov
   - `glass` — oynalar
   - `rim_fl`, `rim_fr`, `rim_rl`, `rim_rr` — disklar
   - `wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr` — g'ildirak guruhlari (**origin g'ildirak markazida** bo'lsin)
   - `main` — kuzov va salonni o'z ichiga olgan guruh (pasaytirish uchun)
   - `lights`, `lights_red` — old va orqa chiroqlar
3. Blender'da mashina old tomoni **+Y** ga qarasin (glTF'da bu **−Z** bo'ladi), chap tomoni −X da, g'ildiraklar yerga tegib tursin (Z = 0).
4. Scale'ni qo'llang (Ctrl+A → All Transforms), poligonlarni 150–300k atrofida ushlang.
5. Export: **glTF Binary (.glb)**, "Compression" (Draco) yoqilgan.
6. Faylni `public/models/` ga qo'yib, `src/data.js` → `CARS` ro'yxatiga qo'shing.

Realistik ko'rinish asosan brauzerdagi material va yorug'likdan keladi (bu kodda bor). Blender'ning vazifasi esa modelni toza tayyorlash: qismlarni ajratish, nomlash va optimallashtirish.

## Modellar va litsenziyalar

Qaysi model internetdagi saytga chiqishi `src/licences.js` da belgilanadi: `npm run deploy` ruxsatsizlarini saytga qo'shmaydi.

- **BYD Song Plus DM-i** — “2024 BYD Seal U DM-i”, muallif **ddiaz-design** (Sketchfab), **CC BY-NC-SA 4.0**:
  tijoriy foydalanish taqiqlangan. Pulli saytda ishlatish uchun muallifdan ruxsat/litsenziya olish kerak.
  Ajratilgan bamper va `byd-kits.glb` detallari shu modeldan olingan ish (derivative) — ular ham CC BY-NC-SA 4.0.
- **Chevrolet Malibu 2** — “2019 Chevrolet Malibu LS Sedan”, muallif **ddiaz-design** (Sketchfab), **CC BY-NC-SA 4.0**
  (BYD bilan bir xil shart: faqat notijorat). Asl fayl: `models/malibu/`, saytdagisi — `npm run optimize:malibu`
  (48 MB → ~4.9 MB, Draco + WebP).
- **Daewoo Nexia 2** — “Daewoo Nexia 2”, muallif **Q.SARDOR** ([Sketchfab](https://sketchfab.com/3d-models/daewoo-nexia-2-046bb8f994c3472393551ac7f729a477)), **CC BY 4.0**:
  tijoriy foydalanish mumkin, muallif ko'rsatilishi shart (saytda pastdagi yozuvda bor). O'zgartirilgan: 906 → 248 ming uchburchak,
  materiallari ajratilgan, g'ildiragi 185/60 R14 ga keltirilgan. Asl fayl: `models/nexia-2/`, saytdagisi — `npm run nexia` (`tools/nexia.mjs`).
- **Leapmotor C10** — “LEAPMOTORS C10”, muallif **GARAGISTA** ([Sketchfab](https://sketchfab.com/3d-models/leapmotors-c10-6206d1ddcc1b4c1288ba75d521b29b83)), **CC BY 4.0**:
  tijoriy foydalanish mumkin, muallif ko'rsatilishi shart. O'zgartirilgan: zaryad qopqog'i yopilgan, materiallari va salon qismlari ajratilgan.
  Asl fayl: `models/leapmotor-c10/`, saytdagisi — `npm run leapmotor` (`tools/leapmotor.mjs`).
- **Kia K5** — “Kia optima k5”, muallif **dannzjs** ([Sketchfab](https://sketchfab.com/3d-models/kia-optima-k5-6fc788c08348419d92588f2f541c5b50)), **CC BY 4.0**:
  tijoriy foydalanish mumkin, muallif ko'rsatilishi shart. O'zgartirilgan: begona bo'laklar (Tesla belgisi, ortiqcha ramka) olib tashlangan,
  rul chapga o'tkazilgan, ekran o'rtaga qo'yilgan, disk va o'rindiqlar yengillashtirilgan. Saloni soddalashtirilgan, haqiqiy K5 paneli emas.
  Asl fayl: `models/kia-k5/`, saytdagisi — `npm run k5` (`tools/k5.mjs`).
- **Nissan Skyline GT-R (R34)** — “Nissan Skyline R34 GT-R”, muallif **Lexyc16** ([Sketchfab](https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c)), **CC BY 4.0**:
  tijoriy foydalanish mumkin, muallif ko'rsatilishi shart. O'zgartirilgan: materiallari ajratilgan, tormoz diski va supporti qo'shilgan, oynasi qoraytirilgan.
  Modelda salon yo'q, shuning uchun Salon va tonirovka bo'limlari chiqmaydi (`noCabin`). Asl fayl: `models/skyline-r34/`, saytdagisi — `npm run skyline` (`tools/skyline.mjs`).
- **Toyota Supra (A80)** — “Toyota Supra MK4 | supra 1997”, muallif **Pooya_dh** ([Sketchfab](https://sketchfab.com/3d-models/toyota-supra-mk4-supra-1997-free-download-18e530a1f4e04b4bbc5f51a09e2f95e2)), **CC BY-NC 4.0**:
  tijoriy foydalanish **taqiqlangan**. Pulli saytda ishlatish uchun muallifdan ruxsat olish kerak. O'zgartirilgan: materiallari ajratilgan, salon charmi istalgan rangga bo'yaladigan qilingan.
  Tomi orqa qanotlar bilan yaxlit, alohida bo'yalmaydi. Asl fayl: `models/supra-a80/`, saytdagisi — `npm run supra` (`tools/supra.mjs`).
- **Mazda RX-7 (FD)** — “Mazda RX-7 FD”, muallif **Lexyc16** ([Sketchfab](https://sketchfab.com/3d-models/mazda-rx-7-fd-d35ff630df614771b82e7b2f59035b1e)), **CC BY 4.0**:
  tijoriy foydalanish mumkin, muallif ko'rsatilishi shart. O'zgartirilgan: materiallari ajratilgan, disk ichi va tormozlari qo'shilgan, oynasi qoraytirilgan.
  Yashirin faralari chiroq yonganda ko'tariladi (`popup` maydoni, `src/scene/popup.js`). Salon yo'q (`noCabin`), tomi alohida bo'yalmaydi.
  Asl fayl: `models/rx7-fd/`, saytdagisi — `npm run rx7` (`tools/rx7.mjs`).
- **Chevrolet Matiz Best** — “Daewoo Matiz”, muallif **nyranarod** ([Sketchfab](https://sketchfab.com/3d-models/daewoo-matiz-4c13f142bf1141a8917f8bcea53068bc)), **Sketchfab Standard** litsenziyasi:
  modelni boshqalar yuklab oladigan holda tarqatish taqiqlangan, saytdagi `.glb` esa ochiq yuklanadi. Shuning uchun faqat uy versiyasida (`licences.js` → `yoq`),
  faylni ochiq GitHub'ga ham qo'ymang. O'zgartirilgan: zaxira tyuning qismlari olib tashlangan, materiallari, tomi va salon qismlari ajratilgan,
  g'ildiragi 155/65 R13 ga keltirilgan. Daewoo belgilari (kapot, disk, rul) va orqadagi yozuv Chevrolet'nikiga almashtirilgan. Asl fayl: `models/matiz/`, saytdagisi — `npm run matiz` (`tools/matiz.mjs`).
- **Chevrolet Spark** (M300, 2013) — tayyor 3D fayli yo'q edi: Blender'da noldan yasalgan. Shakli `reference-model-byd/spark/` dagi rasmlardan o'lchangan,
  bu rasmlar esa pullik modelning (SQUIR, Tomasz Rozkosz) reklama suratlari. Uning fayli ishlatilmagan, lekin internetga chiqarish huquqi aniq emas, shuning uchun hozircha faqat uy versiyasida (`licences.js` → `yoq`).
  Paneli va o'rindiqlari soddalashtirilgan. Blender fayli (176 ta alohida detal): `models/spark/spark.blend`, o'lchash va yasash skriptlari: `models/spark/manba/`,
  saytdagisi — `npm run spark` (`tools/blender/make_spark.py`).
- **Zeekr 001** — “2023 Geely Zeekr 001 with interior” (foydalanuvchi bergan FBX), **muallifi va litsenziyasi aniqlanmagan**:
  faqat ichki sinov uchun. Saytni mijozlarga ochishdan yoki faylni GitHub'ga qo'yishdan oldin litsenziyani tekshiring.
  Asl fayl: `models/zeekr-001/`, saytdagisi — `npm run zeekr` (Blender: orqa eshiklar joyiga suriladi, materiallar nomlanadi).
- **Ferrari 458** — “Ferrari 458 Italia”, vicent091036 (Sketchfab), three.js misollaridan. Faqat namoyish uchun.
