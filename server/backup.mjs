// Bazaning zaxira nusxasi: DB_FILE → BACKUP_DIR/uz-YYYYMMDD-HHMM.db. Internetdagi serverda har kecha o'zi ishlaydi (deploy/uz-backup.timer).
// Server to'xtatilmaydi: SQLite butun va buzilmagan nusxani o'zi chiqaradi.
import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const DAYS = 14 // shundan eskilari o'chadi; src/ui/Privacy.jsx dagi muddat bilan bir xil
const { DB_FILE: from, BACKUP_DIR: dir } = process.env
if (!from || !dir) {
  console.error('DB_FILE va BACKUP_DIR berilishi kerak')
  process.exit(1)
}

mkdirSync(dir, { recursive: true })
const stamp = (t) => new Date(t).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')
const to = join(dir, `uz-${stamp(Date.now())}.db`)
const part = `${to}.part`
rmSync(part, { force: true })

const db = new DatabaseSync(from, { readOnly: true })
db.exec('PRAGMA busy_timeout = 10000')
db.prepare('VACUUM INTO ?').run(part)
db.close()

const copy = new DatabaseSync(part, { readOnly: true })
const state = copy.prepare('PRAGMA integrity_check').get().integrity_check
const { n } = copy.prepare('SELECT count(*) AS n FROM users').get()
copy.close()
if (state !== 'ok') {
  console.error(`Nusxa buzuq: ${state}`)
  process.exit(1)
}
renameSync(part, to)

// faqat o'zi yaratgan nomdagi eski nusxalar o'chiriladi
const old = `uz-${stamp(Date.now() - DAYS * 24 * 3_600_000)}.db`
const all = readdirSync(dir).filter((f) => /^uz-\d{8}-\d{4}\.db$/.test(f))
for (const f of all.filter((x) => x < old)) rmSync(join(dir, f))
console.log(`Zaxira tayyor: ${to} (${n} ta akkaunt, ${Math.ceil(statSync(to).size / 1024)} KB)`)
