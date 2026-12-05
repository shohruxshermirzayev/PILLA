import { authIdentifier, DATABASE_ERRORS } from '@pilla/shared';
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, callFunction, createAuthUser, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * Ro'yxatdan o'tishda email bir martalik kod bilan tasdiqlanadi (supabase/migrations/20261208100000_signup_email_codes.sql).
 * Kod faqat xesh, 10 daqiqa, 5 urinish; chipta bir martalik, 30 daqiqa; ariza chiptani shu tranzaksiyada iste'mol qiladi.
 */
const CREATE_REGISTRATION = {
  p_user_id: 'uuid',
  p_username: 'text',
  p_phone: 'text',
  p_first_name: 'text',
  p_last_name: 'text',
  p_patronymic: 'text',
  p_institution_id: 'uuid',
  p_institution_other: 'text',
  p_faculty_name: 'text',
  p_specialization_name: 'text',
  p_course_year: 'smallint',
  p_group_name: 'text',
  p_email: 'text',
  p_study_form: 'text',
  p_signup_ticket: 'text',
} as const;

interface Issued {
  status: string;
  code: string | null;
  retry_after: number | null;
}
interface Verified {
  status: string;
  ticket: string | null;
  attempts_left: number | null;
}

describe("ro'yxatdan o'tish: email kodi", () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const asServer = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const issue = (email: string) => asServer(() => db.query<Issued>('select * from public.signup_email_issue($1)', [email])).then((r) => r[0]!);
  const verify = (email: string, code: string) =>
    asServer(() => db.query<Verified>('select * from public.signup_email_verify($1, $2)', [email, code])).then((r) => r[0]!);
  const ticketEmail = (ticket: string) =>
    asServer(() => db.query<{ email: string | null }>('select public.signup_ticket_email($1) as email', [ticket])).then((r) => r[0]!.email);
  const email = () => `talaba-${randomUUID().slice(0, 8)}@Example.test`;
  /** Kodlarni «eskirtiradi»: oxirgi so'rov vaqtini orqaga suradi (60 soniyalik cheklovni sinov uchun chetlab o'tish). */
  const age = (address: string, seconds: number) =>
    db.query(
      `update private.signup_email_codes set created_at = created_at - make_interval(secs => $2), expires_at = expires_at - make_interval(secs => $2)
       where email = lower($1)`,
      [address, seconds],
    );

  const register = async (ticket: string | null, overrides: Record<string, unknown> = {}) => {
    const username = `reg_${randomUUID().slice(0, 8)}`;
    const id = await createAuthUser(db, authIdentifier(username));
    await asServer(() =>
      callFunction(db, 'create_registration', CREATE_REGISTRATION, {
        p_user_id: id,
        p_username: username,
        p_phone: `+99890${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`,
        p_first_name: 'Aziza',
        p_last_name: 'Karimova',
        p_patronymic: null,
        p_institution_id: null,
        p_institution_other: 'Universitet',
        p_faculty_name: null,
        p_specialization_name: null,
        p_course_year: 2,
        p_group_name: null,
        p_email: null,
        p_study_form: 'full_time',
        p_signup_ticket: ticket,
        ...overrides,
      }),
    );
    return id;
  };

  it('kod 6 raqamli, bazada faqat tuzlangan xeshi, 10 daqiqa amal qiladi; email kichik harfga keltiriladi', async () => {
    const address = email();
    const issued = await issue(address);
    expect(issued.status).toBe('sent');
    expect(issued.code).toMatch(/^[0-9]{6}$/);
    const [row] = await db.query<{ id: string; email: string; code_hash: string; minutes: number }>(
      `select id::text, email, code_hash, round(extract(epoch from expires_at - created_at) / 60)::int as minutes
       from private.signup_email_codes where email = lower($1)`,
      [address],
    );
    expect(row!.email).toBe(address.toLowerCase());
    expect(row!.minutes).toBe(10);
    expect(row!.code_hash).toBe(createHash('sha256').update(`${row!.id}:${issued.code}`).digest('hex'));
    expect(row!.code_hash).not.toContain(issued.code);
  });

  it("noto'g'ri manzil, texnik domen va band email kod olmaydi", async () => {
    expect((await issue('emas-email')).status).toBe('invalid');
    expect((await issue('ali@users.pilla.invalid')).status).toBe('invalid');
    expect((await issue(`${'a'.repeat(250)}@x.uz`)).status).toBe('invalid');
    const taken = email();
    const owner = await createProfile(db, { status: 'active' });
    await db.query('update public.profiles set email = lower($2) where id = $1', [owner, taken]);
    expect(await issue(taken)).toEqual({ status: 'taken', code: null, retry_after: null });
  });

  it("band email ham bir xil cheklanadi (60 soniya, soatiga 5): xat yog'dirib bo'lmaydi, javobdan email borligi bilinmaydi", async () => {
    const taken = email();
    const owner = await createProfile(db, { status: 'active' });
    await db.query('update public.profiles set email = lower($2) where id = $1', [owner, taken]);
    expect((await issue(taken)).status).toBe('taken');
    const again = await issue(taken);
    expect(again.status).toBe('throttled');
    expect(again.retry_after).toBeGreaterThan(0);
    for (let index = 0; index < 4; index += 1) {
      await age(taken, 61);
      expect((await issue(taken)).status).toBe('taken');
    }
    await age(taken, 61);
    expect((await issue(taken)).status).toBe('throttled');
    // Band email yozuvlari kod sifatida ishlamaydi.
    expect((await verify(taken, '000000')).status).not.toBe('ok');
  });

  it('qayta yuborish 60 soniyadan keyin; soatiga 5 ta; yangi kod eskisini yopadi', async () => {
    const address = email();
    const first = await issue(address);
    const throttled = await issue(address);
    expect(throttled.status).toBe('throttled');
    expect(throttled.retry_after).toBeGreaterThan(0);
    expect(throttled.retry_after).toBeLessThanOrEqual(60);

    await age(address, 61);
    const second = await issue(address);
    expect(second.status).toBe('sent');
    // Eski kod endi ishlamaydi (yopilgan), yangisi ishlaydi.
    if (first.code !== second.code) expect((await verify(address, first.code!)).status).toBe('wrong');

    for (let index = 0; index < 3; index += 1) {
      await age(address, 61);
      expect((await issue(address)).status).toBe('sent');
    }
    await age(address, 61);
    const capped = await issue(address);
    expect(capped.status).toBe('throttled');
    expect(capped.retry_after).toBeGreaterThanOrEqual(60);
  });

  it("noto'g'ri kod urinishlar sonini kamaytiradi (istisno bilan bekor bo'lmaydi); 5 tadan keyin yopiladi", async () => {
    const address = email();
    const issued = await issue(address);
    const wrong = issued.code === '000000' ? '111111' : '000000';
    expect(await verify(address, wrong)).toEqual({ status: 'wrong', ticket: null, attempts_left: 4 });
    expect(await verify(address, 'abc')).toEqual({ status: 'wrong', ticket: null, attempts_left: 3 });
    expect((await verify(address, wrong)).attempts_left).toBe(2);
    expect((await verify(address, wrong)).attempts_left).toBe(1);
    expect(await verify(address, wrong)).toEqual({ status: 'locked', ticket: null, attempts_left: 0 });
    // To'g'ri kod ham endi qabul qilinmaydi.
    expect((await verify(address, issued.code!)).status).toBe('locked');
  });

  it("muddati o'tgan kod — expired; to'g'ri kod bir martalik chipta beradi, kod qayta ishlamaydi", async () => {
    const stale = email();
    const old = await issue(stale);
    await age(stale, 601);
    expect((await verify(stale, old.code!)).status).toBe('expired');

    const address = email();
    const issued = await issue(address);
    const ok = await verify(address.toUpperCase(), ` ${issued.code} `);
    expect(ok.status).toBe('ok');
    expect(ok.ticket).toMatch(/^[0-9a-f]{64}$/);
    expect(await ticketEmail(ok.ticket!)).toBe(address.toLowerCase());
    expect((await verify(address, issued.code!)).status).toBe('expired');
  });

  it("yangi kod so'rovi allaqachon berilgan chiptani bekor qilmaydi (begona odam ro'yxatdan o'tishni to'xtata olmaydi)", async () => {
    const address = email();
    const issued = await issue(address);
    const { ticket } = await verify(address, issued.code!);
    await age(address, 61);
    expect((await issue(address)).status).toBe('sent');
    expect(await ticketEmail(ticket!)).toBe(address.toLowerCase());
    await register(ticket);
  });

  it("ariza chiptani iste'mol qiladi: email tasdiqlangan holda yoziladi; chipta ikkinchi marta, eskirgan yoki soxta — PL001", async () => {
    const address = email();
    const issued = await issue(address);
    const { ticket } = await verify(address, issued.code!);
    const id = await register(ticket, { p_email: 'boshqa@example.test' });
    const [profile] = await db.query<{ email: string; verified: boolean; status: string }>(
      'select email, email_verified_at is not null as verified, status::text from public.profiles where id = $1',
      [id],
    );
    expect(profile).toEqual({ email: address.toLowerCase(), verified: true, status: 'pending' });
    const [audit] = await db.query<{ metadata: Record<string, unknown> }>(
      "select metadata from public.audit_logs where action = 'registrations.submitted' and entity_id = $1",
      [id],
    );
    expect(audit!.metadata).toEqual({ email_verified: true });
    expect(await ticketEmail(ticket!)).toBeNull();

    expect(await expectFailure(db, () => register(ticket))).toMatchObject({ code: DATABASE_ERRORS.notFound, hint: 'ticket' });
    expect((await expectFailure(db, () => register('f'.repeat(64)))).code).toBe(DATABASE_ERRORS.notFound);

    const late = email();
    const lateCode = await issue(late);
    const lateTicket = (await verify(late, lateCode.code!)).ticket!;
    await db.query("update private.signup_email_codes set ticket_expires_at = now() - interval '1 second' where email = lower($1)", [late]);
    expect((await expectFailure(db, () => register(lateTicket))).code).toBe(DATABASE_ERRORS.notFound);
    // Muvaffaqiyatsiz urinish chiptani iste'mol qilmagan (tranzaksiya bekor bo'ldi) — lekin u baribir eskirgan.
    expect(await ticketEmail(lateTicket)).toBeNull();
  });

  it("chiptasiz ariza avvalgidek: email tasdiqlanmagan holda (Admin va sinov oqimlari)", async () => {
    const id = await register(null, { p_email: 'oddiy@example.test' });
    const [profile] = await db.query<{ email: string; verified: boolean }>(
      'select email, email_verified_at is not null as verified from public.profiles where id = $1',
      [id],
    );
    expect(profile).toEqual({ email: 'oddiy@example.test', verified: false });
  });

  it('funksiyalarni faqat server chaqiradi; jadval API rollariga yopiq', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      for (const sql of [
        "select * from public.signup_email_issue('a@b.uz')",
        "select * from public.signup_email_verify('a@b.uz', '123456')",
        "select public.signup_ticket_email('x')",
        'select * from private.signup_email_codes',
      ]) {
        expect((await expectFailure(db, () => asRole(db, { role }, () => db.query(sql)))).code).toBe('42501');
      }
    }
  });
});
