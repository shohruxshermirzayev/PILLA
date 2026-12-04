import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, viaStorageApi, type TestDatabase } from './support/database.js';

/** P moduli — Pedagogik kuzatuv (supabase/migrations/20261202100000_pedagogical_observation.sql, D-68). */
const BUCKET = 'observation-media';
const INVALID = '22023';
/** Tasdiqlashda majburiy ekspert ko'rigi yozuvi (egasining qarori, 2026-12-02). */
const REVIEW = 'Sinov eksperti, 2026-12-02: mazmun koʻrib chiqildi.';
const t = (uz: string) => ({ uz, ru: uz, en: uz });

/** Kichik, lekin to'liq xarita: bitta kuzatuv bo'limi (2 ko'rsatkich, dalil va tahlil) va bitta xulosa bo'limi. */
const MAP = {
  sections: [
    {
      code: 'goals',
      group: 'observation',
      title: t('Maqsad'),
      guidance: t(''),
      indicators: [
        { code: 'goal_stated', text: t('Maqsad aytildi') },
        { code: 'goal_age', text: t('Yoshga mos') },
      ],
      analysis: { prompt: t('Tahlil'), required: true, minChars: 20 },
      evidence: { required: true, min: 1 },
    },
    {
      code: 'conclusion',
      group: 'synthesis',
      title: t('Xulosa'),
      guidance: t(''),
      indicators: [],
      analysis: { prompt: t('Xulosa'), required: true, minChars: 30 },
      evidence: { required: false, min: 0 },
    },
  ],
};
const RUBRIC = {
  levels: [1, 2, 3, 4].map((value) => ({ value, label: t(String(value)) })),
  criteria: [
    { code: 'evidence_quality', title: t('Dalil'), weight: 60, focus: t(''), descriptors: {} },
    { code: 'conclusion_quality', title: t('Xulosa'), weight: 40, focus: t(''), descriptors: {} },
  ],
  bands: [
    { min: 85, label: t('Namunali'), summary: t('') },
    { min: 70, label: t('Malakali'), summary: t('') },
    { min: 50, label: t('Rivojlanayotgan'), summary: t('') },
    { min: 0, label: t('Boshlangʻich'), summary: t('') },
  ],
};
const COMPLETE = {
  goals: { indicators: { goal_stated: 'observed', goal_age: 'partial' }, analysis: 'Maqsad doskada yozildi va oʻquvchilar bilan muhokama qilindi.' },
  conclusion: { analysis: 'Dars umuman maqsadga erishdi, lekin vaqt taqsimoti notekis boʻldi.' },
};

describe('P moduli: pedagogik kuzatuv', () => {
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
  const institution = () =>
    db.query<{ id: string }>('insert into public.institutions (name) values ($1) returning id', [JSON.stringify({ uz: `Muassasa ${randomUUID()}` })]).then((r) => r[0]!.id);
  const student = async (inst: string, group = '3-A') => {
    const id = await member('student');
    await db.query('update public.profiles set institution_id = $2, group_name = $3 where id = $1', [id, inst, group]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const asAnon = <T>(action: () => Promise<T>) => asRole(db, { role: 'anon' }, action);
  const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<{ v: T }>(sql, params))[0]!.v;
  const putObject = (name: string, mimetype = 'video/mp4', size = 1000) =>
    db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [
      BUCKET,
      name,
      size,
      mimetype,
    ]);
  /** Javoblarni saqlash: talaba oxirgi ko'rgan versiya bilan (ilova ham shunday qiladi). */
  const save = async (obs: string, answers: unknown, at: number | null = null) => {
    const [row] = await db.query<{ v: number }>('select answers_revision as v from public.po_observations where id = $1', [obs]);
    return db.query<{ v: number }>('select public.po_save_observation($1, $2, $3, $4) as v', [obs, answers, at, row?.v ?? 0]);
  };
  /** Storage API'ning yuklab olish so'rovi (`GET /object/authenticated/...`): Storage `storage.operation` ni o'rnatadi. */
  const asStorage = async <T>(operation: string, action: () => Promise<T>): Promise<T> => {
    await db.query("select set_config('storage.operation', $1, true)", [operation]);
    try {
      return await action();
    } finally {
      await db.query("select set_config('storage.operation', '', true)").catch(() => undefined);
    }
  };
  const download = <T>(action: () => Promise<T>) => asStorage('storage.object.get_authenticated', action);
  const auditActions = () => db.query<{ action: string }>("select action from public.audit_logs where action like 'po.%' order by seq").then((r) => r.map((x) => x.action));

  /** Admin: tasdiqlangan xarita va rubrika, video va rozilik bilan e'lon qilingan dars. */
  const publishedLesson = async (admin: string) =>
    as(admin, async () => {
      const map = await one<string>('select public.po_create_map_version($1, $2, $3) as v', ['test_map', t('Xarita'), MAP]);
      const rubric = await one<string>('select public.po_create_rubric_version($1, $2, $3) as v', ['test_rubric', t('Rubrika'), RUBRIC]);
      await db.query('select public.po_set_map_status($1, $2, $3)', [map, 'approved', REVIEW]);
      await db.query('select public.po_set_rubric_status($1, $2, $3)', [rubric, 'approved', REVIEW]);
      const lesson = await one<string>("select public.po_save_lesson(null, 'Unli tovushlar', 'Ona tili', 1, 'Unli tovushlar', 'new_knowledge', 'Unli tovushlarni ajrata olish', null, null, $1, $2) as v", [map, rubric]);
      const video = `lessons/${lesson}/video-${randomUUID()}.mp4`;
      await putObject(video);
      await db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 2400)", [lesson, video]);
      await db.query('select public.po_set_lesson_consent($1, true)', [lesson]);
      await db.query('select public.po_set_lesson_minors($1, false)', [lesson]);
      await db.query("select public.po_set_lesson_status($1, 'published')", [lesson]);
      return { lesson, map, rubric, video };
    });

  describe('xarita va rubrika', () => {
    it("v1 qoralamalar (diagnostik xarita va rubrika) migratsiyada bor, qoralama holatida va bazadagi tekshiruvdan o'tadi", async () => {
      const rows = await db.query<{ kind: string; status: string; valid: boolean; items: number }>(
        `select 'map' as kind, status, private.po_map_valid(structure) as valid, jsonb_array_length(structure -> 'sections') as items
           from public.po_maps where code = 'diagnostic_map' and version = 1
         union all
         select 'rubric', status, private.po_rubric_valid(structure), jsonb_array_length(structure -> 'criteria')
           from public.po_rubrics where code = 'observation_rubric' and version = 1
         order by kind`,
      );
      expect(rows).toEqual([
        { kind: 'map', status: 'draft', valid: true, items: 13 },
        { kind: 'rubric', status: 'draft', valid: true, items: 7 },
      ]);
    });

    it("Admin va modul Experti qoralama yaratadi; versiya oshadi; tasdiqlashni faqat Admin qiladi; tasdiqlangan o'zgarmaydi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution();
      await as(admin, () => db.query("select public.assign_expert($1, $2, 'pedagogical_observation')", [expert, inst]));
      const v1 = await as(expert, () => one<string>('select public.po_create_map_version($1, $2, $3) as v', ['test_map', t('X'), MAP]));
      const v2 = await as(admin, () => one<string>('select public.po_create_map_version($1, $2, $3) as v', ['test_map', t('X'), MAP]));
      expect(await db.query('select version, status from public.po_maps where id = any($1::uuid[]) order by version', [[v1, v2]])).toEqual([
        { version: 1, status: 'draft' },
        { version: 2, status: 'draft' },
      ]);
      expect((await expectFailure(db, () => as(expert, () => db.query("select public.po_set_map_status($1, 'approved', $2)", [v1, REVIEW])))).code).toBe(DATABASE_ERRORS.notFound);
      // Ekspert ko'rigi yozuvisiz (yoki juda qisqa) tasdiqlanmaydi.
      for (const review of [null, '', 'qisqa']) {
        expect((await expectFailure(db, () => as(admin, () => db.query("select public.po_set_map_status($1, 'approved', $2)", [v1, review])))).code).toBe(INVALID);
      }
      await as(admin, () => db.query("select public.po_set_map_status($1, 'approved', $2)", [v1, REVIEW]));
      expect(await one<string>('select expert_review as v from public.po_maps where id = $1', [v1])).toBe(REVIEW);
      const failure = await expectFailure(db, () => as(admin, () => db.query('select public.po_update_map_draft($1, $2, $3)', [v1, t('Y'), MAP])));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      expect(await auditActions()).toEqual(['po.map_created', 'po.map_created', 'po.map_status']);
    });

    it("modulga biriktirilmagan Expert, talaba va TOTP'ni chetlab o'tgan Admin kontent yarata olmaydi", async () => {
      const admin = await member('admin');
      for (const actor of [await member('expert'), await member('student')]) {
        const failure = await expectFailure(db, () => as(actor, () => db.query('select public.po_create_map_version($1, $2, $3)', ['test_map', t('X'), MAP])));
        expect(failure.code).toBe(DATABASE_ERRORS.notFound);
      }
      const failure = await expectFailure(db, () => as(admin, () => db.query('select public.po_create_map_version($1, $2, $3)', ['test_map', t('X'), MAP]), 'aal1'));
      expect(failure.code).toBe(DATABASE_ERRORS.notFound);
    });

    it("noto'g'ri tuzilish rad etiladi: takror kod, vaznlar yig'indisi ≠ 100, kasr vazn, bandlar tartibi, matnlar, guruh va sonlar", async () => {
      const admin = await member('admin');
      const badMap = { sections: [MAP.sections[0], MAP.sections[0]] };
      const badRubrics = [
        { ...RUBRIC, criteria: [{ ...RUBRIC.criteria[0], weight: 50 }, RUBRIC.criteria[1]] },
        { ...RUBRIC, criteria: [{ ...RUBRIC.criteria[0], weight: 59.5 }, { ...RUBRIC.criteria[1], weight: 40.5 }] },
        { ...RUBRIC, bands: [RUBRIC.bands[1], RUBRIC.bands[0], RUBRIC.bands[3]] },
        { ...RUBRIC, bands: RUBRIC.bands.slice(0, 3) },
        { ...RUBRIC, levels: RUBRIC.levels.slice(0, 3) },
        // Ilovadagi sxema bilan bir xil: matnlar, sonlar chegarasi (bazadan o'tib, ilovada tushib qolmasin).
        { ...RUBRIC, criteria: [{ ...RUBRIC.criteria[0], title: { uz: '' } }, RUBRIC.criteria[1]] },
        { ...RUBRIC, bands: [{ ...RUBRIC.bands[0], label: { ru: 'Без узбекского' } }, ...RUBRIC.bands.slice(1)] },
        { ...RUBRIC, criteria: [{ ...RUBRIC.criteria[0], descriptors: { '4': 'matn' } }, RUBRIC.criteria[1]] },
        { ...RUBRIC, bands: Array.from({ length: 11 }, (_, index) => ({ min: 100 - index * 10, label: t(`B${index}`) })) },
      ];
      const badMaps = [
        { sections: [{ ...MAP.sections[0], group: 'boshqa' }, MAP.sections[1]] },
        { sections: [{ ...MAP.sections[0], title: { uz: '' } }, MAP.sections[1]] },
        { sections: [{ ...MAP.sections[0], analysis: { ...MAP.sections[0]!.analysis, prompt: 'matn' } }, MAP.sections[1]] },
        { sections: [{ ...MAP.sections[0], indicators: [{ code: 'goal_stated', text: { uz: '' } }] }, MAP.sections[1]] },
        { sections: [{ ...MAP.sections[0], indicators: Array.from({ length: 13 }, (_, index) => ({ code: `ind_${index}`, text: t('K') })) }] },
        { sections: [] },
      ];
      await as(admin, async () => {
        expect((await expectFailure(db, () => db.query('select public.po_create_map_version($1, $2, $3)', ['test_map', t('X'), badMap]))).code).toBe(INVALID);
        for (const map of badMaps) {
          expect((await expectFailure(db, () => db.query('select public.po_create_map_version($1, $2, $3)', ['test_map', t('X'), map]))).code, JSON.stringify(map).slice(0, 80)).toBe(INVALID);
        }
        for (const rubric of badRubrics) {
          expect((await expectFailure(db, () => db.query('select public.po_create_rubric_version($1, $2, $3)', ['test_rubric', t('R'), rubric]))).code).toBe(INVALID);
        }
      });
    });

    it("talaba faqat tasdiqlangan versiyalarni ko'radi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const draft = await as(admin, () => one<string>('select public.po_create_map_version($1, $2, $3) as v', ['test_map', t('X'), MAP]));
      const approved = await as(admin, async () => {
        const id = await one<string>('select public.po_create_map_version($1, $2, $3) as v', ['test_map', t('X'), MAP]);
        await db.query("select public.po_set_map_status($1, 'approved', $2)", [id, REVIEW]);
        return id;
      });
      const seen = await as(learner, () => db.query<{ id: string }>('select id from public.po_maps').then((r) => r.map((x) => x.id)));
      expect(seen).toEqual([approved]);
      expect(seen).not.toContain(draft);
    });
  });

  describe('darslar', () => {
    it("e'lon uchun video, tasdiqlangan xarita va rubrika va rozilik shart; talaba faqat e'lon qilinganni ko'radi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson } = await publishedLesson(admin);
      const draft = await as(admin, () =>
        one<string>("select public.po_save_lesson(null, 'Qoralama dars', null, 2, 'Soʻz', 'reinforcement', 'Soʻz turkumlarini ajratish', null, null, null, null) as v"),
      );
      const failure = await expectFailure(db, () => as(admin, () => db.query("select public.po_set_lesson_status($1, 'published')", [draft])));
      expect(failure.code).toBe(DATABASE_ERRORS.invalidState);
      expect(await as(learner, () => db.query<{ id: string }>('select id from public.po_lessons').then((r) => r.map((x) => x.id)))).toEqual([lesson]);
      expect((await expectFailure(db, () => asAnon(() => db.query('select id from public.po_lessons')))).code).toBe(SQLSTATE.insufficientPrivilege);
    });

    it("rozilik olib tashlansa e'lon bekor bo'ladi; e'lon qilingan dars videosi almashtirilmaydi; xarita qotadi", async () => {
      const admin = await member('admin');
      const { lesson, map, rubric } = await publishedLesson(admin);
      await as(admin, async () => {
        // E'lon qilingan darsga yangi video fayl yuklanmaydi (Storage siyosati) — biriktirish ham rad etiladi.
        expect((await expectFailure(db, () => putObject(`lessons/${lesson}/video-${randomUUID()}.mp4`))).code).toBe(SQLSTATE.insufficientPrivilege);
        const existing = await one<string>('select video_path as v from public.po_lessons where id = $1', [lesson]);
        expect((await expectFailure(db, () => db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 60)", [lesson, existing]))).code).toBe(
          DATABASE_ERRORS.invalidState,
        );
        const other = await one<string>('select public.po_create_map_version($1, $2, $3) as v', ['test_map', t('X'), MAP]);
        const change = () =>
          db.query("select public.po_save_lesson($1, 'Unli tovushlar', 'Ona tili', 1, 'Unli tovushlar', 'new_knowledge', 'Unli tovushlarni ajrata olish', null, null, $2, $3)", [
            lesson,
            other,
            rubric,
          ]);
        expect((await expectFailure(db, change)).code).toBe(DATABASE_ERRORS.invalidState);
        void map;
        await db.query('select public.po_set_lesson_consent($1, false)', [lesson]);
      });
      // Bir marta e'lon qilingan dars qoralamaga qaytmaydi — arxivga o'tadi (video, xarita va rubrika qotgan).
      expect(await db.query('select status, published_at is not null as published from public.po_lessons where id = $1', [lesson])).toEqual([{ status: 'archived', published: true }]);
    });

    it("B-05: voyaga yetmaganlar ko'rinmasligi aniq belgilanmaguncha e'lon qilinmaydi; ko'rinadi deb belgilansa dars yopiladi, fayl qoladi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const learner = await member('student');
      const { lesson, video } = await publishedLesson(admin);
      // Faqat Admin belgilaydi.
      expect((await expectFailure(db, () => as(expert, () => db.query('select public.po_set_lesson_minors($1, true)', [lesson])))).code).toBe(DATABASE_ERRORS.notFound);
      await as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        void obs;
      });
      await as(admin, () => db.query('select public.po_set_lesson_minors($1, true)', [lesson]));
      expect(await db.query('select status, minors_visible from public.po_lessons where id = $1', [lesson])).toEqual([{ status: 'archived', minors_visible: true }]);
      // Fayl o'chirilmaydi, lekin talabaga berilmaydi.
      expect(await db.query('select 1 as v from storage.objects where bucket_id = $1 and name = $2', [BUCKET, video])).toEqual([{ v: 1 }]);
      expect(await as(learner, () => download(() => db.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [BUCKET, video])))).toEqual([]);
      // Admin faylni ko'radi; modul Experti (kontent tayyorlovchi) — yo'q (B-05: faqat Admin).
      expect(await as(admin, () => db.query('select 1 as v from storage.objects where bucket_id = $1 and name = $2', [BUCKET, video]))).toEqual([{ v: 1 }]);
      const inst = await institution();
      await as(admin, () => db.query("select public.assign_expert($1, $2, 'pedagogical_observation')", [expert, inst]));
      expect(await as(expert, () => download(() => db.query('select 1 from storage.objects where bucket_id = $1 and name = $2', [BUCKET, video])))).toEqual([]);
      // Qayta e'lon: "ko'rinadi" yoki belgilanmagan holatda — rad etiladi.
      expect((await expectFailure(db, () => as(admin, () => db.query("select public.po_set_lesson_status($1, 'published')", [lesson])))).code).toBe(DATABASE_ERRORS.invalidState);
      // Yangi qoralama dars: video yuklangach belgi bo'sh; video almashtirilsa yana bo'shaydi.
      const draft = await as(admin, async () => {
        const map = await one<string>('select map_id as v from public.po_lessons where id = $1', [lesson]);
        const rubric = await one<string>('select rubric_id as v from public.po_lessons where id = $1', [lesson]);
        const id = await one<string>("select public.po_save_lesson(null, 'Ikkinchi dars', 'Ona tili', 2, 'Soʻz', 'reinforcement', 'Soʻz turkumlarini ajrata oladi', null, null, $1, $2) as v", [map, rubric]);
        const first = `lessons/${id}/video-${randomUUID()}.mp4`;
        await putObject(first);
        await db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 60)", [id, first]);
        await db.query('select public.po_set_lesson_consent($1, true)', [id]);
        expect((await expectFailure(db, () => db.query("select public.po_set_lesson_status($1, 'published')", [id]))).code).toBe(DATABASE_ERRORS.invalidState);
        await db.query('select public.po_set_lesson_minors($1, false)', [id]);
        const second = `lessons/${id}/video-${randomUUID()}.mp4`;
        await putObject(second);
        await db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 60)", [id, second]);
        return id;
      });
      expect(await db.query('select minors_visible, consent_confirmed_at from public.po_lessons where id = $1', [draft])).toEqual([{ minors_visible: null, consent_confirmed_at: null }]);
    });

    it("Storage: fayl faqat kontent tayyorlovchi tomonidan, to'g'ri yo'lga yuklanadi; talaba faqat e'lon qilingan darsning joriy videosini o'qiydi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson, video } = await publishedLesson(admin);
      // Muqovani e'lon qilingan darsga ham Admin yuklay oladi; u joriy emas — talabaga ko'rinmaydi.
      const stray = `lessons/${lesson}/poster-${randomUUID()}.jpg`;
      await as(admin, () => putObject(stray, 'image/jpeg'));
      expect((await expectFailure(db, () => as(learner, () => putObject(`lessons/${lesson}/video-${randomUUID()}.mp4`)))).code).toBe(SQLSTATE.insufficientPrivilege);
      expect((await expectFailure(db, () => as(admin, () => putObject(`boshqa/${lesson}/video.mp4`)))).code).toBe(SQLSTATE.insufficientPrivilege);
      const visible = await as(learner, () => download(() => db.query<{ name: string }>('select name from storage.objects where bucket_id = $1', [BUCKET]).then((r) => r.map((x) => x.name))));
      expect(visible).toEqual([video]);
      // Talaba faylni faqat yuklab oladi: imzolangan havola (muddatsiz, ruxsatni qayta tekshirmaydi), ro'yxat va boshqa
      // Storage amallari uchun fayl ko'rinmaydi.
      for (const operation of ['storage.object.sign', 'storage.object.sign_many', 'storage.object.list', 'object.get_authenticated_info', '']) {
        const seen = await as(learner, () => asStorage(operation, () => db.query('select name from storage.objects where bucket_id = $1', [BUCKET])));
        expect(seen, operation).toEqual([]);
      }
      // Storage jadvali anon'ga ham ochiq (Supabase standarti) — fayllarni RLS yashiradi.
      expect(await asAnon(() => db.query('select name from storage.objects where bucket_id = $1', [BUCKET]))).toEqual([]);
      const deleted = await as(learner, () => viaStorageApi(db, () => db.query('delete from storage.objects where bucket_id = $1 returning name', [BUCKET])));
      expect(deleted).toEqual([]);
    });
  });

  describe('mustaqil xavfsizlik tekshiruvidan keyingi himoyalar', () => {
    it("modul Experti e'lon qilingan darsning videosini Storage orqali o'chira va almashtira olmaydi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const inst = await institution();
      await as(admin, () => db.query("select public.assign_expert($1, $2, 'pedagogical_observation')", [expert, inst]));
      const { lesson, video } = await publishedLesson(admin);
      const deleted = await as(expert, () => viaStorageApi(db, () => db.query('delete from storage.objects where bucket_id = $1 and name = $2 returning name', [BUCKET, video])));
      expect(deleted).toEqual([]);
      expect((await expectFailure(db, () => as(expert, () => putObject(`lessons/${lesson}/video-${randomUUID()}.mp4`)))).code).toBe(SQLSTATE.insufficientPrivilege);
      // Admin ham joriy videoni to'g'ridan-to'g'ri o'chira olmaydi.
      expect(await as(admin, () => viaStorageApi(db, () => db.query('delete from storage.objects where bucket_id = $1 and name = $2 returning name', [BUCKET, video])))).toEqual([]);
    });

    it("rozilik olib tashlansa, talabalar ishlagan dars arxivga o'tadi (qoralamaga emas) va video talabaga berilmaydi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson, video } = await publishedLesson(admin);
      await as(learner, () => db.query('select public.po_start_observation($1)', [lesson]));
      await as(admin, () => db.query('select public.po_set_lesson_consent($1, false)', [lesson]));
      expect(await one<string>('select status as v from public.po_lessons where id = $1', [lesson])).toBe('archived');
      expect(await as(learner, () => download(() => db.query('select name from storage.objects where bucket_id = $1 and name = $2', [BUCKET, video])))).toEqual([]);
      // Bir marta e'lon qilingan dars qoralamaga qaytmaydi.
      expect((await expectFailure(db, () => as(admin, () => db.query("select public.po_set_lesson_status($1, 'draft')", [lesson])))).code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("e'lon qilingan dars (talabalar ishlamagan bo'lsa ham) rozilik yoki B-05 belgisidan keyin arxivga o'tadi, qoralamaga emas", async () => {
      const admin = await member('admin');
      for (const close of ['select public.po_set_lesson_consent($1, false)', 'select public.po_set_lesson_minors($1, true)']) {
        const { lesson } = await publishedLesson(admin);
        await as(admin, () => db.query(close, [lesson]));
        expect(await db.query('select status, published_at is not null as published from public.po_lessons where id = $1', [lesson]), close).toEqual([{ status: 'archived', published: true }]);
      }
    });

    it("qoralamada muqova almashsa ham rozilik va voyaga yetmaganlar belgisi qayta tasdiqlanadi", async () => {
      const admin = await member('admin');
      await as(admin, async () => {
        const lesson = await one<string>("select public.po_save_lesson(null, 'Dars nomi', null, 3, 'Mavzu', 'combined', 'Maqsad matni yetarli uzun', null, null, null, null) as v");
        const video = `lessons/${lesson}/video-${randomUUID()}.mp4`;
        await putObject(video);
        await db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 60)", [lesson, video]);
        await db.query('select public.po_set_lesson_consent($1, true)', [lesson]);
        await db.query('select public.po_set_lesson_minors($1, false)', [lesson]);
        const poster = `lessons/${lesson}/poster-${randomUUID()}.png`;
        await putObject(poster, 'image/png');
        await db.query("select public.po_attach_lesson_media($1, 'poster', $2, 1000)", [lesson, poster]);
        expect(await db.query('select consent_confirmed_at, minors_visible from public.po_lessons where id = $1', [lesson])).toEqual([{ consent_confirmed_at: null, minors_visible: null }]);
      });
    });

    it("ikki oyna: eski nusxa yangi javoblarni ustidan yoza olmaydi (stale); javoblar bazada ham tekshiriladi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson } = await publishedLesson(admin);
      await as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        // Ikkala oyna 0-versiyani ko'rgan; birinchisi saqlaydi.
        expect(await one<number>('select public.po_save_observation($1, $2, null, 0) as v', [obs, { goals: COMPLETE.goals }])).toBe(1);
        const stale = await expectFailure(db, () => db.query('select public.po_save_observation($1, $2, null, 0)', [obs, { conclusion: COMPLETE.conclusion }]));
        expect([stale.code, stale.hint]).toEqual([DATABASE_ERRORS.invalidState, 'stale']);
        expect(await one<unknown>('select answers as v from public.po_observations where id = $1', [obs])).toEqual({ goals: COMPLETE.goals });
        // Faqat joy (javobsiz) — versiyasiz ham saqlanadi, versiya o'zgarmaydi.
        expect(await one<number>('select public.po_save_observation($1, null, 120, null) as v', [obs])).toBe(1);
        // Noto'g'ri tuzilma: noma'lum bo'lim, uzun matn, noma'lum baho, noto'g'ri tur.
        for (const bad of [
          { boshqa: { analysis: 'x' } },
          { goals: { analysis: 'a'.repeat(5001) } },
          { goals: { indicators: { goal_stated: 'excellent' } } },
          { goals: { skipped: 'yes' } },
          { goals: 'matn' },
        ]) {
          expect((await expectFailure(db, () => db.query('select public.po_save_observation($1, $2, null, 1)', [obs, bad]))).code).toBe(INVALID);
        }
        expect(await one<number>('select answers_revision as v from public.po_observations where id = $1', [obs])).toBe(1);
      });
    });

    it("dars tahrirlanganda audit qaysi maydonlar o'zgarganini yozadi", async () => {
      const admin = await member('admin');
      const { lesson, map, rubric } = await publishedLesson(admin);
      await as(admin, () =>
        db.query("select public.po_save_lesson($1, 'Unli tovushlar', 'Ona tili', 1, 'Unli tovushlar', 'new_knowledge', 'Unli tovushlarni ajrata olish va talaffuz qilish', null, 'Yangi koʻrsatma', $2, $3)", [lesson, map, rubric]),
      );
      const [row] = await db.query<{ metadata: { changed: string[]; status: string } }>("select metadata from public.audit_logs where action = 'po.lesson_updated' order by seq desc limit 1");
      expect(row!.metadata).toEqual({ status: 'published', changed: ['objective', 'instructions'] });
    });

    it("TD-7: yetim fayllar — faqat Admin ko'radi; joriy fayl, yangi fayl va boshqa bucket ko'rinmaydi; tozalash qayta tekshiradi va auditga yozadi", async () => {
      const admin = await member('admin');
      const expert = await member('expert');
      const student = await member('student');
      const { lesson } = await publishedLesson(admin);
      const current = await one<string>('select video_path as v from public.po_lessons where id = $1', [lesson]);
      const orphan = `lessons/${lesson}/video-${randomUUID()}.mp4`;
      const young = `lessons/${lesson}/poster-${randomUUID()}.png`;
      // Qoralama paytida yuklanib, biriktirilmay qolgan fayllar (e'londan keyin Admin ham video yuklay olmaydi — siyosat).
      await putObject(orphan, 'video/mp4', 4321);
      await putObject(young, 'image/png', 10);
      // Boshqa bucket'dagi fayl (P ga tegishli emas) — ko'rinmasligi kerak.
      await db.query("insert into storage.buckets (id, name) values ('other-bucket', 'other-bucket') on conflict do nothing");
      await db.query("insert into storage.objects (bucket_id, name, metadata) values ('other-bucket', $1, '{}'::jsonb)", [`lessons/${lesson}/video-${randomUUID()}.mp4`]);
      await db.query("update storage.objects set created_at = now() - interval '2 days' where name = $1 or bucket_id = 'other-bucket'", [orphan]);
      await db.query("update storage.objects set created_at = now() - interval '2 days' where name = $1", [current]);

      const listed = await as(admin, () => db.query<{ name: string; size_bytes: string | number }>('select name, size_bytes from public.po_media_orphans()'));
      expect(listed.map((row) => row.name)).toEqual([orphan]);
      expect(Number(listed[0]!.size_bytes)).toBe(4321);
      // Yosh fayl chegara 1 soat bo'lsa ham ko'rinmaydi (hozirgina yuklangan).
      expect((await as(admin, () => db.query<{ name: string }>('select name from public.po_media_orphans(1)'))).map((row) => row.name)).toEqual([orphan]);
      for (const user of [expert, student]) {
        expect((await expectFailure(db, () => as(user, () => db.query('select * from public.po_media_orphans()')))).code).toBe('PL001');
        expect((await expectFailure(db, () => as(user, () => db.query('select public.po_record_media_cleanup($1)', [[orphan]])))).code).toBe('PL001');
      }

      // Tozalash: joriy, yosh va mavjud bo'lmagan nomlar chiqarib tashlanadi; audit yoziladi.
      const verified = await as(admin, () => one<string[]>('select public.po_record_media_cleanup($1) as v', [[orphan, current, young, 'lessons/x/y.mp4']]));
      expect(verified).toEqual([orphan]);
      const [audit] = await db.query<{ metadata: { requested: number; verified: number } }>("select metadata from public.audit_logs where action = 'po.media_cleanup' order by seq desc limit 1");
      expect(audit!.metadata).toEqual({ requested: 4, verified: 1 });
      expect((await expectFailure(db, () => as(admin, () => db.query('select public.po_record_media_cleanup($1)', [Array.from({ length: 1001 }, (_, i) => `n${i}`)])))).code).toBe(INVALID);
    });

    it("TD-5: kutilgan dars davomiyligi (daqiqa) ixtiyoriy, 5–240 oralig'ida; o'zgarsa auditda", async () => {
      const admin = await member('admin');
      await as(admin, async () => {
        const lesson = await one<string>("select public.po_save_lesson(null, 'Dars nomi', null, 3, 'Mavzu', 'combined', 'Maqsad matni yetarli uzun', null, null, null, null, 45) as v");
        expect(await one<number>('select expected_duration_minutes as v from public.po_lessons where id = $1', [lesson])).toBe(45);
        for (const bad of [4, 241, 0, -45]) {
          expect(
            (await expectFailure(db, () => db.query("select public.po_save_lesson($1, 'Dars nomi', null, 3, 'Mavzu', 'combined', 'Maqsad matni yetarli uzun', null, null, null, null, $2)", [lesson, bad]))).code,
          ).toBe(INVALID);
        }
        await db.query("select public.po_save_lesson($1, 'Dars nomi', null, 3, 'Mavzu', 'combined', 'Maqsad matni yetarli uzun', null, null, null, null, 40)", [lesson]);
        const [row] = await db.query<{ metadata: { changed: string[] } }>("select metadata from public.audit_logs where action = 'po.lesson_updated' order by seq desc limit 1");
        expect(row!.metadata.changed).toEqual(['expected_duration']);
        // Parametrsiz chaqiruv (eski imzo) — maydon bo'shaydi; ilova har doim yuboradi.
        await db.query("select public.po_save_lesson($1, 'Dars nomi', null, 3, 'Mavzu', 'combined', 'Maqsad matni yetarli uzun', null, null, null, null)", [lesson]);
        expect(await one<number | null>('select expected_duration_minutes as v from public.po_lessons where id = $1', [lesson])).toBeNull();
      });
    });

    it("qoralama videosi almashtirilsa rozilik bekor bo'ladi (rozilik aniq video uchun)", async () => {
      const admin = await member('admin');
      await as(admin, async () => {
        const lesson = await one<string>("select public.po_save_lesson(null, 'Dars nomi', null, 3, 'Mavzu', 'combined', 'Maqsad matni yetarli uzun', null, null, null, null) as v");
        const first = `lessons/${lesson}/video-${randomUUID()}.mp4`;
        await putObject(first);
        await db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 60)", [lesson, first]);
        await db.query('select public.po_set_lesson_consent($1, true)', [lesson]);
        const second = `lessons/${lesson}/video-${randomUUID()}.mp4`;
        await putObject(second);
        await db.query("select public.po_attach_lesson_media($1, 'video', $2, 1000, 60)", [lesson, second]);
        expect(await one<string | null>('select consent_confirmed_at as v from public.po_lessons where id = $1', [lesson])).toBeNull();
        // Hajm Storage'dagi bilan mos bo'lishi shart.
        const third = `lessons/${lesson}/video-${randomUUID()}.mp4`;
        await putObject(third);
        expect((await expectFailure(db, () => db.query("select public.po_attach_lesson_media($1, 'video', $2, 999, 60)", [lesson, third]))).code).toBe(INVALID);
      });
    });

    it("vazni yo'q mezon, min'siz band va noto'g'ri turdagi xarita maydonlari rad etiladi (NULL orqali chetlab o'tilmaydi)", async () => {
      const admin = await member('admin');
      await as(admin, async () => {
        const noWeight = { ...RUBRIC, criteria: [{ code: 'aaa', title: t('a') }, { code: 'bbb', title: t('b'), weight: 999 }] };
        const noMin = { ...RUBRIC, bands: [{ label: t('x') }, { min: 0, label: t('y') }] };
        for (const rubric of [noWeight, noMin]) {
          expect((await expectFailure(db, () => db.query('select public.po_create_rubric_version($1, $2, $3)', ['test_rubric', t('R'), rubric]))).code).toBe(INVALID);
        }
        const badMap = { sections: [{ ...MAP.sections[0], analysis: { prompt: t('x'), required: 'yes', minChars: 'abc' } }] };
        expect((await expectFailure(db, () => db.query('select public.po_create_map_version($1, $2, $3)', ['test_map', t('X'), badMap]))).code).toBe(INVALID);
      });
    });

    it("baholashda noma'lum mezon yoki chegaradan tashqari qiymat — aniq xato (22023)", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson } = await publishedLesson(admin);
      const submission = await as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        await db.query("select public.po_add_note($1, 30, 'Dalil', 'goals')", [obs]);
        await save(obs, COMPLETE, null);
        return one<string>('select public.po_submit_observation($1) as v', [obs]);
      });
      await as(admin, async () => {
        for (const scores of [{ evidence_quality: 3, bogus: 2 }, { evidence_quality: 1e300, conclusion_quality: 2 }]) {
          expect((await expectFailure(db, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [submission, scores]))).code).toBe(INVALID);
        }
      });
    });
  });

  describe('talaba ishi', () => {
    it("kuzatuv: boshlash bir marta; qaydlar vaqt bilan; yetishmagan bo'limlar ko'rsatiladi; to'liq bo'lsa topshiriladi va qotadi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson } = await publishedLesson(admin);
      await as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        expect(await one<string>('select public.po_start_observation($1) as v', [lesson])).toBe(obs);
        expect(await one<string[]>('select public.po_observation_missing($1) as v', [obs])).toEqual(['goals', 'conclusion']);
        const note = await one<string>("select public.po_add_note($1, 515, 'Oʻqituvchi muammoli savol bilan boshladi', 'goals') as v", [obs]);
        expect((await expectFailure(db, () => db.query("select public.po_add_note($1, 10, 'x', 'mavjud_emas')", [obs]))).code).toBe(INVALID);
        await save(obs, { goals: COMPLETE.goals }, 600);
        expect(await one<string[]>('select public.po_observation_missing($1) as v', [obs])).toEqual(['conclusion']);
        const incomplete = await expectFailure(db, () => db.query('select public.po_submit_observation($1)', [obs]));
        expect(incomplete.code).toBe(DATABASE_ERRORS.invalidState);
        await save(obs, COMPLETE, null);
        const submission = await one<string>('select public.po_submit_observation($1) as v', [obs]);
        const [snapshot] = await db.query<{ attempt: number; notes: { id: string; at_seconds: number }[] }>(
          'select attempt, notes from public.po_submissions where id = $1',
          [submission],
        );
        expect(snapshot!.attempt).toBe(1);
        expect(snapshot!.notes.map((n) => [n.id, n.at_seconds])).toEqual([[note, 515]]);
        // Topshirilgach tahrirlab bo'lmaydi; oxirgi ko'rilgan vaqt esa saqlanadi.
        expect((await expectFailure(db, () => save(obs, COMPLETE, 0))).code).toBe(DATABASE_ERRORS.invalidState);
        expect((await expectFailure(db, () => db.query("select public.po_add_note($1, 1, 'x', null)", [obs]))).code).toBe(DATABASE_ERRORS.invalidState);
        await db.query('select public.po_save_position($1, 700)', [obs]);
      });
    });

    it("bosqich darsda bo'lmagan kuzatuv bo'limi: ko'rsatkich va dalilsiz, lekin kamida 40 belgili asoslash bilan to'liq hisoblanadi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { lesson } = await publishedLesson(admin);
      await as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        await save(obs, { goals: { skipped: true, analysis: 'Qisqa sabab' }, conclusion: COMPLETE.conclusion }, null);
        expect(await one<string[]>('select public.po_observation_missing($1) as v', [obs])).toEqual(['goals']);
        const reason = 'Bu nazorat darsi edi: maqsad eʼlon qilinmadi, chunki dars toʻliq yozma ishga bagʻishlangan.';
        await save(obs, { goals: { skipped: true, analysis: reason }, conclusion: COMPLETE.conclusion }, null);
        expect(await one<string[]>('select public.po_observation_missing($1) as v', [obs])).toEqual([]);
        // Xulosa (synthesis) bo'limini "bo'lmadi" deb o'tkazib bo'lmaydi: belgi e'tiborga olinmaydi, tahlil baribir kerak.
        await save(obs, { goals: { skipped: true, analysis: reason }, conclusion: { skipped: true } }, null);
        expect(await one<string[]>('select public.po_observation_missing($1) as v', [obs])).toEqual(['conclusion']);
      });
    });

    it("talaba boshqa talabaning kuzatuvi, qaydlari, topshirishi va bahosini ko'rmaydi va o'zgartira olmaydi", async () => {
      const admin = await member('admin');
      const a = await member('student');
      const b = await member('student');
      const { lesson } = await publishedLesson(admin);
      const obs = await as(a, async () => {
        const id = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        await db.query("select public.po_add_note($1, 5, 'Qayd', 'goals')", [id]);
        return id;
      });
      await as(b, async () => {
        for (const table of ['po_observations', 'po_notes', 'po_submissions', 'po_reviews']) {
          expect(await db.query(`select 1 from public.${table}`), table).toEqual([]);
        }
        expect((await expectFailure(db, () => db.query("select public.po_add_note($1, 1, 'x', null)", [obs]))).code).toBe(DATABASE_ERRORS.notFound);
        expect((await expectFailure(db, () => save(obs, {}, 1))).code).toBe(DATABASE_ERRORS.notFound);
      });
    });
  });

  describe('baholash', () => {
    const submitted = async (admin: string, learner: string) => {
      const { lesson } = await publishedLesson(admin);
      return as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        await db.query("select public.po_add_note($1, 30, 'Dalil', 'goals')", [obs]);
        await save(obs, COMPLETE, null);
        const submission = await one<string>('select public.po_submit_observation($1) as v', [obs]);
        return { obs, submission };
      });
    };

    it("foiz = Σ vazn × daraja/4; band — birinchi mos; qaytarilganda qayta topshiriladi, tarix saqlanadi", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { obs, submission } = await submitted(admin, learner);
      await as(admin, async () => {
        const review = await one<string>("select public.po_review_submission($1, $2, 'returned', 'Dalillar aniq', 'Xulosani kengaytiring', 'Mezonlarga tayaning') as v", [
          submission,
          { evidence_quality: 3, conclusion_quality: 2 },
        ]);
        // 60 × 3/4 + 40 × 2/4 = 45 + 20 = 65 → "Rivojlanayotgan" (min 50) — indeks 2.
        expect(await db.query('select percent::text, band_index from public.po_reviews where id = $1', [review])).toEqual([{ percent: '65.00', band_index: 2 }]);
      });
      expect(await one<string>('select status as v from public.po_observations where id = $1', [obs])).toBe('returned');
      const second = await as(learner, async () => {
        await save(obs, { ...COMPLETE, conclusion: { analysis: `${COMPLETE.conclusion.analysis} Tavsiyalar qoʻshildi.` } }, null);
        return one<string>('select public.po_submit_observation($1) as v', [obs]);
      });
      await as(admin, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [second, { evidence_quality: 4, conclusion_quality: 4 }]));
      const history = await as(learner, () =>
        db.query<{ attempt: number; decision: string; percent: string }>(
          'select s.attempt, r.decision, r.percent::text from public.po_submissions s join public.po_reviews r on r.submission_id = s.id order by s.attempt',
        ),
      );
      expect(history).toEqual([
        { attempt: 1, decision: 'returned', percent: '65.00' },
        { attempt: 2, decision: 'graded', percent: '100.00' },
      ]);
      // Eski urinishni qayta baholab bo'lmaydi.
      expect((await expectFailure(db, () => as(admin, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [submission, { evidence_quality: 1, conclusion_quality: 1 }])))).code).toBe(DATABASE_ERRORS.invalidState);
    });

    it("foydalanishdan chiqarilgan xarita va rubrika o'z topshirishi bor talabaga ko'rinadi, boshqa talabaga — yo'q", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const other = await member('student');
      const { lesson, map, rubric } = await publishedLesson(admin);
      const submission = await as(learner, async () => {
        const obs = await one<string>('select public.po_start_observation($1) as v', [lesson]);
        await db.query("select public.po_add_note($1, 30, 'Dalil', 'goals')", [obs]);
        await save(obs, COMPLETE, null);
        return one<string>('select public.po_submit_observation($1) as v', [obs]);
      });
      await as(admin, async () => {
        await db.query("select public.po_review_submission($1, $2, 'graded', 'Yaxshi', null, null)", [submission, { evidence_quality: 4, conclusion_quality: 3 }]);
        await db.query("select public.po_set_lesson_status($1, 'archived')", [lesson]);
        await db.query("select public.po_set_map_status($1, 'retired')", [map]);
        await db.query("select public.po_set_rubric_status($1, 'retired')", [rubric]);
      });
      const visible = (user: string) =>
        as(user, () => db.query<{ n: number }>('select (select count(*) from public.po_maps where id = $1)::int + (select count(*) from public.po_rubrics where id = $2)::int as n', [map, rubric]));
      expect(await visible(learner)).toEqual([{ n: 2 }]);
      expect(await visible(other)).toEqual([{ n: 0 }]);
    });

    it("topshirish egasining ismi va guruhi faqat baholay oladiganga beriladi (po_submission_student)", async () => {
      const admin = await member('admin');
      const inst = await institution();
      const learner = await student(inst, '2-B');
      const other = await member('student');
      const expert = await member('expert');
      const { submission } = await submitted(admin, learner);
      const lookup = (user: string) => as(user, () => db.query<{ group_name: string }>('select group_name from public.po_submission_student($1)', [submission]));
      expect(await lookup(admin)).toEqual([{ group_name: '2-B' }]);
      expect(await lookup(learner)).toEqual([]);
      expect(await lookup(other)).toEqual([]);
      expect(await lookup(expert)).toEqual([]);
    });

    it("ballar to'liq va 1..4 butun bo'lishi shart", async () => {
      const admin = await member('admin');
      const learner = await member('student');
      const { submission } = await submitted(admin, learner);
      await as(admin, async () => {
        for (const scores of [{ evidence_quality: 3 }, { evidence_quality: 3, conclusion_quality: 5 }, { evidence_quality: 2.5, conclusion_quality: 2 }, { evidence_quality: 3, conclusion_quality: 2, extra: 1 }]) {
          expect((await expectFailure(db, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [submission, scores]))).code).toBe(INVALID);
        }
      });
    });

    it("biriktirilgan Expert baholaydi; boshqa muassasaning Experti va talaba — yo'q; navbatda faqat ism, familiya va guruh", async () => {
      const admin = await member('admin');
      const inst = await institution();
      const other = await institution();
      const learner = await student(inst);
      const assigned = await member('expert');
      const outsider = await member('expert');
      await as(admin, async () => {
        await db.query("select public.assign_expert($1, $2, 'pedagogical_observation')", [assigned, inst]);
        await db.query("select public.assign_expert($1, $2, 'pedagogical_observation')", [outsider, other]);
      });
      const { submission } = await submitted(admin, learner);
      const scores = { evidence_quality: 4, conclusion_quality: 3 };
      for (const actor of [outsider, learner]) {
        expect((await expectFailure(db, () => as(actor, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [submission, scores])))).code).toBe(DATABASE_ERRORS.notFound);
      }
      expect(await as(outsider, () => db.query("select * from public.po_review_queue('waiting')"))).toEqual([]);
      expect(await as(outsider, () => db.query('select * from public.po_review_counts()'))).toEqual([{ waiting: 0, done: 0 }]);
      const queue = await as(assigned, () => db.query<Record<string, unknown>>("select * from public.po_review_queue('waiting')"));
      expect(queue).toHaveLength(1);
      expect(Object.keys(queue[0]!).sort()).toEqual(
        ['attempt', 'lesson_id', 'lesson_title', 'observation_id', 'status', 'student_first_name', 'student_group', 'student_last_name', 'submission_id', 'submitted_at'].sort(),
      );
      await as(assigned, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [submission, scores]));
      // Baholangach «ko'rib chiqilganlar» ro'yxatiga o'tadi.
      expect(await as(assigned, () => db.query("select submission_id from public.po_review_queue('waiting')"))).toEqual([]);
      expect(await as(assigned, () => db.query("select submission_id from public.po_review_queue('done')"))).toEqual([{ submission_id: submission }]);
      expect(await as(assigned, () => db.query('select * from public.po_review_counts()'))).toEqual([{ waiting: 0, done: 1 }]);
      const [stats] = await as(admin, () => db.query<{ s: Record<string, number> }>('select public.po_statistics() as s'));
      expect(stats!.s).toMatchObject({ lessons_published: 1, observations_graded: 1 });
      expect((await expectFailure(db, () => as(learner, () => db.query('select public.po_statistics()')))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("baholovchi navbati kursor bilan sahifalanadi: takrorsiz, tushib qolmasdan; noto'g'ri so'rov — 22023", async () => {
      const admin = await member('admin');
      const ids: string[] = [];
      for (let index = 0; index < 3; index += 1) ids.push((await submitted(admin, await member('student'))).submission);
      // Kursor vaqti mikrosoniyagacha aniq matn sifatida (ilova PostgREST'dan shunday oladi; JS Date millisoniyagacha kesadi).
      const page = (kind: string, cursor: { submitted_at: string; submission_id: string } | null, limit: number) =>
        as(admin, () =>
          db.query<{ submission_id: string; submitted_at: string }>('select submission_id, submitted_at::text as submitted_at from public.po_review_queue($1, $2, $3, $4)', [
            kind,
            cursor?.submitted_at ?? null,
            cursor?.submission_id ?? null,
            limit,
          ]),
        );
      const first = await page('waiting', null, 2);
      const second = await page('waiting', first.at(-1)!, 2);
      expect(first).toHaveLength(2);
      expect(second).toHaveLength(1);
      expect([...first, ...second].map((row) => row.submission_id).sort()).toEqual([...ids].sort());
      expect(await page('waiting', second.at(-1)!, 2)).toEqual([]);
      expect(await as(admin, () => db.query('select * from public.po_review_counts()'))).toEqual([{ waiting: 3, done: 0 }]);
      for (const bad of [
        "select * from public.po_review_queue('boshqa')",
        "select * from public.po_review_queue('done', now(), null)",
      ]) {
        expect((await expectFailure(db, () => as(admin, () => db.query(bad)))).code, bad).toBe(INVALID);
      }
    });

    it("Admin o'z kuzatuvini baholay olmaydi", async () => {
      const admin = await member('admin');
      const { submission } = await submitted(admin, admin);
      expect((await expectFailure(db, () => as(admin, () => db.query("select public.po_review_submission($1, $2, 'graded', null, null, null)", [submission, { evidence_quality: 4, conclusion_quality: 4 }])))).code).toBe(DATABASE_ERRORS.notFound);
    });
  });
});
