import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L moduli: yozuv variantlari (supabase/migrations/20261211100000_linguistic_scripts.sql) — amaldagi lotin, kirill va
 * yangi lotin (2027). Har bir yozuv — alohida qatorlar; mavjud lotin kontent va progress o'zgarmaydi; yozuvlar
 * aralashmaydi; talaba ro'yxatlari tanlangan yozuv bo'yicha.
 */
const MODULE = 'linguistic_knowledge';
const NOT_FOUND = 'PL001';
const INVALID = '22023';

describe('L moduli: yozuv variantlari (lotin, kirill, yangi lotin)', () => {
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
  const world = async () => {
    const admin = await member('admin');
    const expert = await member('expert');
    const student = await member('student');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id").then((r) => r[0]!.id);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, expert, student };
  };
  type Variant = { script?: string | null; variantOf?: string | null; origin?: string | null; parent?: string | null };
  const saveLecture = (title: string, code: string | null, v: Variant = {}, id: string | null = null, revision: number | null = null) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)', [
        id,
        revision,
        'alphabet',
        title,
        `## ${title}\nMatn.`,
        0,
        'Talaba harflarni ajrata oladi.',
        'ai',
        '',
        code,
        v.parent ?? null,
        v.script ?? null,
        v.variantOf ?? null,
        v.origin ?? null,
      ])
      .then((r) => r[0]!);
  const saveExercise = (prompt: string, options: string[], answer: number, lecture: string | null, code: string | null, v: Variant = {}) =>
    db
      .query<{ id: string; revision: number }>(
        'select * from public.lg_save_exercise($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)',
        [null, null, 'alphabet', 'single', prompt, JSON.stringify(options), JSON.stringify(answer), 'Izoh.', 1, 'ai', '', 'practice', lecture, code, v.script ?? null, v.variantOf ?? null, v.origin ?? null],
      )
      .then((r) => r[0]!);
  const saveTest = (items: string[], lecture: string | null, code: string | null, v: Variant = {}) =>
    db
      .query<{ id: string; revision: number }>('select * from public.lg_save_test($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)', [
        null,
        null,
        'Mavzu testi',
        '',
        'practice',
        null,
        items,
        null,
        lecture,
        code,
        v.script ?? null,
        v.variantOf ?? null,
        v.origin ?? null,
      ])
      .then((r) => r[0]!);
  const publish = (kind: 'lecture' | 'exercise' | 'test', id: string) => db.query(`select public.lg_set_${kind}_status($1, 'published')`, [id]);
  const row = (table: string, id: string) =>
    db.query<{ script: string; variant_of: string | null; origin: string }>(`select script, variant_of, origin from public.${table} where id = $1`, [id]).then((r) => r[0]!);

  /** Lotin mavzu + mashq + sinov, kirill va yangi lotin variantlari bilan; hammasi nashr qilingan. */
  const content = async (w: Awaited<ReturnType<typeof world>>) =>
    as(w.admin, async () => {
      const latn = await saveLecture("Oʻ va gʻ harflari", 'L-01-02');
      const cyrl = await saveLecture('Ў ва Ғ ҳарфлари', 'L-01-02', { script: 'cyrl', variantOf: latn.id });
      const neo = await saveLecture('Ö va Ğ harflari', 'L-01-02', { script: 'latn2027', variantOf: latn.id, origin: 'auto' });
      for (const id of [latn.id, cyrl.id, neo.id]) await publish('lecture', id);
      const exLatn = await saveExercise("«Oʻrik» soʻzi qaysi harf bilan boshlanadi?", ['Oʻ', 'O', 'U'], 0, latn.id, 'L-01-02-Q01');
      const exCyrl = await saveExercise('«Ўрик» сўзи қайси ҳарф билан бошланади?', ['Ў', 'О', 'У'], 0, cyrl.id, 'L-01-02-Q01', { script: 'cyrl', variantOf: exLatn.id });
      const exNeo = await saveExercise('«Örik» sözi qaysi harf bilan başlanadi?', ['Ö', 'O', 'U'], 0, neo.id, 'L-01-02-Q01', { script: 'latn2027', variantOf: exLatn.id });
      for (const id of [exLatn.id, exCyrl.id, exNeo.id]) await publish('exercise', id);
      const tLatn = await saveTest([exLatn.id], latn.id, 'L-01-02-T');
      const tCyrl = await saveTest([exCyrl.id], cyrl.id, 'L-01-02-T', { script: 'cyrl', variantOf: tLatn.id });
      for (const id of [tLatn.id, tCyrl.id]) await publish('test', id);
      return { latn, cyrl, neo, exLatn, exCyrl, exNeo, tLatn, tCyrl };
    });

  it('mavjud chaqiruvlar o\'zgarmaydi: yangi parametrlarsiz saqlangan kontent — asl lotin', async () => {
    const w = await world();
    const lecture = await as(w.admin, () =>
      db
        .query<{ id: string }>('select * from public.lg_save_lecture($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [
          null, null, 'alphabet', 'Lotin alifbosi', '## Lotin\nMatn.', 0, 'Maqsad matni.', 'ai', '', 'L-01-01',
        ])
        .then((r) => r[0]!),
    );
    expect(await row('lg_lectures', lecture.id)).toEqual({ script: 'latn', variant_of: null, origin: 'original' });
    // Sozlama tranzaksiyada qolib ketmaydi: keyingi oddiy saqlash ham lotin.
    await as(w.admin, () => saveLecture('Kirill alifbosi', 'L-01K-01', { script: 'cyrl' }));
    const next = await as(w.admin, () => saveLecture('Yana lotin', 'L-01-03'));
    expect((await row('lg_lectures', next.id)).script).toBe('latn');
  });

  it('variant: bir xil kod har yozuvda alohida, bitta asl nusxaga har yozuvda bitta variant', async () => {
    const w = await world();
    const c = await content(w);
    expect(await row('lg_lectures', c.cyrl.id)).toEqual({ script: 'cyrl', variant_of: c.latn.id, origin: 'manual' });
    expect(await row('lg_lectures', c.neo.id)).toEqual({ script: 'latn2027', variant_of: c.latn.id, origin: 'auto' });
    // Bir yozuvda kod takrorlanmaydi.
    await expectFailure(db, () => as(w.admin, () => saveLecture('Takror', 'L-01-02', { script: 'cyrl' })));
    // Ikkinchi kirill varianti yo'q.
    await expectFailure(db, () => as(w.admin, () => saveLecture('Ikkinchi', null, { script: 'cyrl', variantOf: c.latn.id })));
  });

  it('noto\'g\'ri yozuv, lotin «variant», variantning varianti rad etiladi', async () => {
    const w = await world();
    const c = await content(w);
    const hint = async (v: Variant) => (await expectFailure(db, () => as(w.admin, () => saveLecture('Sinov mavzusi', null, v)))).hint;
    expect(await hint({ script: 'arab' })).toBe('script');
    expect(await hint({ script: 'latn', variantOf: c.latn.id })).toBe('variant_of');
    expect(await hint({ script: 'cyrl', origin: 'original' })).toBe('origin');
    // Variant faqat lotin asl nusxadan.
    expect(await hint({ script: 'latn2027', variantOf: c.cyrl.id })).toBe('variant_of');
    // Tahrirda yozuvni almashtirib bo'lmaydi.
    const draft = await as(w.admin, () => saveLecture('Qoralama', null, { script: 'cyrl' }));
    const moved = await expectFailure(db, () => as(w.admin, () => saveLecture('Qoralama', null, { script: 'latn' }, draft.id, draft.revision)));
    expect(moved.code).toBe(INVALID);
    expect(moved.hint).toBe('script');
    // Yozuv ko'rsatilmasa — tahrir avvalgidek ishlaydi, yozuv saqlanadi.
    await as(w.admin, () => saveLecture('Qoralama 2', null, {}, draft.id, draft.revision));
    expect((await row('lg_lectures', draft.id)).script).toBe('cyrl');
  });

  it('yozuvlar aralashmaydi: mashq o\'z yozuvidagi mavzuga, sinov o\'z yozuvidagi mashqlarga', async () => {
    const w = await world();
    const c = await content(w);
    const lecture = await expectFailure(db, () => as(w.admin, () => saveExercise('Kirill savoli matni?', ['А', 'Б'], 0, c.latn.id, null, { script: 'cyrl' })));
    expect(lecture.hint).toBe('lecture');
    const items = await expectFailure(db, () => as(w.admin, () => saveTest([c.exLatn.id], c.cyrl.id, null, { script: 'cyrl' })));
    expect(items.hint).toBe('items');
    await expectFailure(db, () => as(w.admin, () => saveTest([c.exCyrl.id], null, null)));
  });

  it('kichik mavzu va tartib (20261210100000) yozuvlarni aralashtirmaydi', async () => {
    const w = await world();
    const c = await content(w);
    // Ota mavzu — faqat shu yozuvda.
    const parent = await expectFailure(db, () => as(w.admin, () => saveLecture('Kirill kichik mavzu', null, { script: 'cyrl', parent: c.latn.id })));
    expect(parent.code).toBe(INVALID);
    expect(parent.hint).toBe('parent');
    const child = await as(w.admin, () => saveLecture('Kirill kichik mavzu', null, { script: 'cyrl', parent: c.cyrl.id }));
    expect((await db.query<{ parent_id: string }>('select parent_id::text from public.lg_lectures where id = $1', [child.id]))[0]!.parent_id).toBe(c.cyrl.id);
    // Tartib: bitta ro'yxatda turli yozuvdagi mavzular — rad etiladi; bitta yozuv — qabul qilinadi.
    const reorder = (ids: string[]) => as(w.admin, () => db.query('select public.lg_reorder($1, $2)', ['lecture', ids]));
    const mixed = await expectFailure(db, () => reorder([c.latn.id, c.cyrl.id]));
    expect(mixed.hint).toBe('ids');
    await reorder([c.cyrl.id]);
    // Talaba ro'yxati ota mavzu ustunini qaytaradi (kichik mavzular daraxti).
    const columns = await db.query<{ name: string }>(
      "select unnest(proargnames) as name from pg_proc where oid = 'public.lg_topics(text)'::regprocedure",
    );
    expect(columns.map((x) => x.name)).toContain('parent_id');
  });

  it('talaba ro\'yxatlari tanlangan yozuv bo\'yicha; lotin progressi saqlanadi', async () => {
    const w = await world();
    const c = await content(w);
    const answer = (id: string, value: unknown) => db.query<{ correct: boolean }>('select * from public.lg_answer($1, $2)', [id, JSON.stringify(value)]).then((r) => r[0]!);
    await as(w.student, async () => {
      // Lotin: avvalgi chaqiruv (yozuvsiz) — faqat lotin.
      expect((await answer(c.exLatn.id, 1)).correct).toBe(false);
      expect((await answer(c.exCyrl.id, 0)).correct).toBe(true);
      expect((await answer(c.exNeo.id, 0)).correct).toBe(true);
      const topics = (script?: string) =>
        db.query<{ lecture_id: string; title: string; attempted: number; mastered: number; tests: number }>(
          script ? 'select * from public.lg_topics($1)' : 'select * from public.lg_topics()',
          script ? [script] : [],
        );
      expect((await topics()).map((t) => t.lecture_id)).toEqual([c.latn.id]);
      expect((await topics('latn')).map((t) => t.lecture_id)).toEqual([c.latn.id]);
      expect(await topics('cyrl')).toMatchObject([{ lecture_id: c.cyrl.id, title: 'Ў ва Ғ ҳарфлари', attempted: 1, mastered: 1, tests: 1 }]);
      expect(await topics('latn2027')).toMatchObject([{ lecture_id: c.neo.id, attempted: 1, mastered: 1, tests: 0 }]);
      expect(await topics('arab')).toEqual([]);

      const progress = async (script: string) =>
        (await db.query<{ section: string; published: number; attempted: number; mastered: number }>('select * from public.lg_progress($1)', [script])).find((p) => p.section === 'alphabet');
      expect(await progress('latn')).toMatchObject({ published: 1, attempted: 1, mastered: 0 });
      expect(await progress('cyrl')).toMatchObject({ published: 1, attempted: 1, mastered: 1 });

      const mistakes = (script: string) => db.query<{ exercise_id: string }>('select * from public.lg_mistakes($1)', [script]);
      expect((await mistakes('latn')).map((m) => m.exercise_id)).toEqual([c.exLatn.id]);
      expect(await mistakes('cyrl')).toEqual([]);

      const overview = (script: string) => db.query<{ id: string }>('select * from public.lg_tests_overview($1)', [script]).then((r) => r.map((t) => t.id));
      expect(await overview('latn')).toEqual([c.tLatn.id]);
      expect(await overview('cyrl')).toEqual([c.tCyrl.id]);
      expect(await overview('latn2027')).toEqual([]);

      // Kirill sinovi kirill savollari bilan; natija kirill urinishlarida.
      const attempt = await db.query<{ id: string }>('select public.lg_start_test($1) as id', [c.tCyrl.id]).then((r) => r[0]!.id);
      const items = await db.query<{ a: { items: { exercise_id: string; prompt: string }[] } }>('select public.lg_test_attempt($1) as a', [attempt]).then((r) => r[0]!.a.items);
      expect(items.map((i) => i.exercise_id)).toEqual([c.exCyrl.id]);
      await db.query('select * from public.lg_submit_test($1, $2)', [attempt, JSON.stringify({ [c.exCyrl.id]: 0 })]);
      const attempts = (script: string) => db.query<{ test_id: string; score: number }>('select * from public.lg_my_attempts($1)', [script]);
      expect(await attempts('cyrl')).toMatchObject([{ test_id: c.tCyrl.id, score: 1 }]);
      expect(await attempts('latn')).toEqual([]);
    });
    // Lotin urinishlari o'z joyida (o'zgarmagan qatorlar).
    const latnAttempts = await db.query<{ n: number }>('select count(*)::int as n from public.lg_attempts where exercise_id = $1', [c.exLatn.id]);
    expect(latnAttempts[0]!.n).toBe(1);
  });

  it('qamrov va avtomatik qoralamani ko\'rib chiqish: faqat muharrir', async () => {
    const w = await world();
    const c = await content(w);
    await expectFailure(db, () => as(w.student, () => db.query('select * from public.lg_script_coverage()')));
    const coverage = await as(w.expert, () =>
      db.query<{ kind: string; base_id: string; cyrl_id: string | null; cyrl_origin: string | null; latn2027_id: string | null; latn2027_origin: string | null }>(
        'select * from public.lg_script_coverage()',
      ),
    );
    expect(coverage.find((r) => r.kind === 'lecture' && r.base_id === c.latn.id)).toMatchObject({ cyrl_id: c.cyrl.id, cyrl_origin: 'manual', latn2027_id: c.neo.id, latn2027_origin: 'auto' });
    expect(coverage.find((r) => r.kind === 'test' && r.base_id === c.tLatn.id)).toMatchObject({ cyrl_id: c.tCyrl.id, latn2027_id: null });

    const fail = await expectFailure(db, () => as(w.student, () => db.query("select public.lg_mark_variant_manual('lecture', $1)", [c.neo.id])));
    expect(fail.code).toBe(NOT_FOUND);
    await as(w.expert, () => db.query("select public.lg_mark_variant_manual('lecture', $1)", [c.neo.id]));
    expect((await row('lg_lectures', c.neo.id)).origin).toBe('manual');
    // Faqat oldinga: qaytadan belgilab bo'lmaydi.
    expect((await expectFailure(db, () => as(w.expert, () => db.query("select public.lg_mark_variant_manual('lecture', $1)", [c.neo.id])))).code).toBe(NOT_FOUND);
  });

  it('asl nusxa o\'chirilsa variant mustaqil qoladi; tahrir tarixi yozuv ustunlarini mazmun deb hisoblamaydi', async () => {
    const w = await world();
    const base = await as(w.admin, () => saveLecture('Qoralama asl', null));
    const variant = await as(w.admin, () => saveLecture('Қоралама', null, { script: 'cyrl', variantOf: base.id }));
    await as(w.admin, () => db.query('select public.lg_delete_lecture($1)', [base.id]));
    expect(await row('lg_lectures', variant.id)).toEqual({ script: 'cyrl', variant_of: null, origin: 'manual' });
    const history = await db.query<{ n: number }>("select count(*)::int as n from public.lg_revisions where entity_id = $1", [variant.id]);
    expect(history[0]!.n).toBe(0);
  });

  it("rollback: variantlar o'chadi, lotin kontent va progress qoladi; migratsiya qayta qo'llanadi", async () => {
    const w = await world();
    const c = await content(w);
    await as(w.student, () => db.query('select * from public.lg_answer($1, $2)', [c.exCyrl.id, JSON.stringify(0)]));
    await as(w.student, () => db.query('select * from public.lg_answer($1, $2)', [c.exLatn.id, JSON.stringify(0)]));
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
    const signatures = () =>
      db
        .query<{ name: string }>(
          `select n.nspname || '.' || p.oid::regprocedure::text as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname in ('public', 'private') and p.proname like 'lg\\_%' order by 1`,
        )
        .then((rows) => rows.map((r) => r.name));
    const after = await signatures();
    await run('../rollback/20261211100000_linguistic_scripts.down.sql');
    const lectures = await db.query<{ id: string }>('select id from public.lg_lectures order by id');
    expect(lectures.map((l) => l.id)).toEqual([c.latn.id]);
    const attempts = await db.query<{ exercise_id: string }>('select exercise_id from public.lg_attempts');
    expect(attempts.map((a) => a.exercise_id)).toEqual([c.exLatn.id]);
    const columns = await db.query("select 1 from information_schema.columns where table_name = 'lg_lectures' and column_name in ('script', 'variant_of', 'origin')");
    expect(columns).toEqual([]);
    expect(await signatures()).toContain('public.lg_topics()');
    // Avvalgi saqlash va ro'yxat funksiyalari ishlaydi.
    await as(w.admin, () => db.query("select * from public.lg_save_lecture(null, null, 'alphabet', 'Yangi mavzu', '## Yangi\nMatn.', 1, 'Maqsad matni.', 'ai', '', 'L-01-09')"));
    await as(w.student, () => db.query('select * from public.lg_topics()'));
    await run('../migrations/20261211100000_linguistic_scripts.sql');
    expect(await signatures()).toEqual(after);
  });
});
