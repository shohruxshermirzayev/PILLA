import { authIdentifier, DATABASE_ERRORS } from '@pilla/shared';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  apiConfig,
  completeMfa,
  createAuthAccount,
  removeTestAccounts,
  request,
  signIn,
  type ApiConfig,
} from '../support/api.js';

/**
 * Ro'yxatdan o'tish — boshidan oxirigacha, haqiqiy Supabase'da (Auth + REST API + baza).
 *
 * `registration.test.ts` qoidalarni baza darajasida tekshiradi. Bu yerda butun zanjir sinaladi, ya'ni
 * server bajaradigan ishning aynan o'zi:
 *   1. Auth hisobi username'dan hosil qilingan manzil bilan yaratiladi (D-45);
 *   2. ariza maxfiy kalit bilan yaratiladi;
 *   3. foydalanuvchi username va parol bilan kiradi va ariza holatini ko'radi;
 *   4. Admin ikki bosqichli kirishdan o'tgan seansda qaror qiladi.
 * Faqat ishlab turgan Supabase'da yuradi; sinov hisoblari oxirida o'chiriladi.
 */
const config = apiConfig();

describe.skipIf(!config)("ro'yxatdan o'tish: REST API orqali (haqiqiy tokenlar bilan)", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(5).toString('hex');
  const password = `Pilla-${randomBytes(9).toString('base64url')}`;
  const created: string[] = [];
  const admin = { id: '', username: `reg_admin_${suffix}`, token: '', tokenWithMfa: '' };
  let database: pg.Client;
  let phoneCounter = 0;

  const nextPhone = () => {
    phoneCounter += 1;
    return `+99895${String(Number.parseInt(suffix.slice(0, 5), 16) % 100_000).padStart(5, '0')}${String(phoneCounter).padStart(2, '0')}`;
  };

  const rpc = <T = unknown>(name: string, body: unknown, options: { key?: string; token?: string } = {}) =>
    request<T>(api, `/rest/v1/rpc/${name}`, { method: 'POST', body, ...options });

  const applicationFor = (username: string, overrides: Record<string, unknown> = {}) => ({
    p_username: username,
    p_phone: nextPhone(),
    p_first_name: 'Aziza',
    p_last_name: 'Karimova',
    p_patronymic: 'Anvar qizi',
    p_institution_id: null,
    p_institution_other: "Farg'ona davlat universiteti",
    p_faculty_name: 'Pedagogika fakulteti',
    p_specialization_name: "Boshlang'ich ta'lim",
    p_course_year: 2,
    p_group_name: 'BT-21',
    p_study_form: 'full_time',
    ...overrides,
  });

  /** Server bajaradigan ro'yxatdan o'tkazish: Auth hisobi + ariza. */
  const register = async (label: string, overrides: Record<string, unknown> = {}) => {
    const username = `reg_${label}_${suffix}`;
    const id = await createAuthAccount(api, authIdentifier(username), password);
    created.push(id);
    const response = await rpc('create_registration', { p_user_id: id, ...applicationFor(username, overrides) }, { key: api.secretKey });
    expect(response.status, `ariza yaratilmadi: ${JSON.stringify(response.body)}`).toBe(204);
    return { id, username };
  };

  const statusOf = async (id: string) =>
    (await database.query<{ status: string }>('select status::text from public.profiles where id = $1', [id])).rows[0]?.status;

  beforeAll(async () => {
    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();

    // Admin: birinchi Admin server buyrug'i bilan yaratiladi (D-48); bu yerda to'g'ridan-to'g'ri bazaga yoziladi.
    admin.id = await createAuthAccount(api, authIdentifier(admin.username), password);
    created.push(admin.id);
    await database.query(
      "insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Sinov', 'Admin')",
      [admin.id, admin.username, nextPhone()],
    );
    await database.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [admin.id]);
    admin.token = await signIn(api, authIdentifier(admin.username), password);
    admin.tokenWithMfa = await completeMfa(api, admin.token, `reg-${suffix}`);
  });

  afterAll(async () => {
    if (database) {
      try {
        await removeTestAccounts(database, api, created);
      } finally {
        await database.end();
      }
    }
  });

  it("kirmagan foydalanuvchi muassasalar ro'yxatini oladi", async () => {
    const response = await request<{ name: Record<string, string> }[]>(api, '/rest/v1/institutions?select=name');
    expect(response.status).toBe(200);
    expect(response.body.map((row) => row.name.uz)).toContain('Namangan davlat universiteti');
  });

  it("kirmagan foydalanuvchi muassasa qo'sha olmaydi", async () => {
    const response = await request<{ code: string }>(api, '/rest/v1/institutions', {
      method: 'POST',
      body: { name: { uz: 'Soxta universitet' } },
    });
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('42501');
  });

  it("username bandligini faqat server (maxfiy kalit) so'ray oladi", async () => {
    const free = `reg_free_${suffix}`;
    const anonymous = await rpc<{ code: string }>('username_available', { p_username: free });
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('42501');

    const signedIn = await rpc<{ code: string }>('username_available', { p_username: free }, { token: admin.tokenWithMfa });
    expect(signedIn.status).toBe(403);
    expect(signedIn.body.code).toBe('42501');

    const server = await rpc<boolean>('username_available', { p_username: free }, { key: api.secretKey });
    expect(server).toEqual({ status: 200, body: true });
    const taken = await rpc<boolean>('username_available', { p_username: ` ${admin.username.toUpperCase()} ` }, { key: api.secretKey });
    expect(taken).toEqual({ status: 200, body: false });
  });

  it("arizani faqat server yarata oladi: ochiq kalit va foydalanuvchi tokeni bilan rad etiladi", async () => {
    const username = `reg_denied_${suffix}`;
    const id = await createAuthAccount(api, authIdentifier(username), password);
    created.push(id);
    const body = { p_user_id: id, ...applicationFor(username) };

    const anonymous = await rpc<{ code: string }>('create_registration', body);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('42501');

    const own = await rpc<{ code: string }>('create_registration', body, { token: await signIn(api, authIdentifier(username), password) });
    expect(own.status).toBe(403);
    expect(own.body.code).toBe('42501');

    const privileged = await rpc<{ code: string }>('create_registration', body, { token: admin.tokenWithMfa });
    expect(privileged.status).toBe(403);
    expect(await statusOf(id)).toBeUndefined();
  });

  it("ro'yxatdan o'tgan foydalanuvchi username va parol bilan kiradi va faqat o'z arizasini ko'radi (D-45)", async () => {
    const applicant = await register('flow');
    expect(await statusOf(applicant.id)).toBe('pending');

    // Kirish: username → texnik manzil. Katta harf bilan yozilgan username ham shu hisobga olib boradi.
    const token = await signIn(api, authIdentifier(applicant.username.toUpperCase()), password);
    const profiles = await request<Record<string, unknown>[]>(api, '/rest/v1/profiles?select=id,status,first_name,course_year', { token });
    expect(profiles.status).toBe(200);
    expect(profiles.body).toEqual([{ id: applicant.id, status: 'pending', first_name: 'Aziza', course_year: 2 }]);

    // Tasdiqlanmagan hisob rollar ma'lumotnomasini ko'rmaydi.
    const roles = await request<unknown[]>(api, '/rest/v1/roles?select=code', { token });
    expect(roles.body).toEqual([]);
  });

  it("noto'g'ri parol va mavjud bo'lmagan username bir xil javob oladi: username bor-yo'qligi oshkor bo'lmaydi", async () => {
    const applicant = await register('enum');
    const attempt = (username: string, secret: string) =>
      request<Record<string, unknown>>(api, '/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: { email: authIdentifier(username), password: secret },
      });
    const wrongPassword = await attempt(applicant.username, `${password}-xato`);
    const unknownUser = await attempt(`reg_yoq_${suffix}`, password);
    expect(wrongPassword.status).toBe(400);
    expect(unknownUser.status).toBe(wrongPassword.status);
    expect(unknownUser.body).toEqual(wrongPassword.body);
  });

  it('band username bilan ikkinchi ariza yaratilmaydi', async () => {
    const first = await register('dup');
    // Ikkinchi Auth hisobini shu username bilan yaratib bo'lmaydi: manzil band.
    const again = await request(api, '/auth/v1/admin/users', {
      method: 'POST',
      key: api.secretKey,
      body: { email: authIdentifier(first.username), password, email_confirm: true },
    });
    expect(again.status).toBe(422);
    // Ariza funksiyasi ham band telefonni alohida kod bilan rad etadi.
    const other = `reg_dup2_${suffix}`;
    const id = await createAuthAccount(api, authIdentifier(other), password);
    created.push(id);
    const { rows } = await database.query<{ phone: string }>('select phone from public.profiles where id = $1', [first.id]);
    const response = await rpc<{ code: string }>(
      'create_registration',
      { p_user_id: id, ...applicationFor(other, { p_phone: rows[0]!.phone }) },
      { key: api.secretKey },
    );
    expect(response.status).toBe(400);
    expect(response.body.code).toBe(DATABASE_ERRORS.phoneTaken);
  });

  it("Auth hisobi username'ga mos kelmasa ariza yaratilmaydi", async () => {
    const id = await createAuthAccount(api, authIdentifier(`reg_mismatch_a_${suffix}`), password);
    created.push(id);
    const response = await rpc<{ code: string }>(
      'create_registration',
      { p_user_id: id, ...applicationFor(`reg_mismatch_b_${suffix}`) },
      { key: api.secretKey },
    );
    expect(response.status).toBe(400);
    expect(response.body.code).toBe(DATABASE_ERRORS.identityMismatch);
  });

  it("Admin TOTP'siz seansda qaror qila olmaydi; ikki bosqichli kirishdan o'tgach tasdiqlaydi", async () => {
    const applicant = await register('approve');
    const decision = { p_profile_id: applicant.id, p_decision: 'approved' };

    const withoutMfa = await rpc<{ code: string }>('review_registration', decision, { token: admin.token });
    expect(withoutMfa.status).toBe(400);
    expect(withoutMfa.body.code).toBe(DATABASE_ERRORS.notFound);
    expect(await statusOf(applicant.id)).toBe('pending');

    const withMfa = await rpc('review_registration', decision, { token: admin.tokenWithMfa });
    expect(withMfa.status).toBe(204);
    expect(await statusOf(applicant.id)).toBe('active');

    // Talaba endi faol: o'z rolini va qaror tarixini ko'radi.
    const token = await signIn(api, authIdentifier(applicant.username), password);
    const roles = await request<{ role_code: string }[]>(api, '/rest/v1/user_roles?select=role_code', { token });
    expect(roles.body).toEqual([{ role_code: 'student' }]);
    const reviews = await request<Record<string, unknown>[]>(api, '/rest/v1/my_registration_reviews?select=*', { token });
    expect(reviews.status).toBe(200);
    expect(reviews.body).toHaveLength(1);
    expect(Object.keys(reviews.body[0]!).sort()).toEqual(['decided_at', 'decision', 'id', 'reason']);
    expect(reviews.body[0]).toMatchObject({ decision: 'approved', reason: null });
    // To'liq tarix jadvali talabaga bo'sh ko'rinadi.
    const full = await request<unknown[]>(api, '/rest/v1/registration_reviews?select=id', { token });
    expect(full.body).toEqual([]);
  });

  it("ariza egasi o'zini tasdiqlay olmaydi", async () => {
    const applicant = await register('self');
    const token = await signIn(api, authIdentifier(applicant.username), password);
    const response = await rpc<{ code: string }>('review_registration', { p_profile_id: applicant.id, p_decision: 'approved' }, { token });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe(DATABASE_ERRORS.notFound);
    expect(await statusOf(applicant.id)).toBe('pending');
  });

  it("qo'shimcha ma'lumot so'ralgan ariza egasi uni to'ldirib qayta yuboradi", async () => {
    const applicant = await register('info');
    const asked = await rpc(
      'review_registration',
      { p_profile_id: applicant.id, p_decision: 'info_requested', p_reason: "Guruh nomini to'liq yozing" },
      { token: admin.tokenWithMfa },
    );
    expect(asked.status).toBe(204);

    const token = await signIn(api, authIdentifier(applicant.username), password);
    const reviews = await request<{ decision: string; reason: string }[]>(api, '/rest/v1/my_registration_reviews?select=decision,reason', { token });
    expect(reviews.body).toEqual([{ decision: 'info_requested', reason: "Guruh nomini to'liq yozing" }]);

    const { p_username: _username, ...fields } = applicationFor(applicant.username, { p_group_name: 'BT-21-uzb' });
    const resubmitted = await rpc('resubmit_registration', fields, { token });
    expect(resubmitted.status).toBe(204);
    expect(await statusOf(applicant.id)).toBe('pending');

    const again = await rpc<{ code: string }>('resubmit_registration', fields, { token });
    expect(again.status).toBe(400);
    expect(again.body.code).toBe(DATABASE_ERRORS.invalidState);
  });

  it("Admin hisobni bloklaydi: bloklangan foydalanuvchi shu zahoti ma'lumotdan mahrum bo'ladi; blokdan chiqaradi", async () => {
    const applicant = await register('block');
    await rpc('review_registration', { p_profile_id: applicant.id, p_decision: 'approved' }, { token: admin.tokenWithMfa });
    const token = await signIn(api, authIdentifier(applicant.username), password);
    const rolesVisible = async () => (await request<unknown[]>(api, '/rest/v1/roles?select=code', { token })).body.length;
    expect(await rolesVisible()).toBe(4);

    const blocked = await rpc('set_profile_blocked', { p_profile_id: applicant.id, p_blocked: true, p_reason: 'Sinov' }, { token: admin.tokenWithMfa });
    expect(blocked.status).toBe(204);
    // Token hali amal qiladi, lekin baza har bir so'rovda hisob holatini tekshiradi.
    expect(await rolesVisible()).toBe(0);

    const own = await rpc<{ code: string }>('set_profile_blocked', { p_profile_id: admin.id, p_blocked: true }, { token: admin.tokenWithMfa });
    expect(own.status).toBe(400);
    expect(own.body.code).toBe(DATABASE_ERRORS.ownAccount);

    const unblocked = await rpc('set_profile_blocked', { p_profile_id: applicant.id, p_blocked: false }, { token: admin.tokenWithMfa });
    expect(unblocked.status).toBe(204);
    expect(await rolesVisible()).toBe(4);
  });

  it("Admin rol beradi va oladi; o'z Admin rolini ola olmaydi; talaba o'ziga rol bera olmaydi", async () => {
    const applicant = await register('roles');
    await rpc('review_registration', { p_profile_id: applicant.id, p_decision: 'approved' }, { token: admin.tokenWithMfa });
    const token = await signIn(api, authIdentifier(applicant.username), password);

    const escalation = await rpc<{ code: string }>('grant_role', { p_user_id: applicant.id, p_role_code: 'admin' }, { token });
    expect(escalation.status).toBe(400);
    expect(escalation.body.code).toBe(DATABASE_ERRORS.notFound);

    const granted = await rpc('grant_role', { p_user_id: applicant.id, p_role_code: 'tech_admin' }, { token: admin.tokenWithMfa });
    expect(granted.status).toBe(204);
    const roles = await request<{ role_code: string }[]>(api, '/rest/v1/user_roles?select=role_code&order=role_code', { token });
    expect(roles.body).toEqual([{ role_code: 'student' }, { role_code: 'tech_admin' }]);

    const revoked = await rpc('revoke_role', { p_user_id: applicant.id, p_role_code: 'tech_admin' }, { token: admin.tokenWithMfa });
    expect(revoked.status).toBe(204);

    const own = await rpc<{ code: string }>('revoke_role', { p_user_id: admin.id, p_role_code: 'admin' }, { token: admin.tokenWithMfa });
    expect(own.status).toBe(400);
    expect(own.body.code).toBe(DATABASE_ERRORS.ownAccount);
  });

  it('har bir amal audit jurnaliga yozilgan; Admin uni ko\'radi, talaba ko\'rmaydi', async () => {
    const applicant = await register('audit');
    await rpc('review_registration', { p_profile_id: applicant.id, p_decision: 'approved' }, { token: admin.tokenWithMfa });

    const entries = await request<{ action: string; actor_id: string }[]>(
      api,
      `/rest/v1/audit_logs?select=action,actor_id&entity_id=eq.${applicant.id}&order=created_at`,
      { token: admin.tokenWithMfa },
    );
    expect(entries.status).toBe(200);
    expect(entries.body).toEqual([
      { action: 'registrations.submitted', actor_id: applicant.id },
      { action: 'registrations.approved', actor_id: admin.id },
    ]);

    const token = await signIn(api, authIdentifier(applicant.username), password);
    const hidden = await request<unknown[]>(api, '/rest/v1/audit_logs?select=action', { token });
    expect(hidden.body).toEqual([]);
  });

  it("ichki yordamchi funksiyalar API orqali chaqirilmaydi", async () => {
    for (const name of ['audit', 'auth_identifier', 'lock_admin_membership', 'active_admin_count', 'authorize_membership_change']) {
      const response = await rpc(name, {}, { token: admin.tokenWithMfa });
      expect(response.status, name).toBe(404);
    }
  });

  // -------------------------------------------------------------------------------------------
  // Bir vaqtda bajariladigan amallar: ikki alohida ulanish, har biri o'z tranzaksiyasida. Jarayon
  // ichidagi bazada bitta ulanish bor, shuning uchun bu holat faqat shu yerda sinaladi.
  // Bu testlar faylning oxirida turadi: ular Adminlar tarkibini o'zgartiradi.
  // -------------------------------------------------------------------------------------------
  describe('bir vaqtda bajarilgan amallar', () => {
    /** `private.lock_admin_membership()` ushlaydigan qulf raqami. */
    const ADMIN_MEMBERSHIP_LOCK = 7305001;
    const connections: pg.Client[] = [];

    const connect = async (): Promise<pg.Client> => {
      const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
      await client.connect();
      connections.push(client);
      return client;
    };

    const createAdmin = async (label: string): Promise<string> => {
      const username = `reg_${label}_${suffix}`;
      const id = await createAuthAccount(api, authIdentifier(username), password);
      created.push(id);
      await database.query(
        "insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Sinov', 'Admin')",
        [id, username, nextPhone()],
      );
      await database.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [id]);
      return id;
    };

    /** Tranzaksiyani REST API bajaradigan holatda boshlaydi: rol va ikki bosqichli kirishdan o'tgan so'rov egasi. */
    const beginAs = async (client: pg.Client, userId: string) => {
      await client.query('begin');
      await client.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ role: 'authenticated', sub: userId, aal: 'aal2' }),
      ]);
      await client.query('set local role authenticated');
    };

    /** Navbat qulfini kutayotgan ulanish paydo bo'lguncha kutadi. */
    const waitUntilQueued = async () => {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        const { rows } = await database.query<{ total: number }>(
          "select count(*)::int as total from pg_locks where locktype = 'advisory' and objid = $1 and not granted",
          [ADMIN_MEMBERSHIP_LOCK],
        );
        if (rows[0]!.total > 0) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error('Ikkinchi amal navbatga turmadi: u birinchisini kutmasdan bajarilgan');
    };

    const activeAdmins = async (ids: string[]) =>
      (
        await database.query<{ user_id: string }>(
          "select user_id::text from public.user_roles where role_code = 'admin' and revoked_at is null and user_id = any($1::uuid[])",
          [ids],
        )
      ).rows.map((row) => row.user_id);

    afterAll(async () => {
      for (const client of connections) {
        await client.query('rollback').catch(() => undefined);
        await client.end().catch(() => undefined);
      }
    });

    it("ikki Admin bir vaqtda bir-birining rolini olib tashlasa, faqat birinchisi bajariladi", async () => {
      const second = await createAdmin('race_fn');
      const first = await connect();
      const other = await connect();
      await beginAs(first, admin.id);
      await beginAs(other, second);

      // Birinchi Admin ikkinchisining rolini oladi, lekin tranzaksiyani hali yakunlamagan.
      await first.query("select public.revoke_role($1::uuid, 'admin')", [second]);
      // Ikkinchi Admin shu paytda birinchisining rolini olmoqchi: u hali o'zini Admin deb ko'radi.
      const outcome = other
        .query("select public.revoke_role($1::uuid, 'admin')", [admin.id])
        .then(() => 'bajarildi', (error: { code?: string }) => error.code ?? 'xato');
      await waitUntilQueued();

      await first.query('commit');
      // Navbati kelganda ruxsat qayta tekshiriladi: ikkinchi Admin endi Admin emas.
      expect(await outcome).toBe(DATABASE_ERRORS.notFound);
      await other.query('rollback');
      expect(await activeAdmins([admin.id, second])).toEqual([admin.id]);
    });

    it("to'g'ridan-to'g'ri SQL bilan ham ikki Adminni bir vaqtda olib tashlab bo'lmaydi: tizim Adminsiz qolmaydi", async () => {
      const third = await createAdmin('race_sql');
      expect((await database.query<{ total: number }>('select private.active_admin_count() as total')).rows[0]!.total).toBe(2);
      const first = await connect();
      const other = await connect();
      const revoke = "update public.user_roles set revoked_at = now() where user_id = $1 and role_code = 'admin' and revoked_at is null";

      await first.query('begin');
      await first.query(revoke, [third]);
      await other.query('begin');
      const outcome = other.query(revoke, [admin.id]).then(() => 'bajarildi', (error: { code?: string }) => error.code ?? 'xato');
      await waitUntilQueued();

      await first.query('commit');
      expect(await outcome).toBe(DATABASE_ERRORS.lastAdmin);
      await other.query('rollback');
      expect(await activeAdmins([admin.id, third])).toEqual([admin.id]);
      expect((await database.query<{ total: number }>('select private.active_admin_count() as total')).rows[0]!.total).toBe(1);
    });
  });
});
