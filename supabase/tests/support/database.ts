import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { assertSafeTestTarget } from './target-guard.js';

const migrationsDir = fileURLToPath(new URL('../../migrations/', import.meta.url));
const shimFile = fileURLToPath(new URL('./supabase-shim.sql', import.meta.url));

export type Row = Record<string, unknown>;

export interface TestDatabase {
  /** Testlar qayerda yuryapti: jarayon ichidagi PostgreSQL yoki haqiqiy Supabase. */
  readonly target: 'pglite' | 'supabase';
  /** Bitta SQL buyrug'i; natija qatorlari qaytadi. Turlarga tayanmaslik uchun SQL'da `::text` va h.k. ishlating. */
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Testni tranzaksiya ichida boshlaydi; `rollback()` barcha o'zgarishni bekor qiladi. */
  begin(): Promise<void>;
  rollback(): Promise<void>;
  close(): Promise<void>;
}

/** `supabase/migrations/` dagi fayllar, nomi (versiyasi) bo'yicha tartibda. */
export function migrationFiles(): { version: string; name: string; sql: string }[] {
  return readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => ({
      version: file.split('_')[0]!,
      name: file,
      sql: readFileSync(`${migrationsDir}${file}`, 'utf8'),
    }));
}

/**
 * Test bazasi, unga `supabase/migrations/` dagi barcha migratsiyalar qo'llangan (D-32).
 *
 * - Standart holatda: jarayon ichidagi haqiqiy PostgreSQL (PGlite) va Supabase muhitining
 *   o'rnini bosuvchi (`supabase-shim.sql`). Docker kerak emas.
 * - `SUPABASE_DB_URL` berilgan bo'lsa: ishlab turgan Supabase bazasi (`supabase start` yoki CI).
 *   Migratsiyalarni Supabase CLI qo'llagan bo'lishi kerak; bu yerda faqat tekshiriladi.
 *
 * Har bir test `begin()` va `rollback()` orasida ishlaydi, shuning uchun bazada iz qolmaydi va
 * testlar bir-biriga ta'sir qilmaydi.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const url = process.env.SUPABASE_DB_URL;
  // Asosiy yoki tashqi bazada testlar boshlanmaydi (fail-closed, target-guard.ts).
  if (url) assertSafeTestTarget();
  return url ? connectToSupabase(url) : createInProcessDatabase();
}

async function createInProcessDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  await client.exec(readFileSync(shimFile, 'utf8'));
  for (const migration of migrationFiles()) {
    try {
      await client.exec(migration.sql);
    } catch (error) {
      throw new Error(`Migratsiya qo'llanmadi: ${migration.name}: ${(error as Error).message}`, { cause: error });
    }
  }
  return {
    target: 'pglite',
    query: async <T extends Row>(sql: string, params: unknown[] = []) => (await client.query<T>(sql, params)).rows,
    begin: async () => {
      await client.exec('begin');
    },
    rollback: async () => {
      await client.exec('rollback');
    },
    close: async () => {
      if (!client.closed) await client.close();
    },
  };
}

async function connectToSupabase(url: string): Promise<TestDatabase> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();

  // Testlar eskirgan sxemada yurmasligi uchun: lokal migratsiyalar bazadagilar bilan bir xil bo'lishi shart.
  const applied = await client.query<{ version: string }>(
    'select version from supabase_migrations.schema_migrations order by version',
  );
  const expected = migrationFiles().map((migration) => migration.version);
  const actual = applied.rows.map((row) => row.version);
  if (expected.join(',') !== actual.join(',')) {
    await client.end();
    throw new Error(
      `Bazadagi migratsiyalar lokal fayllarga mos emas. Kutilgan: [${expected.join(', ')}], bazada: [${actual.join(', ')}]. ` +
        '`supabase db reset` ni ishga tushiring.',
    );
  }

  // Testlar bazada foydalanuvchi ma'lumoti yo'q deb hisoblaydi (masalan, "yagona Admin" va Admin ko'radigan
  // profillar soni). Ma'lumot qolgan bo'lsa natija tushunarsiz yiqilmasin: sababi darhol aytiladi.
  const existing = await client.query<{ total: number }>('select count(*)::int as total from public.profiles');
  if (existing.rows[0]!.total > 0) {
    await client.end();
    throw new Error(
      `Bazada ${existing.rows[0]!.total} ta profil bor. Testlar toza bazani talab qiladi: \`supabase db reset\` ni ishga tushiring ` +
        '(lokal ma\'lumot o\'chadi) yoki testlarni `SUPABASE_DB_URL` siz, jarayon ichidagi bazada yurgizing.',
    );
  }

  return {
    target: 'supabase',
    query: async <T extends Row>(sql: string, params: unknown[] = []) => (await client.query<T>(sql, params)).rows,
    begin: async () => {
      await client.query('begin');
    },
    rollback: async () => {
      await client.query('rollback');
    },
    close: async () => {
      await client.end();
    },
  };
}

export interface DatabaseFailure {
  /** PostgreSQL xato kodi (SQLSTATE), masalan `23505` — yagonalik buzilishi. */
  code: string;
  message: string;
  /** Buzilgan cheklov nomi (bo'lsa). */
  constraint: string | undefined;
  /** Xato izohi (`raise ... using hint = ...`), bo'lsa. */
  hint?: string | undefined;
}

/**
 * Amal baza xatosi bilan tugashini kutadi va xatoni qaytaradi.
 *
 * Xato tranzaksiyani buzmasligi uchun amal saqlash nuqtasi (savepoint) ichida bajariladi:
 * test shundan keyin ham shu tranzaksiyada davom eta oladi.
 */
export async function expectFailure(db: TestDatabase, action: () => Promise<unknown>): Promise<DatabaseFailure> {
  const savepoint = `sp_${randomUUID().replaceAll('-', '')}`;
  await db.query(`savepoint ${savepoint}`);
  try {
    await action();
  } catch (error) {
    await db.query(`rollback to savepoint ${savepoint}`);
    const failure = error as { code?: string; message?: string; constraint?: string; hint?: string };
    return {
      code: failure.code ?? '',
      message: failure.message ?? String(error),
      constraint: failure.constraint,
      hint: failure.hint,
    };
  }
  await db.query(`release savepoint ${savepoint}`);
  throw new Error('Baza xatosi kutilgan edi, lekin amal muvaffaqiyatli bajarildi');
}

/** PostgreSQL xato kodlari (SQLSTATE). */
export const SQLSTATE = {
  restrictViolation: '23001',
  notNullViolation: '23502',
  foreignKeyViolation: '23503',
  uniqueViolation: '23505',
  checkViolation: '23514',
  invalidTextRepresentation: '22P02',
  insufficientPrivilege: '42501',
} as const;

export interface RequestIdentity {
  /** PostgREST so'rovni shu rol nomidan bajaradi. */
  role: 'anon' | 'authenticated' | 'service_role';
  /** Kirgan foydalanuvchi (`auth.uid()` shu qiymatni qaytaradi). */
  userId?: string;
  /** Qo'shimcha JWT maydonlari, masalan `{ aal: 'aal2' }`. */
  claims?: Record<string, unknown>;
  /**
   * `aal1` seansda TOTP holati: standart — omil yoqilgan (kod kiritilmagan); `'none'` — TOTP umuman yoqilmagan
   * (ixtiyoriy TOTP, D-67: rol huquqlari parol bilan ham ishlaydi).
   */
  mfa?: 'enrolled' | 'none';
}

const API_ROLES = new Set(['anon', 'authenticated', 'service_role']);

/**
 * Amalni API roli nomidan bajaradi — PostgREST har bir so'rovda qiladigan ishning aynan o'zi:
 * rol almashtiriladi va so'rov egasi `request.jwt.claims` ga yoziladi. RLS va GRANT'lar shu holatda
 * ishlaydi. Amal tugagach avvalgi rol va bo'sh so'rov egasi tiklanadi.
 *
 * Faqat test tranzaksiyasi ichida (`begin()` dan keyin) ishlatiladi.
 */
export async function asRole<T>(db: TestDatabase, identity: RequestIdentity, action: () => Promise<T>): Promise<T> {
  if (!API_ROLES.has(identity.role)) throw new Error(`Noma'lum API roli: ${identity.role}`);
  // `aal1` seans testlarda "TOTP yoqilgan, lekin kod kiritilmagan" holatni bildiradi: TOTP ixtiyoriy (D-67), shu
  // holatda rol huquqlari ishlamasligi kerak. Omil shu yerda (rol almashtirishdan oldin) qo'shiladi. TOTP yoqmagan
  // foydalanuvchining parol bilan kirgan seansini sinash uchun — `mfa: 'none'`.
  if (identity.userId && identity.claims?.aal === 'aal1' && identity.mfa !== 'none') {
    await db.query(
      `insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
       select gen_random_uuid(), u.id, 'totp', 'verified', now(), now() from auth.users u
       where u.id = $1 and not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')`,
      [identity.userId],
    );
  }
  const claims = {
    role: identity.role,
    ...(identity.userId ? { sub: identity.userId } : {}),
    ...identity.claims,
  };
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
  await db.query(`set local role ${identity.role}`);
  try {
    return await action();
  } finally {
    // Amal tranzaksiyani buzgan bo'lsa (kutilmagan baza xatosi) tiklash buyruqlari ham yiqiladi;
    // asl xato yo'qolmasligi uchun ular e'tiborsiz qoldiriladi — test baribir yiqiladi va tranzaksiya bekor qilinadi.
    await db.query('reset role').catch(() => undefined);
    await db.query("select set_config('request.jwt.claims', '', true)").catch(() => undefined);
  }
}

/** Foydalanuvchiga tasdiqlangan TOTP omili (TOTP yoqilgan hisob; D-67). Test tranzaksiyasi ichida. */
export async function enrollTotp(db: TestDatabase, userId: string): Promise<void> {
  await db.query(
    "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), $1, 'totp', 'verified', now(), now())",
    [userId],
  );
}

let counter = 0;

/** Har chaqiruvda yangi, takrorlanmaydigan son: test qiymatlarini (username, telefon) farqlash uchun. */
export function nextNumber(): number {
  counter += 1;
  return counter;
}

/**
 * Supabase Auth foydalanuvchisini to'g'ridan-to'g'ri `auth.users` ga yozadi va uning kalitini qaytaradi.
 * Test tranzaksiyasi ichida ishlaydi, shuning uchun test oxirida yozuv yo'qoladi.
 */
export async function createAuthUser(db: TestDatabase, email?: string): Promise<string> {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email ?? `test-${id}@example.test`]);
  return id;
}

/**
 * `public` sxemasidagi funksiyani nomlangan argumentlar bilan chaqiradi:
 * `select public.fn(p_a => $1::uuid, p_b => $2::text)`. Faqat berilgan argumentlar yuboriladi,
 * qolganlari funksiyadagi standart qiymatni oladi. `types` — argument nomi va uning SQL turi.
 */
export async function callFunction<T extends Row = Row>(
  db: TestDatabase,
  name: string,
  types: Readonly<Record<string, string>>,
  values: Readonly<Record<string, unknown>>,
): Promise<T[]> {
  const names = Object.keys(values);
  for (const argument of names) {
    if (!(argument in types)) throw new Error(`Noma'lum argument: ${name}(${argument})`);
  }
  const args = names.map((argument, index) => `${argument} => $${index + 1}::${types[argument]}`);
  return db.query<T>(`select public.${name}(${args.join(', ')}) as result`, Object.values(values));
}

export interface ProfileInput {
  username?: string;
  phone?: string | null;
  status?: string;
  locale?: string;
  theme?: string;
  first_name?: string | null;
  last_name?: string | null;
  patronymic?: string | null;
  institution_id?: string | null;
  institution_other?: string | null;
  faculty_name?: string | null;
  specialization_name?: string | null;
  course_year?: number | null;
  study_form?: string | null;
  group_name?: string | null;
  birth_date?: string | null;
  birth_place?: string | null;
  email?: string | null;
  email_verified_at?: string | null;
}

/** Qoidalarga mos profil qiymatlari; har chaqiruvda username va telefon yangi. Ism va familiya majburiy (D-47). */
export function validProfile(overrides: ProfileInput = {}): Required<Pick<ProfileInput, 'username'>> & ProfileInput {
  const n = nextNumber();
  return {
    username: `talaba${n}_${randomUUID().slice(0, 8)}`,
    phone: `+99890${String(1_000_000 + n)}`,
    first_name: 'Sinov',
    last_name: `Foydalanuvchi${n}`,
    ...overrides,
  };
}

/** Auth foydalanuvchisi va unga bog'langan profil yaratadi; profil kalitini qaytaradi. */
export async function createProfile(db: TestDatabase, overrides: ProfileInput = {}): Promise<string> {
  const id = await createAuthUser(db);
  await insertProfile(db, id, overrides);
  return id;
}

/** Berilgan kalit bilan profil qo'shadi. Ko'rsatilmagan ustunlar bazadagi standart qiymatni oladi. */
export async function insertProfile(db: TestDatabase, id: string, overrides: ProfileInput = {}): Promise<void> {
  const values: Record<string, unknown> = { id, ...validProfile(overrides) };
  const columns = Object.keys(values);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  await db.query(
    `insert into public.profiles (${columns.join(', ')}) values (${placeholders.join(', ')})`,
    Object.values(values),
  );
}

/**
 * Storage API'ni taqlid qiladi: haqiqiy Storage `storage.objects` va `storage.buckets` dan to'g'ridan-to'g'ri o'chirishni
 * `protect_delete` triggeri bilan taqiqlaydi; API xizmati o'chirishni `storage.allow_delete_query = 'true'` bilan bajaradi.
 * Bu sozlama faqat triggerni o'tkazadi — qatorlarni cheklaydigan RLS siyosatlari amal qilishda davom etadi.
 * Sozlama amal tugagach qaytariladi (tranzaksiya ichida).
 */
export async function viaStorageApi<T>(db: TestDatabase, action: () => Promise<T>): Promise<T> {
  await db.query("select set_config('storage.allow_delete_query', 'true', true)");
  try {
    return await action();
  } finally {
    await db.query("select set_config('storage.allow_delete_query', 'false', true)").catch(() => undefined);
  }
}
