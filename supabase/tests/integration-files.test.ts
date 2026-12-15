import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * I moduli — dars rejasiga fayl biriktirish (supabase/migrations/20261216100000_integration_files.sql).
 * Obyektni faqat server (service_role) yozadi va xeshini qayd etadi; fayl muallif nomidan biriktiriladi.
 */
const MODULE = 'innovative_lessons';
const BUCKET = 'integration-files';
const PDF = 'application/pdf';
const MP4 = 'video/mp4';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const INVALID = '22023';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

const lessonArgs = [
  'Tabiat va matematika',
  3,
  ['mathematics', 'natural_science'],
  'Fasllar',
  "O'quvchilar fasllarni sanash va solishtirish orqali kuzatish ko'nikmasini rivojlantiradi.",
  ['Kuzatish'],
  JSON.stringify([{ title: 'Kirish', minutes: 5, activities: 'Savol-javob', methods: ['brainstorming'] }]),
  JSON.stringify([{ title: 'Darslik', url: 'https://example.org/darslik', note: '' }]),
];

describe('I moduli: dars rejasi fayllari', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const as = <T>(userId: string, action: () => Promise<T>) => asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, action);
  const service = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const member = async (role: string | null) => {
    const id = await createProfile(db, { status: 'active' });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const world = async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const author = await member('student');
    const peer = await member('student');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"I universiteti\"}') returning id").then((r) => r[0]!.id);
    await db.query('update public.profiles set institution_id = $2 where id = any($1::uuid[])', [[author, peer], inst]);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    const lesson = await as(author, () =>
      db.query<{ id: string; revision: number }>('select * from public.il_save_lesson(null, null, $1, $2, $3, $4, $5, $6, $7, $8)', lessonArgs).then((r) => r[0]!),
    );
    return { admin, expert, author, peer, lesson: lesson.id };
  };
  const canUpload = (userId: string, lesson: string, size = 2048) =>
    as(userId, () => db.query<{ ok: boolean }>('select public.il_can_upload($1, $2) as ok', [lesson, size]).then((r) => r[0]!.ok));
  const storeObject = (path: string, mime = PDF, size = 2048) =>
    service(() =>
      db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [BUCKET, path, size, mime]),
    );
  const register = (userId: string, path: string, mime = PDF, size = 2048) =>
    service(() => db.query('select public.il_register_upload($1, $2, $3, $4, $5)', [userId, path, sha(path), mime, size]));
  const attach = (userId: string, lesson: string, fileId: string, path: string, name: string) =>
    as(userId, () => db.query('select public.il_add_file($1, $2, $3, $4)', [lesson, fileId, path, name]));
  const uploadFile = async (userId: string, lesson: string, ext = 'pdf', mime = PDF, size = 2048) => {
    const fileId = randomUUID();
    const path = `${lesson}/${fileId}.${ext}`;
    await storeObject(path, mime, size);
    await register(userId, path, mime, size);
    await attach(userId, lesson, fileId, path, `material-${fileId.slice(0, 4)}.${ext}`);
    return { fileId, path };
  };
  const visibleFiles = (userId: string) => as(userId, () => db.query<{ id: string }>('select id from public.il_lesson_files').then((r) => r.map((row) => row.id)));
  const download = (userId: string, file: string) =>
    as(userId, () => db.query<{ object_path: string }>('select * from public.il_file_for_download($1)', [file]).then((r) => r[0] ?? null));
  const visibleObjects = (userId: string, path: string) =>
    as(userId, () => db.query<{ n: number }>('select count(*)::int as n from storage.objects where bucket_id = $1 and name = $2', [BUCKET, path]).then((r) => r[0]!.n));
  const submit = async (userId: string, lesson: string) => {
    const revision = await db.query<{ revision: number }>('select revision from public.il_lessons where id = $1', [lesson]).then((r) => r[0]!.revision);
    await as(userId, () => db.query('select public.il_submit_lesson($1, $2)', [lesson, revision]));
  };

  it("muallif qoralamaga PDF va MP4 yuklaydi; qoralamani boshqalar (Admin ham) ko'rmaydi", async () => {
    const w = await world();
    expect(await canUpload(w.author, w.lesson)).toBe(true);
    const pdf = await uploadFile(w.author, w.lesson);
    const video = await uploadFile(w.author, w.lesson, 'mp4', MP4, 10_000_000);
    expect((await visibleFiles(w.author)).sort()).toEqual([pdf.fileId, video.fileId].sort());
    expect((await download(w.author, pdf.fileId))?.object_path).toBe(pdf.path);
    expect(await visibleObjects(w.author, pdf.path)).toBe(1);
    for (const other of [w.peer, w.admin, w.expert]) {
      expect(await canUpload(other, w.lesson)).toBe(false);
      expect(await visibleFiles(other)).toEqual([]);
      expect(await download(other, pdf.fileId)).toBeNull();
      expect(await visibleObjects(other, pdf.path)).toBe(0);
    }
  });

  it("topshirilgach ko'rib chiquvchi faylni ko'radi va yuklab oladi; muallif yangi fayl qo'sha olmaydi", async () => {
    const w = await world();
    const pdf = await uploadFile(w.author, w.lesson);
    await submit(w.author, w.lesson);
    for (const reviewer of [w.admin, w.expert]) {
      expect(await visibleFiles(reviewer)).toEqual([pdf.fileId]);
      expect((await download(reviewer, pdf.fileId))?.object_path).toBe(pdf.path);
      expect(await visibleObjects(reviewer, pdf.path)).toBe(1);
    }
    expect(await visibleFiles(w.peer)).toEqual([]);
    expect(await canUpload(w.author, w.lesson)).toBe(false);
    const locked = await expectFailure(db, () => as(w.author, () => db.query('select public.il_remove_file($1)', [pdf.fileId])));
    expect([locked.code, locked.hint]).toEqual([INVALID_STATE, 'status']);
  });

  it("qaytarilgan rejaga yana fayl qo'shiladi va olib tashlanadi", async () => {
    const w = await world();
    await submit(w.author, w.lesson);
    await as(w.admin, () => db.query('select public.il_review_lesson($1, $2, $3)', [w.lesson, 'returned', "Fayl qo'shing"]));
    expect(await canUpload(w.author, w.lesson)).toBe(true);
    const pdf = await uploadFile(w.author, w.lesson);
    const removed = await as(w.author, () => db.query<{ p: string }>('select public.il_remove_file($1) as p', [pdf.fileId]).then((r) => r[0]!.p));
    expect(removed).toBe(pdf.path);
    expect(await visibleFiles(w.author)).toEqual([]);
    expect(await download(w.author, pdf.fileId)).toBeNull();
    const again = await expectFailure(db, () => as(w.author, () => db.query('select public.il_remove_file($1)', [pdf.fileId])));
    expect(again.code).toBe(NOT_FOUND);
    const audits = await db.query<{ action: string }>("select action from public.audit_logs where action like 'integration.file_%' order by action");
    expect(audits.map((row) => row.action)).toEqual(['integration.file_added', 'integration.file_removed']);
  });

  it('chegara: 50 MB dan katta fayl, 10 tadan ortiq fayl, takroriy fayl', async () => {
    const w = await world();
    expect(await canUpload(w.author, w.lesson, 52_428_801)).toBe(false);
    expect(await canUpload(w.author, w.lesson, 0)).toBe(false);
    const big = `${w.lesson}/${randomUUID()}.mp4`;
    await storeObject(big, MP4, 52_428_801);
    const tooBig = await expectFailure(db, () => register(w.author, big, MP4, 52_428_801));
    expect([tooBig.code, tooBig.hint]).toEqual([INVALID, 'file']);

    for (let i = 0; i < 10; i += 1) await uploadFile(w.author, w.lesson);
    expect(await canUpload(w.author, w.lesson)).toBe(false);
    const fileId = randomUUID();
    const path = `${w.lesson}/${fileId}.pdf`;
    await storeObject(path);
    await register(w.author, path);
    const quota = await expectFailure(db, () => attach(w.author, w.lesson, fileId, path, 'ortiqcha.pdf'));
    expect([quota.code, quota.hint]).toEqual([INVALID_STATE, 'quota']);
  });

  it("tur va nom: ruxsat etilmagan tur yoki turga mos kelmaydigan nom rad etiladi", async () => {
    const w = await world();
    const svg = `${w.lesson}/${randomUUID()}.svg`;
    const badPath = await expectFailure(db, () => register(w.author, svg, 'image/svg+xml'));
    expect(badPath.code).toBe(INVALID);
    const mismatch = `${w.lesson}/${randomUUID()}.pdf`;
    await storeObject(mismatch, PDF);
    const wrongMime = await expectFailure(db, () => register(w.author, mismatch, MP4));
    expect(wrongMime.code).toBe(INVALID);

    const fileId = randomUUID();
    const path = `${w.lesson}/${fileId}.pdf`;
    await storeObject(path);
    await register(w.author, path);
    for (const name of ['virus.exe', 'hisobot.pdf.exe', 'rasm.png', 'a/b.pdf']) {
      const failure = await expectFailure(db, () => attach(w.author, w.lesson, fileId, path, name));
      expect([failure.code, failure.hint]).toEqual([INVALID, 'fileName']);
    }
  });

  it("boshqa foydalanuvchi qayd etilgan yuklashni o'ziga biriktira olmaydi; mijoz o'zi qayd eta olmaydi", async () => {
    const w = await world();
    const fileId = randomUUID();
    const path = `${w.lesson}/${fileId}.pdf`;
    await storeObject(path);
    const self = await expectFailure(db, () => as(w.author, () => db.query('select public.il_register_upload($1, $2, $3, $4, $5)', [w.author, path, sha(path), PDF, 2048])));
    expect(self.code).toBe('42501');
    await register(w.peer, path);
    const stolen = await expectFailure(db, () => attach(w.author, w.lesson, fileId, path, 'material.pdf'));
    expect(stolen.code).toBe(NOT_FOUND);
    const foreign = await expectFailure(db, () => attach(w.peer, w.lesson, fileId, path, 'material.pdf'));
    expect(foreign.code).toBe(NOT_FOUND);
  });

  it("fayl tavsifi o'zgarmaydi; foydalanuvchi Storage'ga to'g'ridan-to'g'ri yoza olmaydi", async () => {
    const w = await world();
    const pdf = await uploadFile(w.author, w.lesson);
    const direct = await expectFailure(db, () =>
      as(w.author, () => db.query('insert into storage.objects (bucket_id, name, owner_id) values ($1, $2, $3)', [BUCKET, `${w.lesson}/${randomUUID()}.pdf`, w.author])),
    );
    expect(direct.code).toBe('42501');
    const rename = await expectFailure(db, () => db.query("update public.il_lesson_files set file_name = 'boshqa.pdf' where id = $1", [pdf.fileId]));
    expect(rename.code).toBe('23001');
  });
});
