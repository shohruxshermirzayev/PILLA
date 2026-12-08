import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asRole, createProfile, createTestDatabase, expectFailure, type TestDatabase } from './support/database.js';

/**
 * L-2 karta orqali to'lov (supabase/migrations/20261213100000_card_payments.sql; docs/payments/CARD-RECEIPT-PAYMENTS.md):
 * foydalanuvchi Admin kartasiga pul o'tkazadi va chek yuklaydi → AI dastlabki tekshiruv (faqat belgi) → Admin bankda
 * mustaqil tekshirib tasdiqlaydi yoki sabab bilan rad etadi. Yuklab olish huquqini FAQAT Admin tasdig'i ochadi.
 */
const MODULE = 'project_learning';
const PROJECT_BUCKET = 'project-files';
const RECEIPTS = 'payment-receipts';
const NOT_FOUND = 'PL001';
const INVALID_STATE = 'PL002';
const OWN = 'PL003';
const INVALID = '22023';
const DENIED = '42501';
const PDF = 'application/pdf';
const PNG = 'image/png';

const sha = (value: string) => createHash('sha256').update(value).digest('hex');
const key = () => randomUUID().replaceAll('-', '');

interface AiResult {
  verdict: string;
  amount_uzs: number | null;
  paid_at: string | null;
  txn_id: string | null;
  recipient_last4: string | null;
  success: boolean | null;
  flags: string[];
  summary: string;
  engine: string;
}
const goodAi = (over: Partial<AiResult> = {}): AiResult => ({
  verdict: 'ok',
  amount_uzs: 10000,
  paid_at: new Date().toISOString(),
  txn_id: 'TXN-100200300',
  recipient_last4: '1111',
  success: true,
  flags: [],
  summary: 'Summa 10 000 so‘m, holat: muvaffaqiyatli, tranzaksiya TXN-100200300.',
  engine: 'ocr-rules-v1',
  ...over,
});

describe('L-2: karta orqali to‘lov va chek tekshiruvi', () => {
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

  // --- Loyiha katalogda (L-2 oqimi qisqartirilgan: yaratish → fayl → rozilik → topshirish → Admin tasdig'i). -------
  const world = async () => {
    const admin = await member('admin', { first: 'Aziza', last: 'Adminova' });
    const admin2 = await member('admin', { first: 'Botir', last: 'Boshqaruvchi' });
    const expert = await member('expert');
    const inst = await db.query<{ id: string }>("insert into public.institutions (name) values ('{\"uz\": \"L universiteti\"}') returning id").then((r) => r[0]!.id);
    const author = await member('student', { first: 'Bobur', last: 'Karimov' });
    const buyer = await member('student', { first: 'Elyor', last: 'Xaridorov' });
    const stranger = await member('student', { first: 'Sardor', last: 'Begona' });
    await db.query('update public.profiles set institution_id = $2 where id = $1', [author, inst]);
    await as(admin, () => db.query('select public.assign_expert($1, $2, $3)', [expert, inst, MODULE]));
    return { admin, admin2, expert, author, buyer, stranger };
  };
  const publish = async (w: Awaited<ReturnType<typeof world>>, title = 'Ona tili darslari uchun qo‘llanma') => {
    const project = await as(w.author, () =>
      db
        .query<{ id: string }>('select * from public.pj_save_project($1, $2, $3, $4, $5, $6, $7)', [
          null,
          null,
          'methodical_guide',
          title,
          'Boshlang‘ich sinf o‘qituvchilari uchun metodik qo‘llanma.',
          'Maqsad: nutq madaniyatini rivojlantirish.',
          true,
        ])
        .then((r) => r[0]!.id),
    );
    const fileId = randomUUID();
    const path = `${project}/${fileId}.pdf`;
    await service(() =>
      db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', 2048::bigint, 'mimetype', $3::text))", [PROJECT_BUCKET, path, PDF]),
    );
    await service(() => db.query('select public.pj_register_upload($1, $2, $3, $4, $5)', [w.author, path, sha(path), PDF, 2048]));
    await as(w.author, () => db.query('select public.pj_add_file($1, $2, $3, $4)', [project, fileId, path, 'qollanma.pdf']));
    await as(w.author, () => db.query('select public.pj_give_consent($1)', [project]));
    const revision = await db.query<{ revision: number }>('select revision from public.pj_projects where id = $1', [project]).then((r) => r[0]!.revision);
    await as(w.author, () => db.query('select public.pj_submit_project($1, $2, $3)', [project, revision, null]));
    const version = await db.query<{ id: string }>("select id from public.pj_versions where project_id = $1 and decision = 'pending'", [project]).then((r) => r[0]!.id);
    await as(w.admin, () => db.query('select public.pj_decide_version($1, $2, $3)', [version, 'approved', null]));
    return { project, fileId, path };
  };

  // --- To'lov yordamchilari. ---------------------------------------------------------------------------------------
  const cardMode = (enabled: boolean) => service(() => db.query('select public.pj_set_card_payments($1)', [enabled]));
  const openOrder = (userId: string, project: string, idem = key()) =>
    as(userId, () => db.query<{ id: string; status: string; amount_uzs: number }>('select * from public.pj_card_order_open($1, $2)', [project, idem]).then((r) => r[0]!));
  /** Server: chekni yopiq bucket'ga yozadi (maxfiy kalit) va qayd etadi. Fayl nomi — xavfsiz identifikator. */
  const submitReceipt = async (userId: string, order: string, content: string = randomUUID(), mime = PNG, size = 40_000) => {
    const ext = mime === PDF ? 'pdf' : mime === PNG ? 'png' : 'jpg';
    const path = `${userId}/${order}/${randomUUID()}.${ext}`;
    await service(() =>
      db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', $3::bigint, 'mimetype', $4::text))", [RECEIPTS, path, size, mime]),
    );
    const id = await service(() =>
      db.query<{ id: string }>('select public.pj_card_receipt_register($1, $2, $3, $4, $5, $6) as id', [userId, order, path, sha(content), mime, size]).then((r) => r[0]!.id),
    );
    return { id, path };
  };
  const aiResult = (receipt: string, result: AiResult) =>
    service(() => db.query<{ s: string }>('select public.pj_card_receipt_ai_result($1, $2::jsonb) as s', [receipt, JSON.stringify(result)]).then((r) => r[0]!.s));
  const approve = (adminId: string, receipt: string, txn = 'TXN-100200300', verified = true) =>
    as(adminId, () => db.query<{ s: string }>('select public.pj_card_receipt_approve($1, $2, $3) as s', [receipt, txn, verified]).then((r) => r[0]!.s));
  const reject = (adminId: string, receipt: string, reason = 'Chekdagi summa 1 000 so‘m, 10 000 so‘m emas.') =>
    as(adminId, () => db.query('select public.pj_card_receipt_reject($1, $2)', [receipt, reason]));
  const state = (userId: string, project: string) =>
    as(userId, () => db.query<{ s: Record<string, unknown> | null }>('select public.pj_card_payment_state($1) as s', [project]).then((r) => r[0]!.s));
  const queue = (userId: string, status: string | null = null, receipt: string | null = null) =>
    as(userId, () => db.query<Record<string, unknown>>('select * from public.pj_card_receipts_admin($1, $2)', [status, receipt]));
  const download = (userId: string, file: string) =>
    as(userId, () => db.query<{ object_path: string }>('select * from public.pj_file_for_download($1)', [file]).then((r) => r[0]!));
  const audit = (action: string) => db.query<{ n: number }>('select count(*)::int as n from public.audit_logs where action = $1', [action]).then((r) => r[0]!.n);
  const notes = (userId: string) =>
    db.query<{ kind: string; link: string; metadata: Record<string, unknown> }>('select kind, link, metadata from public.notifications where recipient_id = $1 order by seq', [userId]);
  const receiptRow = (id: string) => db.query<Record<string, unknown>>('select * from public.pj_card_receipts where id = $1', [id]).then((r) => r[0]!);
  const visibleReceipt = (userId: string, path: string) =>
    as(userId, () => db.query<{ n: number }>('select count(*)::int as n from storage.objects where bucket_id = $1 and name = $2', [RECEIPTS, path]).then((r) => r[0]!.n));

  // ---------------------------------------------------------------------------------------------------------------
  describe('yoqish va buyurtma', () => {
    it('standart holatda o‘chiq: karta buyurtmasi ochilmaydi; eski pj_create_order karta provayderini qabul qilmaydi', async () => {
      const w = await world();
      const { project } = await publish(w);
      expect((await expectFailure(db, () => openOrder(w.buyer, project))).hint).toBe('provider');
      const enabled = (userId: string) => as(userId, () => db.query<{ e: boolean }>('select public.pj_card_payments_enabled() as e').then((r) => r[0]!.e));
      expect(await enabled(w.buyer)).toBe(false);
      await cardMode(true);
      expect(await enabled(w.buyer)).toBe(true);
      const viaOld = await expectFailure(db, () => as(w.buyer, () => db.query("select * from public.pj_create_order($1, 'card', $2)", [project, key()])));
      expect(viaOld.hint).toBe('provider');
    });

    it('karta yoqilgach buyurtma idempotent; muallif bepul; foydalanuvchi qulfni o‘zi yoqa olmaydi', async () => {
      const w = await world();
      const { project } = await publish(w);
      expect((await expectFailure(db, () => as(w.buyer, () => db.query('select public.pj_set_card_payments(true)')))).code).toBe(DENIED);
      await cardMode(true);
      const idem = key();
      const order = await openOrder(w.buyer, project, idem);
      expect(order).toMatchObject({ status: 'pending', amount_uzs: 10000 });
      expect((await openOrder(w.buyer, project, idem)).id).toBe(order.id);
      expect((await openOrder(w.buyer, project)).id).toBe(order.id);
      expect(await db.query('select provider, is_test from public.pj_orders where id = $1', [order.id])).toEqual([{ provider: 'card', is_test: false }]);
      expect((await expectFailure(db, () => openOrder(w.author, project))).hint).toBe('free');
      expect(await state(w.buyer, project)).toMatchObject({ order_id: order.id, order_status: 'pending', amount_uzs: 10000, receipt: null });
      expect(await audit('settings.card_payments')).toBe(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('chek va AI dastlabki tekshiruvi', () => {
    it('to‘g‘ri summa: AI «ok» deydi, lekin huquq OCHILMAYDI — holat Admin tekshiruvida, Adminlarga bildirishnoma', async () => {
      const w = await world();
      const { project, fileId } = await publish(w);
      await cardMode(true);
      const order = await openOrder(w.buyer, project);
      const receipt = await submitReceipt(w.buyer, order.id);
      expect(await state(w.buyer, project)).toMatchObject({ receipt: { status: 'ai_review' } });
      expect(await aiResult(receipt.id, goodAi())).toBe('admin_review');
      expect(await state(w.buyer, project)).toMatchObject({ order_status: 'pending', receipt: { status: 'admin_review', reject_reason: null } });
      expect((await expectFailure(db, () => download(w.buyer, fileId))).hint).toBe('payment');
      expect(await db.query('select count(*)::int as n from public.pj_entitlements')).toEqual([{ n: 0 }]);
      // Ikkala Adminga ham xabar: loyiha, kutilgan summa, AI xulosasi va panel havolasi. Foydalanuvchi ismi YO'Q
      // (20261215100000: hisob anonimlashtirilgach bildirishnomada ism qolmasin; Admin uni havola orqali ko'radi).
      for (const admin of [w.admin, w.admin2]) {
        const [note] = await notes(admin);
        expect(note).toMatchObject({
          kind: 'payments.receipt_submitted',
          link: `/projects/payments/receipts/${receipt.id}`,
          metadata: { project_title: 'Ona tili darslari uchun qo‘llanma', amount_uzs: 10000, verdict: 'ok', flags: 0 },
        });
        expect(note!.metadata).not.toHaveProperty('user_name');
      }
      expect(await notes(w.buyer)).toEqual([]);
      expect(await audit('payments.receipt_submitted')).toBe(1);
    });

    it('AI ikkinchi marta yoza olmaydi va «approved» qo‘ya olmaydi; noma’lum belgi va noto‘g‘ri xulosa rad etiladi', async () => {
      const w = await world();
      const { project } = await publish(w);
      await cardMode(true);
      const order = await openOrder(w.buyer, project);
      const receipt = await submitReceipt(w.buyer, order.id);
      expect((await expectFailure(db, () => aiResult(receipt.id, goodAi({ verdict: 'approved' })))).hint).toBe('verdict');
      expect((await expectFailure(db, () => aiResult(receipt.id, goodAi({ flags: ['approve_now'] })))).hint).toBe('flags');
      expect((await expectFailure(db, () => aiResult(receipt.id, goodAi({ txn_id: "x' or 1=1" })))).hint).toBe('txn');
      await aiResult(receipt.id, goodAi());
      expect((await expectFailure(db, () => aiResult(receipt.id, goodAi()))).hint).toBe('status');
      // AI natijasini foydalanuvchi yoki Admin o'zi yozolmaydi (faqat server).
      expect((await expectFailure(db, () => as(w.admin, () => db.query('select public.pj_card_receipt_ai_result($1, $2::jsonb)', [receipt.id, JSON.stringify(goodAi())])))).code).toBe(DENIED);
    });

    it('noto‘g‘ri summa va o‘qilmaydigan chek: shubhali belgilar saqlanadi, qaror baribir Admin’da', async () => {
      const w = await world();
      const { project } = await publish(w);
      const other = await publish(w, 'Ikkinchi loyiha: matematika');
      await cardMode(true);
      const wrong = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(wrong.id, goodAi({ verdict: 'suspicious', amount_uzs: 1000, flags: ['amount_mismatch'] }));
      const unreadable = await submitReceipt(w.stranger, (await openOrder(w.stranger, other.project)).id);
      await aiResult(unreadable.id, goodAi({ verdict: 'unreadable', amount_uzs: null, txn_id: null, paid_at: null, success: null, flags: ['unreadable'], summary: 'Chek o‘qilmadi.' }));
      const rows = await queue(w.admin, 'admin_review');
      expect(rows.map((r) => [r.id, r.ai_verdict, r.flags])).toEqual(
        expect.arrayContaining([
          [wrong.id, 'suspicious', ['amount_mismatch']],
          [unreadable.id, 'unreadable', ['unreadable']],
        ]),
      );
      expect((await queue(w.admin, null, wrong.id)).map((r) => r.id)).toEqual([wrong.id]);
      expect(await queue(w.admin, 'approved')).toEqual([]);
      expect(rows.find((r) => r.id === wrong.id)).toMatchObject({ user_name: 'Elyor Xaridorov', expected_amount_uzs: 10000, ai_amount_uzs: 1000, ai_txn_id: 'TXN-100200300' });
      expect(await notes(w.admin).then((n) => n.map((x) => x.metadata.verdict))).toEqual(['suspicious', 'unreadable']);
    });

    it('takroriy chek fayli (boshqa loyiha buyurtmasiga ham) qabul qilinmaydi', async () => {
      const w = await world();
      const { project } = await publish(w);
      const other = await publish(w, 'Ikkinchi loyiha: matematika');
      await cardMode(true);
      const content = 'bitta-chek-fayli';
      const first = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id, content);
      await aiResult(first.id, goodAi());
      // O'sha fayl boshqa loyiha buyurtmasiga — rad (bitta chek bitta to'lov uchun).
      const otherOrder = await openOrder(w.buyer, other.project);
      expect((await expectFailure(db, () => submitReceipt(w.buyer, otherOrder.id, content))).hint).toBe('duplicate');
      // Boshqa foydalanuvchi ham o'sha faylni yubora olmaydi.
      const strangerOrder = await openOrder(w.stranger, project);
      expect((await expectFailure(db, () => submitReceipt(w.stranger, strangerOrder.id, content))).hint).toBe('duplicate');
    });

    it('takroriy tranzaksiya raqami (boshqa chek bilan) — baza «duplicate_txn» belgisini qo‘shadi', async () => {
      const w = await world();
      const { project } = await publish(w);
      const other = await publish(w, 'Ikkinchi loyiha: matematika');
      await cardMode(true);
      const first = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(first.id, goodAi());
      const second = await submitReceipt(w.buyer, (await openOrder(w.buyer, other.project)).id);
      await aiResult(second.id, goodAi());
      const row = await receiptRow(second.id);
      expect(row.flags).toEqual(['duplicate_txn']);
      expect(row.ai_result).toMatchObject({ verdict: 'suspicious' });
    });

    it('bir buyurtmada bitta faol chek; buyurtma egasi, provayderi va fayl yo‘li tekshiriladi', async () => {
      const w = await world();
      const { project } = await publish(w);
      await cardMode(true);
      const order = await openOrder(w.buyer, project);
      await submitReceipt(w.buyer, order.id);
      expect((await expectFailure(db, () => submitReceipt(w.buyer, order.id))).hint).toBe('active');
      // Boshqa foydalanuvchi nomidan bu buyurtmaga chek — topilmadi.
      expect((await expectFailure(db, () => submitReceipt(w.stranger, order.id))).code).toBe(NOT_FOUND);
      // Yo'l xavfsiz identifikator emas (asl fayl nomi) — rad.
      const order2 = await openOrder(w.stranger, project);
      const bad = `${w.stranger}/${order2.id}/mening chekim.png`;
      await service(() => db.query("insert into storage.objects (bucket_id, name, metadata) values ($1, $2, jsonb_build_object('size', 100::bigint, 'mimetype', 'image/png'))", [RECEIPTS, bad]));
      const failure = await expectFailure(db, () => service(() => db.query('select public.pj_card_receipt_register($1, $2, $3, $4, $5, $6)', [w.stranger, order2.id, bad, sha('x'), PNG, 100])));
      expect([failure.code, failure.hint]).toEqual([INVALID, 'path']);
      // Ruxsat etilmagan tur yoki 5 MB dan katta.
      const gif = await expectFailure(db, () => submitReceipt(w.stranger, order2.id, 'gif', 'image/gif'));
      expect(gif.code).toBe(INVALID);
      const big = await expectFailure(db, () => submitReceipt(w.stranger, order2.id, 'big', PNG, 5 * 1024 * 1024 + 1));
      expect(big.code).toBe(INVALID);
      // Foydalanuvchi qayd funksiyasini o'zi chaqira olmaydi.
      expect((await expectFailure(db, () => as(w.buyer, () => db.query('select public.pj_card_receipt_register($1, $2, $3, $4, $5, $6)', [w.buyer, order.id, 'x', sha('y'), PNG, 10])))).code).toBe(DENIED);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('Admin qarori', () => {
    it('Admin tasdiqlaydi (bankda tekshirdim): buyurtma paid, huquq ochiladi, audit va foydalanuvchiga xabar', async () => {
      const w = await world();
      const { project, fileId, path } = await publish(w);
      await cardMode(true);
      const order = await openOrder(w.buyer, project);
      const receipt = await submitReceipt(w.buyer, order.id);
      await aiResult(receipt.id, goodAi());
      // «Bankda tekshirdim» belgisisiz — rad.
      expect((await expectFailure(db, () => approve(w.admin, receipt.id, 'TXN-100200300', false))).hint).toBe('bankVerified');
      expect(await approve(w.admin, receipt.id)).toBe('approved');
      expect(await db.query('select status, provider_txn_id from public.pj_orders where id = $1', [order.id])).toEqual([{ status: 'paid', provider_txn_id: 'TXN-100200300' }]);
      expect((await download(w.buyer, fileId)).object_path).toBe(path);
      expect(await state(w.buyer, project)).toMatchObject({ order_status: 'paid', receipt: { status: 'approved' } });
      expect(await receiptRow(receipt.id)).toMatchObject({ status: 'approved', reviewed_by: w.admin, admin_txn_id: 'TXN-100200300' });
      expect(await audit('payments.receipt_approved')).toBe(1);
      expect(await audit('payments.paid')).toBe(1);
      expect(await notes(w.buyer)).toEqual([{ kind: 'payments.receipt_approved', link: `/projects/catalog/${project}`, metadata: { project_title: 'Ona tili darslari uchun qo‘llanma' } }]);
      // Qayta tasdiq yoki rad — holat yopiq.
      expect((await expectFailure(db, () => approve(w.admin2, receipt.id))).hint).toBe('status');
      expect((await expectFailure(db, () => reject(w.admin2, receipt.id))).hint).toBe('status');
    });

    it('bitta tranzaksiya boshqa foydalanuvchi yoki loyiha uchun qayta ishlatilmaydi (reused)', async () => {
      const w = await world();
      const { project } = await publish(w);
      const other = await publish(w, 'Ikkinchi loyiha: matematika');
      await cardMode(true);
      const first = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(first.id, goodAi());
      await approve(w.admin, first.id, 'TXN-777');
      const second = await submitReceipt(w.stranger, (await openOrder(w.stranger, other.project)).id);
      await aiResult(second.id, goodAi({ txn_id: 'TXN-777' }));
      expect((await receiptRow(second.id)).flags).toEqual(['duplicate_txn']);
      const failure = await expectFailure(db, () => approve(w.admin, second.id, 'TXN-777'));
      expect([failure.code, failure.hint]).toEqual([INVALID_STATE, 'reused']);
      expect(await db.query("select count(*)::int as n from public.pj_entitlements where user_id = $1", [w.stranger])).toEqual([{ n: 0 }]);
    });

    it('rad etish: sabab majburiy, foydalanuvchi sababni ko‘radi va qayta yuboradi; keyin tasdiqlanadi', async () => {
      const w = await world();
      const { project, fileId } = await publish(w);
      await cardMode(true);
      const order = await openOrder(w.buyer, project);
      const first = await submitReceipt(w.buyer, order.id);
      await aiResult(first.id, goodAi({ verdict: 'suspicious', amount_uzs: 1000, flags: ['amount_mismatch'] }));
      expect((await expectFailure(db, () => reject(w.admin, first.id, 'ab'))).hint).toBe('reason');
      await reject(w.admin, first.id);
      expect(await state(w.buyer, project)).toMatchObject({
        order_status: 'pending',
        receipt: { status: 'rejected', reject_reason: 'Chekdagi summa 1 000 so‘m, 10 000 so‘m emas.' },
      });
      expect(await notes(w.buyer)).toEqual([{ kind: 'payments.receipt_rejected', link: `/projects/catalog/${project}`, metadata: { project_title: 'Ona tili darslari uchun qo‘llanma' } }]);
      expect(await audit('payments.receipt_rejected')).toBe(1);
      expect((await expectFailure(db, () => download(w.buyer, fileId))).hint).toBe('payment');
      // Qayta yuborish — o'sha buyurtmaga yangi chek.
      const second = await submitReceipt(w.buyer, order.id);
      await aiResult(second.id, goodAi());
      expect(await state(w.buyer, project)).toMatchObject({ receipt: { status: 'admin_review', reject_reason: null } });
      await approve(w.admin, second.id);
      expect((await download(w.buyer, fileId)).object_path).toBeTruthy();
    });

    it('[xavfsizlik] oddiy foydalanuvchi va Expert qaror qila olmaydi; Admin o‘z chekini tasdiqlay olmaydi', async () => {
      const w = await world();
      const { project } = await publish(w);
      await cardMode(true);
      const receipt = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(receipt.id, goodAi());
      for (const who of [w.buyer, w.stranger, w.expert, w.author]) {
        expect((await expectFailure(db, () => approve(who, receipt.id))).code).toBe(NOT_FOUND);
        expect((await expectFailure(db, () => reject(who, receipt.id))).code).toBe(NOT_FOUND);
      }
      // Admin bepul yuklab oladi va buyurtma ocholmaydi; agar baribir uning nomida karta buyurtmasi bo'lsa (masalan, rol
      // keyin berilgan), o'z chekini o'zi tasdiqlay olmaydi — boshqa Admin tasdiqlaydi. Buyurtma superuser yozuvi bilan.
      const own = await publish(w, 'Uchinchi loyiha: tarix');
      const adminOrder = await db
        .query<{ id: string }>("insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key) values ($1, $2, 10000, 'card', false, $3) returning id", [w.admin2, own.project, key()])
        .then((r) => r[0]!.id);
      const adminReceipt = await submitReceipt(w.admin2, adminOrder);
      await aiResult(adminReceipt.id, goodAi({ txn_id: 'TXN-OWN-1' }));
      expect((await expectFailure(db, () => approve(w.admin2, adminReceipt.id, 'TXN-OWN-1'))).code).toBe(OWN);
      expect(await approve(w.admin, adminReceipt.id, 'TXN-OWN-1')).toBe('approved');
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('[xavfsizlik] maxfiylik', () => {
    it('boshqa foydalanuvchi chekini, holatini va faylini ko‘ra olmaydi; jadval to‘g‘ridan-to‘g‘ri yopiq', async () => {
      const w = await world();
      const { project } = await publish(w);
      await cardMode(true);
      const receipt = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(receipt.id, goodAi());
      // Jadval: hech kimga to'g'ridan-to'g'ri o'qish/yozish yo'q (Admin ham — faqat funksiyalar orqali).
      for (const who of [w.buyer, w.stranger, w.admin]) {
        expect((await expectFailure(db, () => as(who, () => db.query('select id from public.pj_card_receipts')))).code).toBe(DENIED);
      }
      expect((await expectFailure(db, () => as(w.buyer, () => db.query("update public.pj_card_receipts set status = 'approved'")))).code).toBe(DENIED);
      // Begona: holat bo'sh, navbat yopiq, Storage obyekt ko'rinmaydi.
      expect(await state(w.stranger, project)).toBeNull();
      expect(await queue(w.stranger)).toEqual([]);
      expect(await queue(w.expert)).toEqual([]);
      expect(await visibleReceipt(w.stranger, receipt.path)).toBe(0);
      expect(await visibleReceipt(w.expert, receipt.path)).toBe(0);
      expect(await visibleReceipt(w.author, receipt.path)).toBe(0);
      // Egasi va Admin ko'radi.
      expect(await visibleReceipt(w.buyer, receipt.path)).toBe(1);
      expect(await visibleReceipt(w.admin, receipt.path)).toBe(1);
      // Foydalanuvchi Storage'ga o'zi yoza olmaydi (faqat server).
      const direct = await expectFailure(db, () =>
        as(w.buyer, () => db.query("insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)", [RECEIPTS, `${w.buyer}/x/y.png`, w.buyer])),
      );
      expect(direct.code).toBe(DENIED);
      // Holat javobida fayl yo'li, AI xulosasi va karta yo'q.
      const mine = await state(w.buyer, project);
      expect(JSON.stringify(mine)).not.toContain(receipt.path);
      expect(mine).not.toHaveProperty('receipt.ai_result');
    });

    it('tasdiqsiz yuklab olish yo‘q; chek muddati o‘tgach o‘chirish navbatiga tushadi (yozuv qoladi)', async () => {
      const w = await world();
      const { project, fileId } = await publish(w);
      await cardMode(true);
      const receipt = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(receipt.id, goodAi());
      expect((await expectFailure(db, () => download(w.buyer, fileId))).hint).toBe('payment');
      await approve(w.admin, receipt.id);
      const due = () => service(() => db.query<{ object_path: string }>('select object_path from public.pj_card_receipts_purge_due()'));
      expect(await due()).toEqual([]);
      await db.query("update public.pj_card_receipts set reviewed_at = now() - interval '181 days' where id = $1", [receipt.id]);
      expect(await due()).toEqual([{ object_path: receipt.path }]);
      // Batafsil (o'chirish, belgilash, qayta urinish): card-receipt-purge.test.ts.
      expect((await receiptRow(receipt.id)).purged_at).toBeNull();
      expect((await expectFailure(db, () => as(w.admin, () => db.query('select * from public.pj_card_receipts_purge_due()'))))).toMatchObject({ code: DENIED });
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('[maxfiylik] hisob anonimlashtirilganda va rad etish sababi (20261215100000)', () => {
    const anonymize = (userId: string) => service(() => db.query('select public.anonymize_profile($1)', [userId]));
    const dueIds = () => service(() => db.query<{ id: string }>('select id from public.pj_card_receipts_purge_due()').then((r) => r.map((x) => x.id).sort()));
    const mark = (ids: string[]) => service(() => db.query<{ id: string }>('select * from public.pj_card_receipts_purge_mark($1::uuid[])', [ids]));

    it('faol chek bekor qilinadi, ochiq buyurtma yopiladi, cheklar darhol o‘chirish navbatiga tushadi; boshqalarniki tegilmaydi', async () => {
      const w = await world();
      const { project } = await publish(w);
      const { project: project2 } = await publish(w, 'Ikkinchi qo‘llanma');
      await cardMode(true);
      const order = await openOrder(w.buyer, project);
      const rejected = await submitReceipt(w.buyer, order.id);
      await aiResult(rejected.id, goodAi());
      await reject(w.admin, rejected.id);
      const active = await submitReceipt(w.buyer, order.id);
      await aiResult(active.id, goodAi({ txn_id: 'TXN-555666777' }));
      const other = await submitReceipt(w.stranger, (await openOrder(w.stranger, project2)).id);
      await aiResult(other.id, goodAi({ txn_id: 'TXN-888999000' }));
      await approve(w.admin, other.id, 'TXN-888999000');
      expect(await dueIds()).toEqual([]);

      await anonymize(w.buyer);
      expect(await receiptRow(active.id)).toMatchObject({ status: 'cancelled', reviewed_by: null, reject_reason: null, purged_at: null });
      expect((await receiptRow(active.id)).reviewed_at).not.toBeNull();
      expect(await receiptRow(rejected.id)).toMatchObject({ status: 'rejected', purged_at: null });
      expect(await receiptRow(other.id)).toMatchObject({ status: 'approved' });
      expect(await db.query('select status from public.pj_orders where id = $1', [order.id])).toEqual([{ status: 'cancelled' }]);
      // Anonim hisob cheklari 180 kunni kutmaydi; boshqa foydalanuvchining yangi cheki navbatda emas.
      expect(await dueIds()).toEqual([active.id, rejected.id].sort());
      // Fayl hali Storage'da — belgi qo'yilmaydi (o'chirish runner'da: card-receipt-purge.test.ts).
      expect(await mark([active.id, rejected.id])).toEqual([]);
      // Audit: faqat sonlar.
      const rows = await db.query<{ metadata: unknown }>("select metadata from public.audit_logs where action = 'payments.account_deleted' order by created_at desc limit 1");
      expect(rows.map((r) => r.metadata)).toEqual([{ receipts_cancelled: 1, orders_cancelled: 1 }]);
      // Bekor qilingan chekni Admin endi tasdiqlay yoki rad eta olmaydi; navbatda «cancelled» holati bilan ko'rinadi.
      expect((await expectFailure(db, () => approve(w.admin, active.id, 'TXN-555666777'))).hint).toBe('status');
      expect((await queue(w.admin, 'cancelled')).map((r) => r.id)).toEqual([active.id]);
    });

    it('Admin bildirishnomalarida anonimlashtirilgan foydalanuvchi ismi qolmaydi; boshqalarniki o‘zgarmaydi', async () => {
      const w = await world();
      const note = (actor: string, name: string) =>
        db.query(
          `insert into public.notifications (recipient_id, kind, entity_type, entity_id, link, actor_id, metadata)
           values ($1, 'payments.receipt_submitted', 'card_receipt', $2, '/projects/payments/receipts', $3, $4::jsonb)`,
          [w.admin, randomUUID(), actor, JSON.stringify({ user_name: name, project_title: 'Qo‘llanma', amount_uzs: 10000 })],
        );
      await note(w.buyer, 'Elyor Xaridorov');
      await note(w.stranger, 'Sardor Begona');
      await anonymize(w.buyer);
      const rows = await db.query<{ actor_id: string; metadata: Record<string, unknown> }>(
        "select actor_id, metadata from public.notifications where kind = 'payments.receipt_submitted' order by actor_id = $1 desc",
        [w.buyer],
      );
      expect(rows).toEqual([
        { actor_id: w.buyer, metadata: { project_title: 'Qo‘llanma', amount_uzs: 10000 } },
        { actor_id: w.stranger, metadata: { user_name: 'Sardor Begona', project_title: 'Qo‘llanma', amount_uzs: 10000 } },
      ]);
      expect(JSON.stringify(await db.query('select metadata from public.notifications'))).not.toContain('Elyor');
    });

    it('rad etish sababida karta, telefon, email yoki @foydalanuvchi bo‘lsa rad etiladi; auditda sabab matni yo‘q', async () => {
      const w = await world();
      const { project } = await publish(w);
      await cardMode(true);
      const receipt = await submitReceipt(w.buyer, (await openOrder(w.buyer, project)).id);
      await aiResult(receipt.id, goodAi());
      for (const reason of [
        'Pul 4111 1111 1111 1111 kartadan kelgan',
        'Pul 4111111111111111 kartadan kelgan',
        'Qo‘ng‘iroq qiling: +998 90 000 00 00',
        'Qo‘ng‘iroq qiling: 998900000000',
        'Qo‘ng‘iroq qiling: 90 000-00-00',
        'Yozing: sinov@pilla.test',
        'Telegram: @pilla_test_user',
      ]) {
        expect(await expectFailure(db, () => reject(w.admin, receipt.id, reason))).toMatchObject({ code: '22023', hint: 'reasonPersonal' });
      }
      const reason = 'Summa 1 000 so‘m, buyurtma 10 000 so‘m. Tranzaksiya 123456789012 boshqa to‘lovga tegishli (2026-12-08).';
      await reject(w.admin, receipt.id, reason);
      expect(await receiptRow(receipt.id)).toMatchObject({ status: 'rejected', reject_reason: reason });
      const [row] = await db.query<{ metadata: Record<string, unknown> }>("select metadata from public.audit_logs where action = 'payments.receipt_rejected' order by created_at desc limit 1");
      expect(row!.metadata).toMatchObject({ reason_length: reason.length });
      expect(row!.metadata).not.toHaveProperty('reason');
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('migratsiyani qaytarish', () => {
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
           where n.nspname in ('public', 'private') and (p.proname like 'pj\\_card%' or p.proname in ('pj_set_card_payments', 'pj_can_read_receipt', 'pj_project_title', 'pj_person_name'))
         union all select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'pj\\_card%'
         union all select policyname::text from pg_policies where schemaname = 'storage' and policyname like 'payment\\_receipts%'
         union all select id from storage.buckets where id = 'payment-receipts'
         union all select code from public.permissions where code = 'payments.manage'
         union all select column_name::text from information_schema.columns where table_schema = 'private' and table_name = 'pj_settings' and column_name = 'card_payments_enabled'
         order by 1`,
      );

    it('rollback faqat karta to‘lovi obyektlarini olib tashlaydi; migratsiya qayta qo‘llanadi', async () => {
      const before = (await leftovers()).length;
      expect(before).toBeGreaterThan(15);
      // Keyingi migratsiya (avtomatik o'chirish, 20261214100000) avval qaytariladi.
      for (const statement of statements('../rollback/20261215100000_card_receipt_privacy.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261214100000_card_receipt_purge.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261213100000_card_payments.down.sql')) await db.query(statement);
      expect(await leftovers()).toEqual([]);
      expect(await db.query("select count(*)::int as n from pg_proc where proname = 'pj_create_order'")).toEqual([{ n: 1 }]);
      for (const statement of statements('../migrations/20261213100000_card_payments.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261214100000_card_receipt_purge.sql')) await db.query(statement);
      for (const statement of statements('../migrations/20261215100000_card_receipt_privacy.sql')) await db.query(statement);
      expect((await leftovers()).length).toBe(before);
    });

    it('karta buyurtmasi yoki chek fayli bo‘lsa rollback to‘xtaydi (moliyaviy yozuv yo‘qolmaydi)', async () => {
      const w = await world();
      const { project } = await publish(w);
      await cardMode(true);
      await openOrder(w.buyer, project);
      for (const statement of statements('../rollback/20261215100000_card_receipt_privacy.down.sql')) await db.query(statement);
      for (const statement of statements('../rollback/20261214100000_card_receipt_purge.down.sql')) await db.query(statement);
      const failure = await expectFailure(db, async () => {
        for (const statement of statements('../rollback/20261213100000_card_payments.down.sql')) await db.query(statement);
      });
      expect(failure.message).toMatch(/card orders exist/);
    });
  });
});
