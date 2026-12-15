import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L-1 mavzu materiallari (supabase/migrations/20261210110000_linguistic_media.sql, D-76): yo'lni foydalanuvchi nomidan band
 * qilish (muharrir, qoralama, tur, o'lcham, son chegarasi), ro'yxatga olish faqat service_role va faqat band qilingan yo'l
 * uchun, talaba mavzuni ko'rgandagina materialni ko'radi, alt matn, o'chirish, ekspert belgisi, mavzu o'chirish himoyasi,
 * qaytarish (rollback).
 */
const NOT_FOUND = 'PL001';
const STATE = 'PL002';
const INVALID = '22023';
const MODULE = 'linguistic_knowledge';
const PNG = 'image/png';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

describe('L-1 mavzu materiallari', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null) => {
    const id = await createProfile(db, { status: 'active' });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>) => asRole(db, { role: 'authenticated', userId, claims: { aal: 'aal2' } }, action);
  const service = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const fails = async (action: () => Promise<unknown>, code: string, hint?: string) => {
    const failure = await expectFailure(db, action);
    expect(failure.code).toBe(code);
    if (hint) expect(failure.hint).toBe(hint);
  };
  const one = <T>(rows: T[]) => rows[0]!;
  const world = async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const outsider = await member('expert');
    const student = await member('student');
    const [inst] = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id");
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst!.id, MODULE]));
    const lecture = one(
      await as(expert, () =>
        db.query<{ id: string }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)', [null, null, 'alphabet', 'Alifbo', 'Matn.', 0, '', 'ai', '', null, null]),
      ),
    ).id;
    return { admin, expert, outsider, student, lecture };
  };
  const reserve = (user: string, lecture: string, ext = 'png', size = 1000) =>
    as(user, () => db.query<{ path: string }>('select public.lg_media_reserve($1, $2, $3) as path', [lecture, ext, size]).then((r) => one(r).path));
  // Server Storage'ga yozgan obyekt (testda to'g'ridan-to'g'ri).
  const stored = (path: string, size = 1000, mime = PNG) =>
    db.query("insert into storage.objects (bucket_id, name, metadata) values ('lg-media', $1, jsonb_build_object('size', $2::bigint, 'mimetype', $3::text))", [path, size, mime]);
  const attach = (path: string, opts: { name?: string; alt?: string; mime?: string; size?: number } = {}) =>
    service(() =>
      db
        .query<{ id: string }>('select public.lg_attach_media($1, $2, $3, $4, $5, $6) as id', [path, opts.name ?? 'unlilar.png', opts.alt ?? 'Unli tovushlar jadvali', sha(path), opts.mime ?? PNG, opts.size ?? 1000])
        .then((r) => one(r).id),
    );

  it("yuklash: muharrir qoralama mavzuga yo'l band qiladi; ro'yxatga olish faqat service_role va faqat band qilingan yo'l", async () => {
    const w = await world();
    await fails(() => reserve(w.student, w.lecture), NOT_FOUND);
    await fails(() => reserve(w.outsider, w.lecture), NOT_FOUND);
    await fails(() => reserve(w.expert, w.lecture, 'webm'), INVALID, 'type');
    await fails(() => reserve(w.expert, w.lecture, 'exe'), INVALID, 'type');
    await fails(() => reserve(w.expert, w.lecture, 'png', 10485761), INVALID, 'size');
    await fails(() => reserve(w.expert, '00000000-0000-0000-0000-000000000000'), NOT_FOUND);

    const path = await reserve(w.expert, w.lecture);
    expect(path).toMatch(new RegExp(`^${w.lecture}/[0-9a-f-]{36}\\.png$`));
    // Foydalanuvchi o'zi ro'yxatga ololmaydi; Storage'da obyekt bo'lmasa — yo'q.
    await fails(() => as(w.expert, () => db.query('select public.lg_attach_media($1, $2, $3, $4, $5, $6)', [path, 'a.png', '', sha('x'), PNG, 1000])), '42501');
    await fails(() => attach(path), NOT_FOUND);
    // Band qilish bir marta: muvaffaqiyatsiz urinish ham uni ishlatib yuboradi (server qayta band qiladi).
    const second = await reserve(w.expert, w.lecture);
    await stored(second, 1000);
    await fails(() => attach(second, { size: 1001 }), INVALID, 'file'); // band qilinganidan katta
    const third = await reserve(w.expert, w.lecture);
    await stored(third, 2000);
    await fails(() => attach(third), INVALID, 'file'); // Storage'dagi o'lcham boshqa
    const fourth = await reserve(w.expert, w.lecture);
    await stored(fourth);
    await fails(() => attach(fourth, { mime: 'application/pdf' }), INVALID, 'file'); // kengaytma va tur mos emas
    const ok = await reserve(w.expert, w.lecture);
    await stored(ok);
    await fails(() => attach(ok, { name: '../a.png' }), INVALID, 'file');
    const okAgain = await reserve(w.expert, w.lecture);
    await stored(okAgain);
    const id = await attach(okAgain, { name: '  unlilar.png ', alt: ' Unli tovushlar jadvali ' });
    expect(id).toBe(okAgain.split('/')[1]!.split('.')[0]);
    const [row] = await db.query('select lecture_id, file_name, alt_text, uploaded_by, mime_type from public.lg_media where id = $1', [id]);
    expect(row).toEqual({ lecture_id: w.lecture, file_name: 'unlilar.png', alt_text: 'Unli tovushlar jadvali', uploaded_by: w.expert, mime_type: PNG });
    await fails(() => attach(okAgain), NOT_FOUND); // ikkinchi marta — band qilish yo'q

    // Muddati o'tgan band qilish ishlamaydi.
    const old = await reserve(w.expert, w.lecture);
    await stored(old);
    await db.query("update private.lg_media_uploads set created_at = now() - interval '16 minutes' where object_path = $1", [old]);
    await fails(() => attach(old), NOT_FOUND);

    expect(await db.query("select 1 from public.audit_logs where action = 'linguistics.media_attached'")).toHaveLength(1);
  });

  it("audio va video (Fonetika): MP3, M4A, WAV, MP4 — 50 MB gacha; rasm va hujjat chegarasi 10 MB qoladi", async () => {
    const w = await world();
    const big = 52428800;
    for (const ext of ['mp3', 'm4a', 'wav', 'mp4']) {
      await fails(() => reserve(w.expert, w.lecture, ext, big + 1), INVALID, 'size');
      expect(await reserve(w.expert, w.lecture, ext, big)).toMatch(new RegExp(`\\.${ext}$`));
    }
    await fails(() => reserve(w.expert, w.lecture, 'pdf', 10485761), INVALID, 'size');
    await fails(() => reserve(w.expert, w.lecture, 'ogg'), INVALID, 'type');

    const audio = await reserve(w.expert, w.lecture, 'mp3', 4000);
    await stored(audio, 4000, 'audio/mpeg');
    // Kengaytma va tur mos bo'lishi shart: .mp3 yo'liga video/mp4 yozilmaydi.
    await fails(() => attach(audio, { name: 'unli.mp3', mime: 'video/mp4', size: 4000 }), INVALID, 'file');
    const voice = await reserve(w.expert, w.lecture, 'm4a', 4000);
    await stored(voice, 4000, 'audio/mp4');
    const id = await attach(voice, { name: 'talaffuz.m4a', alt: 'Unli tovushlar talaffuzi', mime: 'audio/mp4', size: 4000 });
    const [row] = await db.query<{ mime_type: string; size_bytes: number | string }>('select mime_type, size_bytes from public.lg_media where id = $1', [id]);
    expect([row!.mime_type, Number(row!.size_bytes)]).toEqual(['audio/mp4', 4000]);
    // Bazadagi cheklov ham turga bog'liq: hujjat 10 MB dan oshmaydi, audio 50 MB gacha.
    await fails(() => db.query('update public.lg_media set mime_type = $2, size_bytes = 20000000 where id = $1', [id, 'application/pdf']), '23514');
    const [bucket] = await db.query<{ file_size_limit: string; allowed_mime_types: string[] }>("select file_size_limit, allowed_mime_types from storage.buckets where id = 'lg-media'");
    expect(Number(bucket!.file_size_limit)).toBe(big);
    expect(bucket!.allowed_mime_types).toEqual(expect.arrayContaining(['audio/mpeg', 'audio/mp4', 'audio/wav', 'video/mp4']));
  });

  it("ko'rinish mavzu bilan bir xil: talaba faqat chop etilgan mavzu materialini ko'radi; chop etilgandan keyin o'zgartirilmaydi", async () => {
    const w = await world();
    const path = await reserve(w.expert, w.lecture);
    await stored(path);
    const id = await attach(path);
    const visible = (user: string) => as(user, () => db.query('select id from public.lg_media where id = $1', [id]));
    expect(await visible(w.student)).toHaveLength(0);
    expect(await visible(w.expert)).toHaveLength(1);
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'published')", [w.lecture]));
    expect(await visible(w.student)).toHaveLength(1);
    // Chop etilgan mavzu: material qo'shilmaydi, o'zgartirilmaydi, o'chirilmaydi (avval qoralamaga).
    await fails(() => reserve(w.expert, w.lecture), STATE, 'not_draft');
    await fails(() => as(w.expert, () => db.query('select public.lg_update_media($1, $2, $3)', [id, 'a.png', 'Yangi tavsif'])), STATE, 'not_draft');
    await fails(() => as(w.admin, () => db.query('select public.lg_delete_media($1)', [id])), STATE, 'not_draft');
    // Band qilingandan keyin chop etilsa — ro'yxatga olinmaydi.
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'draft')", [w.lecture]));
    const late = await reserve(w.expert, w.lecture);
    await stored(late);
    await as(w.admin, () => db.query("select public.lg_set_lecture_status($1, 'published')", [w.lecture]));
    await fails(() => attach(late), STATE, 'not_draft');
    // Faol bo'lmagan foydalanuvchi ko'rmaydi.
    await db.query("update public.profiles set status = 'blocked' where id = $1", [w.student]);
    expect(await visible(w.student)).toHaveLength(0);
  });

  it("alt matn, o'chirish va ekspert belgisi; materiali bor mavzu o'chirilmaydi; mavzuda 30 tagacha", async () => {
    const w = await world();
    const path = await reserve(w.expert, w.lecture);
    await stored(path);
    const id = await attach(path);
    await as(w.expert, () => db.query("select public.lg_set_expert_review('lecture', $1, true)", [w.lecture]));
    const reviewed = async () => one(await db.query<{ at: string | null }>('select expert_reviewed_at as at from public.lg_lectures where id = $1', [w.lecture])).at;
    expect(await reviewed()).not.toBeNull();
    const revision = async () => one(await db.query<{ revision: number }>('select revision from public.lg_lectures where id = $1', [w.lecture])).revision;
    const revisionBefore = await revision();

    await fails(() => as(w.outsider, () => db.query('select public.lg_update_media($1, $2, $3)', [id, 'a.png', 'x'])), NOT_FOUND);
    await fails(() => as(w.expert, () => db.query('select public.lg_update_media($1, $2, $3)', [id, '', 'x'])), INVALID, 'name');
    await fails(() => as(w.expert, () => db.query('select public.lg_update_media($1, $2, $3)', [id, 'a.png', 'x'.repeat(301)])), INVALID, 'alt');
    await as(w.expert, () => db.query('select public.lg_update_media($1, $2, $3)', [id, 'unlilar.png', 'Unli tovushlar: a, e, i, o, u, o‘']));
    expect(one(await db.query<{ alt_text: string }>('select alt_text from public.lg_media where id = $1', [id])).alt_text).toBe('Unli tovushlar: a, e, i, o, u, o‘');
    expect(await reviewed()).toBeNull(); // talaba ko'radigan mazmun o'zgardi
    // Tahrir raqami o'zgarmaydi — ochiq muharrir eskirmaydi, tarixga yozilmaydi.
    expect(await revision()).toBe(revisionBefore);
    expect(await db.query("select 1 from public.lg_revisions where entity_id = $1", [w.lecture])).toHaveLength(0);

    await fails(() => as(w.expert, () => db.query('select public.lg_delete_lecture($1)', [w.lecture])), STATE, 'media');
    await fails(() => as(w.student, () => db.query('select public.lg_delete_media($1)', [id])), NOT_FOUND);
    const removed = one(await as(w.expert, () => db.query<{ path: string }>('select public.lg_delete_media($1) as path', [id]))).path;
    expect(removed).toBe(path); // server Storage obyektini shu yo'l bo'yicha o'chiradi
    expect(await db.query('select 1 from public.lg_media where id = $1', [id])).toHaveLength(0);
    await as(w.expert, () => db.query('select public.lg_delete_lecture($1)', [w.lecture]));

    // Son chegarasi.
    const full = one(
      await as(w.expert, () =>
        db.query<{ id: string }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)', [null, null, 'alphabet', 'Undoshlar', 'Matn.', 0, '', 'ai', '', null, null]),
      ),
    ).id;
    await db.query(
      "insert into public.lg_media (id, lecture_id, object_path, file_name, mime_type, size_bytes, sha256, uploaded_by) select gen_random_uuid(), $1::uuid, $1::text || '/' || g || '.png', 'a.png', 'image/png', 10, $2, $3 from generate_series(1, 30) g",
      [full, sha('x'), w.expert],
    );
    await fails(() => reserve(w.expert, full), STATE, 'limit');
    // Band qilingandan keyin chegara to'lsa — biriktirishda ham to'xtaydi; yuklanayotganlar ham hisobga kiradi.
    const other = one(
      await as(w.expert, () =>
        db.query<{ id: string }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)', [null, null, 'alphabet', 'Bo‘g‘in', 'Matn.', 0, '', 'ai', '', null, null]),
      ),
    ).id;
    await db.query(
      "insert into public.lg_media (id, lecture_id, object_path, file_name, mime_type, size_bytes, sha256, uploaded_by) select gen_random_uuid(), $1::uuid, $1::text || '/' || g || '.png', 'a.png', 'image/png', 10, $2, $3 from generate_series(1, 29) g",
      [other, sha('x'), w.admin],
    );
    const pending = await reserve(w.expert, other);
    await fails(() => reserve(w.expert, other), STATE, 'limit'); // 29 ta biriktirilgan + 1 ta yuklanayotgan = 30
    await db.query(
      "insert into public.lg_media (id, lecture_id, object_path, file_name, mime_type, size_bytes, sha256, uploaded_by) values (gen_random_uuid(), $1::uuid, $1::text || '/extra.png', 'a.png', 'image/png', 10, $2, $3)",
      [other, sha('x'), w.admin],
    );
    await stored(pending);
    await fails(() => attach(pending), STATE, 'limit');
    // Soatlik chegara biriktirilganlarni ham sanaydi (band qilish biriktirilgach o'chsa ham): 30 + 30 = 60.
    await db.query(
      "insert into public.lg_media (id, lecture_id, object_path, file_name, mime_type, size_bytes, sha256, uploaded_by) select gen_random_uuid(), $1::uuid, $1::text || '/h' || g || '.png', 'a.png', 'image/png', 10, $2, $3 from generate_series(1, 30) g",
      [other, sha('x'), w.expert],
    );
    const fresh = one(
      await as(w.expert, () =>
        db.query<{ id: string }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)', [null, null, 'alphabet', 'Urg‘u', 'Matn.', 0, '', 'ai', '', null, null]),
      ),
    ).id;
    await fails(() => reserve(w.expert, fresh), 'PL004', 'hour');
    const actions = await db.query<{ action: string }>("select action from public.audit_logs where action like 'linguistics.media_%' order by seq");
    expect(actions.map((r) => r.action)).toEqual(['linguistics.media_attached', 'linguistics.media_updated', 'linguistics.media_deleted']);
  });

  it("qaytarish (rollback) jadval va funksiyalarni olib tashlaydi, migratsiya qayta qo'llanadi", async () => {
    const run = async (file: string) => {
      const sql = readFileSync(new URL(file, import.meta.url), 'utf8');
      let current: string[] = [];
      let quoted = false;
      for (const line of sql.split('\n')) {
        if (!quoted && (line.trim() === '' || line.trim().startsWith('--'))) continue;
        current.push(line);
        if ((line.match(/\$\$/g) ?? []).length % 2 === 1) quoted = !quoted;
        if (!quoted && line.trimEnd().endsWith(';')) {
          await db.query(current.join('\n'));
          current = [];
        }
      }
    };
    const objects = () =>
      db
        .query<{ name: string }>(
          `select 'fn:' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and p.proname like 'lg\\_%media%'
           union all select 'tbl:' || table_schema || '.' || table_name from information_schema.tables where table_name like 'lg\\_media%'
           union all select 'bucket:' || id from storage.buckets where id = 'lg-media'
           order by 1`,
        )
        .then((rows) => rows.map((row) => row.name));
    const after = await objects();
    expect(after).toContain('tbl:public.lg_media');
    // Keyingi migratsiya (audio/video) avval qaytariladi, so'ng asosiysi; qayta qo'llash — teskari tartibda.
    await run('../rollback/20261216110000_linguistic_audio_video.down.sql');
    expect(await objects()).not.toContain('fn:lg_media_max_bytes');
    await run('../rollback/20261210110000_linguistic_media.down.sql');
    expect(await objects()).toEqual([]);
    await run('../migrations/20261210110000_linguistic_media.sql');
    await run('../migrations/20261216110000_linguistic_audio_video.sql');
    expect(await objects()).toEqual(after);
  });
});
