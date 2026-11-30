import { DATABASE_ERRORS } from '@pilla/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, callFunction, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/** Muassasalar ma'lumotnomasini Admin yuritishi (supabase/migrations/20261130180000_institutions_admin.sql, D-47). */
const INVALID_PARAMETER = '22023';
const SEED = 'Namangan davlat universiteti';

describe("muassasalar ma'lumotnomasini yuritish", () => {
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
  const asActor = <T>(userId: string, action: () => Promise<T>, aal: 'aal1' | 'aal2' = 'aal2') =>
    asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);

  const create = (name: unknown) =>
    callFunction<{ result: string }>(db, 'create_institution', { p_name: 'jsonb' }, { p_name: JSON.stringify(name) }).then((r) => r[0]!.result);
  const update = (id: string, name: unknown) =>
    callFunction(db, 'update_institution', { p_id: 'uuid', p_name: 'jsonb' }, { p_id: id, p_name: JSON.stringify(name) });
  const archive = (id: string, archived: boolean) =>
    callFunction(db, 'set_institution_archived', { p_id: 'uuid', p_archived: 'boolean' }, { p_id: id, p_archived: archived });
  const row = (id: string) =>
    db.query<{ name: Record<string, string>; status: string }>('select name, status from public.institutions where id = $1', [id]).then((r) => r[0]);
  const auditOf = (action: string) =>
    db.query<{ actor_id: string; entity_id: string; metadata: Record<string, unknown> }>(
      'select actor_id::text, entity_id, metadata from public.audit_logs where action = $1 order by seq',
      [action],
    );
  const attempts = (id: string): (() => Promise<unknown>)[] => [() => create({ uz: 'Soxta' }), () => update(id, { uz: 'Soxta' }), () => archive(id, true)];
  const seedId = () => db.query<{ id: string }>('select id::text from public.institutions limit 1').then((r) => r[0]!.id);

  describe('qo\'shish (create_institution)', () => {
    it("Admin muassasa qo'shadi: nom tozalanadi, faol holatda, auditga yoziladi", async () => {
      const admin = await member('admin');
      const id = await asActor(admin, () =>
        create({ uz: '  Toshkent davlat pedagogika universiteti ', ru: 'Ташкентский университет', en: '   ', 'uz-Cyrl': 'Тошкент' }),
      );
      expect(await row(id)).toEqual({
        name: { uz: 'Toshkent davlat pedagogika universiteti', ru: 'Ташкентский университет', 'uz-Cyrl': 'Тошкент' },
        status: 'active',
      });
      expect(await auditOf('institutions.created')).toEqual([
        { actor_id: admin, entity_id: id, metadata: { name: { uz: 'Toshkent davlat pedagogika universiteti', ru: 'Ташкентский университет', 'uz-Cyrl': 'Тошкент' } } },
      ]);
    });

    it("yangi muassasa ro'yxatdan o'tish formasida (anon) ko'rinadi", async () => {
      const admin = await member('admin');
      await asActor(admin, () => create({ uz: 'Samarqand davlat universiteti' }));
      const names = await asRole(db, { role: 'anon' }, () => db.query<{ uz: string }>("select name ->> 'uz' as uz from public.institutions order by 1"));
      expect(names.map((n) => n.uz)).toEqual([SEED, 'Samarqand davlat universiteti']);
    });

    it("o'zbekcha nom takrorlanmaydi (katta-kichik harf va bo'sh joyga qaramay, arxivlanganlar bilan ham): PL013", async () => {
      const admin = await member('admin');
      const first = await asActor(admin, () => create({ uz: 'Andijon universiteti' }));
      for (const name of ['andijon universiteti', '  ANDIJON UNIVERSITETI  ', SEED.toUpperCase()]) {
        const failure = await expectFailure(db, () => asActor(admin, () => create({ uz: name })));
        expect(failure.code, name).toBe(DATABASE_ERRORS.institutionNameTaken);
      }
      await asActor(admin, () => archive(first, true));
      const failure = await expectFailure(db, () => asActor(admin, () => create({ uz: 'Andijon universiteti' })));
      expect(failure.code).toBe(DATABASE_ERRORS.institutionNameTaken);
    });

    it.each([
      ["o'zbekcha nomsiz", { ru: 'Институт' }],
      ["o'zbekcha nom bo'sh", { uz: '   ' }],
      ["noma'lum til", { uz: 'Institut', de: 'Institut' }],
      ['qiymat matn emas', { uz: 5 }],
      ['nom juda uzun', { uz: 'a'.repeat(201) }],
      ['nom obyekt emas', 'Institut'],
      ["nom bo'sh massiv", []],
    ])('noto\'g\'ri nom rad etiladi: %s', async (_label, name) => {
      const admin = await member('admin');
      const failure = await expectFailure(db, () => asActor(admin, () => create(name)));
      expect(failure.code).toBe(INVALID_PARAMETER);
    });

    it('nom null bo\'lsa ham rad etiladi', async () => {
      const admin = await member('admin');
      const failure = await expectFailure(db, () =>
        asActor(admin, () => db.query('select public.create_institution(null)')),
      );
      expect(failure.code).toBe(INVALID_PARAMETER);
    });
  });

  describe('tahrirlash (update_institution)', () => {
    it("nom to'liq almashtiriladi, oldingi nom auditda saqlanadi", async () => {
      const admin = await member('admin');
      const id = await seedId();
      await asActor(admin, () => update(id, { uz: 'Namangan davlat universiteti (NamDU)', en: 'NamSU' }));
      expect((await row(id))!.name).toEqual({ uz: 'Namangan davlat universiteti (NamDU)', en: 'NamSU' });
      const [entry] = await auditOf('institutions.updated');
      expect(entry).toMatchObject({ actor_id: admin, entity_id: id });
      expect((entry!.metadata.previous as Record<string, string>).uz).toBe(SEED);
      expect(entry!.metadata.name).toEqual({ uz: 'Namangan davlat universiteti (NamDU)', en: 'NamSU' });
    });

    it("o'zgarish bo'lmasa hech narsa yozilmaydi", async () => {
      const admin = await member('admin');
      const id = await seedId();
      const { name } = (await row(id))!;
      await asActor(admin, () => update(id, name));
      expect(await auditOf('institutions.updated')).toEqual([]);
    });

    it("boshqa muassasaning nomi bilan bir xil bo'lsa PL013; o'zining nomini saqlash mumkin", async () => {
      const admin = await member('admin');
      const other = await asActor(admin, () => create({ uz: 'Buxoro universiteti' }));
      const failure = await expectFailure(db, () => asActor(admin, () => update(other, { uz: SEED })));
      expect(failure.code).toBe(DATABASE_ERRORS.institutionNameTaken);
      await asActor(admin, () => update(other, { uz: 'buxoro universiteti', ru: 'Бухарский университет' }));
      expect((await row(other))!.name.ru).toBe('Бухарский университет');
    });

    it("noto'g'ri nom PL emas, 22023 bilan rad etiladi; mavjud bo'lmagan muassasa PL001", async () => {
      const admin = await member('admin');
      const id = await seedId();
      expect((await expectFailure(db, () => asActor(admin, () => update(id, { ru: 'faqat rus' })))).code).toBe(INVALID_PARAMETER);
      expect((await expectFailure(db, () => asActor(admin, () => update(randomUUID(), { uz: 'Yangi' })))).code).toBe(DATABASE_ERRORS.notFound);
      expect((await row(id))!.name.uz).toBe(SEED);
    });
  });

  describe('arxivlash (set_institution_archived)', () => {
    it("arxivlangan muassasa formada ko'rinmaydi, Admin ko'radi; qaytarilsa yana ko'rinadi; audit yoziladi", async () => {
      const admin = await member('admin');
      const id = await seedId();
      await asActor(admin, () => archive(id, true));
      expect((await row(id))!.status).toBe('archived');
      expect(await asRole(db, { role: 'anon' }, () => db.query('select 1 from public.institutions'))).toEqual([]);
      expect(await asActor(admin, () => db.query('select 1 from public.institutions'))).toHaveLength(1);

      await asActor(admin, () => archive(id, false));
      expect((await row(id))!.status).toBe('active');
      expect(await asRole(db, { role: 'anon' }, () => db.query('select 1 from public.institutions'))).toHaveLength(1);
      expect((await auditOf('institutions.archived')).map((e) => e.entity_id)).toEqual([id]);
      expect((await auditOf('institutions.restored')).map((e) => e.entity_id)).toEqual([id]);
    });

    it("allaqachon shu holatda bo'lsa PL002; mavjud bo'lmagan muassasa PL001", async () => {
      const admin = await member('admin');
      const id = await seedId();
      expect((await expectFailure(db, () => asActor(admin, () => archive(id, false)))).code).toBe(DATABASE_ERRORS.invalidState);
      await asActor(admin, () => archive(id, true));
      expect((await expectFailure(db, () => asActor(admin, () => archive(id, true)))).code).toBe(DATABASE_ERRORS.invalidState);
      expect((await expectFailure(db, () => asActor(admin, () => archive(randomUUID(), true)))).code).toBe(DATABASE_ERRORS.notFound);
    });

    it("arxivlangan muassasani tanlagan mavjud profil o'zgarmaydi", async () => {
      const admin = await member('admin');
      const id = await seedId();
      const student = await createProfile(db, { status: 'active' });
      await db.query('update public.profiles set institution_id = $1 where id = $2', [id, student]);
      await asActor(admin, () => archive(id, true));
      const [profile] = await db.query<{ institution_id: string }>('select institution_id::text from public.profiles where id = $1', [student]);
      expect(profile!.institution_id).toBe(id);
    });
  });

  describe('ruxsatlar', () => {
    it("ikki bosqichli kirishsiz Admin, Technical Administrator, Expert, Talaba va anon: PL001 yoki huquq yo'q; hech narsa o'zgarmaydi", async () => {
      const id = await seedId();
      const actors: [string, 'aal1' | 'aal2'][] = [['admin', 'aal1'], ['tech_admin', 'aal2'], ['expert', 'aal2'], ['student', 'aal2']];
      for (const [role, aal] of actors) {
        const user = await member(role);
        for (const action of attempts(id)) {
          const failure = await expectFailure(db, () => asActor(user, action, aal));
          expect(failure.code, `${role}/${aal}`).toBe(DATABASE_ERRORS.notFound);
        }
      }
      for (const action of attempts(id)) {
        const failure = await expectFailure(db, () => asRole(db, { role: 'anon' }, action));
        expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
      }
      expect(await row(id)).toEqual({ name: expect.objectContaining({ uz: SEED }), status: 'active' });
      expect(await db.query('select 1 from public.institutions')).toHaveLength(1);
      expect(await db.query("select 1 from public.audit_logs where action like 'institutions.%'")).toEqual([]);
    });

    it("service_role ham bu funksiyalarni chaqira olmaydi (Admin amali)", async () => {
      const failure = await expectFailure(db, () =>
        asRole(db, { role: 'service_role' }, () => create({ uz: 'Soxta' })),
      );
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    });
  });
});
