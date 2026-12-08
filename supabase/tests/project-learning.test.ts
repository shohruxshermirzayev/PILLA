import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, enrollTotp, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L-2 — Loyihalar moduli (supabase/migrations/20261205130000_project_learning.sql): loyiha, hammualliflar, fayllar,
 * topshirish, Admin moderatsiyasi, katalog, yuklab olish va to'lov (buyurtma → tranzaksiya → huquq).
 * To'lovni faqat server tasdiqlaydi (service_role); sinov provayderi faqat sinov rejimida, alohida belgilanadi.
 */
const MODULE = 'project_learning';
const BUCKET = 'project-files';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const OWN = 'PL003';
const INVALID = '22023';
const DENIED = '42501';
const PDF = 'application/pdf';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const key = () => randomUUID().replaceAll('-', '');

describe('L-2: loyihalar, moderatsiya, katalog va to‘lov', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, names: { first?: string; last?: string } = {}) => {
    const id = await createProfile(db, { status: 'active', first_name: names.first ?? 'Ism', last_name: names.last ?? 'Familiya' });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>, aal = 'aal2') => asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const service = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);

  const world = async () => {
    const admin = await member('admin', { first: 'Aziza', last: 'Adminova' });
    const expert = await member('expert');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id").then((r) => r[0]!.id);
    const author = await member('student', { first: 'Bobur', last: 'Karimov' });
    const coauthor = await member('student', { first: 'Dilnoza', last: 'Rahimova' });
    const buyer = await member('student', { first: 'Elyor', last: 'Xaridorov' });
    const stranger = await member('student');
    await db.query('update public.profiles set institution_id = $2 where id = any($1::uuid[])', [[author, coauthor], inst]);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, author, coauthor, buyer, stranger };
  };

  const save = (id: string | null, revision: number | null, fields: Partial<{ kind: string; title: string; summary: string; body: string; allow: boolean | null }> = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.pj_save_project($1, $2, $3, $4, $5, $6, $7)', [
        id,
        revision,
        fields.kind ?? 'methodical_guide',
        fields.title ?? 'Ona tili darslari uchun qo‘llanma',
        fields.summary ?? 'Boshlang‘ich sinf o‘qituvchilari uchun metodik qo‘llanma.',
        fields.body ?? 'Maqsad: o‘quvchilarning nutq madaniyatini rivojlantirish.',
        fields.allow === undefined ? true : fields.allow,
      ])
      .then((r) => r[0]!);
  const revisionOf = (id: string) => db.query<{ revision: number }>('select revision from public.pj_projects where id = $1', [id]).then((r) => r[0]!.revision);
  const statusOf = (id: string) => db.query<{ status: string }>('select status from public.pj_projects where id = $1', [id]).then((r) => r[0]!.status);

  /**
   * Brauzer → server → Storage: obyektni FAQAT server (service_role) yozadi va tekshirgan xeshini qayd etadi
   * (`pj_register_upload`); keyin fayl muallif nomidan loyihaga biriktiriladi (`pj_add_file`).
   */
  const storeObject = (path: string, mime = PDF, size = 2048) =>
    service(() =>
      db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [BUCKET, path, size, mime]),
    );
  const register = (userId: string, path: string, mime = PDF, size = 2048) =>
    service(() => db.query('select public.pj_register_upload($1, $2, $3, $4, $5)', [userId, path, sha(path), mime, size]));
  const attach = (userId: string, project: string, fileId: string, path: string, name: string) =>
    as(userId, () => db.query('select public.pj_add_file($1, $2, $3, $4)', [project, fileId, path, name]));
  const uploadFile = async (userId: string, project: string, ext = 'pdf', mime = PDF, size = 2048) => {
    const fileId = randomUUID();
    const path = `${project}/${fileId}.${ext}`;
    await storeObject(path, mime, size);
    await register(userId, path, mime, size);
    await attach(userId, project, fileId, path, `fayl-${fileId.slice(0, 4)}.${ext}`);
    return { fileId, path };
  };
  const consent = (userId: string, project: string) => as(userId, () => db.query('select public.pj_give_consent($1)', [project]));
  const submit = async (userId: string, project: string, note: string | null = null) =>
    as(userId, async () => db.query<{ v: number }>('select public.pj_submit_project($1, $2, $3) as v', [project, await revisionOf(project), note]).then((r) => r[0]!.v));
  const pendingVersion = (project: string) =>
    db.query<{ id: string }>("select id from public.pj_versions where project_id = $1 and decision = 'pending'", [project]).then((r) => r[0]!.id);
  const decide = (userId: string, version: string, decision: string, note: string | null = null) =>
    as(userId, () => db.query('select public.pj_decide_version($1, $2, $3)', [version, decision, note]));

  /** To'liq yo'l: yaratish, fayl, rozilik, topshirish. */
  const submitted = async (w: Awaited<ReturnType<typeof world>>, fields: Parameters<typeof save>[2] = {}) => {
    const project = await as(w.author, () => save(null, null, fields));
    const file = await uploadFile(w.author, project.id);
    await consent(w.author, project.id);
    await submit(w.author, project.id);
    return { project: project.id, file };
  };
  const published = async (w: Awaited<ReturnType<typeof world>>, fields: Parameters<typeof save>[2] = {}) => {
    const s = await submitted(w, fields);
    await decide(w.admin, await pendingVersion(s.project), 'approved');
    return s;
  };
  const download = (userId: string, file: string) =>
    as(userId, () => db.query<{ object_path: string }>('select * from public.pj_file_for_download($1)', [file]).then((r) => r[0]!));
  const catalogProject = (userId: string, project: string) =>
    as(userId, () => db.query<{ p: Record<string, unknown> | null }>('select public.pj_catalog_project($1) as p', [project]).then((r) => r[0]!.p));
  const createOrder = (userId: string, project: string, idem = key(), provider = 'test') =>
    as(userId, () => db.query<{ id: string; status: string; amount_uzs: number; is_test: boolean }>('select * from public.pj_create_order($1, $2, $3)', [project, provider, idem]).then((r) => r[0]!));
  const testMode = (enabled: boolean) => service(() => db.query('select public.pj_set_payment_test_mode($1)', [enabled]));
  const testPay = (order: string, user: string, outcome = 'paid') =>
    service(() => db.query<{ r: string }>('select public.pj_test_payment_complete($1, $2, $3) as r', [order, user, outcome]).then((r) => r[0]!.r));
  const confirm = (order: string, provider: string, txn: string, amount: number, outcome = 'paid') =>
    service(() => db.query<{ r: string }>('select public.pj_payment_confirm($1, $2, $3, $4, $5) as r', [order, provider, txn, amount, outcome]).then((r) => r[0]!.r));
  const audit = (action: string) => db.query<{ n: number }>('select count(*)::int as n from public.audit_logs where action = $1', [action]).then((r) => r[0]!.n);
  const visibleObjects = (userId: string, path: string) =>
    as(userId, () => db.query<{ n: number }>('select count(*)::int as n from storage.objects where bucket_id = $1 and name = $2', [BUCKET, path]).then((r) => r[0]!.n));

  // ---------------------------------------------------------------------------------------------------------------
  describe('loyiha va mualliflar', () => {
    it('talaba loyiha yaratadi va tahrirlaydi; topshirilmagan qoralamani boshqalar (Admin ham) ko‘rmaydi', async () => {
      const w = await world();
      const created = await as(w.author, () => save(null, null));
      expect(created.revision).toBe(0);
      const updated = await as(w.author, () => save(created.id, 0, { title: 'Yangi nom bilan qo‘llanma' }));
      expect(updated.revision).toBe(1);
      const ids = () => db.query<{ id: string }>('select id from public.pj_projects').then((r) => r.map((row) => row.id));
      expect(await as(w.author, ids)).toEqual([created.id]);
      for (const viewer of [w.admin, w.expert, w.stranger]) expect(await as(viewer, ids)).toEqual([]);
      expect(await audit('projects.created')).toBe(1);
    });

    it.each([
      ['kind', { kind: 'astrology' }],
      ['title', { title: 'ab' }],
      ['summary', { summary: 'x'.repeat(1001) }],
      ['body', { body: 'x'.repeat(20001) }],
    ])("noto'g'ri maydon — nomi bilan rad etiladi (%s)", async (field, fields) => {
      const w = await world();
      const failure = await expectFailure(db, () => as(w.author, () => save(null, null, fields)));
      expect(failure.code).toBe(INVALID);
      expect(failure.hint).toBe(field);
    });

    it('eskirgan reviziya bilan saqlash rad etiladi; jadvalga to‘g‘ridan-to‘g‘ri yozib bo‘lmaydi', async () => {
      const w = await world();
      const created = await as(w.author, () => save(null, null));
      await as(w.author, () => save(created.id, 0));
      expect((await expectFailure(db, () => as(w.author, () => save(created.id, 0)))).hint).toBe('revision');
      const direct = await expectFailure(db, () => as(w.author, () => db.query("update public.pj_projects set status = 'approved' where id = $1", [created.id])));
      expect(direct.code).toBe(DENIED);
    });

    it('hammuallif: taklif → qabul → tahrirlaydi; chiqarilgach hech narsa qila olmaydi', async () => {
      const w = await world();
      const created = await as(w.author, () => save(null, null));
      const username = await db.query<{ username: string }>('select username from public.profiles where id = $1', [w.coauthor]).then((r) => r[0]!.username);
      await as(w.author, () => db.query('select public.pj_invite_member($1, $2)', [created.id, username]));
      // Taklif qilingan, lekin hali qabul qilmagan — tahrirlay olmaydi.
      expect((await expectFailure(db, () => as(w.coauthor, () => save(created.id, 0)))).code).toBe(NOT_FOUND);
      await as(w.coauthor, () => db.query('select public.pj_respond_invitation($1, true)', [created.id]));
      await as(w.coauthor, () => save(created.id, 0, { title: 'Hammuallif tahriri' }));
      // Yuklab olishga ruxsat — faqat egasining qarori.
      expect((await expectFailure(db, () => as(w.coauthor, async () => save(created.id, await revisionOf(created.id), { allow: false })))).code).toBe(NOT_FOUND);
      const people = await as(w.author, () => db.query<{ first_name: string; role: string; status: string }>('select * from public.pj_people($1)', [created.id]));
      expect(people.map((p) => [p.first_name, p.role, p.status])).toEqual([['Bobur', 'owner', 'active'], ['Dilnoza', 'coauthor', 'active']]);
      await as(w.author, () => db.query('select public.pj_remove_member($1, $2)', [created.id, w.coauthor]));
      const current = await revisionOf(created.id);
      expect((await expectFailure(db, () => as(w.coauthor, () => save(created.id, current)))).code).toBe(NOT_FOUND);
      expect(await as(w.coauthor, () => db.query('select id from public.pj_projects'))).toEqual([]);
    });

    it('[xavfsizlik] roli olib qo‘yilgan yoki TOTP bilan tasdiqlanmagan muallif o‘z loyihasini o‘zgartira olmaydi', async () => {
      const w = await world();
      const created = await as(w.author, () => save(null, null));
      // TOTP yoqilgan, seans aal1 — rol huquqlari ishlamaydi (D-67), a'zolik ham.
      await enrollTotp(db, w.author);
      expect((await expectFailure(db, () => as(w.author, () => save(created.id, 0), 'aal1'))).code).toBe(NOT_FOUND);
      expect(await as(w.author, () => db.query('select id from public.pj_projects'), 'aal1')).toEqual([]);
      await as(w.author, () => save(created.id, 0));
      // Rol olib qo'yildi — loyiha ham yopiladi.
      await db.query("update public.user_roles set revoked_at = now() where user_id = $1 and role_code = 'student'", [w.author]);
      expect((await expectFailure(db, () => as(w.author, () => save(created.id, 1)))).code).toBe(NOT_FOUND);
      expect(await as(w.author, () => db.query('select id from public.pj_projects'))).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('fayllar', () => {
    it('muallif fayl yuklaydi; xesh, tur va o‘lcham server qayd etganidan olinadi', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null));
      expect(await as(w.author, () => db.query<{ ok: boolean }>('select public.pj_can_upload($1) as ok', [project.id]).then((r) => r[0]!.ok))).toBe(true);
      expect(await as(w.stranger, () => db.query<{ ok: boolean }>('select public.pj_can_upload($1) as ok', [project.id]).then((r) => r[0]!.ok))).toBe(false);
      const file = await uploadFile(w.author, project.id);
      expect(await db.query('select sha256, mime_type, size_bytes::int as size from public.pj_files where id = $1', [file.fileId])).toEqual([
        { sha256: sha(file.path), mime_type: PDF, size: 2048 },
      ]);
      // Qayd etilgan yuklash bir marta ishlatiladi.
      expect(await db.query('select count(*)::int as n from private.pj_uploads where object_path = $1', [file.path])).toEqual([{ n: 0 }]);
    });

    it('Storage’ga foydalanuvchi nomidan yozib bo‘lmaydi (muallif ham, begona ham): server tekshiruvini chetlab o‘tish yo‘q', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null));
      for (const user of [w.author, w.stranger]) {
        const direct = await expectFailure(db, () =>
          as(user, () => db.query('insert into storage.objects (bucket_id, name, owner_id) values ($1, $2, $3)', [BUCKET, `${project.id}/${randomUUID()}.pdf`, user])),
        );
        expect(direct.code).toBe(DENIED);
      }
      // Yuklashni qayd etish — faqat server: muallif o‘zi «tekshirilgan» xesh yoza olmaydi.
      const path = `${project.id}/${randomUUID()}.pdf`;
      await storeObject(path);
      const selfRegister = await expectFailure(db, () => as(w.author, () => db.query('select public.pj_register_upload($1, $2, $3, $4, $5)', [w.author, path, sha(path), PDF, 2048])));
      expect(selfRegister.code).toBe(DENIED);
      // Qayd etilmagan obyektni biriktirib bo‘lmaydi.
      const id = path.split('/')[1]!.split('.')[0]!;
      expect((await expectFailure(db, () => attach(w.author, project.id, id, path, 'a.pdf'))).code).toBe(NOT_FOUND);
      // Boshqa foydalanuvchi uchun qayd etilgan yuklashni ham biriktirib bo‘lmaydi.
      await register(w.coauthor, path);
      expect((await expectFailure(db, () => attach(w.author, project.id, id, path, 'a.pdf'))).code).toBe(NOT_FOUND);
    });

    it('qayd etishda tur, o‘lcham va takror tekshiriladi; nom kengaytmasi turga mos bo‘lishi shart', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null));
      const id = randomUUID();
      const path = `${project.id}/${id}.pdf`;
      await storeObject(path, PDF, 10);
      // Tur kengaytmaga mos emas; Storage’dagi o‘lcham boshqa.
      expect((await expectFailure(db, () => register(w.author, path, 'image/png', 10))).hint).toBe('file');
      expect((await expectFailure(db, () => register(w.author, path, PDF, 11))).hint).toBe('file');
      expect((await expectFailure(db, () => register(w.author, `${project.id}/${randomUUID()}.pdf`, PDF, 10))).code).toBe(NOT_FOUND);
      await register(w.author, path, PDF, 10);
      expect((await expectFailure(db, () => register(w.author, path, PDF, 10))).hint).toBe('duplicate');
      // Nom: yo‘l belgisi, bajariluvchi kengaytma, boshqa tur kengaytmasi, kengaytmasiz — rad etiladi.
      for (const name of ['../a.pdf', 'virus.exe', 'hisobot.pdf.exe', 'rasm.png', 'nomsiz']) {
        expect((await expectFailure(db, () => attach(w.author, project.id, id, path, name))).hint).toBe('fileName');
      }
      await attach(w.author, project.id, id, path, 'Hisobot.PDF');
      // Jadval cheklovi ham: nom va tur mos kelmasa yozuv saqlanmaydi.
      const other = randomUUID();
      const constraint = await expectFailure(db, () =>
        db.query("insert into public.pj_files (id, project_id, uploaded_by, object_path, file_name, mime_type, size_bytes, sha256) values ($1, $2, $3, $4, 'hisobot.exe', $5, 10, $6)", [
          other, project.id, w.author, `${project.id}/${other}.pdf`, PDF, sha(other),
        ]),
      );
      expect(constraint.code).toBe('23514');
    });

    it('sozlamadagi o‘lchamdan katta fayl biriktirilmaydi', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null));
      const id = randomUUID();
      const path = `${project.id}/${id}.pdf`;
      await storeObject(path, PDF, 20971521);
      await register(w.author, path, PDF, 20971521);
      expect((await expectFailure(db, () => attach(w.author, project.id, id, path, 'katta.pdf'))).hint).toBe('file');
    });

    it('fayl soni chegarasi (sozlama)', async () => {
      const w = await world();
      await as(w.admin, () => db.query('select public.pj_set_settings(null, null, 2, null)'));
      const project = await as(w.author, () => save(null, null));
      await uploadFile(w.author, project.id);
      await uploadFile(w.author, project.id, 'png', 'image/png');
      expect(await as(w.author, () => db.query<{ ok: boolean }>('select public.pj_can_upload($1) as ok', [project.id]).then((r) => r[0]!.ok))).toBe(false);
      const id = randomUUID();
      const path = `${project.id}/${id}.pdf`;
      await storeObject(path);
      await register(w.author, path);
      expect((await expectFailure(db, () => attach(w.author, project.id, id, path, 'uchinchi.pdf'))).hint).toBe('quota');
    });

    it('olib tashlangan, versiyaga kirmagan fayl yo‘li qaytadi (Storage’dan o‘chirish uchun); versiyadagisi saqlanadi', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null));
      const loose = await uploadFile(w.author, project.id);
      expect(await as(w.author, () => db.query<{ r: string | null }>('select public.pj_remove_file($1) as r', [loose.fileId]).then((r) => r[0]!.r))).toBe(loose.path);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('topshirish va moderatsiya', () => {
    it('topshirish shartlari: qisqacha mazmun, kamida bitta fayl, har bir muallif roziligi', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null, { summary: '' }));
      expect((await expectFailure(db, () => submit(w.author, project.id))).hint).toBe('summary');
      await as(w.author, () => save(project.id, 0));
      expect((await expectFailure(db, () => submit(w.author, project.id))).hint).toBe('files');
      await uploadFile(w.author, project.id);
      expect((await expectFailure(db, () => submit(w.author, project.id))).hint).toBe('consent');
      await consent(w.author, project.id);
      expect(await submit(w.author, project.id, 'Birinchi topshirish')).toBe(1);
      expect(await statusOf(project.id)).toBe('submitted');
      // Ko'rib chiqilayotganda tahrirlab bo'lmaydi.
      expect((await expectFailure(db, () => as(w.author, async () => save(project.id, await revisionOf(project.id))))).hint).toBe('status');
    });

    it('Admin o‘zgartirishga qaytaradi (izoh shart) → talaba izohni ko‘radi → qayta topshiradi → tasdiqlanadi va katalogga chiqadi', async () => {
      const w = await world();
      const { project } = await submitted(w);
      const v1 = await pendingVersion(project);
      expect((await expectFailure(db, () => decide(w.admin, v1, 'changes_requested', null))).hint).toBe('note');
      await decide(w.admin, v1, 'changes_requested', 'Adabiyotlar ro‘yxatini qo‘shing.');
      expect(await statusOf(project)).toBe('changes_requested');
      const note = await as(w.author, () => db.query<{ decision_note: string }>('select decision_note from public.pj_versions where id = $1', [v1]));
      expect(note).toEqual([{ decision_note: 'Adabiyotlar ro‘yxatini qo‘shing.' }]);
      await as(w.author, async () => save(project, await revisionOf(project), { body: 'Adabiyotlar: 1) ...' }));
      expect(await submit(w.author, project, 'Adabiyotlar qo‘shildi')).toBe(2);
      // Boshqa talaba katalogda hali ko'rmaydi.
      const catalog = (userId: string) => as(userId, () => db.query<{ id: string }>('select id from public.pj_catalog()').then((r) => r.map((row) => row.id)));
      expect(await catalog(w.stranger)).toEqual([]);
      await decide(w.admin, await pendingVersion(project), 'approved');
      expect(await statusOf(project)).toBe('approved');
      expect(await catalog(w.stranger)).toEqual([project]);
      expect(await as(w.stranger, () => db.query<{ id: string }>("select id from public.pj_catalog('adabiyot')"))).toEqual([]);
      expect(await as(w.stranger, () => db.query<{ id: string }>("select id from public.pj_catalog('qo‘llanma', 'methodical_guide')"))).toEqual([{ id: project }]);
      // Tarix: muallif ismi bilan, Admin amali — rol bilan (ismi yashirin).
      const history = await as(w.author, () => db.query<{ event: string; actor_kind: string; actor_name: string | null }>('select event, actor_kind, actor_name from public.pj_history($1)', [project]));
      expect(history.find((h) => h.event === 'decision_approved')).toEqual({ event: 'decision_approved', actor_kind: 'staff', actor_name: null });
      expect(history.find((h) => h.event === 'created')).toEqual({ event: 'created', actor_kind: 'author', actor_name: 'Bobur Karimov' });
    });

    it('rad etish yakuniy; Admin katalogdan olib qo‘yadi va qaytaradi; muallif faqat olib qo‘yadi', async () => {
      const w = await world();
      const a = await submitted(w);
      await decide(w.admin, await pendingVersion(a.project), 'rejected', 'Mavzu modulga mos emas.');
      expect((await expectFailure(db, () => as(w.author, async () => save(a.project, await revisionOf(a.project))))).hint).toBe('status');
      const b = await published(w);
      await as(w.author, () => db.query('select public.pj_set_listing($1, false)', [b.project]));
      expect((await expectFailure(db, () => as(w.author, () => db.query('select public.pj_set_listing($1, true)', [b.project])))).code).toBe(NOT_FOUND);
      await as(w.admin, () => db.query('select public.pj_set_listing($1, true)', [b.project]));
      expect(await as(w.stranger, () => db.query('select id from public.pj_catalog()'))).toEqual([{ id: b.project }]);
    });

    it('[xavfsizlik] Admin o‘zi muallif bo‘lgan loyihani tasdiqlay olmaydi — chiqib ketgan yoki chiqarilgan bo‘lsa ham', async () => {
      const w = await world();
      const project = await as(w.author, () => save(null, null));
      const username = await db.query<{ username: string }>('select username from public.profiles where id = $1', [w.admin]).then((r) => r[0]!.username);
      await as(w.author, () => db.query('select public.pj_invite_member($1, $2)', [project.id, username]));
      await as(w.admin, () => db.query('select public.pj_respond_invitation($1, true)', [project.id]));
      await uploadFile(w.author, project.id);
      await consent(w.author, project.id);
      await consent(w.admin, project.id);
      await submit(w.author, project.id);
      const version = await pendingVersion(project.id);
      expect((await expectFailure(db, () => decide(w.admin, version, 'approved'))).code).toBe(OWN);
      // Admin loyihadan chiqib ketdi — versiya muallifi sifatida baribir o'zini tasdiqlay olmaydi.
      await as(w.admin, () => db.query('select public.pj_leave_project($1)', [project.id]));
      expect((await expectFailure(db, () => decide(w.admin, version, 'approved'))).code).toBe(OWN);
      expect((await expectFailure(db, () => as(w.admin, () => db.query("select public.pj_evaluate($1, 'passed', 'Yaxshi')", [version])))).code).toBe(OWN);
      // Faqat taklif qilingan (rad etgan) Admin ham — aloqador.
      const other = await as(w.author, () => save(null, null, { title: 'Ikkinchi loyiha nomi' }));
      await as(w.author, () => db.query('select public.pj_invite_member($1, $2)', [other.id, username]));
      await as(w.admin, () => db.query('select public.pj_respond_invitation($1, false)', [other.id]));
      await uploadFile(w.author, other.id);
      await consent(w.author, other.id);
      await submit(w.author, other.id);
      expect((await expectFailure(db, async () => decide(w.admin, await pendingVersion(other.id), 'approved'))).code).toBe(OWN);
    });

    it('Admin navbati: qidirish, holat filtri, saralash; topshirilmagan qoralama navbatda yo‘q; statistika', async () => {
      const w = await world();
      const a = await submitted(w, { title: 'Alifbo o‘yinlari' });
      await published(w, { title: 'Bayramona dars ssenariysi', kind: 'lesson_scenario' });
      await as(w.author, () => save(null, null, { title: 'Shaxsiy qoralama' }));
      const queue = (args: unknown[]) => as(w.admin, () => db.query<{ id: string; title: string; status: string; owner_name: string }>('select * from public.pj_admin_projects($1, $2, $3)', args));
      expect((await queue([null, null, 'queue'])).map((r) => r.title)).toEqual(['Alifbo o‘yinlari', 'Bayramona dars ssenariysi']);
      expect((await queue([null, null, 'title'])).map((r) => r.status)).toEqual(['submitted', 'approved']);
      expect((await queue(['karimov', 'submitted', 'queue'])).map((r) => r.id)).toEqual([a.project]);
      expect(await queue(['%', null, 'queue'])).toEqual([]);
      expect((await expectFailure(db, () => queue([null, 'bogus', 'queue']))).hint).toBe('status');
      // Admin bo'lmagan — bo'sh.
      expect(await as(w.stranger, () => db.query('select * from public.pj_admin_projects()'))).toEqual([]);
      const overview = await as(w.admin, () => db.query<{ o: Record<string, unknown> }>('select public.pj_admin_overview() as o').then((r) => r[0]!.o));
      expect(overview).toMatchObject({ projects: 3, pending: 1, listed: 1, authors: 1, by_kind: { methodical_guide: 2, lesson_scenario: 1 } });
      expect(await as(w.stranger, () => db.query('select public.pj_admin_overview() as o'))).toEqual([{ o: null }]);
    });

    it('[xavfsizlik] tanlov qatnashchilari ro‘yxati katalogdan olib qo‘yilgan loyihani begonaga ko‘rsatmaydi', async () => {
      const w = await world();
      const { project } = await published(w);
      const competition = await as(w.admin, () =>
        db.query<{ id: string }>("select id from public.pj_save_competition(null, null, 'Yil talabasi', '', '{}', null, null)").then((r) => r[0]!.id),
      );
      await as(w.admin, () => db.query("select public.pj_set_competition_status($1, 'open')", [competition]));
      await as(w.author, () => db.query('select public.pj_enter_competition($1, $2)', [competition, project]));
      const list = (userId: string) => as(userId, () => db.query<{ project_id: string }>('select project_id from public.pj_competition_entries_list($1)', [competition]));
      expect(await list(w.stranger)).toEqual([{ project_id: project }]);
      await as(w.author, () => db.query('select public.pj_set_listing($1, false)', [project]));
      expect(await list(w.stranger)).toEqual([]);
      expect(await list(w.author)).toEqual([{ project_id: project }]);
      expect(await list(w.admin)).toEqual([{ project_id: project }]);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('yuklab olish va to‘lov', () => {
    it('muallif va Admin bepul yuklab oladi; boshqa talaba uchun to‘lov kerak (PL002 payment), Storage ham yopiq', async () => {
      const w = await world();
      const { project, file } = await published(w);
      expect((await download(w.author, file.fileId)).object_path).toBe(file.path);
      expect((await download(w.admin, file.fileId)).object_path).toBe(file.path);
      const denied = await expectFailure(db, () => download(w.buyer, file.fileId));
      expect([denied.code, denied.hint]).toEqual([INVALID_STATE, 'payment']);
      expect(await visibleObjects(w.buyer, file.path)).toBe(0);
      expect(await catalogProject(w.buyer, project)).toMatchObject({ access: 'payment', price_uzs: 10000, pending_order: null });
      expect(await catalogProject(w.author, project)).toMatchObject({ access: 'author' });
      const accesses = await db.query<{ access: string }>('select access from public.pj_downloads order by created_at');
      expect(accesses.map((r) => r.access)).toEqual(['author', 'moderator']);
    });

    it('muallif yuklab olishga ruxsat bermagan loyiha: sotib olib ham, yuklab olib ham bo‘lmaydi', async () => {
      const w = await world();
      const { project, file } = await published(w, { allow: false });
      await testMode(true);
      expect(await catalogProject(w.buyer, project)).toMatchObject({ access: 'none' });
      expect((await expectFailure(db, () => createOrder(w.buyer, project))).code).toBe(NOT_FOUND);
      expect((await expectFailure(db, () => download(w.buyer, file.fileId))).code).toBe(NOT_FOUND);
    });

    it('sinov rejimi o‘chiq (standart) va Click/Payme ulanmagan — buyurtma ochilmaydi (soxta to‘lov yo‘q)', async () => {
      const w = await world();
      const { project } = await published(w);
      expect((await expectFailure(db, () => createOrder(w.buyer, project))).hint).toBe('provider');
      await testMode(true);
      expect((await expectFailure(db, () => createOrder(w.buyer, project, key(), 'click'))).hint).toBe('provider');
      expect((await expectFailure(db, () => createOrder(w.buyer, project, key(), 'payme'))).hint).toBe('provider');
      expect((await expectFailure(db, () => createOrder(w.author, project))).hint).toBe('free');
    });

    it('[xavfsizlik] foydalanuvchi to‘lovni o‘zi tasdiqlay olmaydi: tasdiqlash funksiyalari va jadvallar unga yopiq', async () => {
      const w = await world();
      const { project } = await published(w);
      await testMode(true);
      const order = await createOrder(w.buyer, project);
      for (const sql of [
        ['select public.pj_test_payment_complete($1, $2, $3)', [order.id, w.buyer, 'paid']],
        ["select public.pj_payment_confirm($1, 'click', 'tx-1', 10000, 'paid')", [order.id]],
        ['select public.pj_payment_refund($1)', [order.id]],
        ['select public.pj_set_payment_test_mode(true)', []],
        ["update public.pj_orders set status = 'paid' where id = $1", [order.id]],
        ["insert into public.pj_entitlements (user_id, project_id, order_id, is_test) values ($1, $2, $3, true)", [w.buyer, project, order.id]],
      ] as const) {
        const failure = await expectFailure(db, () => as(w.buyer, () => db.query(sql[0], [...sql[1]])));
        expect(failure.code, sql[0]).toBe(DENIED);
      }
      expect((await expectFailure(db, async () => download(w.buyer, (await db.query<{ id: string }>('select file_id as id from public.pj_version_files limit 1'))[0]!.id))).hint).toBe('payment');
    });

    it('sinov to‘lovi: buyurtma (idempotent) → server tasdiqlaydi → huquq → yuklab olish; qayta sotib olish yo‘q', async () => {
      const w = await world();
      const { project, file } = await published(w);
      await testMode(true);
      const idem = key();
      const order = await createOrder(w.buyer, project, idem);
      expect(order).toMatchObject({ status: 'pending', amount_uzs: 10000, is_test: true });
      // Takroriy so'rov va ikkinchi oyna — o'sha buyurtma.
      expect((await createOrder(w.buyer, project, idem)).id).toBe(order.id);
      expect((await createOrder(w.buyer, project)).id).toBe(order.id);
      expect(await catalogProject(w.buyer, project)).toMatchObject({ access: 'payment', pending_order: order.id });
      // Boshqa foydalanuvchining buyurtmasini tasdiqlab bo'lmaydi.
      expect((await expectFailure(db, () => testPay(order.id, w.stranger))).code).toBe(NOT_FOUND);
      expect(await testPay(order.id, w.buyer)).toBe('paid');
      // Qayta kelgan tasdiq — yangi huquq yo'q.
      expect(await db.query('select count(*)::int as n from public.pj_entitlements')).toEqual([{ n: 1 }]);
      expect(await catalogProject(w.buyer, project)).toMatchObject({ access: 'purchased' });
      expect((await download(w.buyer, file.fileId)).object_path).toBe(file.path);
      expect(await visibleObjects(w.buyer, file.path)).toBe(1);
      expect(await db.query("select access, entitlement_id is not null as e from public.pj_downloads where user_id = $1", [w.buyer])).toEqual([{ access: 'purchase', e: true }]);
      expect((await expectFailure(db, () => createOrder(w.buyer, project))).hint).toBe('owned');
      // Begona hali ham yuklab ololmaydi.
      expect((await expectFailure(db, () => download(w.stranger, file.fileId))).hint).toBe('payment');
      // To'lov tarixi — faqat o'ziniki.
      const mine = await as(w.buyer, () => db.query<{ id: string; status: string; is_test: boolean; entitled: boolean }>('select id, status, is_test, entitled from public.pj_my_orders()'));
      expect(mine).toEqual([{ id: order.id, status: 'paid', is_test: true, entitled: true }]);
      expect(await as(w.stranger, () => db.query('select * from public.pj_my_orders()'))).toEqual([]);
      expect(await as(w.stranger, () => db.query('select id from public.pj_orders'))).toEqual([]);
      expect(await audit('payments.paid')).toBe(1);
    });

    it('sinov rejimi o‘chirilgach sinov huquqi kuchini yo‘qotadi (ishchi muhitda sinov to‘lovi bilan yuklab bo‘lmaydi)', async () => {
      const w = await world();
      const { file, project } = await published(w);
      await testMode(true);
      await testPay((await createOrder(w.buyer, project)).id, w.buyer);
      expect((await download(w.buyer, file.fileId)).object_path).toBe(file.path);
      await testMode(false);
      expect((await expectFailure(db, () => download(w.buyer, file.fileId))).hint).toBe('payment');
      expect(await visibleObjects(w.buyer, file.path)).toBe(0);
      expect((await expectFailure(db, async () => testPay((await db.query<{ id: string }>('select id from public.pj_orders'))[0]!.id, w.buyer))).hint).toBe('provider');
    });

    it('[xavfsizlik] haqiqiy provayder javobi: summa mos emas, provayder boshqa, tranzaksiya qayta ishlatilgan — rad etiladi; takror javob idempotent', async () => {
      const w = await world();
      const { project, file } = await published(w);
      // Click hali ulanmagan: buyurtmani server adapteri ochgan holat taqlid qilinadi (superuser yozuvi).
      const insertOrder = (user: string) =>
        db.query<{ id: string }>("insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'click', false, $3) returning id", [user, project, key()]).then((r) => r[0]!.id);
      const first = await insertOrder(w.buyer);
      expect(await confirm(first, 'click', 'CLICK-1', 1000)).toBe('rejected:amount');
      expect(await confirm(first, 'payme', 'CLICK-1', 10000)).toBe('rejected:provider');
      expect(await confirm(first, 'click', 'CLICK-1', 10000)).toBe('paid');
      expect(await confirm(first, 'click', 'CLICK-1', 10000)).toBe('paid');
      // Bitta to'lov ikkinchi buyurtmaga ishlatilmaydi.
      const second = await insertOrder(w.stranger);
      expect(await confirm(second, 'click', 'CLICK-1', 10000)).toBe('rejected:reused');
      expect((await expectFailure(db, () => download(w.stranger, file.fileId))).hint).toBe('payment');
      // Yopilgan buyurtmaga boshqa tranzaksiya — rad etiladi.
      expect(await confirm(first, 'click', 'CLICK-2', 10000)).toBe('rejected:status');
      // Sinov provayderi nomi bilan haqiqiy tasdiq funksiyasi ishlamaydi.
      expect((await expectFailure(db, () => confirm(second, 'test', 'T-1', 10000))).hint).toBe('provider');
      expect(await db.query("select count(*)::int as n from public.pj_payment_events where event = 'rejected'")).toEqual([{ n: 4 }]);
      // Holatni soxtalashtirib bo'lmaydi (superuser ham): paid → pending o'tishi yo'q, summa o'zgarmaydi.
      expect((await expectFailure(db, () => db.query("update public.pj_orders set status = 'pending', closed_at = null where id = $1", [first]))).hint).toBe('transition');
      expect((await expectFailure(db, () => db.query('update public.pj_orders set amount_uzs = 1 where id = $1', [second]))).hint).toBe('immutable');
      await expectFailure(db, () => db.query('delete from public.pj_payment_events'));
      expect((await download(w.buyer, file.fileId)).object_path).toBe(file.path);
    });

    it('pul qaytarilsa huquq bekor qilinadi; Admin statistikasi haqiqiy va sinov to‘lovlarini ajratadi', async () => {
      const w = await world();
      const { project, file } = await published(w);
      const real = await db
        .query<{ id: string }>("insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'payme', false, $3) returning id", [w.buyer, project, key()])
        .then((r) => r[0]!.id);
      await confirm(real, 'payme', 'PAYME-1', 10000);
      await testMode(true);
      await testPay((await createOrder(w.stranger, project)).id, w.stranger);
      const overview = () => as(w.admin, () => db.query<{ o: Record<string, any> }>('select public.pj_payment_overview() as o').then((r) => r[0]!.o));
      expect(await overview()).toMatchObject({
        price_uzs: 10000,
        test_mode: true,
        real: { revenue_uzs: 10000, buyers: 1, entitlements: 1, by_status: { paid: 1 } },
        test: { amount_uzs: 10000, entitlements: 1, by_status: { paid: 1 } },
      });
      await service(() => db.query('select public.pj_payment_refund($1)', [real]));
      expect((await expectFailure(db, () => download(w.buyer, file.fileId))).hint).toBe('payment');
      expect(await overview()).toMatchObject({ real: { revenue_uzs: 0, refunded_uzs: 10000, entitlements: 0, by_status: { refunded: 1 } } });
      const orders = await as(w.admin, () => db.query<{ user_name: string; is_test: boolean }>('select user_name, is_test from public.pj_payment_orders(null, false)'));
      expect(orders).toEqual([{ user_name: 'Elyor Xaridorov', is_test: false }]);
      // To'lov hisobotini ko'rish huquqi yo'q — bo'sh.
      expect(await as(w.stranger, () => db.query('select public.pj_payment_overview() as o'))).toEqual([{ o: null }]);
      expect(await as(w.stranger, () => db.query('select * from public.pj_payment_orders()'))).toEqual([]);
    });

    it('foydalanuvchi o‘z ochiq buyurtmasini bekor qiladi; boshqanikini bekor qila olmaydi', async () => {
      const w = await world();
      const { project } = await published(w);
      await testMode(true);
      const order = await createOrder(w.buyer, project);
      expect((await expectFailure(db, () => as(w.stranger, () => db.query('select public.pj_cancel_order($1)', [order.id])))).code).toBe(NOT_FOUND);
      await as(w.buyer, () => db.query('select public.pj_cancel_order($1)', [order.id]));
      expect(await testPay(order.id, w.buyer)).toBe('rejected:status');
      expect((await createOrder(w.buyer, project)).id).not.toBe(order.id);
    });

    // 20261207140000_project_refund_admin.sql: Admin sinov buyurtmasini qaytaradi; haqiqiy to'lov — faqat provayder orqali.
    const refundTest = (userId: string, order: string) => as(userId, () => db.query('select public.pj_refund_test_order($1)', [order]));
    const myOrders = (userId: string) =>
      as(userId, () => db.query<{ id: string; status: string; entitled: boolean }>('select id, status, entitled from public.pj_my_orders()'));

    it('Admin sinov buyurtmasini qaytaradi: huquq bekor, xaridor tarixida «qaytarilgan», hodisa va auditda bajaruvchi', async () => {
      const w = await world();
      const { project, file } = await published(w);
      await testMode(true);
      const order = (await createOrder(w.buyer, project)).id;
      expect(await testPay(order, w.buyer)).toBe('paid');
      expect((await download(w.buyer, file.fileId)).object_path).toBe(file.path);
      expect(await myOrders(w.buyer)).toEqual([{ id: order, status: 'paid', entitled: true }]);

      await refundTest(w.admin, order);
      expect(await db.query('select status from public.pj_orders where id = $1', [order])).toEqual([{ status: 'refunded' }]);
      expect(await db.query<{ revoked: boolean }>('select revoked_at is not null as revoked from public.pj_entitlements where order_id = $1', [order])).toEqual([{ revoked: true }]);
      expect((await expectFailure(db, () => download(w.buyer, file.fileId))).hint).toBe('payment');
      expect(await visibleObjects(w.buyer, file.path)).toBe(0);
      expect(await myOrders(w.buyer)).toEqual([{ id: order, status: 'refunded', entitled: false }]);
      expect((await catalogProject(w.buyer, project))!.access).toBe('payment');
      expect(
        await db.query("select event, actor_id from public.pj_payment_events where order_id = $1 and event = 'refunded'", [order]),
      ).toEqual([{ event: 'refunded', actor_id: w.admin }]);
      const logs = await db.query<{ actor_id: string; entity_id: string; metadata: Record<string, unknown> }>(
        "select actor_id, entity_id, metadata from public.audit_logs where action = 'payments.refunded'",
      );
      expect(logs).toEqual([{ actor_id: w.admin, entity_id: order, metadata: { is_test: true, project_id: project, amount_uzs: 10000 } }]);
      // Qaytarilgan buyurtma qayta qaytarilmaydi; xaridor qayta sotib olishi mumkin (yangi buyurtma).
      expect((await expectFailure(db, () => refundTest(w.admin, order))).hint).toBe('status');
      expect((await createOrder(w.buyer, project)).id).not.toBe(order);
    });

    it('[xavfsizlik] sinov buyurtmasini qaytarish: faqat Admin; haqiqiy va to‘lanmagan buyurtma rad etiladi', async () => {
      const w = await world();
      const { project } = await published(w);
      await testMode(true);
      const paid = (await createOrder(w.buyer, project)).id;
      await testPay(paid, w.buyer);
      // Admin emas (xaridorning o'zi, Expert, begona, TOTP tasdiqlanmagan Admin) — topilmadi.
      for (const userId of [w.buyer, w.expert, w.stranger, w.author]) {
        expect((await expectFailure(db, () => refundTest(userId, paid))).code).toBe(NOT_FOUND);
      }
      await enrollTotp(db, w.admin);
      expect((await expectFailure(db, () => as(w.admin, () => db.query('select public.pj_refund_test_order($1)', [paid]), 'aal1'))).code).toBe(NOT_FOUND);
      // service_role (server) ham bu funksiyani chaqira olmaydi: u uchun pj_payment_refund bor.
      expect((await expectFailure(db, () => service(() => db.query('select public.pj_refund_test_order($1)', [paid])))).code).toBe(DENIED);
      expect(await db.query('select status from public.pj_orders where id = $1', [paid])).toEqual([{ status: 'paid' }]);

      // Haqiqiy (Payme) to'langan buyurtma — o'zgarmaydi (hint 'real').
      const real = await db
        .query<{ id: string }>("insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'payme', false, $3) returning id", [w.stranger, project, key()])
        .then((r) => r[0]!.id);
      await confirm(real, 'payme', 'PAYME-R1', 10000);
      expect((await expectFailure(db, () => refundTest(w.admin, real))).hint).toBe('real');
      expect(await db.query('select status from public.pj_orders where id = $1', [real])).toEqual([{ status: 'paid' }]);

      // To'lanmagan (ochiq) sinov buyurtmasi — hint 'status'; mavjud bo'lmagan buyurtma — topilmadi.
      const pending = (await createOrder(w.coauthor, project)).id;
      expect((await expectFailure(db, () => refundTest(w.admin, pending))).hint).toBe('status');
      expect((await expectFailure(db, () => refundTest(w.admin, randomUUID()))).code).toBe(NOT_FOUND);
      expect(await audit('payments.refunded')).toBe(0);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('orqaga qaytarish (supabase/rollback)', () => {
    /** SQL faylni alohida buyruqlarga ajratadi ($$ ... $$ ichidagi nuqta-vergul hisobga olinmaydi). */
    const statements = (file: string) => {
      const sql = readFileSync(new URL(file, import.meta.url), 'utf8');
      const out: string[] = [];
      let current: string[] = [];
      let quoted = false;
      for (const line of sql.split('\n')) {
        if (!quoted && (line.trim() === '' || line.trim().startsWith('--'))) continue;
        current.push(line);
        if ((line.match(/\$\$/g) ?? []).length % 2 === 1) quoted = !quoted;
        if (!quoted && line.trimEnd().endsWith(';')) {
          out.push(current.join('\n'));
          current = [];
        }
      }
      expect(current.join('').trim()).toBe('');
      return out;
    };
    const leftovers = () =>
      db.query<{ name: string }>(
        `select p.proname::text as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.proname like 'pj\\_%'
         union all select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname in ('public', 'private') and c.relname like 'pj\\_%'
         union all select policyname::text from pg_policies where schemaname = 'storage' and policyname like 'project\\_files%'
         union all select id from storage.buckets where id = 'project-files'
         order by 1`,
      );

    it('rollback L-2 ning barcha obyektlarini olib tashlaydi, boshqa modullarga tegmaydi; migratsiya qayta qo‘llanadi', async () => {
      expect((await leftovers()).length).toBeGreaterThan(50);
      const others = () => db.query<{ n: number }>("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~ '^(po|il|lg)_'");
      const before = await others();
      // Keyingi migratsiyalar avval (teskari tartibda) qaytariladi: cheklarni o'chirish (20261214100000), karta to'lovi
      // (20261213100000), Admin sinov qaytarishi
      // (20261207140000).
      for (const statement of statements('../rollback/20261215100000_card_receipt_privacy.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261214100000_card_receipt_purge.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261213100000_card_payments.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261207140000_project_refund_admin.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261205130000_project_learning.down.sql')) await db.query(statement);
      expect(await leftovers()).toEqual([]);
      expect(await others()).toEqual(before);
      for (const statement of statements('../migrations/20261205130000_project_learning.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261207140000_project_refund_admin.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261213100000_card_payments.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261214100000_card_receipt_purge.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261215100000_card_receipt_privacy.sql')) await db.query(statement);
      expect((await leftovers()).length).toBeGreaterThan(50);
    });

    it('Admin sinov qaytarishi migratsiyasi: rollback faqat shu funksiyani olib tashlaydi; qayta qo‘llanadi', async () => {
      const refund = () =>
        db.query<{ name: string }>("select p.proname::text as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'pj_refund_test_order'");
      const total = async () => (await leftovers()).length;
      expect(await refund()).toEqual([{ name: 'pj_refund_test_order' }]);
      const before = await total();
      for (const statement of statements('../rollback/20261207140000_project_refund_admin.down.sql')) await db.query(statement);
      expect(await refund()).toEqual([]);
      expect(await total()).toBe(before - 1);
      for (const statement of statements('../migrations/20261207140000_project_refund_admin.sql')) await db.query(statement);
      expect(await refund()).toEqual([{ name: 'pj_refund_test_order' }]);
      const grants = await db.query<{ anon: boolean; authenticated: boolean }>(
        "select has_function_privilege('anon', 'public.pj_refund_test_order(uuid)', 'execute') as anon, has_function_privilege('authenticated', 'public.pj_refund_test_order(uuid)', 'execute') as authenticated",
      );
      expect(grants).toEqual([{ anon: false, authenticated: true }]);
    });

    it('bucket’da fayl bo‘lsa rollback to‘xtaydi (Storage’dagi fayllar yetim qolmaydi)', async () => {
      await db.query("insert into storage.objects (bucket_id, name) values ('project-files', $1)", [`${randomUUID()}/${randomUUID()}.pdf`]);
      const failure = await expectFailure(db, async () => {
        for (const statement of statements('../rollback/20261205130000_project_learning.down.sql')) await db.query(statement);
      });
      expect(failure.message).toMatch(/not empty/);
    });
  });
});
