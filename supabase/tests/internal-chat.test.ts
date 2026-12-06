import { createHash, randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, SQLSTATE, type TestDatabase } from './support/database.js';

/**
 * Ichki chat (supabase/migrations/20261207100000_internal_chat.sql): foydalanuvchi ↔ Admin jamoasi. Egasi faqat o'z
 * suhbatini, Admin (messages.admin) hammasini ko'radi; yozish faqat ch_* funksiyalari orqali; spam chegarasi bazada.
 */
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const TOO_MANY = 'PL004';
const INVALID = '22023';
const DENIED = SQLSTATE.insufficientPrivilege;
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

describe('ichki chat', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  const member = async (role: string | null, extra: Record<string, unknown> = {}) => {
    const id = await createProfile(db, { status: 'active', ...extra });
    if (role) await db.query('insert into public.user_roles (user_id, role_code) values ($1, $2)', [id, role]);
    return id;
  };
  const as = <T>(userId: string, action: () => Promise<T>, aal = 'aal2') => asRole(db, { role: 'authenticated', userId, claims: { aal } }, action);
  const service = <T>(action: () => Promise<T>) => asRole(db, { role: 'service_role' }, action);
  const one = <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => db.query<T>(sql, params).then((r) => r[0]!);
  const fails = async (action: () => Promise<unknown>, code: string, hint?: string) => {
    const failure = await expectFailure(db, action);
    expect(failure.code).toBe(code);
    if (hint) expect(failure.hint).toBe(hint);
  };
  const audit = (action: string) => one<{ n: number }>('select count(*)::int as n from public.audit_logs where action = $1', [action]).then((r) => r.n);

  const world = async () => {
    const admin = await member('admin', { first_name: 'Aziza', last_name: 'Adminova' });
    const student = await member('student', { first_name: 'Bobur', last_name: 'Karimov' });
    const student2 = await member('student');
    const expert = await member('expert');
    return { admin, student, student2, expert };
  };
  const start = (userId: string, subject = 'Amaliyot joyi haqida', body = 'Assalomu alaykum, savolim bor.', owner: string | null = null) =>
    as(userId, () => one<{ id: string }>('select public.ch_start_thread($1, $2, $3, $4) as id', [subject, body, randomUUID(), owner]).then((r) => r.id));
  const send = (userId: string, thread: string, body: string, client = randomUUID()) =>
    as(userId, () => one<{ id: string }>('select public.ch_send($1, $2, $3) as id', [thread, body, client]).then((r) => r.id));
  const unread = (userId: string) => as(userId, () => one<{ n: number }>('select public.ch_unread_count() as n').then((r) => r.n));
  const visibleThreads = (userId: string) => as(userId, () => db.query<{ id: string }>('select id from public.ch_threads'));
  const visibleMessages = (userId: string, thread: string) =>
    as(userId, () => db.query<{ body: string; author_id: string }>('select body, author_id from public.ch_messages where thread_id = $1 order by created_at', [thread]));

  it('talaba suhbat ochadi, Admin javob beradi; o\'qilmaganlar soni va o\'qildi belgisi', async () => {
    const { admin, student } = await world();
    const thread = await start(student);
    expect(await unread(admin)).toBe(1);
    expect(await unread(student)).toBe(0);
    await send(admin, thread, 'Vaalaykum assalom. Savolingizni yozing.');
    expect(await unread(student)).toBe(1);
    await as(student, () => db.query('select public.ch_mark_read($1)', [thread]));
    expect(await unread(student)).toBe(0);
    expect((await visibleMessages(student, thread)).map((m) => m.body)).toEqual(['Assalomu alaykum, savolim bor.', 'Vaalaykum assalom. Savolingizni yozing.']);
    expect(await audit('chat.thread_started')).toBe(1);

    const list = await as(student, () => db.query<{ subject: string; owner_name: string; unread: number; last_preview: string; total: number }>('select * from public.ch_threads_list()'));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ subject: 'Amaliyot joyi haqida', owner_name: 'Karimov Bobur', unread: 0, last_preview: 'Vaalaykum assalom. Savolingizni yozing.' });
    expect(Number(list[0]!.total)).toBe(1);
  });

  it("begona foydalanuvchi va Expert boshqa suhbatni ko'rmaydi va unga yoza olmaydi", async () => {
    const { admin, student, student2, expert } = await world();
    const thread = await start(student);
    expect(await visibleThreads(student2)).toEqual([]);
    expect(await visibleThreads(expert)).toEqual([]);
    expect(await visibleMessages(student2, thread)).toEqual([]);
    expect(await visibleThreads(admin)).toHaveLength(1);
    await fails(() => send(student2, thread, 'salom'), NOT_FOUND);
    await fails(() => send(expert, thread, 'salom'), NOT_FOUND);
    await fails(() => as(student2, () => db.query('select public.ch_mark_read($1)', [thread])), NOT_FOUND);
    await fails(() => as(student2, () => db.query("select public.ch_set_status($1, 'closed')", [thread])), NOT_FOUND);
    expect(await as(student2, () => db.query('select * from public.ch_threads_list()'))).toEqual([]);
  });

  it("to'g'ridan-to'g'ri yozish yo'q: API rollariga faqat SELECT", async () => {
    const { student } = await world();
    const thread = await start(student);
    await fails(() => as(student, () => db.query("insert into public.ch_messages (thread_id, author_id, body, client_id) values ($1, $2, 'x', gen_random_uuid())", [thread, student])), DENIED);
    await fails(() => as(student, () => db.query("update public.ch_threads set status = 'closed' where id = $1", [thread])), DENIED);
    await fails(() => as(student, () => db.query('delete from public.ch_messages')), DENIED);
  });

  it('takroriy yuborish (bir xil mijoz identifikatori) bitta xabar yozadi', async () => {
    const { student } = await world();
    const thread = await start(student);
    const client = randomUUID();
    const first = await send(student, thread, 'Bir marta', client);
    const again = await send(student, thread, 'Bir marta', client);
    expect(again).toBe(first);
    expect(await visibleMessages(student, thread)).toHaveLength(2);
  });

  it("maydonlar tekshiriladi: mavzu 2–120, xabar 1–4000 belgi", async () => {
    const { student } = await world();
    await fails(() => start(student, 'a'), INVALID, 'subject');
    await fails(() => start(student, 'Mavzu', '   '), INVALID, 'body');
    const thread = await start(student);
    await fails(() => send(student, thread, 'x'.repeat(4001)), INVALID, 'body');
    await fails(() => send(student, thread, ''), INVALID, 'body');
  });

  it('spam chegarasi: daqiqasiga 20 xabar, soatiga 10 yangi suhbat', async () => {
    const { student, student2 } = await world();
    const thread = await start(student);
    for (let i = 0; i < 19; i += 1) await send(student, thread, `xabar ${i}`);
    await fails(() => send(student, thread, 'yana'), TOO_MANY, 'messages');

    for (let i = 0; i < 10; i += 1) {
      await start(student2, `Mavzu ${i}`);
      await db.query("update public.ch_messages set created_at = now() - interval '2 minutes' where author_id = $1", [student2]);
    }
    await fails(() => start(student2, 'Yana bitta'), TOO_MANY, 'threads');
  });

  it('yopilgan suhbatga egasi yoza olmaydi; Admin yozsa qayta ochiladi', async () => {
    const { admin, student } = await world();
    const thread = await start(student);
    await as(student, () => db.query("select public.ch_set_status($1, 'closed')", [thread]));
    await fails(() => send(student, thread, 'yana savol'), INVALID_STATE, 'closed');
    await fails(() => as(student, () => db.query("select public.ch_set_status($1, 'open')", [thread])), NOT_FOUND);
    await send(admin, thread, 'Qo\'shimcha savol bormi?');
    expect(await one<{ status: string }>('select status from public.ch_threads where id = $1', [thread])).toEqual({ status: 'open' });
    expect(await audit('chat.thread_closed')).toBe(1);
    expect(await audit('chat.thread_reopened')).toBe(1);
  });

  it('Admin foydalanuvchiga o\'zi yozadi; oddiy foydalanuvchi boshqa nomidan suhbat ocha olmaydi', async () => {
    const { admin, student, student2 } = await world();
    const thread = await start(admin, 'Hujjatlaringiz haqida', 'Iltimos, ma\'lumotnomani yuboring.', student);
    expect((await visibleThreads(student)).map((t) => t.id)).toEqual([thread]);
    expect(await unread(student)).toBe(1);
    await fails(() => start(student2, 'Mavzu', 'Matn', student), NOT_FOUND);
  });

  it("Admin noo'rin xabarni yashiradi: sabab majburiy, xabar o'chmaydi, o'qilmaganlarga kirmaydi", async () => {
    const { admin, student, student2 } = await world();
    const thread = await start(student);
    const message = await one<{ id: string }>('select id from public.ch_messages where thread_id = $1', [thread]);
    await fails(() => as(student2, () => db.query("select public.ch_hide_message($1, 'spam xabar')", [message.id])), NOT_FOUND);
    await fails(() => as(admin, () => db.query("select public.ch_hide_message($1, 'x')", [message.id])), INVALID, 'reason');
    await as(admin, () => db.query("select public.ch_hide_message($1, 'haqoratli so''z')", [message.id]));
    expect(await unread(admin)).toBe(0);
    expect(await one<{ n: number }>('select count(*)::int as n from public.ch_messages where id = $1 and hidden_at is not null', [message.id])).toEqual({ n: 1 });
    expect(await audit('chat.message_hidden')).toBe(1);

    // API orqali ham: egasi yashirilgan xabar matnini o'qiy olmaydi, faqat uning o'rnini (matnsiz) ko'radi; Admin o'qiydi.
    expect(await as(student, () => db.query('select body from public.ch_messages where id = $1', [message.id]))).toEqual([]);
    expect(await as(student, () => db.query('select id, author_id from public.ch_hidden_messages($1)', [thread]))).toEqual([{ id: message.id, author_id: student }]);
    expect(await as(admin, () => db.query('select body from public.ch_messages where id = $1', [message.id]))).toHaveLength(1);
    expect(await as(student2, () => db.query('select id from public.ch_hidden_messages($1)', [thread]))).toEqual([]);
  });

  it("TOTP yoqilgan hisob kod kiritilmagan (aal1) seansda o'z suhbatini ham ko'rmaydi", async () => {
    const { student } = await world();
    const thread = await start(student);
    await db.query(
      "insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), $1, 'totp', 'verified', now(), now())",
      [student],
    );
    expect(await as(student, () => db.query('select id from public.ch_threads'), 'aal1')).toEqual([]);
    expect(await as(student, () => db.query('select id from public.ch_messages where thread_id = $1', [thread]), 'aal1')).toEqual([]);
    expect(await as(student, () => one<{ n: number }>('select public.ch_unread_count() as n').then((r) => r.n), 'aal1')).toBe(0);
    expect(await as(student, () => db.query('select id from public.ch_threads_list(null, 30, 0)'), 'aal1')).toEqual([]);
    await fails(() => as(student, () => db.query("select public.ch_send($1, 'salom', gen_random_uuid())", [thread]), 'aal1'), NOT_FOUND);
    // Kod kiritilgan seans (aal2) — odatdagidek.
    expect((await visibleThreads(student)).map((t) => t.id)).toEqual([thread]);
  });

  it('nofaol (bloklangan) foydalanuvchi o\'z suhbatini ham ko\'rmaydi', async () => {
    const { student } = await world();
    await start(student);
    await db.query("update public.profiles set status = 'blocked' where id = $1", [student]);
    expect(await visibleThreads(student)).toEqual([]);
    await fails(() => start(student), NOT_FOUND);
  });

  it("fayl: ruxsat va o'lcham oldindan; ro'yxatga olish faqat service_role; yo'l va tur tekshiriladi", async () => {
    const { admin, student, student2 } = await world();
    const thread = await start(student);
    const can = (userId: string, size: number) => as(userId, () => one<{ ok: boolean }>('select public.ch_can_upload($1, $2) as ok', [thread, size]).then((r) => r.ok));
    expect(await can(student, 1000)).toBe(true);
    expect(await can(admin, 1000)).toBe(true);
    expect(await can(student2, 1000)).toBe(false);
    expect(await can(student, 10_485_761)).toBe(false);

    const fileId = randomUUID();
    const path = `${thread}/${fileId}.pdf`;
    await db.query(
      "insert into storage.objects (bucket_id, name, owner, metadata) values ('chat-files', $1, $2, jsonb_build_object('size', 1000, 'mimetype', 'application/pdf'))",
      [path, student],
    );
    const attach = (user: string, p: string, name = 'ariza.pdf', mime = 'application/pdf') =>
      service(() => one<{ id: string }>('select public.ch_attach_file($1, $2, $3, $4, $5, 1000, $6) as id', [user, p, name, sha('x'), mime, randomUUID()]).then((r) => r.id));
    await fails(() => as(student, () => db.query('select public.ch_attach_file($1, $2, $3, $4, $5, 1000, $6)', [student, path, 'a.pdf', sha('x'), 'application/pdf', randomUUID()])), DENIED);
    await fails(() => attach(student2, path), NOT_FOUND);
    await fails(() => attach(student, path, '../a.pdf'), INVALID, 'file');
    await fails(() => attach(student, path, 'a.pdf', 'image/png'), INVALID, 'file');
    await fails(() => attach(student, `${thread}/${randomUUID()}.exe`), INVALID, 'file');
    const message = await attach(student, path);
    await fails(() => attach(student, path), INVALID_STATE, 'duplicate');

    const row = await as(student, () => db.query<{ file_name: string }>('select file_name from public.ch_file_for_download($1)', [fileId]));
    expect(row).toEqual([{ file_name: 'ariza.pdf' }]);
    expect(await as(student2, () => db.query('select * from public.ch_file_for_download($1)', [fileId]))).toEqual([]);
    expect(await one<{ file_id: string }>('select file_id from public.ch_messages where id = $1', [message])).toEqual({ file_id: fileId });
    expect(await unread(admin)).toBe(1);

    // Yashirilgan xabar fayli egasiga berilmaydi, Admin'ga beriladi.
    await as(admin, () => db.query("select public.ch_hide_message($1, 'shaxsiy ma''lumot bor')", [message]));
    expect(await as(student, () => db.query('select * from public.ch_file_for_download($1)', [fileId]))).toEqual([]);
    expect(await as(admin, () => db.query('select file_name from public.ch_file_for_download($1)', [fileId]))).toHaveLength(1);
    expect(await as(student, () => db.query('select id from public.ch_files where id = $1', [fileId]))).toEqual([]);
    expect(await as(admin, () => db.query('select id from public.ch_files where id = $1', [fileId]))).toHaveLength(1);
  });

  it('ro\'yxat sahifalanadi va holat bo\'yicha filtrlanadi', async () => {
    const { admin, student } = await world();
    for (let i = 0; i < 5; i += 1) {
      await start(student, `Mavzu ${i}`);
      await db.query("update public.ch_messages set created_at = now() - interval '2 minutes' where author_id = $1", [student]);
    }
    const page = await as(admin, () => db.query<{ subject: string; total: number }>('select subject, total from public.ch_threads_list(null, 2, 2)'));
    expect(page).toHaveLength(2);
    expect(Number(page[0]!.total)).toBe(5);
    const first = await one<{ id: string }>('select id from public.ch_threads order by created_at limit 1');
    await as(admin, () => db.query("select public.ch_set_status($1, 'closed')", [first.id]));
    expect(await as(admin, () => db.query("select id from public.ch_threads_list('closed')"))).toHaveLength(1);
  });

  it("o'qildi belgisi: egasi Admin jamoasining, Admin egasining o'qigan vaqtini ko'radi; begona — null; ism yo'q", async () => {
    const { admin, student, student2, expert } = await world();
    const thread = await start(student);
    const receipt = (userId: string) => as(userId, () => one<{ at: string | null }>('select public.ch_read_receipt($1)::text as at', [thread])).then((r) => r.at);
    // Admin hali ochmagan: egasi uchun belgi yo'q; egasi esa o'z xabarini yozganda o'qigan hisoblanadi.
    expect(await receipt(student)).toBeNull();
    expect(await receipt(admin)).not.toBeNull();
    await as(admin, () => db.query('select public.ch_mark_read($1)', [thread]));
    const seen = await receipt(student);
    expect(seen).not.toBeNull();
    const [{ newer }] = (await db.query<{ newer: boolean }>(
      'select $1::timestamptz >= max(created_at) as newer from public.ch_messages where thread_id = $2',
      [seen, thread],
    )) as [{ newer: boolean }];
    expect(newer).toBe(true);
    // Admin javob yozadi; talaba o'qimaguncha Admin uchun belgi talabaning avvalgi o'qishida qoladi.
    const before = await receipt(admin);
    await db.query("update public.ch_reads set last_read_at = last_read_at - interval '1 minute' where thread_id = $1 and user_id = $2", [thread, student]);
    await send(admin, thread, 'Javob');
    const stale = await receipt(admin);
    expect(new Date(stale!).getTime()).toBeLessThan(new Date(before!).getTime());
    await as(student, () => db.query('select public.ch_mark_read($1)', [thread]));
    expect(new Date((await receipt(admin))!).getTime()).toBeGreaterThan(new Date(stale!).getTime());
    for (const stranger of [student2, expert]) expect(await receipt(stranger)).toBeNull();
    await fails(() => asRole(db, { role: 'anon' }, () => db.query('select public.ch_read_receipt($1)', [thread])), '42501');
  });

  it("qidiruv: mavzu va xabar matni (katta-kichik harf farqsiz); egasi yashirilgan xabar matnida qidira olmaydi; % va _ oddiy belgi", async () => {
    const { admin, student, student2 } = await world();
    const t1 = await start(student, 'Amaliyot joyi haqida', 'Maktab raqami 21 bo\'yicha savol');
    await start(student, 'Diplom ishi', 'Rahbar tayinlanmagan');
    await start(student2, 'Amaliyot hujjatlari', 'Boshqa talaba');
    const search = (userId: string, query: string | null) =>
      as(userId, () => db.query<{ subject: string }>('select subject from public.ch_threads_list(null, 30, 0, $1) order by subject', [query])).then((rows) => rows.map((r) => r.subject));

    expect(await search(student, 'AMALIYOT')).toEqual(['Amaliyot joyi haqida']);
    expect(await search(student, 'rahbar')).toEqual(['Diplom ishi']);
    expect(await search(admin, 'amaliyot')).toEqual(['Amaliyot hujjatlari', 'Amaliyot joyi haqida']);
    // Juda qisqa so'rov — qidiruvsiz (hammasi).
    expect(await search(student, ' a ')).toHaveLength(2);
    expect(await search(student, null)).toHaveLength(2);
    // Joker belgilar oddiy belgi.
    expect(await search(student, '%%')).toEqual([]);
    expect(await search(student, '_a')).toEqual([]);

    const message = await one<{ id: string }>("select id from public.ch_messages where thread_id = $1 and body like 'Maktab%'", [t1]);
    await as(admin, () => db.query("select public.ch_hide_message($1, 'shaxsiy ma''lumot')", [message.id]));
    expect(await search(student, 'maktab')).toEqual([]);
    expect(await search(admin, 'maktab')).toEqual(['Amaliyot joyi haqida']);
  });
});
