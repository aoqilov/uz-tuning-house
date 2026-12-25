import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { plain } from '../src/net/fields.js'

// Baza — bitta fayl (SQLite, Node'ning o'zida bor). Vaqtlar millisekundda.
export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    PRAGMA secure_delete = ON; -- o'chirilgan odamning ma'lumoti fayl ichida ham qolmasin

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, first TEXT NOT NULL, last TEXT NOT NULL, phone TEXT NOT NULL UNIQUE,
      created INTEGER NOT NULL, seen INTEGER NOT NULL
    );
    -- qaysi raqam qaysi Telegram suhbatiga ulangan
    CREATE TABLE IF NOT EXISTS telegram (phone TEXT PRIMARY KEY, chat INTEGER NOT NULL UNIQUE, linked INTEGER NOT NULL);
    -- boshlangan, hali kod bilan tasdiqlanmagan kirish yoki ro'yxatdan o'tish
    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY, mode TEXT NOT NULL, first TEXT, last TEXT, phone TEXT NOT NULL,
      state TEXT NOT NULL, chat INTEGER, code TEXT, code_until INTEGER NOT NULL DEFAULT 0,
      tries INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, until INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tickets_phone ON tickets (phone);
    -- yuborilgan kodlar hisobi (bitta raqamga ketma-ket yuboravermaslik uchun)
    CREATE TABLE IF NOT EXISTS sends (id INTEGER PRIMARY KEY, phone TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sends_phone ON sends (phone, at);
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      created INTEGER NOT NULL, seen INTEGER NOT NULL, until INTEGER NOT NULL
    );
  `)
  // Baza tuzilishi o'zgarganda shu yerga qadam qo'shiladi: bor ma'lumot saqlanib qoladi
  const version = db.prepare('PRAGMA user_version').get().user_version
  STEPS.slice(version).forEach((step, i) => atomic(db, () => (step(db), db.exec(`PRAGMA user_version = ${version + i + 1}`))))
  return db
}

const STEPS = [
  // 1: do'stlar. car — odam minib yurgan mashina, find — ism-familiyaning qidiruv uchun soddalashtirilgani
  (db) => {
    db.exec(`
      ALTER TABLE users ADD COLUMN car TEXT;
      ALTER TABLE users ADD COLUMN find TEXT NOT NULL DEFAULT '';
      -- a so'ragan, b so'ralgan; bitta juftlikka bitta qator. state: sent — javob kutilyapti, ok — do'st, no — rad etilgan
      CREATE TABLE friends (
        a INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        state TEXT NOT NULL CHECK (state IN ('sent', 'ok', 'no')), at INTEGER NOT NULL, PRIMARY KEY (a, b), CHECK (a <> b)
      ) WITHOUT ROWID;
      CREATE INDEX friends_b ON friends (b);
    `)
    const set = db.prepare('UPDATE users SET find = ? WHERE id = ?')
    for (const u of db.prepare('SELECT id, first, last FROM users').all()) set.run(plain(`${u.first} ${u.last}`), u.id)
  },
  // 2: ma'lumot saqlanishiga rozilik berilgan vaqt (bundan oldin ro'yxatdan o'tganlarda bo'sh)
  (db) => db.exec('ALTER TABLE users ADD COLUMN agreed INTEGER'),
]

// Ichidagi hamma yozuv yo birga saqlanadi, yo hech biri
export function atomic(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
