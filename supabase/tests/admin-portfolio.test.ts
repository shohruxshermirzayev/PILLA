import { createHash, randomUUID } from 'node:crypto';
import { DATABASE_ERRORS } from '@pilla/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, viaStorageApi, type TestDatabase } from './support/database.js';

/** Admin portfoliosi (supabase/migrations/20261201130000_admin_portfolio.sql; docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md). */
const ORIGINALS = 'portfolio-originals';
const PREVIEWS = 'portfolio-previews';
const INVALID_PARAMETER = '22023';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

describe('Admin portfoliosi', () => {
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
  const as = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const asAnon = <T>(action: () => Promise<T>) => asRole(db, { role: 'anon' }, action);

  const putObject = (bucket: string, name: string, size = 1000, mimetype = 'application/pdf') =>
    db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [
      bucket,
      name,
      size,
      mimetype,
    ]);
  const create = (id: string, revision: string, overrides: { title?: string; category?: string; size?: number } = {}) =>
    db.query('select public.create_portfolio_achievement($1, $2, $3, $4, $5, $6, $7, $8, $9)', [
      id,
      revision,
      overrides.category ?? 'certificate',
      overrides.title ?? 'Xalqaro sertifikat',
      'Tashkilot',
      '2025-06-01',
      null,
      sha(id + revision),
      overrides.size ?? 1000,
    ]);
  /** Admin PDF'ni yuklaydi va yutuqni yaratadi. */
  const created = async (admin: string) => {
    const id = randomUUID();
    const revision = randomUUID();
    await as(admin, async () => {
      await putObject(ORIGINALS, `${id}/${revision}.pdf`);
      await create(id, revision);
    });
    return { id, revision };
  };
  const pagePath = (id: string, revision: string, page: number) => `${id}/${revision}/${page}.jpg`;
  const putPages = (id: string, revision: string, count: number) =>
    Promise.all(Array.from({ length: count }, (_, i) => putObject(PREVIEWS, pagePath(id, revision, i + 1), 500, 'image/jpeg')));
  /** Rasmlar yuklangan, tayyor va e'lon qilingan yutuq. */
  const published = async (admin: string, pages = 2) => {
    const item = await created(admin);
    await as(admin, async () => {
      await putPages(item.id, item.revision, pages);
      await db.query('select public.complete_portfolio_previews($1, $2, $3)', [item.id, item.revision, pages]);
      await db.query('select public.set_portfolio_achievement_status($1, $2)', [item.id, 'published']);
    });
    return item;
  };
  const row = (id: string) =>
    db
      .query<{ status: string; preview_status: string; page_count: number | null; preview_error: string | null; revision: string; published_at: string | null }>(
        'select status, preview_status, page_count, preview_error, revision::text, published_at::text from public.portfolio_achievements where id = $1',
        [id],
      )
      .then((r) => r[0]);
  const publicList = () =>
    db.query<Record<string, unknown>>('select * from public.published_portfolio_achievements()');
  const visibleObjects = (bucket: string) =>
    db.query<{ name: string }>('select name from storage.objects where bucket_id = $1 order by name', [bucket]).then((r) => r.map((x) => x.name));
  const auditActions = () => db.query<{ action: string }>("select action from public.audit_logs where action like 'portfolio.%' order by seq").then((r) => r.map((x) => x.action));

  describe('bucketlar', () => {
    it("surat bucket'i yopiq: JPEG, PNG, WebP (5 MB)", async () => {
      const [bucket] = await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
        "select public, file_size_limit::text, allowed_mime_types from storage.buckets where id = 'portfolio-profile'",
      );
      expect(bucket).toEqual({ public: false, file_size_limit: '5242880', allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'] });
    });

    it('ikkalasi yopiq: asl hujjat faqat PDF (20 MB), rasm faqat JPEG (5 MB)', async () => {
      const buckets = await db.query<{ id: string; public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
        "select id, public, file_size_limit::text, allowed_mime_types from storage.buckets where id in ('portfolio-originals', 'portfolio-previews') order by id",
      );
      expect(buckets).toEqual([
        { id: ORIGINALS, public: false, file_size_limit: '20971520', allowed_mime_types: ['application/pdf'] },
        { id: PREVIEWS, public: false, file_size_limit: '5242880', allowed_mime_types: ['image/jpeg'] },
      ]);
    });
  });

  describe('yaratish', () => {
    it('Admin PDF yuklab yutuq yaratadi: qoralama, rasm kutilmoqda, audit yoziladi', async () => {
      const admin = await member('admin');
      const { id, revision } = await created(admin);
      expect(await row(id)).toEqual({ status: 'draft', preview_status: 'pending', page_count: null, preview_error: null, revision, published_at: null });
      expect(await auditActions()).toEqual(['portfolio.created']);
      // Mualliflik guvohnomasi (EHM dasturi) alohida tur.
      const second = { id: randomUUID(), revision: randomUUID() };
      await as(admin, async () => {
        await putObject(ORIGINALS, `${second.id}/${second.revision}.pdf`);
        await create(second.id, second.revision, { category: 'copyright' });
      });
    });

    it("bucket'da fayl bo'lmasa yoki o'lcham/tur mos kelmasa — rad etiladi", async () => {
      const admin = await member('admin');
      const id = randomUUID();
      const revision = randomUUID();
      expect((await expectFailure(db, () => as(admin, () => create(id, revision)))).code).toBe(DATABASE_ERRORS.notFound);

      await as(admin, () => putObject(ORIGINALS, `${id}/${revision}.pdf`, 1000));
      expect((await expectFailure(db, () => as(admin, () => create(id, revision, { size: 999 })))).code).toBe(INVALID_PARAMETER);
      expect((await expectFailure(db, () => as(admin, () => create(id, revision, { title: '   ' })))).code).toBe(INVALID_PARAMETER);
      expect((await expectFailure(db, () => as(admin, () => create(id, revision, { category: 'passport' })))).code).toBe(INVALID_PARAMETER);
    });

    it("Admin bo'lmaganlar va TOTP'siz Admin: na fayl yuklay oladi, na yutuq yarata oladi", async () => {
      const admin = await member('admin');
      for (const [user, aal] of [
        [admin, 'aal1'],
        [await member('expert'), 'aal2'],
        [await member('tech_admin'), 'aal2'],
        [await member('student'), 'aal2'],
      ] as const) {
        const id = randomUUID();
        const revision = randomUUID();
        const upload = await expectFailure(db, () => as(user, () => putObject(ORIGINALS, `${id}/${revision}.pdf`), aal));
        expect(upload.code).toBe(SQLSTATE.insufficientPrivilege);
        await putObject(ORIGINALS, `${id}/${revision}.pdf`);
        expect((await expectFailure(db, () => as(user, () => create(id, revision), aal))).code).toBe(DATABASE_ERRORS.notFound);
      }
      const id = randomUUID();
      expect((await expectFailure(db, () => asAnon(() => putObject(ORIGINALS, `${id}/${randomUUID()}.pdf`)))).code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("noto'g'ri yo'l yoki tur: Storage siyosati qabul qilmaydi", async () => {
      const admin = await member('admin');
      for (const name of [`${randomUUID()}.pdf`, `${randomUUID()}/${randomUUID()}.exe`, `../${randomUUID()}/${randomUUID()}.pdf`]) {
        expect((await expectFailure(db, () => as(admin, () => putObject(ORIGINALS, name)))).code).toBe(SQLSTATE.insufficientPrivilege);
      }
      const item = await created(admin);
      for (const page of ['0', '21x', 'cover']) {
        const name = `${item.id}/${item.revision}/${page}.jpg`;
        expect((await expectFailure(db, () => as(admin, () => putObject(PREVIEWS, name, 10, 'image/jpeg')))).code).toBe(SQLSTATE.insufficientPrivilege);
      }
    });
  });

  describe('sahifa rasmlari', () => {
    it("hamma sahifa rasmi bo'lsa tayyor deb belgilanadi; yetishmasa — rad etiladi", async () => {
      const admin = await member('admin');
      const { id, revision } = await created(admin);
      await as(admin, () => putPages(id, revision, 2));
      expect((await expectFailure(db, () => as(admin, () => db.query('select public.complete_portfolio_previews($1, $2, 3)', [id, revision])))).code).toBe(
        INVALID_PARAMETER,
      );
      expect((await expectFailure(db, () => as(admin, () => db.query('select public.complete_portfolio_previews($1, $2, 21)', [id, revision])))).code).toBe(
        INVALID_PARAMETER,
      );
      await as(admin, () => db.query('select public.complete_portfolio_previews($1, $2, 2)', [id, revision]));
      expect(await row(id)).toMatchObject({ preview_status: 'ready', page_count: 2 });
    });

    it("eski reviziya uchun natija qabul qilinmaydi (PL002)", async () => {
      const admin = await member('admin');
      const { id } = await created(admin);
      const failure = await expectFailure(db, () => as(admin, () => db.query('select public.complete_portfolio_previews($1, $2, 1)', [id, randomUUID()])));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("xato qayd etiladi, e'lon qilingan yutuq qoralamaga qaytadi; Admin qayta boshlaydi", async () => {
      const admin = await member('admin');
      const { id, revision } = await published(admin);
      await as(admin, () => db.query('select public.fail_portfolio_previews($1, $2, $3)', [id, revision, 'PDF parol bilan himoyalangan']));
      expect(await row(id)).toMatchObject({ status: 'draft', preview_status: 'failed', preview_error: 'PDF parol bilan himoyalangan', published_at: null });
      await as(admin, () => db.query('select public.restart_portfolio_previews($1)', [id]));
      expect(await row(id)).toMatchObject({ preview_status: 'pending', preview_error: null });
      expect(await auditActions()).toEqual([
        'portfolio.created',
        'portfolio.previews_ready',
        'portfolio.status_changed',
        'portfolio.previews_failed',
        'portfolio.previews_restarted',
      ]);
    });
  });

  describe("e'lon qilish va ochiq ko'rinish", () => {
    it("rasmlar tayyor bo'lmaguncha e'lon qilib bo'lmaydi", async () => {
      const admin = await member('admin');
      const { id } = await created(admin);
      const failure = await expectFailure(db, () => as(admin, () => db.query("select public.set_portfolio_achievement_status($1, 'published')", [id])));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("ochiq ro'yxat: faqat e'lon qilinganlar va faqat xavfsiz ustunlar (yo'l, xesh, muallif yo'q)", async () => {
      const admin = await member('admin');
      const shown = await published(admin);
      await created(admin);
      const anonList = await asAnon(() => publicList());
      expect(anonList).toHaveLength(1);
      expect(Object.keys(anonList[0]!).sort()).toEqual(['category', 'description', 'id', 'issued_on', 'issuer', 'page_count', 'published_at', 'revision', 'title']);
      expect(anonList[0]).toMatchObject({ id: shown.id, revision: shown.revision, page_count: 2 });
      const student = await member('student');
      expect(await as(student, () => publicList())).toHaveLength(1);
    });

    it("jadvalni faqat Admin o'qiydi: talaba, Expert, TOTP'siz Admin hech narsa ko'rmaydi; anon'ga jadval yopiq", async () => {
      const admin = await member('admin');
      await published(admin);
      const count = () => db.query<{ n: number }>('select count(*)::int as n from public.portfolio_achievements').then((r) => r[0]!.n);
      expect(await as(admin, count)).toBe(1);
      expect(await as(admin, count, 'aal1')).toBe(0);
      expect(await as(await member('student'), count)).toBe(0);
      expect(await as(await member('expert'), count)).toBe(0);
      expect((await expectFailure(db, () => asAnon(count))).code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("rasmlar: e'lon qilingan yutuqning joriy sahifalari hammaga; qoralama, ortiqcha sahifa va asl PDF — hech kimga", async () => {
      const admin = await member('admin');
      const shown = await published(admin, 2);
      const draft = await created(admin);
      await as(admin, async () => {
        await putPages(draft.id, draft.revision, 1);
        // Sahifalar sonidan ortiq rasm (masalan, avvalgi urinishdan qolgan).
        await putObject(PREVIEWS, pagePath(shown.id, shown.revision, 3), 500, 'image/jpeg');
      });
      const expected = [pagePath(shown.id, shown.revision, 1), pagePath(shown.id, shown.revision, 2)].sort();
      expect(await asAnon(() => visibleObjects(PREVIEWS))).toEqual(expected);
      expect(await as(await member('student'), () => visibleObjects(PREVIEWS))).toEqual(expected);
      expect(await asAnon(() => visibleObjects(ORIGINALS))).toEqual([]);
      expect(await as(await member('student'), () => visibleObjects(ORIGINALS))).toEqual([]);
      expect(await as(admin, () => visibleObjects(ORIGINALS))).toHaveLength(2);

      // Qoralamaga qaytarilgach rasmlar yopiladi.
      await as(admin, () => db.query("select public.set_portfolio_achievement_status($1, 'draft')", [shown.id]));
      expect(await asAnon(() => visibleObjects(PREVIEWS))).toEqual([]);
    });

    it("anon va talaba rasm yoza va o'chira olmaydi", async () => {
      const admin = await member('admin');
      const shown = await published(admin, 1);
      const name = pagePath(shown.id, shown.revision, 2);
      expect((await expectFailure(db, () => asAnon(() => putObject(PREVIEWS, name, 10, 'image/jpeg')))).code).toBe(SQLSTATE.insufficientPrivilege);
      const student = await member('student');
      expect((await expectFailure(db, () => as(student, () => putObject(PREVIEWS, name, 10, 'image/jpeg')))).code).toBe(SQLSTATE.insufficientPrivilege);
      const deleted = await as(student, () =>
        viaStorageApi(db, () => db.query<{ name: string }>('delete from storage.objects where bucket_id = $1 returning name', [PREVIEWS])),
      );
      expect(deleted).toEqual([]);
    });
  });

  describe('loyiha boshqaruvchisi surati', () => {
    const PROFILE = 'portfolio-profile';
    it("faqat Admin yuklaydi (faqat `owner` nomi bilan); hamma ko'radi", async () => {
      const admin = await member('admin');
      const student = await member('student');
      expect((await expectFailure(db, () => as(student, () => putObject(PROFILE, 'owner', 100, 'image/jpeg')))).code).toBe(SQLSTATE.insufficientPrivilege);
      expect((await expectFailure(db, () => asAnon(() => putObject(PROFILE, 'owner', 100, 'image/jpeg')))).code).toBe(SQLSTATE.insufficientPrivilege);
      expect((await expectFailure(db, () => as(admin, () => putObject(PROFILE, 'owner', 100, 'image/jpeg'), 'aal1'))).code).toBe(SQLSTATE.insufficientPrivilege);
      expect((await expectFailure(db, () => as(admin, () => putObject(PROFILE, 'other.jpg', 100, 'image/jpeg')))).code).toBe(SQLSTATE.insufficientPrivilege);
      await as(admin, () => putObject(PROFILE, 'owner', 100, 'image/jpeg'));
      expect(await asAnon(() => visibleObjects(PROFILE))).toEqual(['owner']);
      expect(await as(student, () => visibleObjects(PROFILE))).toEqual(['owner']);
      const deleted = await as(student, () =>
        viaStorageApi(db, () => db.query<{ name: string }>('delete from storage.objects where bucket_id = $1 returning name', [PROFILE])),
      );
      expect(deleted).toEqual([]);
      const removed = await as(admin, () =>
        viaStorageApi(db, () => db.query<{ name: string }>('delete from storage.objects where bucket_id = $1 returning name', [PROFILE])),
      );
      expect(removed).toEqual([{ name: 'owner' }]);
    });
  });

  describe('tahrirlash, almashtirish, o\'chirish', () => {
    it("ma'lumotni faqat Admin o'zgartiradi", async () => {
      const admin = await member('admin');
      const { id } = await created(admin);
      const update = () => db.query("select public.update_portfolio_achievement($1, 'diploma', 'Magistr diplomi', null, null, 'Tavsif', 5)", [id]);
      const student = await member('student');
      expect((await expectFailure(db, () => as(student, update))).code).toBe(DATABASE_ERRORS.notFound);
      await as(admin, update);
      const [item] = await db.query<{ category: string; title: string; issuer: string | null; sort_order: number }>(
        'select category, title, issuer, sort_order from public.portfolio_achievements where id = $1',
        [id],
      );
      expect(item).toEqual({ category: 'diploma', title: 'Magistr diplomi', issuer: null, sort_order: 5 });
    });

    it("asl PDF almashtirilganda: yangi reviziya, qoralama, rasm kutilmoqda; eski yo'l qaytariladi; eski rasmlar ochiq emas", async () => {
      const admin = await member('admin');
      const shown = await published(admin, 1);
      const next = randomUUID();
      const [result] = await as(admin, async () => {
        await putObject(ORIGINALS, `${shown.id}/${next}.pdf`, 2000);
        return db.query<{ old: string }>('select public.replace_portfolio_original($1, $2, $3, 2000) as old', [shown.id, next, sha('yangi')]);
      });
      expect(result!.old).toBe(`${shown.id}/${shown.revision}.pdf`);
      expect(await row(shown.id)).toEqual({ status: 'draft', preview_status: 'pending', page_count: null, preview_error: null, revision: next, published_at: null });
      expect(await asAnon(() => visibleObjects(PREVIEWS))).toEqual([]);
    });

    it("burish: faqat 0/90/180/270; rasmlar qayta chiziladi, yutuq qoralamaga qaytadi; faqat Admin", async () => {
      const admin = await member('admin');
      const shown = await published(admin, 1);
      const rotate = (value: number) => db.query('select public.set_portfolio_rotation($1, $2)', [shown.id, value]);
      expect((await expectFailure(db, () => as(admin, () => rotate(45)))).code).toBe(INVALID_PARAMETER);
      const student = await member('student');
      expect((await expectFailure(db, () => as(student, () => rotate(90)))).code).toBe(DATABASE_ERRORS.notFound);
      await as(admin, () => rotate(270));
      const [item] = await db.query<{ page_rotation: number; preview_status: string; status: string }>(
        'select page_rotation, preview_status, status from public.portfolio_achievements where id = $1',
        [shown.id],
      );
      expect(item).toEqual({ page_rotation: 270, preview_status: 'pending', status: 'draft' });
      expect((await auditActions()).at(-1)).toBe('portfolio.rotation_changed');
    });

    it("o'chirish: qator va ochiq ko'rinish yo'qoladi, audit qoladi; Admin fayllarni o'chira oladi", async () => {
      const admin = await member('admin');
      const shown = await published(admin, 1);
      await as(admin, () => db.query('select public.delete_portfolio_achievement($1)', [shown.id]));
      expect(await asAnon(() => publicList())).toEqual([]);
      expect(await asAnon(() => visibleObjects(PREVIEWS))).toEqual([]);
      const removed = await as(admin, () =>
        viaStorageApi(db, () =>
          db.query<{ name: string }>("delete from storage.objects where bucket_id in ('portfolio-originals', 'portfolio-previews') and name like $1 returning name", [
            `${shown.id}/%`,
          ]),
        ),
      );
      expect(removed).toHaveLength(2);
      expect((await auditActions()).at(-1)).toBe('portfolio.deleted');
      expect((await expectFailure(db, () => as(admin, () => db.query('select public.delete_portfolio_achievement($1)', [shown.id])))).code).toBe(
        DATABASE_ERRORS.notFound,
      );
    });
  });
});
