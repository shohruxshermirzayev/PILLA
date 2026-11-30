import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apiConfig, request, totp, type ApiConfig } from '../support/api.js';

/**
 * RLS — boshidan oxirigacha: haqiqiy Auth tokeni → REST API → baza siyosatlari.
 *
 * `rls.test.ts` siyosatlarni baza darajasida tekshiradi. Bu yerda esa butun zanjir sinaladi:
 * foydalanuvchi parol bilan kiradi (Admin TOTP'dan ham o'tadi), olingan token REST API'ga yuboriladi
 * va javob rolga mos bo'lishi kerak. Faqat ishlab turgan Supabase'da yuradi; sinov hisoblari va
 * profillari oxirida o'chiriladi.
 */
const config = apiConfig();

describe.skipIf(!config)('RLS: REST API orqali (haqiqiy tokenlar bilan)', () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(5).toString('hex');
  const password = `Pilla-${randomBytes(9).toString('base64url')}`;
  const users: Record<'pending' | 'student' | 'techAdmin' | 'admin', { id: string; token: string }> = {
    pending: { id: '', token: '' },
    student: { id: '', token: '' },
    techAdmin: { id: '', token: '' },
    admin: { id: '', token: '' },
  };
  let adminTokenWithMfa = '';
  let database: pg.Client;

  const email = (label: string) => `rls-${label.toLowerCase()}-${suffix}@example.test`;

  const createAuthUser = async (label: string): Promise<string> => {
    const response = await request<{ id: string }>(api, '/auth/v1/admin/users', {
      method: 'POST',
      key: api.secretKey,
      body: { email: email(label), password, email_confirm: true },
    });
    expect(response.status, `Auth foydalanuvchisi yaratilmadi: ${label}`).toBe(200);
    return response.body.id;
  };

  const signIn = async (label: string): Promise<string> => {
    const response = await request<{ access_token: string }>(api, '/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: email(label), password },
    });
    expect(response.status, `kirish muvaffaqiyatsiz: ${label}`).toBe(200);
    return response.body.access_token;
  };

  /** TOTP omilini qo'shadi va tasdiqlaydi; ikki bosqichli kirishdan o'tgan (aal2) tokenni qaytaradi. */
  const completeMfa = async (token: string): Promise<string> => {
    const enrolled = await request<{ id: string; totp: { secret: string } }>(api, '/auth/v1/factors', {
      method: 'POST',
      token,
      body: { factor_type: 'totp', friendly_name: `rls-${suffix}` },
    });
    expect(enrolled.status).toBe(200);
    const challenge = await request<{ id: string }>(api, `/auth/v1/factors/${enrolled.body.id}/challenge`, {
      method: 'POST',
      token,
    });
    expect(challenge.status).toBe(200);
    const verified = await request<{ access_token: string }>(api, `/auth/v1/factors/${enrolled.body.id}/verify`, {
      method: 'POST',
      token,
      body: { challenge_id: challenge.body.id, code: totp(enrolled.body.totp.secret) },
    });
    expect(verified.status).toBe(200);
    return verified.body.access_token;
  };

  const profilesVisibleTo = async (token: string): Promise<string[]> => {
    const response = await request<{ id: string }[]>(api, '/rest/v1/profiles?select=id', { token });
    expect(response.status).toBe(200);
    return response.body.map((row) => row.id);
  };

  beforeAll(async () => {
    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();

    const statuses = { pending: 'pending', student: 'active', techAdmin: 'active', admin: 'active' } as const;
    const roles = { student: 'student', techAdmin: 'tech_admin', admin: 'admin' } as const;
    let index = 0;
    for (const label of Object.keys(users) as (keyof typeof users)[]) {
      index += 1;
      const id = await createAuthUser(label);
      users[label].id = id;
      await database.query('insert into public.profiles (id, username, phone, status) values ($1, $2, $3, $4)', [
        id,
        `rls_${label.toLowerCase()}_${suffix}`,
        `+99893${String(Number.parseInt(suffix.slice(0, 5), 16) % 1_000_000).padStart(6, '0')}${index}`,
        statuses[label],
      ]);
      if (label !== 'pending') {
        await database.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, roles[label]]);
      }
      users[label].token = await signIn(label);
    }
    adminTokenWithMfa = await completeMfa(users.admin.token);
  });

  afterAll(async () => {
    const ids = Object.values(users)
      .map((user) => user.id)
      .filter(Boolean);
    if (database) {
      await database.query('delete from public.user_roles where user_id = any($1::uuid[])', [ids]);
      await database.query('delete from public.profiles where id = any($1::uuid[])', [ids]);
      await database.end();
    }
    for (const id of ids) {
      await request(api, `/auth/v1/admin/users/${id}`, { method: 'DELETE', key: api.secretKey });
    }
  });

  it("anonim so'rov (tokensiz) profillarni o'qiy olmaydi", async () => {
    const response = await request<{ code: string }>(api, '/rest/v1/profiles?select=id');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('42501');
  });

  it("maxfiy kalit bilan ham jadvallar yopiq: service_role ga huquq berilmagan", async () => {
    const response = await request<{ code: string }>(api, '/rest/v1/profiles?select=id', { key: api.secretKey });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('42501');
  });

  it("tasdiqlanmagan hisob faqat o'z arizasi holatini ko'radi", async () => {
    const response = await request<{ id: string; status: string }[]>(api, '/rest/v1/profiles?select=id,status', {
      token: users.pending.token,
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ id: users.pending.id, status: 'pending' }]);
  });

  it("tasdiqlanmagan hisob rollar ma'lumotnomasini ham ko'rmaydi", async () => {
    const response = await request<unknown[]>(api, '/rest/v1/roles?select=code', { token: users.pending.token });
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("talaba faqat o'z profilini ko'radi; boshqasini kalit bo'yicha so'rasa bo'sh javob oladi", async () => {
    expect(await profilesVisibleTo(users.student.token)).toEqual([users.student.id]);
    const other = await request<unknown[]>(api, `/rest/v1/profiles?select=id&id=eq.${users.admin.id}`, {
      token: users.student.token,
    });
    expect(other.status).toBe(200);
    expect(other.body).toEqual([]);
  });

  it("talaba o'z tilini o'zgartira oladi", async () => {
    const response = await request<{ locale: string }[]>(api, `/rest/v1/profiles?id=eq.${users.student.id}&select=locale`, {
      method: 'PATCH',
      token: users.student.token,
      body: { locale: 'ru' },
      headers: { Prefer: 'return=representation' },
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual([{ locale: 'ru' }]);
  });

  it("talaba o'z holatini o'zgartira olmaydi", async () => {
    const response = await request<{ code: string }>(api, `/rest/v1/profiles?id=eq.${users.student.id}`, {
      method: 'PATCH',
      token: users.student.token,
      body: { status: 'blocked' },
    });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('42501');
    const check = await database.query('select status::text from public.profiles where id = $1', [users.student.id]);
    expect(check.rows[0].status).toBe('active');
  });

  it("talaba boshqa foydalanuvchining tilini o'zgartira olmaydi", async () => {
    const response = await request<unknown[]>(api, `/rest/v1/profiles?id=eq.${users.admin.id}&select=id`, {
      method: 'PATCH',
      token: users.student.token,
      body: { locale: 'en' },
      headers: { Prefer: 'return=representation' },
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
    const check = await database.query('select locale from public.profiles where id = $1', [users.admin.id]);
    expect(check.rows[0].locale).toBe('uz');
  });

  it("talaba niqoblangan ko'rinishdan hech narsa olmaydi", async () => {
    const response = await request<unknown[]>(api, '/rest/v1/profiles_masked?select=id', { token: users.student.token });
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("texnik administrator profillar jadvalida faqat o'zini ko'radi", async () => {
    expect(await profilesVisibleTo(users.techAdmin.token)).toEqual([users.techAdmin.id]);
  });

  it("texnik administrator niqoblangan ko'rinishda hammani ko'radi, shaxsiy maydonlarsiz", async () => {
    const response = await request<Record<string, unknown>[]>(api, '/rest/v1/profiles_masked?select=*', {
      token: users.techAdmin.token,
    });
    expect(response.status).toBe(200);
    const ids = response.body.map((row) => row.id);
    for (const user of Object.values(users)) expect(ids).toContain(user.id);
    for (const row of response.body) {
      expect(Object.keys(row).sort()).toEqual(['created_at', 'deleted_at', 'id', 'is_test_account', 'status', 'updated_at']);
    }
    const personal = await request(api, '/rest/v1/profiles_masked?select=username', { token: users.techAdmin.token });
    expect(personal.status).toBe(400);
  });

  it("Admin TOTP'siz seansda faqat o'z profilini ko'radi", async () => {
    expect(await profilesVisibleTo(users.admin.token)).toEqual([users.admin.id]);
  });

  it("Admin ikki bosqichli kirishdan o'tgach barcha profillarni ko'radi", async () => {
    const visible = await profilesVisibleTo(adminTokenWithMfa);
    for (const user of Object.values(users)) expect(visible).toContain(user.id);
  });

  it("ruxsat tekshiruvchi funksiya API orqali chaqirilmaydi", async () => {
    const response = await request(api, '/rest/v1/rpc/has_permission', {
      method: 'POST',
      token: adminTokenWithMfa,
      body: { permission: 'users.read', scope: 'all' },
    });
    expect(response.status).toBe(404);
  });
});
