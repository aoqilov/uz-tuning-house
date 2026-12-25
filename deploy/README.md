# Internetga chiqarish

Sayt va o'yin serveri bitta kichik serverda (VPS) turadi: Caddy https ni beradi, Node o'yinni yuritadi, baza — bitta fayl.
Hamma buyruq shu kompyuterdan, loyiha papkasida ishga tushadi.

> Skriptlar shu kompyuterda soxta serverda sinalgan. Haqiqiy Ubuntu serverda birinchi marta ishga tushirilgach, shu qatorni o'chiring.

## 1. Nima kerak

| Narsa | Qanday bo'lsin |
|---|---|
| Server (VPS) | Ubuntu 24.04 yoki yangiroq, **bo'sh**; root huquqi bilan SSH; o'ziga alohida IPv4 |
| Kuchi | 2 yadro, 2 GB xotira, 20 GB SSD (bo'shroq turishi uchun 4 GB) |
| Joyi | Toshkent: o'yinchilar shu yerda, poygada signal tez boradi |
| Domen | masalan `.uz`; domenning **A yozuvi** server IP siga qaratiladi |
| Botlar | ikkita: biri internetdagi serverga, ikkinchisi shu kompyuterda sinash uchun |

Oddiy "sayt xosting" (shared hosting) to'g'ri kelmaydi: o'yin serveri doim ishlab turishi kerak.

## 2. Tayyorgarlik (bir marta)

1. Domen sozlamasida A yozuvni server IP siga qo'ying. `www` ham kerak bo'lsa, unga ham A yozuv qo'shing.
2. [@BotFather](https://t.me/BotFather) da ikkinchi bot oching. Bittasining tokeni `deploy/.env` ga (internet), boshqasiniki `server/.env` ga (shu kompyuter) yoziladi.
3. `src/data.js` → `SHOP` ga Telegram nomingizni (`@` siz) yoki telefoningizni yozing: odamlar ma'lumotlari haqida shu yerga murojaat qiladi.
4. `deploy/env.example` ni `deploy/.env` nomi bilan nusxalab, to'ldiring.
5. Serverni tayyorlang:

```bash
npm run deploy:setup
```

Birinchi safar server parolini so'raydi. Keyin serverga faqat shu kompyuterdagi kalit bilan kiriladi, parol bilan kirish o'chiriladi.
`~/.ssh/id_ed25519` faylini yo'qotmang; yo'qolsa, serverni sotgan firmaning boshqaruv panelidagi konsol orqali kiriladi.

## 3. Saytni qo'yish

```bash
npm run deploy -- sinov   # hammasini tekshiradi va yig'adi, lekin hech qayerga yubormaydi
npm run deploy            # tekshiradi, yig'adi, serverga qo'yadi, internetdan ochib ko'radi
```

Tekshiruvlardan biri o'tmasa, serverga hech narsa ketmaydi. Yangi nashr serverda ishga tushmasa, o'zi eskisiga qaytadi.
O'yini ochiq turgan odamga «O'yin yangilandi» yozuvi chiqadi. Ochiq poyga xonalari yopiladi, shuning uchun yangi nashrni odam kam paytda qo'ying.

| Buyruq | Nima qiladi |
|---|---|
| `npm run deploy -- orqaga` | oldingi nashrga qaytadi (serverda oxirgi 3 tasi turadi) |
| `npm run deploy -- holat` | server ishlayaptimi, diskda qancha joy bor, oxirgi yozuvlar |
| `npm run deploy -- zaxira` | bazadan nusxa olib, shu kompyuterga yuklaydi: `server/data/zaxira/` |
| `npm run deploy -- tikla` | serverdagi nusxalar ro'yxati |
| `npm run deploy -- tikla uz-20261225-2300.db` | bazani shu nusxadan tiklaydi (hozirgisini ham avval nusxalaydi) |
| `npm run deploy:setup` | qayta ishga tushirsa, Node va tizimni yangilaydi, token almashgan bo'lsa yangisini yozadi |

## 4. Qaysi mashinalar internetga chiqadi

`deploy/.env` dagi `SITE` hal qiladi, ro'yxat — `src/licences.js`:

| | `notijoriy` | `tijoriy` |
|---|---|---|
| Mashinalar | 8 ta: BYD, Malibu, Nexia 2, Leapmotor, Kia K5, Skyline, Supra, RX-7 | 5 ta: Nexia 2, Leapmotor, Kia K5, Skyline, RX-7 |
| «Buyurtma berish» | yo'q | bor |
| «Bu yerda sizning reklamangiz» to'siqlari | o'rniga o'yin yozuvi | bor |

- Ferrari va Zeekr hech qaysisiga chiqmaydi: litsenziyasi noma'lum.
- BYD, Malibu va Supra mualliflari pul ishlashga ruxsat bermagan (CC BY-NC). `notijoriy` saytga pulli reklama yoki buyurtma qo'shilsa, bu shart buziladi.
- Model sotib olinsa yoki muallifdan ruxsat olinsa, `src/licences.js` da shu mashinaning `licence` qiymati almashtiriladi.

## 5. Serverda nima qayerda

```
/srv/uz/current        ishlab turgan nashr (releases/ dan biriga havola)
/srv/uz/data/uz.db     baza: akkauntlar, do'stlar
/srv/uz/backup/        har kecha soat 4 dagi nusxalar, 14 kun turadi
/srv/uz/.env           bot tokeni
/etc/caddy/Caddyfile   domen va https
```

Xizmatlar: `uz` (o'yin), `caddy` (https), `uz-backup.timer` (zaxira). Ochiq portlar: ssh, 80, 443.

Nusxalar shu serverning o'zida turadi: server yo'qolsa, ular ham yo'qoladi. Haftada bir marta `npm run deploy -- zaxira` qiling.

## Fayllar

```
REJA.md                        qolgan ishlar ro'yxati
deploy.mjs                     kompyuterdagi buyruqlar
setup.sh, release.sh, restore.sh   serverda bajariladigan qismlar
uz.service, uz-backup.*        xizmatlar (systemd)
Caddyfile                      https, siqish
env.example                    sozlama namunasi
```
