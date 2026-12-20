// Kết nối PostgreSQL: Neon (miễn phí) khi có DATABASE_URL; khi chạy thử trên máy thì dùng PGlite (Postgres chạy trong Node).
import { neon } from '@neondatabase/serverless';
import { SCHEMA } from './schema.js';
import { hashPassword } from './crypto.js';
import { HttpError } from './http.js';

let run, batchRun, readyP;

async function connect() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const sql = neon(url);
    run = (text, params = []) => sql.query(text, params);
    batchRun = list => sql.transaction(txn => list.map(([t, p = []]) => txn.query(t, p)));
    return;
  }
  if (process.env.VERCEL) throw new HttpError(503, 'Chưa cấu hình DATABASE_URL. Xem README, mục "Cơ sở dữ liệu".');
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || '.data/pglite';
  (await import('node:fs')).mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir);
  await db.waitReady;
  run = async (text, params = []) => (await db.query(text, params)).rows;
  batchRun = list => db.transaction(async tx => {
    const out = [];
    for (const [t, p = []] of list) out.push((await tx.query(t, p)).rows);
    return out;
  });
}

async function seedAdmin() {
  const username = (process.env.ADMIN_USERNAME || 'admin').toLowerCase();
  const pw = process.env.ADMIN_PASSWORD || 'admin';
  const exist = await run('SELECT id FROM users WHERE username = $1', [username]);
  if (!exist.length) {
    await run(`INSERT INTO users (username, name, pass_hash, role) VALUES ($1, 'Quản trị viên', $2, 'admin')`, [username, await hashPassword(pw)]);
  } else if (process.env.ADMIN_PASSWORD) {
    // Đặt ADMIN_PASSWORD trong biến môi trường là cách đổi mật khẩu admin an toàn nhất.
    await run(`UPDATE users SET pass_hash = $2, role = 'admin' WHERE username = $1`, [username, await hashPassword(pw)]);
  }
}

export function ready() {
  readyP ||= (async () => {
    await connect();
    const t = await run(`SELECT to_regclass('public.users') AS t`);
    if (!t[0]?.t) await batchRun(SCHEMA.map(s => [s]));
    await seedAdmin();
  })().catch(e => { readyP = null; throw e; });
  return readyP;
}

/** Chạy một câu lệnh, trả về mảng dòng. */
export async function q(text, params = []) { await ready(); return run(text, params); }
/** Chạy nhiều câu lệnh trong một giao dịch. list = [[text, params], ...] */
export async function batch(list) { await ready(); return batchRun(list); }

/** Mili giây từ epoch, luôn là số (tránh khác biệt kiểu giữa Neon và PGlite). */
export const MS = col => `(extract(epoch from ${col}) * 1000)::float8`;
/** Ngày dạng YYYY-MM-DD. */
export const DAY = col => `to_char(${col}, 'YYYY-MM-DD')`;
