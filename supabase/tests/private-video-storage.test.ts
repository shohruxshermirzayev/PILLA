import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, viaStorageApi, type TestDatabase } from './support/database.js';

/** Yopiq videolarni saqlash (supabase/migrations/20261201090000_private_video_storage.sql). */
const BUCKET = 'private-videos';

describe('yopiq video saqlash', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, status = 'active') => {
    const id = await createProfile(db, { status });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const asUser = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal1') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const asAdmin = <T>(adminId: string, action: () => Promise<T>) => asUser(adminId, action, 'aal2');
  const enable = (admin: string, settings: { enabled?: boolean; file?: number; files?: number; total?: number } = {}) =>
    asAdmin(admin, () =>
      db.query('select public.set_video_upload_settings($1, $2, $3, $4)', [settings.enabled ?? true, settings.file ?? null, settings.files ?? null, settings.total ?? null]),
    );
  const pathOf = (userId: string, ext = 'mp4') => `${userId}/${randomUUID()}.${ext}`;
  // Fayl satri to'g'ridan-to'g'ri egasi nomidan yoziladi (Storage xizmati bu jadvalni shu rol bilan yozadi).
  const upload = (name: string, size = 1000, bucket = BUCKET) =>
    db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint))", [bucket, name, size]);
  const seed = (name: string, size = 1000) => upload(name, size);
  const visible = () => db.query<{ name: string }>('select name from storage.objects order by name').then((r) => r.map((x) => x.name));

  describe('bucket', () => {
    it("yopiq (public = false), faqat video/mp4, hajm chegarasi sozlamadan", async () => {
      const [bucket] = await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
        'select public, file_size_limit::text, allowed_mime_types from storage.buckets where id = $1',
        [BUCKET],
      );
      expect(bucket).toEqual({ public: false, file_size_limit: '524288000', allowed_mime_types: ['video/mp4'] });
    });
  });

  describe('yuklash bayrog\'i va sozlama', () => {
    it("standart holatda yuklash o'chiq: egasi o'z papkasiga ham yuklay olmaydi", async () => {
      const user = await member('student');
      const failure = await expectFailure(db, () => asUser(user, () => upload(pathOf(user))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
      const [row] = await db.query<{ uploads_enabled: boolean }>('select uploads_enabled from private.video_upload_settings');
      expect(row!.uploads_enabled).toBe(false);
    });

    it("Admin yoqadi: bayroq, chegaralar va bucket hajm chegarasi yangilanadi, audit yoziladi", async () => {
      const admin = await member('admin');
      await enable(admin, { file: 1_000_000, files: 3, total: 5_000_000 });
      const [settings] = await db.query<Record<string, unknown>>(
        'select uploads_enabled, max_file_bytes::text, max_files_per_user, max_total_bytes_per_user::text from private.video_upload_settings',
      );
      expect(settings).toEqual({ uploads_enabled: true, max_file_bytes: '1000000', max_files_per_user: 3, max_total_bytes_per_user: '5000000' });
      const [bucket] = await db.query<{ file_size_limit: string }>('select file_size_limit::text from storage.buckets where id = $1', [BUCKET]);
      expect(bucket!.file_size_limit).toBe('1000000');
      const audit = await db.query<{ actor_id: string; metadata: Record<string, unknown> }>(
        "select actor_id::text, metadata from public.audit_logs where action = 'settings.video_uploads_changed'",
      );
      expect(audit).toEqual([
        { actor_id: admin, metadata: { uploads_enabled: true, max_file_bytes: 1_000_000, max_files_per_user: 3, max_total_bytes_per_user: 5_000_000 } },
      ]);
    });

    it("berilmagan qiymat o'zgarmaydi; noto'g'ri chegara rad etiladi", async () => {
      const admin = await member('admin');
      await enable(admin, { file: 2_000_000 });
      await asAdmin(admin, () => db.query('select public.set_video_upload_settings(false)'));
      const [row] = await db.query<{ uploads_enabled: boolean; max_file_bytes: string }>('select uploads_enabled, max_file_bytes::text from private.video_upload_settings');
      expect(row).toEqual({ uploads_enabled: false, max_file_bytes: '2000000' });
      for (const sql of ['select public.set_video_upload_settings(true, 0)', 'select public.set_video_upload_settings(true, null, -1)']) {
        expect((await expectFailure(db, () => asAdmin(admin, () => db.query(sql)))).code).toBe('22023');
      }
    });

    it("Admin bo'lmaganlar va aal1 Admin o'zgartira olmaydi (PL001); anon — huquq yo'q", async () => {
      for (const [role, aal] of [['admin', 'aal1'], ['tech_admin', 'aal2'], ['expert', 'aal2'], ['student', 'aal2']] as const) {
        const actor = await member(role);
        const failure = await expectFailure(db, () => asUser(actor, () => db.query('select public.set_video_upload_settings(true)'), aal));
        expect(failure.code, role).toBe(DATABASE_ERRORS.notFound);
      }
      const anon = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => db.query('select public.set_video_upload_settings(true)')));
      expect(anon.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("video_upload_status: foydalanuvchi o'z holatini ko'radi (ishlatilgan son va hajm)", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await enable(admin, { files: 5 });
      await asUser(user, () => upload(pathOf(user), 400));
      await asUser(user, () => upload(pathOf(user), 600));
      const [status] = await asUser(user, () => db.query('select * from public.video_upload_status()'));
      // bigint: PGlite number, node-postgres (haqiqiy Supabase) esa aniqlik yo'qolmasligi uchun string qaytaradi.
      expect(status).toMatchObject({ uploads_enabled: true, max_files_per_user: 5, used_files: 2 });
      expect(Number(status!.used_bytes)).toBe(1000);
      expect(Number(status!.max_file_bytes)).toBe(524288000);
      expect(Number(status!.max_total_bytes_per_user)).toBe(5368709120);
    });

    it("faol bo'lmagan hisob holatni ko'rmaydi", async () => {
      const pending = await member(null, 'pending');
      expect(await asUser(pending, () => db.query('select * from public.video_upload_status()'))).toEqual([]);
    });
  });

  describe('yuklash siyosati', () => {
    it("yoqilgach egasi o'z papkasiga <user_id>/<uuid>.mp4 yuklaydi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await enable(admin);
      await asUser(user, () => upload(pathOf(user)));
      expect(await db.query('select 1 from storage.objects')).toHaveLength(1);
    });

    it.each([
      ['boshqaning papkasi', (_u: string, other: string) => pathOf(other)],
      ['papkasiz', () => `${randomUUID()}.mp4`],
      ['ichma-ich papka', (u: string) => `${u}/${randomUUID()}/${randomUUID()}.mp4`],
      ['uuid emas fayl nomi', (u: string) => `${u}/video.mp4`],
      ['mp4 emas kengaytma', (u: string) => pathOf(u, 'mov')],
      ['katta harfli kengaytma', (u: string) => pathOf(u, 'MP4')],
    ])('yo\'l sxemasiga mos kelmasa rad etiladi: %s', async (_label, build) => {
      const admin = await member('admin');
      const user = await member('student');
      const other = await member('student');
      await enable(admin);
      const failure = await expectFailure(db, () => asUser(user, () => upload(build(user, other))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("boshqa bucket'ga yoki bucket'siz yozib bo'lmaydi (bu siyosat faqat private-videos uchun)", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await enable(admin);
      await db.query("insert into storage.buckets (id, name, public) values ('boshqa', 'boshqa', false)");
      const failure = await expectFailure(db, () => asUser(user, () => upload(pathOf(user), 10, 'boshqa')));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("tasdiqlanmagan hisob yuklay olmaydi", async () => {
      const admin = await member('admin');
      const pending = await member(null, 'pending');
      await enable(admin);
      const failure = await expectFailure(db, () => asUser(pending, () => upload(pathOf(pending))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("fayllar soni chegarasi: chegaraga yetgach yangisi rad etiladi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await enable(admin, { files: 2 });
      await asUser(user, () => upload(pathOf(user)));
      await asUser(user, () => upload(pathOf(user)));
      const failure = await expectFailure(db, () => asUser(user, () => upload(pathOf(user))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("umumiy hajm chegarasi: chegaraga yetgach yangisi rad etiladi, boshqa foydalanuvchi ta'sirlanmaydi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      const other = await member('student');
      await enable(admin, { total: 1500 });
      await asUser(user, () => upload(pathOf(user), 800));
      await asUser(user, () => upload(pathOf(user), 800));
      const failure = await expectFailure(db, () => asUser(user, () => upload(pathOf(user), 100)));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
      await asUser(other, () => upload(pathOf(other), 800));
    });

    it("yuklash o'chirilsa mavjud fayllar saqlanadi va egasi ularni ko'radi", async () => {
      const admin = await member('admin');
      const user = await member('student');
      await enable(admin);
      const name = pathOf(user);
      await asUser(user, () => upload(name));
      await enable(admin, { enabled: false });
      expect(await asUser(user, visible)).toEqual([name]);
      const failure = await expectFailure(db, () => asUser(user, () => upload(pathOf(user))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("anon yuklay olmaydi", async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => upload(pathOf(randomUUID()))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("ko'rish va o'chirish", () => {
    const setup = async () => {
      const admin = await member('admin');
      const owner = await member('student');
      const stranger = await member('student');
      const expert = await member('expert');
      const tech = await member('tech_admin');
      const name = pathOf(owner);
      await seed(name);
      return { admin, owner, stranger, expert, tech, name };
    };

    it("egasi o'zini, Admin (aal2) hammasini ko'radi; begona, Expert, Tech Admin, aal1 Admin va anon — hech narsa", async () => {
      const w = await setup();
      expect(await asUser(w.owner, visible)).toEqual([w.name]);
      expect(await asAdmin(w.admin, visible)).toEqual([w.name]);
      expect(await asUser(w.stranger, visible)).toEqual([]);
      expect(await asUser(w.expert, visible, 'aal2')).toEqual([]);
      expect(await asUser(w.tech, visible, 'aal2')).toEqual([]);
      expect(await asUser(w.admin, visible, 'aal1')).toEqual([]);
      // anon'ga jadval huquqi bor (Supabase standarti), lekin siyosat yo'q — hech narsa ko'rinmaydi.
      expect(await asRole(db, { role: 'anon' }, () => db.query('select 1 from storage.objects'))).toEqual([]);
    });

    it("bloklangan egasi o'z fayllarini ko'rmaydi", async () => {
      const w = await setup();
      await db.query("update public.profiles set status = 'blocked' where id = $1", [w.owner]);
      expect(await asUser(w.owner, visible)).toEqual([]);
    });

    it("to'g'ridan-to'g'ri o'chirish (Storage API'siz) har kim uchun taqiqlangan: trigger RLS'dan oldin rad etadi", async () => {
      const w = await setup();
      for (const actor of [w.owner, w.admin, w.stranger]) {
        const failure = await expectFailure(db, () => asUser(actor, () => db.query('delete from storage.objects'), 'aal2'));
        expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
        expect(failure.message).toContain('Use the Storage API');
      }
      expect(await db.query('select 1 from storage.objects')).toHaveLength(1);
    });

    it("egasi o'z faylini o'chiradi, Admin ham; begona o'chira olmaydi", async () => {
      const w = await setup();
      // Storage API o'chirishni taqlid qiladi (to'g'ridan-to'g'ri o'chirishni triggeri taqiqlaydi); qatorlarni RLS cheklaydi.
      const remove = () => viaStorageApi(db, () => db.query('delete from storage.objects returning name'));
      expect(await asUser(w.stranger, remove)).toEqual([]);
      expect(await asUser(w.expert, remove, 'aal2')).toEqual([]);
      expect(await asAdmin(w.admin, remove)).toEqual([{ name: w.name }]);
      await seed(w.name);
      expect(await asUser(w.owner, remove)).toEqual([{ name: w.name }]);
    });

    it("yangilash: faqat yoqilgan bo'lsa va faqat o'z papkasida; boshqaning faylini o'zgartirib bo'lmaydi", async () => {
      const w = await setup();
      const rename = (to: string) => () => db.query('update storage.objects set name = $1 returning name', [to]);
      // Yuklash o'chiq: yangilash ham yopiq.
      expect((await expectFailure(db, () => asUser(w.owner, rename(pathOf(w.owner))))).code).toBe(SQLSTATE.insufficientPrivilege);
      await enable(w.admin);
      expect(await asUser(w.stranger, rename(pathOf(w.stranger)))).toEqual([]);
      expect((await expectFailure(db, () => asUser(w.owner, rename(pathOf(w.stranger))))).code).toBe(SQLSTATE.insufficientPrivilege);
      expect(await asUser(w.owner, rename(pathOf(w.owner)))).toHaveLength(1);
    });
  });
});
