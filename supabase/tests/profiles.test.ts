import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createAuthUser,
  createProfile,
  createTestDatabase,
  expectFailure,
  insertProfile,
  SQLSTATE,
  type TestDatabase,
  validProfile,
} from './support/database.js';

/**
 * `profiles` — eski `users` jadvalining o'rni (apps/api/test/database.e2e-spec.ts, "users" bo'limi).
 * Har bir eski testning yangi tizimdagi o'rni: docs/M2_REPORT.md §3.
 */
describe('profiles', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  it("standart qiymatlar: tasdiqlanmagan, o'zbek tili, tizim mavzusi, sinov hisobi emas", async () => {
    const id = await createProfile(db);
    const [profile] = await db.query(
      `select status::text, locale, theme, is_test_account, deleted_at::text,
              created_at is not null as has_created_at, created_at = updated_at as same_times
       from public.profiles where id = $1`,
      [id],
    );
    expect(profile).toEqual({
      status: 'pending',
      locale: 'uz',
      theme: 'system',
      is_test_account: false,
      deleted_at: null,
      has_created_at: true,
      same_times: true,
    });
  });

  it('profil kaliti Supabase Auth foydalanuvchisi kaliti bilan bir xil', async () => {
    const id = await createProfile(db);
    const [row] = await db.query<{ matches: boolean }>(
      'select exists (select 1 from auth.users u join public.profiles p on p.id = u.id where u.id = $1) as matches',
      [id],
    );
    expect(row?.matches).toBe(true);
  });

  it("Auth foydalanuvchisi yo'q bo'lsa profil yaratilmaydi", async () => {
    const failure = await expectFailure(db, () => insertProfile(db, randomUUID()));
    expect(failure.code).toBe(SQLSTATE.foreignKeyViolation);
  });

  it("profili bor Auth foydalanuvchisini bazadan o'chirib bo'lmaydi", async () => {
    const id = await createProfile(db);
    const failure = await expectFailure(db, () => db.query('delete from auth.users where id = $1', [id]));
    expect([SQLSTATE.foreignKeyViolation, SQLSTATE.restrictViolation]).toContain(failure.code);
  });

  it('bir xil username ikkinchi marta qabul qilinmaydi', async () => {
    const { username } = validProfile();
    await createProfile(db, { username });
    const second = await createAuthUser(db);
    const failure = await expectFailure(db, () => insertProfile(db, second, { username }));
    expect(failure.code).toBe(SQLSTATE.uniqueViolation);
    expect(failure.message).toContain('profiles_username_key');
  });

  it('bir xil telefon ikkinchi marta qabul qilinmaydi', async () => {
    const { phone } = validProfile();
    await createProfile(db, { phone });
    const second = await createAuthUser(db);
    const failure = await expectFailure(db, () => insertProfile(db, second, { phone }));
    expect(failure.code).toBe(SQLSTATE.uniqueViolation);
    expect(failure.message).toContain('profiles_phone_key');
  });

  it.each(['Aziza', 'ab', '9aziza', 'aziza karimova', "o'tkir", 'a'.repeat(31)])(
    'qoidaga mos kelmaydigan username rad etiladi: %s',
    async (username) => {
      const id = await createAuthUser(db);
      const failure = await expectFailure(db, () => insertProfile(db, id, { username }));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
      expect(failure.message).toContain('profiles_username_format');
    },
  );

  it.each(['aziza', 'a_b', 'aziza.karimova', 'talaba2026', `a${'b'.repeat(29)}`])(
    'qoidaga mos username qabul qilinadi: %s',
    async (username) => {
      await expect(createProfile(db, { username })).resolves.toBeTypeOf('string');
    },
  );

  it.each(['901234567', '998901234567', '+998012345678', '+79012345678', '+99890123456'])(
    "me'yoriy bo'lmagan telefon rad etiladi: %s",
    async (phone) => {
      const id = await createAuthUser(db);
      const failure = await expectFailure(db, () => insertProfile(db, id, { phone }));
      expect(failure.code).toBe(SQLSTATE.checkViolation);
      expect(failure.message).toContain('profiles_phone_format');
    },
  );

  it("noma'lum holat rad etiladi", async () => {
    const id = await createAuthUser(db);
    const failure = await expectFailure(db, () => insertProfile(db, id, { status: 'verified' }));
    expect(failure.code).toBe(SQLSTATE.invalidTextRepresentation);
  });

  it.each(['pending', 'active', 'rejected', 'info_requested', 'blocked'])(
    '2-versiya holati qabul qilinadi: %s',
    async (status) => {
      const id = await createProfile(db, { status });
      const [row] = await db.query<{ status: string }>('select status::text from public.profiles where id = $1', [id]);
      expect(row?.status).toBe(status);
    },
  );

  it("noma'lum til va mavzu rad etiladi", async () => {
    const first = await createAuthUser(db);
    const locale = await expectFailure(db, () => insertProfile(db, first, { locale: 'de' }));
    expect(locale.code).toBe(SQLSTATE.checkViolation);
    expect(locale.message).toContain('profiles_locale_known');

    const second = await createAuthUser(db);
    const theme = await expectFailure(db, () => insertProfile(db, second, { theme: 'neon' }));
    expect(theme.code).toBe(SQLSTATE.checkViolation);
    expect(theme.message).toContain('profiles_theme_known');
  });

  it.each(['uz', 'uz-Cyrl', 'ru', 'en'])("interfeys tili qabul qilinadi: %s", async (locale) => {
    await expect(createProfile(db, { locale })).resolves.toBeTypeOf('string');
  });

  it("o'chirilmagan hisobda telefon bo'sh bo'lishi mumkin emas", async () => {
    const id = await createAuthUser(db);
    const failure = await expectFailure(db, () => insertProfile(db, id, { phone: null }));
    expect(failure.code).toBe(SQLSTATE.checkViolation);
    expect(failure.message).toContain('profiles_phone_required');
  });

  it("o'chirilgan hisobda telefon bo'shaydi va shu raqam bilan qayta ro'yxatdan o'tish mumkin", async () => {
    const { phone } = validProfile();
    const id = await createProfile(db, { phone });
    await db.query("update public.profiles set status = 'deleted', phone = null, deleted_at = now() where id = $1", [id]);

    const again = await createProfile(db, { phone });
    const [row] = await db.query<{ phone: string }>('select phone from public.profiles where id = $1', [again]);
    expect(row?.phone).toBe(phone);
  });

  describe('updated_at (D-39)', () => {
    it("yozuv o'zgarganda updated_at baza vaqtiga yangilanadi, created_at o'zgarmaydi", async () => {
      // Tranzaksiya ichida now() o'zgarmaydi, shuning uchun yozuv avval "o'tmishga" suriladi.
      // Taqqoslash faqat baza soati bilan: ilova soati aralashmaydi (K-07).
      const id = await createProfile(db);
      await db.query("update public.profiles set created_at = now() - interval '1 hour' where id = $1", [id]);
      await db.query("update public.profiles set locale = 'ru' where id = $1", [id]);
      const [row] = await db.query<{ refreshed: boolean; created_kept: boolean; after_created: boolean }>(
        `select updated_at = now() as refreshed,
                created_at = now() - interval '1 hour' as created_kept,
                updated_at > created_at as after_created
         from public.profiles where id = $1`,
        [id],
      );
      expect(row).toEqual({ refreshed: true, created_kept: true, after_created: true });
    });

    it("ilova yuborgan updated_at qiymati hisobga olinmaydi: vaqt manbai doim baza", async () => {
      const id = await createProfile(db);
      await db.query("update public.profiles set updated_at = '2001-01-01T00:00:00Z' where id = $1", [id]);
      const [row] = await db.query<{ from_database: boolean }>(
        'select updated_at = now() as from_database from public.profiles where id = $1',
        [id],
      );
      expect(row?.from_database).toBe(true);
    });
  });
});
