import { createHash, randomUUID } from 'node:crypto';
import { DATABASE_ERRORS } from '@pilla/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, viaStorageApi, type TestDatabase } from './support/database.js';

/** Maktab o'qituvchisi bahosi hujjati (supabase/migrations/20261201120000_school_evaluations.sql, D-65). */
const BUCKET = 'practice-documents';
const MODULE = 'practice_portfolio';
const INVALID_PARAMETER = '22023';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

describe('maktab baho hujjati', () => {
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
  const world = async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"A universiteti\"}') returning id").then((r) => r[0]!.id);
    const owner = await member('student');
    await db.query('update public.profiles set institution_id = $2, group_name = $3 where id = $1', [owner, inst, '3-A']);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, owner, inst };
  };
  const pathOf = (userId: string, ext = 'pdf') => `${userId}/${randomUUID()}.${ext}`;
  const seedObject = (name: string, size = 1000, mimetype = 'application/pdf') =>
    db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [BUCKET, name, size, mimetype]);
  const upload = seedObject;
  const submit = (path: string, hash = sha(path), mime = 'application/pdf', size = 1000) =>
    db.query<{ result: string }>('select public.submit_school_evaluation($1, $2, $3, $4) as result', [path, hash, mime, size]).then((r) => r[0]!.result);
  const review = (id: string, decision: string, note: string | null = null) => db.query('select public.review_school_evaluation($1, $2, $3)', [id, decision, note]);
  const submitted = async (w: Awaited<ReturnType<typeof world>>) => {
    const path = pathOf(w.owner);
    await as(w.owner, () => upload(path));
    const id = await as(w.owner, () => submit(path));
    return { id, path };
  };
  const visible = (table: string) => db.query<{ n: number }>(`select count(*)::int as n from ${table}`).then((r) => r[0]!.n);
  const auditOf = (action: string) =>
    db.query<{ actor_id: string; entity_id: string; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1',
      [action],
    );

  describe('bucket va sozlama', () => {
    it("yopiq bucket: PDF, JPEG, PNG; yuklash standart holatda yoqilgan", async () => {
      const [bucket] = await db.query<{ public: boolean; allowed_mime_types: string[]; file_size_limit: string }>(
        'select public, allowed_mime_types, file_size_limit::text from storage.buckets where id = $1',
        [BUCKET],
      );
      expect(bucket).toEqual({ public: false, allowed_mime_types: ['application/pdf', 'image/jpeg', 'image/png'], file_size_limit: '10485760' });
      const [settings] = await db.query<{ uploads_enabled: boolean }>('select uploads_enabled from private.practice_document_settings');
      expect(settings!.uploads_enabled).toBe(true);
    });

    it("Admin sozlamani o'zgartiradi: bucket hajm chegarasi yangilanadi, audit yoziladi; ruxsatsiz — PL001", async () => {
      const admin = await member('admin');
      await as(admin, () => db.query('select public.set_practice_document_settings(false, 2000000, 5)'));
      const [bucket] = await db.query<{ file_size_limit: string }>('select file_size_limit::text from storage.buckets where id = $1', [BUCKET]);
      expect(bucket!.file_size_limit).toBe('2000000');
      expect(await auditOf('settings.practice_documents_changed')).toEqual([
        { actor_id: admin, entity_id: 'practice_documents', metadata: { uploads_enabled: false, max_file_bytes: 2000000, max_files_per_user: 5 } },
      ]);
      expect((await expectFailure(db, () => as(admin, () => db.query('select public.set_practice_document_settings(true, 0)')))).code).toBe(INVALID_PARAMETER);
      for (const [role, aal] of [['admin', 'aal1'], ['expert', 'aal2'], ['student', 'aal2']] as const) {
        const actor = await member(role);
        expect((await expectFailure(db, () => as(actor, () => db.query('select public.set_practice_document_settings(true)'), aal))).code, role).toBe(DATABASE_ERRORS.notFound);
      }
    });

    it("practice_document_upload_status: o'z holati va ishlatilgan son", async () => {
      const student = await member('student');
      await as(student, () => upload(pathOf(student)));
      const [status] = await as(student, () => db.query('select * from public.practice_document_upload_status()'));
      expect(status).toMatchObject({ uploads_enabled: true, max_files_per_user: 20, used_files: 1 });
    });
  });

  describe('fayl yuklash (storage.objects)', () => {
    it("egasi o'z papkasiga <user_id>/<uuid>.(pdf|jpg|png) yuklaydi", async () => {
      const student = await member('student');
      for (const ext of ['pdf', 'jpg', 'png']) await as(student, () => upload(pathOf(student, ext)));
      expect(await db.query('select 1 from storage.objects')).toHaveLength(3);
    });

    it.each([
      ['boshqaning papkasi', (_u: string, o: string) => pathOf(o)],
      ['jpeg kengaytmasi', (u: string) => pathOf(u, 'jpeg')],
      ['mp4', (u: string) => pathOf(u, 'mp4')],
      ['uuid emas nom', (u: string) => `${u}/baho.pdf`],
      ['katta harfli kengaytma', (u: string) => pathOf(u, 'PDF')],
    ])("yo'l sxemasiga mos kelmasa rad etiladi: %s", async (_label, build) => {
      const student = await member('student');
      const other = await member('student');
      expect((await expectFailure(db, () => as(student, () => upload(build(student, other))))).code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("yuklash o'chirilsa yoki fayllar soni chegarasiga yetilsa rad etiladi; tasdiqlanmagan hisob yuklay olmaydi", async () => {
      const admin = await member('admin');
      const student = await member('student');
      await as(admin, () => db.query('select public.set_practice_document_settings(null, null, 1)'));
      await as(student, () => upload(pathOf(student)));
      expect((await expectFailure(db, () => as(student, () => upload(pathOf(student))))).code).toBe(SQLSTATE.insufficientPrivilege);
      await as(admin, () => db.query('select public.set_practice_document_settings(false, null, 100)'));
      expect((await expectFailure(db, () => as(student, () => upload(pathOf(student))))).code).toBe(SQLSTATE.insufficientPrivilege);
      await as(admin, () => db.query('select public.set_practice_document_settings(true)'));
      const pending = await member(null, 'pending');
      expect((await expectFailure(db, () => as(pending, () => upload(pathOf(pending))))).code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("fayllarni egasi, biriktirilgan Expert va Admin ko'radi; boshqa Expert, begona, aal1 va anon — yo'q", async () => {
      const w = await world();
      const path = pathOf(w.owner);
      await as(w.owner, () => upload(path));
      const count = () => visible('storage.objects');
      expect(await as(w.owner, count)).toBe(1);
      expect(await as(w.expert, count)).toBe(1);
      expect(await as(w.admin, count)).toBe(1);
      expect(await as(await member('expert'), count)).toBe(0);
      expect(await as(await member('student'), count)).toBe(0);
      expect(await as(await member('tech_admin'), count)).toBe(0);
      expect(await as(w.expert, count, 'aal1')).toBe(0);
      expect(await as(w.admin, count, 'aal1')).toBe(0);
      expect(await asRole(db, { role: 'anon' }, count)).toBe(0);
    });

    it("Expert biriktirishi bekor qilinsa fayllarni ko'rmaydi", async () => {
      const w = await world();
      await as(w.owner, () => upload(pathOf(w.owner)));
      const [a] = await db.query<{ id: string }>('select id from public.expert_assignments');
      await as(w.admin, () => db.query('select public.revoke_expert_assignment($1)', [a!.id]));
      expect(await as(w.expert, () => visible('storage.objects'))).toBe(0);
    });

    it("yangilab bo'lmaydi (xesh buzilmasligi uchun); egasi topshirilmagan faylni o'chiradi, topshirilganini o'chira olmaydi", async () => {
      const w = await world();
      const free = pathOf(w.owner);
      await as(w.owner, () => upload(free));
      const { path } = await submitted(w);
      // Storage API'siz o'chirish triggerda to'xtaydi.
      expect((await expectFailure(db, () => as(w.owner, () => db.query('delete from storage.objects where name = $1', [free])))).code).toBe(SQLSTATE.insufficientPrivilege);
      expect(await as(w.owner, () => db.query("update storage.objects set name = name || 'x' returning id"))).toEqual([]);
      expect(await as(w.owner, () => viaStorageApi(db, () => db.query('delete from storage.objects where name = $1 returning name', [path])))).toEqual([]);
      expect(await as(w.owner, () => viaStorageApi(db, () => db.query('delete from storage.objects where name = $1 returning name', [free])))).toEqual([{ name: free }]);
      expect(await as(w.admin, () => viaStorageApi(db, () => db.query('delete from storage.objects where name = $1 returning name', [path])))).toEqual([{ name: path }]);
    });
  });

  describe('topshirish (submit_school_evaluation)', () => {
    it("talaba o'z faylini topshiradi: pending, xesh va tavsif saqlanadi, audit yoziladi", async () => {
      const w = await world();
      const path = pathOf(w.owner);
      await as(w.owner, () => upload(path, 2048));
      const id = await as(w.owner, () => submit(path, sha('mazmun').toUpperCase(), 'application/pdf', 2048));
      const [row] = await db.query<Record<string, unknown>>(
        'select student_id::text, object_path, sha256, mime_type, size_bytes::text, status, reviewed_by from public.school_evaluations where id = $1',
        [id],
      );
      expect(row).toEqual({ student_id: w.owner, object_path: path, sha256: sha('mazmun'), mime_type: 'application/pdf', size_bytes: '2048', status: 'pending', reviewed_by: null });
      expect(await auditOf('school_evaluations.submitted')).toEqual([
        { actor_id: w.owner, entity_id: id, metadata: { student_id: w.owner, sha256: sha('mazmun') } },
      ]);
    });

    it("boshqaning yo'li va bucket'da yo'q obyekt — PL001; faol bo'lmagan hisob — PL001", async () => {
      const w = await world();
      const foreign = pathOf(w.admin);
      await db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [BUCKET, foreign]);
      expect((await expectFailure(db, () => as(w.owner, () => submit(foreign)))).code).toBe(DATABASE_ERRORS.notFound);
      expect((await expectFailure(db, () => as(w.owner, () => submit(pathOf(w.owner))))).code).toBe(DATABASE_ERRORS.notFound);
      const pending = await member(null, 'pending');
      const path = pathOf(pending);
      await db.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [BUCKET, path]);
      expect((await expectFailure(db, () => as(pending, () => submit(path)))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("boshqa bucket'dagi obyekt hisobga olinmaydi", async () => {
      const w = await world();
      const path = pathOf(w.owner);
      await db.query("insert into storage.buckets (id, name, public) values ('boshqa', 'boshqa', false)");
      await db.query("insert into storage.objects (bucket_id, name) values ('boshqa', $1)", [path]);
      expect((await expectFailure(db, () => as(w.owner, () => submit(path)))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it.each([
      ['xesh noto\'g\'ri', (p: string) => submit(p, 'abc')],
      ['tur noto\'g\'ri', (p: string) => submit(p, sha(p), 'video/mp4')],
      ["o'lcham 0", (p: string) => submit(p, sha(p), 'application/pdf', 0)],
      ["o'lcham Storage bilan mos emas", (p: string) => submit(p, sha(p), 'application/pdf', 999)],
      ['tur Storage bilan mos emas', (p: string) => submit(p, sha(p), 'image/png')],
    ])('noto\'g\'ri tavsif rad etiladi: %s', async (_label, run) => {
      const w = await world();
      const path = pathOf(w.owner);
      await as(w.owner, () => upload(path));
      expect((await expectFailure(db, () => as(w.owner, () => run(path)))).code).toBe(INVALID_PARAMETER);
      expect(await visible('public.school_evaluations')).toBe(0);
    });

    it("bir fayl ikki marta topshirilmaydi (PL002)", async () => {
      const w = await world();
      const { path } = await submitted(w);
      expect((await expectFailure(db, () => as(w.owner, () => submit(path)))).code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("anon topshira olmaydi", async () => {
      const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, () => submit(pathOf(randomUUID()))));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });

  describe("ko'rib chiqish (review_school_evaluation)", () => {
    it("biriktirilgan Expert tasdiqlaydi; qaror, kim va qachon yoziladi; audit xesh bilan", async () => {
      const w = await world();
      const { id, path } = await submitted(w);
      await as(w.expert, () => review(id, 'approved', '  yaxshi  '));
      const [row] = await db.query<Record<string, unknown>>(
        'select status, reviewed_by::text, reviewed_at is not null as dated, review_note, object_path from public.school_evaluations where id = $1',
        [id],
      );
      expect(row).toEqual({ status: 'approved', reviewed_by: w.expert, dated: true, review_note: 'yaxshi', object_path: path });
      expect(await auditOf('school_evaluations.reviewed')).toEqual([
        { actor_id: w.expert, entity_id: id, metadata: { decision: 'approved', student_id: w.owner, sha256: sha(path) } },
      ]);
    });

    it("rad etishda izoh majburiy; Admin ham ko'rib chiqadi", async () => {
      const w = await world();
      const { id } = await submitted(w);
      for (const note of [null, '   ', 'x'.repeat(1001)]) {
        expect((await expectFailure(db, () => as(w.admin, () => review(id, 'rejected', note)))).code).toBe(INVALID_PARAMETER);
      }
      await as(w.admin, () => review(id, 'rejected', 'imzo yo\'q'));
      const [row] = await db.query<{ status: string; reviewed_by: string; review_note: string }>('select status, reviewed_by::text, review_note from public.school_evaluations');
      expect(row).toEqual({ status: 'rejected', reviewed_by: w.admin, review_note: "imzo yo'q" });
    });

    it("faqat pending holatdan: qaror qayta o'zgarmaydi (PL002); noma'lum qaror — 22023", async () => {
      const w = await world();
      const { id } = await submitted(w);
      expect((await expectFailure(db, () => as(w.expert, () => review(id, 'maybe')))).code).toBe(INVALID_PARAMETER);
      await as(w.expert, () => review(id, 'approved'));
      for (const decision of ['approved', 'rejected']) {
        expect((await expectFailure(db, () => as(w.admin, () => review(id, decision, 'sabab')))).code).toBe(DATABASE_ERRORS.invalidState);
      }
    });

    it("o'z hujjatini baholab bo'lmaydi (PL003)", async () => {
      const w = await world();
      await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [w.owner]);
      const { id } = await submitted(w);
      expect((await expectFailure(db, () => as(w.owner, () => review(id, 'approved')))).code).toBe(DATABASE_ERRORS.ownAccount);
    });

    it("biriktirilmagan Expert, boshqa Expert, Talaba, Tech Admin, aal1 va mavjud bo'lmagan hujjat — PL001", async () => {
      const w = await world();
      const { id } = await submitted(w);
      const attempts: [string, 'aal1' | 'aal2'][] = [['expert', 'aal2'], ['student', 'aal2'], ['tech_admin', 'aal2']];
      for (const [role, aal] of attempts) {
        const actor = await member(role);
        expect((await expectFailure(db, () => as(actor, () => review(id, 'approved'), aal))).code, role).toBe(DATABASE_ERRORS.notFound);
      }
      expect((await expectFailure(db, () => as(w.expert, () => review(id, 'approved'), 'aal1'))).code).toBe(DATABASE_ERRORS.notFound);
      expect((await expectFailure(db, () => as(w.expert, () => review(randomUUID(), 'approved')))).code).toBe(DATABASE_ERRORS.notFound);
      const [row] = await db.query<{ status: string }>('select status from public.school_evaluations');
      expect(row!.status).toBe('pending');
    });
  });

  describe("yozuvlarni ko'rish va yaxlitlik", () => {
    it("talaba o'zinikini, biriktirilgan Expert biriktirilganini, Admin hammasini ko'radi; boshqalar — yo'q", async () => {
      const w = await world();
      await submitted(w);
      const count = () => visible('public.school_evaluations');
      expect(await as(w.owner, count)).toBe(1);
      expect(await as(w.expert, count)).toBe(1);
      expect(await as(w.admin, count)).toBe(1);
      expect(await as(w.admin, count, 'aal1')).toBe(0);
      expect(await as(await member('expert'), count)).toBe(0);
      expect(await as(await member('student'), count)).toBe(0);
      expect(await as(await member('tech_admin'), count)).toBe(0);
    });

    it("API rollari to'g'ridan-to'g'ri yoza olmaydi (Admin ham)", async () => {
      const w = await world();
      const { id } = await submitted(w);
      for (const sql of [
        "update public.school_evaluations set status = 'approved'",
        'delete from public.school_evaluations',
        "insert into public.school_evaluations (student_id, object_path, sha256, mime_type, size_bytes) values (gen_random_uuid(), 'x', 'x', 'x', 1)",
      ]) {
        for (const actor of [w.owner, w.admin, w.expert]) {
          expect((await expectFailure(db, () => as(actor, () => db.query(sql)))).code, sql).toBe(SQLSTATE.insufficientPrivilege);
        }
      }
      expect(id).toBeTruthy();
    });

    it("yo'l, xesh, tur, o'lcham, egasi va vaqt yaratilgandan keyin o'zgarmaydi (jadval egasi uchun ham); o'chirib bo'lmaydi", async () => {
      const w = await world();
      await submitted(w);
      for (const sql of [
        "update public.school_evaluations set object_path = object_path || 'x'",
        `update public.school_evaluations set sha256 = '${'b'.repeat(64)}'`,
        "update public.school_evaluations set mime_type = 'image/png'",
        'update public.school_evaluations set size_bytes = size_bytes + 1',
        'update public.school_evaluations set student_id = gen_random_uuid()',
        "update public.school_evaluations set submitted_at = now() - interval '1 day'",
        'delete from public.school_evaluations',
        'truncate public.school_evaluations',
      ]) {
        expect((await expectFailure(db, () => db.query(sql))).code, sql).toBe(SQLSTATE.restrictViolation);
      }
    });

    it("qaror holatidan keyin holat o'zgarmaydi; rad etish izohsiz va o'zini baholash jadval cheklovi bilan ham rad etiladi", async () => {
      const w = await world();
      const { id } = await submitted(w);
      expect((await expectFailure(db, () => db.query("update public.school_evaluations set status = 'rejected', reviewed_by = $1, reviewed_at = now() where id = $2", [w.expert, id]))).code).toBe(SQLSTATE.checkViolation);
      expect((await expectFailure(db, () => db.query("update public.school_evaluations set status = 'approved', reviewed_by = student_id, reviewed_at = now() where id = $1", [id]))).code).toBe(SQLSTATE.checkViolation);
      await db.query("update public.school_evaluations set status = 'approved', reviewed_by = $1, reviewed_at = now() where id = $2", [w.expert, id]);
      expect((await expectFailure(db, () => db.query("update public.school_evaluations set status = 'pending', reviewed_by = null, reviewed_at = null where id = $1", [id]))).code).toBe(SQLSTATE.restrictViolation);
    });
  });
});
