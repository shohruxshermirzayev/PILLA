// Docker'siz mahalliy baza.
//
// Jarayon ichida ishlaydigan PostgreSQL (PGlite) ni PostgreSQL tarmoq protokoli
// orqali ochadi, shunda ilova unga oddiy bazaga ulangandek ulanadi:
//
//   pnpm db:dev                       # alohida terminalda, ishlab turadi
//   pnpm db:migrate                   # jadvallarni yaratadi
//   pnpm dev
//
// .env da:  DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/postgres
//
// Bu faqat ishlab chiqish uchun: bitta ulanish orqali ishlaydi va ishchi
// serverdagi PostgreSQL o'rnini bosmaydi. Docker o'rnatilgan bo'lsa,
// infra/docker/compose.dev.yml dagi haqiqiy PostgreSQL dan foydalaning.

import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.POSTGRES_PORT ?? 5432);
// PILLA_DB_MEMORY=1 bo'lsa ma'lumot xotirada turadi va to'xtaganda yo'qoladi (sinov uchun).
const inMemory = process.env.PILLA_DB_MEMORY === '1';
const dataDir = fileURLToPath(new URL('../.data/pglite', import.meta.url));

if (!inMemory) await mkdir(dataDir, { recursive: true });
const db = await PGlite.create(inMemory ? undefined : dataDir);
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
await server.start();

const { rows } = await db.query('select version()');
console.log(`Mahalliy baza tayyor: postgresql://postgres:postgres@127.0.0.1:${port}/postgres`);
console.log(`  ${rows[0].version.split(' on ')[0]} · ${inMemory ? 'xotirada (saqlanmaydi)' : dataDir}`);
console.log("  To'xtatish: Ctrl+C");

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await server.stop();
  await db.close();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
