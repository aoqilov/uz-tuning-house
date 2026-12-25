// O'yin serveri: npm run server (sozlamalari — server/.env, qo'llanma — server/README.md)
// --wifi — shu Wi-Fi'dagi boshqa kompyuterlar ham kira oladi (npm run wifi)
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.mjs'

const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const env = process.env
const port = Number(env.PORT || 8787)
const token = env.TELEGRAM_TOKEN?.trim()
const wifi = process.argv.includes('--wifi')

// Shu kompyuterning tarmoqdagi manzillari: avval Wi-Fi va kabel, virtuallari (WSL, Docker) kerak emas
const addresses = () =>
  Object.entries(networkInterfaces())
    .flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ name, address: a.address })))
    .filter(({ name }) => !/vEthernet|WSL|Docker|VirtualBox|VMware/i.test(name))
    .sort((a, b) => /vpn/i.test(a.name) - /vpn/i.test(b.name))

if (!token && env.NODE_ENV === 'production') {
  // sinov rejimida kod ekranda chiqadi: internetda har kim istalgan raqam bilan kirib ketardi
  console.error("TELEGRAM_TOKEN yozilmagan. Internetdagi server botsiz ishga tushmaydi (server/README.md).")
  process.exit(1)
}

const app = createApp({
  dbFile: env.DB_FILE || here('./data/uz.db'), root: here('../dist'), token,
  https: env.HTTPS === '1', proxy: env.PROXY === '1',
  api: env.TELEGRAM_API || undefined, // faqat sinovda: soxta Telegram manzili
})
app.server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `${port}-port band: server allaqachon ishlab turgan bo'lishi mumkin. Avval o'shani to'xtating (terminalida Ctrl + C).` : e.message)
  process.exit(1)
})
app.server.listen(port, wifi ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Server ishlayapti: http://localhost:${port}`)
  if (wifi) {
    console.log("\nDo'stingiz o'z kompyuterida brauzerda ochadigan manzil:")
    for (const { name, address } of addresses()) console.log(`  http://${address}:${port}   (${name})`)
    console.log('')
  }
  if (app.demo) console.log("Sinov rejimi: Telegram bot ulanmagan, kod o'yin oynasida ko'rinadi. Botni ulash — server/README.md")
})
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.close().then(() => process.exit(0)))
