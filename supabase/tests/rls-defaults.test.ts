import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  asRole,
  createProfile,
  createTestDatabase,
  expectFailure,
  SQLSTATE,
  type TestDatabase,
} from './support/database.js';

/**
 * Standart himoya (docs/DATABASE_SCHEMA.md §1): har bir jadvalda RLS yoqilgan; siyosat va aniq
 * GRANT berilmaguncha jadval API rollari uchun yopiq.
 *
 * Bu testlar yangi jadval qo'shilganda ham ishlaydi: `public` sxemasidagi har bir jadvalni tekshiradi.
 */
/**
 * API rollariga jadval va ko'rinish darajasida berilgan barcha huquqlar (alifbo tartibida).
 * Yangi GRANT qo'shilganda shu ro'yxat ham yangilanadi — ko'rib chiqish paytida huquq o'zgarishi ko'zga tashlanadi.
 */
const EXPECTED_TABLE_GRANTS = [
  // Muassasalar ro'yxati ro'yxatdan o'tish formasida kirmagan foydalanuvchiga ko'rsatiladi.
  'anon: SELECT on institutions',
  'authenticated: SELECT on assigned_students',
  'authenticated: SELECT on audit_logs',
  'authenticated: SELECT on audit_logs_masked',
  // Ichki chat: suhbat egasi o'zinikini, Admin (messages.admin) hammasini o'qiydi (RLS); yozish — ch_* funksiyalari.
  'authenticated: SELECT on ch_files',
  'authenticated: SELECT on ch_messages',
  'authenticated: SELECT on ch_reads',
  'authenticated: SELECT on ch_threads',
  'authenticated: SELECT on expert_assignments',
  // I moduli: muallif o'z rejalarini, Admin yoki biriktirilgan Expert topshirilganlarini o'qiydi (RLS); yozish — il_* funksiyalari.
  'authenticated: SELECT on il_lesson_files',
  'authenticated: SELECT on il_lesson_versions',
  'authenticated: SELECT on il_lessons',
  'authenticated: SELECT on institutions',
  // L moduli: nashr qilingan ma'ruza va mashqlar (tahrirlovchiga qoralamalar ham), o'z javoblari (RLS); kalitlar jadvaliga huquq yo'q.
  'authenticated: SELECT on lg_attempts',
  // L-1 yozma javob: o'qish RLS bilan (talaba — o'zi, Expert — biriktirilganlar, Admin); yozish — funksiyalar.
  'authenticated: SELECT on lg_essay_tasks',
  'authenticated: SELECT on lg_essays',
  'authenticated: SELECT on lg_lecture_progress',
  'authenticated: SELECT on lg_lectures',
  'authenticated: SELECT on lg_media',
  // L-1 bo'limlari (D-76): faol bo'limlar — faol foydalanuvchilarga, arxivdagilari — muharrirga (RLS).
  'authenticated: SELECT on lg_sections',
  // L-2: sinovlar — nashr qilingani (tahrirlovchiga hammasi), o'z urinishlari va javoblari (RLS).
  'authenticated: SELECT on lg_test_items',
  'authenticated: SELECT on lg_tests',
  'authenticated: SELECT on my_registration_reviews',
  // Bildirishnomalar: foydalanuvchi faqat o'zinikini o'qiydi (RLS); yozish — audit triggeri, o'qildi belgisi — funksiya.
  'authenticated: SELECT on notifications',
  'authenticated: SELECT on permissions',
  // L-2 moduli (Loyihalar): o'qish RLS bilan, yozish faqat pj_* funksiyalari orqali; to'lov jadvallari — o'zi va payments.read.
  'authenticated: SELECT on pj_competition_entries',
  'authenticated: SELECT on pj_competitions',
  'authenticated: SELECT on pj_downloads',
  'authenticated: SELECT on pj_entitlements',
  'authenticated: SELECT on pj_evaluations',
  'authenticated: SELECT on pj_events',
  'authenticated: SELECT on pj_files',
  'authenticated: SELECT on pj_license_consents',
  'authenticated: SELECT on pj_members',
  'authenticated: SELECT on pj_orders',
  'authenticated: SELECT on pj_payment_events',
  'authenticated: SELECT on pj_projects',
  'authenticated: SELECT on pj_version_authors',
  'authenticated: SELECT on pj_version_files',
  'authenticated: SELECT on pj_versions',
  // P moduli (Pedagogik kuzatuv): o'qish RLS bilan, yozish faqat po_* funksiyalari orqali.
  'authenticated: SELECT on po_lessons',
  'authenticated: SELECT on po_maps',
  'authenticated: SELECT on po_notes',
  'authenticated: SELECT on po_observations',
  'authenticated: SELECT on po_reviews',
  'authenticated: SELECT on po_rubrics',
  'authenticated: SELECT on po_submissions',
  // Admin portfoliosi: jadvalni faqat Admin o'qiydi (RLS); ochiq sahifa published_portfolio_achievements() orqali.
  'authenticated: SELECT on portfolio_achievements',
  // A moduli (Amaliyot): o'qish RLS bilan (talaba — o'zi, rahbar — o'z talabalari, Admin — hammasi); yozish faqat pp_* funksiyalari orqali.
  'authenticated: SELECT on pp_ai_feedback',
  'authenticated: SELECT on pp_assessments',
  'authenticated: SELECT on pp_attachments',
  'authenticated: SELECT on pp_comments',
  'authenticated: SELECT on pp_enrollments',
  'authenticated: SELECT on pp_entries',
  'authenticated: SELECT on pp_events',
  'authenticated: SELECT on pp_files',
  'authenticated: SELECT on pp_lessons',
  'authenticated: SELECT on pp_periods',
  'authenticated: SELECT on pp_places',
  'authenticated: SELECT on pp_portfolio_items',
  'authenticated: SELECT on pp_report_versions',
  'authenticated: SELECT on pp_reports',
  'authenticated: SELECT on pp_rubrics',
  'authenticated: SELECT on pp_submissions',
  'authenticated: SELECT on pp_tasks',
  'authenticated: SELECT on profiles',
  'authenticated: SELECT on profiles_masked',
  'authenticated: SELECT on registration_reviews',
  'authenticated: SELECT on role_permissions',
  'authenticated: SELECT on roles',
  'authenticated: SELECT on school_evaluations',
  'authenticated: SELECT on security_events',
  'authenticated: SELECT on security_events_masked',
  'authenticated: SELECT on sensitive_access_grants',
  'authenticated: SELECT on user_roles',
];

/**
 * API rollari chaqira oladigan `public` funksiyalar: har biri REST API manziliga aylanadi.
 * Ko'rinish: rol, funksiya nomi va argument turlari.
 */
const EXPECTED_FUNCTION_GRANTS = [
  'anon: health()',
  // Admin portfoliosining ochiq sahifasi: faqat e'lon qilingan yutuqlar, xavfsiz ustunlar.
  'anon: published_portfolio_achievements()',
  'authenticated: admin_analytics(date, date, text, jsonb)',
  'authenticated: admin_create_account(uuid, text, text, text, text, text, text, text)',
  'authenticated: admin_end_user_sessions(uuid)',
  'authenticated: admin_overview()',
  'authenticated: admin_set_test_account(uuid, boolean)',
  'authenticated: anonymize_profile(uuid)',
  'authenticated: assign_expert(uuid, uuid, text, text)',
  'authenticated: can_manage_users()',
  'authenticated: ch_can_upload(uuid, bigint)',
  'authenticated: ch_file_for_download(uuid)',
  'authenticated: ch_hidden_messages(uuid, integer)',
  'authenticated: ch_hide_message(uuid, text)',
  'authenticated: ch_mark_read(uuid)',
  'authenticated: ch_read_receipt(uuid)',
  'authenticated: ch_send(uuid, text, uuid)',
  'authenticated: ch_set_status(uuid, text)',
  'authenticated: ch_start_thread(text, text, uuid, uuid)',
  'authenticated: ch_threads_list(text, integer, integer, text)',
  'authenticated: ch_unread_count()',
  'authenticated: complete_portfolio_previews(uuid, uuid, integer)',
  'authenticated: create_institution(jsonb)',
  'authenticated: create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint, text, integer)',
  'authenticated: create_recovery_code(uuid)',
  'authenticated: delete_portfolio_achievement(uuid)',
  'authenticated: end_my_other_sessions()',
  'authenticated: end_my_session(uuid)',
  'authenticated: fail_portfolio_previews(uuid, uuid, text)',
  'authenticated: grant_role(uuid, text)',
  'authenticated: grant_sensitive_access(uuid, uuid, text, integer)',
  'authenticated: health()',
  'authenticated: il_add_file(uuid, uuid, text, text)',
  'authenticated: il_can_upload(uuid, bigint)',
  'authenticated: il_delete_lesson(uuid)',
  'authenticated: il_file_for_download(uuid)',
  'authenticated: il_remove_file(uuid)',
  'authenticated: il_review_lesson(uuid, text, text)',
  'authenticated: il_save_lesson(uuid, integer, text, integer, text[], text, text, text[], jsonb, jsonb)',
  'authenticated: il_submit_lesson(uuid, integer)',
  'authenticated: lg_admin_overview()',
  'authenticated: lg_answer(uuid, jsonb)',
  'authenticated: lg_delete_essay_task(uuid)',
  'authenticated: lg_delete_exercise(uuid)',
  'authenticated: lg_delete_lecture(uuid)',
  'authenticated: lg_delete_media(uuid)',
  'authenticated: lg_delete_section(text)',
  'authenticated: lg_delete_test(uuid)',
  'authenticated: lg_essay_queue(text, integer, uuid)',
  'authenticated: lg_exercise_explanation(uuid)',
  'authenticated: lg_exercise_key(uuid)',
  'authenticated: lg_mark_lecture(uuid, boolean)',
  // Yozuv variantlari (20261211100000): avtomatik qoralamani «ko'rib chiqildi» deb belgilash — faqat muharrir.
  'authenticated: lg_mark_variant_manual(text, uuid)',
  'authenticated: lg_media_reserve(uuid, text, bigint)',
  'authenticated: lg_mistakes(text)',
  'authenticated: lg_my_attempts(text)',
  'authenticated: lg_progress(text)',
  'authenticated: lg_reorder(text, text[])',
  'authenticated: lg_restore_revision(text, uuid, integer, integer)',
  'authenticated: lg_review_essay(uuid, text, text)',
  'authenticated: lg_revision_history(text, uuid, integer)',
  'authenticated: lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer, text, uuid, text)',
  'authenticated: lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text, text, uuid, text)',
  'authenticated: lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid, text, uuid, text)',
  'authenticated: lg_save_section(text, jsonb, jsonb, integer, boolean)',
  'authenticated: lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text, text, uuid, text)',
  'authenticated: lg_save_test_answer(uuid, uuid, jsonb)',
  // Yozuvlar qamrovi (har bir lotin asl nusxa uchun kirill / yangi lotin varianti) — faqat muharrir.
  'authenticated: lg_script_coverage()',
  'authenticated: lg_sections_manage()',
  'authenticated: lg_set_essay_task_status(uuid, text)',
  'authenticated: lg_set_exercise_status(uuid, text)',
  'authenticated: lg_set_expert_review(text, uuid, boolean)',
  'authenticated: lg_set_lecture_status(uuid, text)',
  'authenticated: lg_set_section_status(text, text)',
  'authenticated: lg_set_test_status(uuid, text)',
  'authenticated: lg_start_test(uuid)',
  'authenticated: lg_submit_essay(uuid, text)',
  'authenticated: lg_submit_test(uuid, jsonb)',
  'authenticated: lg_test_attempt(uuid)',
  'authenticated: lg_test_stats(uuid)',
  'authenticated: lg_tests_overview(text)',
  'authenticated: lg_topics(text)',
  'authenticated: lg_update_media(uuid, text, text)',
  'authenticated: list_my_security_events(integer)',
  'authenticated: list_my_sessions()',
  'authenticated: my_mfa_recovery_codes_remaining()',
  // Bosh sahifa progressi: faqat o'z sonlari, faol + MFA.
  'authenticated: my_progress()',
  'authenticated: notifications_list(integer, uuid)',
  'authenticated: notifications_mark_read(uuid)',
  'authenticated: notifications_unread_count()',
  'authenticated: pj_add_file(uuid, uuid, text, text)',
  'authenticated: pj_admin_overview()',
  'authenticated: pj_admin_projects(text, text, text)',
  'authenticated: pj_can_upload(uuid)',
  'authenticated: pj_cancel_order(uuid)',
  // L-2 karta to'lovi: buyurtma va o'z holati (foydalanuvchi); navbat, fayl, qaror (Admin — funksiya ichida ruxsat).
  'authenticated: pj_card_order_open(uuid, text)',
  'authenticated: pj_card_payment_state(uuid)',
  'authenticated: pj_card_payments_enabled()',
  'authenticated: pj_card_receipt_approve(uuid, text, boolean)',
  'authenticated: pj_card_receipt_file(uuid)',
  'authenticated: pj_card_receipt_reject(uuid, text)',
  'authenticated: pj_card_receipts_admin(text, uuid)',
  'authenticated: pj_catalog(text, text)',
  'authenticated: pj_catalog_project(uuid)',
  'authenticated: pj_competition_entries_list(uuid)',
  'authenticated: pj_create_order(uuid, text, text)',
  'authenticated: pj_decide_version(uuid, text, text)',
  'authenticated: pj_delete_project(uuid)',
  'authenticated: pj_enter_competition(uuid, uuid)',
  'authenticated: pj_evaluate(uuid, text, text, date)',
  'authenticated: pj_file_for_download(uuid)',
  'authenticated: pj_give_consent(uuid)',
  'authenticated: pj_history(uuid)',
  'authenticated: pj_invite_member(uuid, text)',
  'authenticated: pj_leave_project(uuid)',
  'authenticated: pj_my_orders()',
  'authenticated: pj_payment_orders(text, boolean)',
  'authenticated: pj_payment_overview()',
  'authenticated: pj_people(uuid)',
  // L-2: Admin sinov buyurtmasini qaytaradi (payments.read + projects.moderate; haqiqiy to'lov — faqat service_role).
  'authenticated: pj_refund_test_order(uuid)',
  'authenticated: pj_remove_file(uuid)',
  'authenticated: pj_remove_member(uuid, uuid)',
  'authenticated: pj_respond_invitation(uuid, boolean)',
  'authenticated: pj_save_competition(uuid, integer, text, text, text[], date, date)',
  'authenticated: pj_save_project(uuid, integer, text, text, text, text, boolean)',
  'authenticated: pj_set_competition_status(uuid, text)',
  'authenticated: pj_set_contribution(uuid, text)',
  'authenticated: pj_set_entry_result(uuid, smallint, text)',
  'authenticated: pj_set_listing(uuid, boolean)',
  'authenticated: pj_set_settings(boolean, bigint, integer, text)',
  'authenticated: pj_settings()',
  'authenticated: pj_submit_project(uuid, integer, text)',
  'authenticated: pj_withdraw_entry(uuid)',
  'authenticated: pj_withdraw_submission(uuid)',
  'authenticated: po_add_note(uuid, integer, text, text)',
  'authenticated: po_attach_lesson_media(uuid, text, text, bigint, integer)',
  'authenticated: po_create_map_version(text, jsonb, jsonb)',
  'authenticated: po_create_rubric_version(text, jsonb, jsonb)',
  'authenticated: po_delete_note(uuid)',
  'authenticated: po_media_orphans(integer)',
  'authenticated: po_observation_missing(uuid)',
  'authenticated: po_record_media_cleanup(text[])',
  'authenticated: po_review_counts()',
  'authenticated: po_review_queue(text, timestamp with time zone, uuid, integer)',
  'authenticated: po_review_submission(uuid, jsonb, text, text, text, text)',
  'authenticated: po_save_lesson(uuid, text, text, integer, text, text, text, text, text, uuid, uuid, integer)',
  'authenticated: po_save_observation(uuid, jsonb, integer, integer)',
  'authenticated: po_save_position(uuid, integer)',
  'authenticated: po_set_lesson_consent(uuid, boolean)',
  'authenticated: po_set_lesson_minors(uuid, boolean)',
  'authenticated: po_set_lesson_status(uuid, text)',
  'authenticated: po_set_map_status(uuid, text, text)',
  'authenticated: po_set_rubric_status(uuid, text, text)',
  'authenticated: po_start_observation(uuid)',
  'authenticated: po_statistics()',
  'authenticated: po_submission_student(uuid)',
  'authenticated: po_submit_observation(uuid)',
  'authenticated: po_update_map_draft(uuid, jsonb, jsonb)',
  'authenticated: po_update_note(uuid, integer, text, text)',
  'authenticated: po_update_rubric_draft(uuid, jsonb, jsonb)',
  'authenticated: pp_add_comment(uuid, text, uuid, text, text)',
  'authenticated: pp_add_file(uuid, uuid, text, text, text, boolean)',
  'authenticated: pp_approve_rubric(uuid, text)',
  'authenticated: pp_attach(text, uuid, uuid)',
  'authenticated: pp_can_upload(uuid, boolean, bigint)',
  'authenticated: pp_confirm_assessment(uuid, integer, text, text)',
  'authenticated: pp_delete_draft(text, uuid)',
  'authenticated: pp_detach(text, uuid, uuid)',
  'authenticated: pp_enroll_group(uuid, uuid, smallint, text, text, uuid, uuid)',
  'authenticated: pp_enroll_student(uuid, text, uuid, text, text, text, text, text, uuid)',
  'authenticated: pp_enrollment_card(uuid)',
  'authenticated: pp_experts()',
  'authenticated: pp_flag_file(uuid, boolean, text)',
  'authenticated: pp_module_items(uuid)',
  'authenticated: pp_move_portfolio_item(uuid, integer)',
  'authenticated: pp_my_export()',
  'authenticated: pp_progress(uuid)',
  'authenticated: pp_remove_file(uuid)',
  'authenticated: pp_retire_rubric(uuid)',
  'authenticated: pp_review(text, uuid, integer, text, text)',
  'authenticated: pp_review_queue(uuid)',
  'authenticated: pp_save_assessment(uuid, integer, uuid, jsonb, jsonb, text, text)',
  'authenticated: pp_save_entry(uuid, uuid, integer, date, text, text, text, text, text)',
  'authenticated: pp_save_lesson(uuid, uuid, integer, text, date, text, text, text, text, text, text, text, uuid)',
  'authenticated: pp_save_period(uuid, integer, text, text, date, date, smallint[], uuid, jsonb)',
  'authenticated: pp_save_place(uuid, text, text, text, text, boolean)',
  'authenticated: pp_save_portfolio_item(uuid, uuid, integer, text, uuid, text, text, text)',
  'authenticated: pp_save_report(uuid, integer, jsonb)',
  'authenticated: pp_save_rubric(uuid, text, jsonb, jsonb)',
  'authenticated: pp_save_submission(uuid, integer, text)',
  'authenticated: pp_save_task(uuid, uuid, text, text, text, date, boolean, text)',
  'authenticated: pp_set_period_status(uuid, text)',
  'authenticated: pp_set_settings(boolean, boolean, bigint, bigint, integer)',
  'authenticated: pp_settings()',
  'authenticated: pp_stats(uuid, boolean)',
  'authenticated: pp_submit(text, uuid, integer)',
  'authenticated: pp_submit_assessment(uuid, integer)',
  'authenticated: pp_update_enrollment(uuid, integer, uuid, text, text, text, text, text, uuid, text)',
  'authenticated: pp_update_file(uuid, text, boolean)',
  'authenticated: practice_document_upload_status()',
  'authenticated: published_portfolio_achievements()',
  'authenticated: read_sensitive_profile(uuid)',
  'authenticated: replace_portfolio_original(uuid, uuid, text, bigint)',
  'authenticated: restart_portfolio_previews(uuid)',
  'authenticated: resubmit_registration(text, text, text, text, uuid, text, text, text, smallint, text, date, text, text)',
  'authenticated: review_registration(uuid, registration_decision, text)',
  'authenticated: review_school_evaluation(uuid, text, text)',
  'authenticated: revoke_expert_assignment(uuid)',
  'authenticated: revoke_role(uuid, text)',
  'authenticated: revoke_sensitive_access(uuid)',
  'authenticated: set_institution_archived(uuid, boolean)',
  'authenticated: set_portfolio_achievement_status(uuid, text)',
  'authenticated: set_portfolio_rotation(uuid, integer)',
  'authenticated: set_practice_document_settings(boolean, bigint, integer)',
  'authenticated: set_profile_blocked(uuid, boolean, text)',
  'authenticated: set_video_upload_settings(boolean, bigint, integer, bigint)',
  // Xodimlar uchun TOTP majburiyligi bayrog'i (UI sozlashga yo'naltiradi; himoya — private.mfa_satisfied()).
  'authenticated: staff_mfa_required()',
  'authenticated: submit_school_evaluation(text, text, text, bigint)',
  'authenticated: update_institution(uuid, jsonb)',
  'authenticated: update_portfolio_achievement(uuid, text, text, text, date, text, integer, text)',
  'authenticated: video_upload_status()',
  'service_role: anonymize_profile(uuid)',
  'service_role: bootstrap_admin(uuid, text, text, text, text)',
  // Ichki chat: server tekshirgan faylni xabar sifatida qo'shish — faqat server.
  'service_role: ch_attach_file(uuid, text, text, text, text, bigint, uuid, text)',
  'service_role: confirm_email(text)',
  'service_role: consume_email_recovery(text)',
  'service_role: consume_mfa_recovery_code(uuid, text)',
  'service_role: consume_recovery_code(text, text)',
  'service_role: create_registration(uuid, text, text, text, text, text, uuid, text, text, text, smallint, text, date, text, text, text, text, text, text)',
  // Email tiklash havolasi: token amal qilsa username (yangi parolni tokenni yoqmasdan tekshirish uchun).
  'service_role: email_recovery_username(text)',
  'service_role: email_token_valid(text, text)',
  'service_role: health()',
  'service_role: il_register_upload(uuid, text, text, text, bigint)',
  'service_role: issue_email_recovery(text)',
  'service_role: issue_email_verification(uuid)',
  'service_role: issue_mfa_recovery_codes(uuid)',
  // L-1: server tekshirgan mavzu materialini ro'yxatga olish — faqat server.
  'service_role: lg_attach_media(text, text, text, text, text, bigint)',
  'service_role: orphan_auth_user_id(text)',
  // L-2: to'lovni tasdiqlash, sinov to'lovi, qaytarish va sinov rejimi — faqat server.
  // L-2 karta to'lovi: chekni qayd etish, AI dastlabki natijasi, muddati o'tgan fayllar va yoqish — faqat server.
  'service_role: pj_card_receipt_ai_result(uuid, jsonb)',
  'service_role: pj_card_receipt_register(uuid, uuid, text, text, text, bigint)',
  'service_role: pj_card_receipts_purge_due(uuid, integer)',
  'service_role: pj_card_receipts_purge_failed(uuid[], text)',
  'service_role: pj_card_receipts_purge_mark(uuid[])',
  'service_role: pj_payment_confirm(uuid, text, text, integer, text)',
  'service_role: pj_payment_refund(uuid)',
  'service_role: pj_register_upload(uuid, text, text, text, bigint)',
  'service_role: pj_set_card_payments(boolean)',
  'service_role: pj_set_payment_test_mode(boolean)',
  'service_role: pj_test_payment_complete(uuid, uuid, text)',
  'service_role: pp_can_upload(uuid, boolean, bigint)',
  'service_role: pp_record_ai_feedback(uuid, uuid, text, uuid, text, text, text, text, jsonb)',
  'service_role: pp_register_upload(uuid, text, text, text, bigint)',
  'service_role: purge_security_events(interval)',
  'service_role: rate_limit_hit(text, integer, integer)',
  'service_role: record_security_event(uuid, text, text, text, text, jsonb)',
  'service_role: register_device(uuid, text, text, text)',
  'service_role: revoke_user_sessions(uuid)',
  'service_role: set_staff_mfa_required(boolean)',
  // Ro'yxatdan o'tishda email kodi va chiptasi — faqat server.
  'service_role: signup_email_issue(text)',
  'service_role: signup_email_verify(text, text)',
  'service_role: signup_ticket_email(text)',
  'service_role: staff_mfa_required()',
  'service_role: username_available(text)',
];

describe('standart himoya: RLS va ruxsatlar', () => {
  let db: TestDatabase;

  beforeAll(async () => {
    db = await createTestDatabase();
  });
  afterAll(async () => {
    await db.close();
  });
  beforeEach(() => db.begin());
  afterEach(() => db.rollback());

  it('public sxemasidagi har bir jadvalda RLS yoqilgan', async () => {
    const rows = await db.query<{ table_name: string; rls: boolean }>(
      `select c.relname as table_name, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname`,
    );
    expect(rows.map((row) => row.table_name)).toEqual(
      expect.arrayContaining([
        'audit_logs',
        'expert_assignments',
        'institutions',
        'permissions',
        'profiles',
        'registration_reviews',
        'role_permissions',
        'roles',
        'school_evaluations',
        'security_events',
        'sensitive_access_grants',
        'user_roles',
      ]),
    );
    expect(rows.filter((row) => !row.rls)).toEqual([]);
  });

  it("public sxemasidagi har bir ko'rinishda security_barrier yoqilgan", async () => {
    // Ko'rinishlar egasi nomidan o'qiydi (RLS'ni chetlab o'tadi) va kirishni WHERE sharti bilan cheklaydi.
    // security_barrier'siz foydalanuvchi sharti shu shartdan oldin bajarilib, yashirin qatorlarni oshkor qilishi mumkin.
    const rows = await db.query<{ view_name: string }>(
      `select c.relname::text as view_name
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'v'
         and not coalesce(c.reloptions, '{}') @> array['security_barrier=true']
       order by 1`,
    );
    expect(rows).toEqual([]);
    const views = await db.query<{ view_name: string }>(
      `select c.relname::text as view_name from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'v' order by 1`,
    );
    expect(views.map((row) => row.view_name)).toEqual(['assigned_students', 'audit_logs_masked', 'my_registration_reviews', 'profiles_masked', 'security_events_masked']);
  });

  it("API rollarining jadval va ko'rinishlardagi huquqlari aynan kutilgan ro'yxatga teng (D-30, K-11)", async () => {
    // Supabase standart holatda API rollariga TRUNCATE, REFERENCES, TRIGGER va MAINTAIN huquqlarini beradi;
    // ular birinchi migratsiyada olib tashlangan. Bundan keyin har bir huquq migratsiyada aniq GRANT bilan
    // beriladi va shu ro'yxatga qo'shiladi. Ro'yxatdan tashqari har qanday huquq testni yiqitadi.
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s on %s', r.rolname, p.privilege, c.relname) as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']) as p(privilege)
       where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
         and has_table_privilege(r.rolname, c.oid, p.privilege)
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual(EXPECTED_TABLE_GRANTS);
  });

  it("ustun darajasidagi huquqlar aynan kutilgan ro'yxatga teng: foydalanuvchi faqat til va mavzuni o'zgartiradi; mashq izohi o'qilmaydi", async () => {
    // Jadval darajasida berilmagan, lekin alohida ustunlarga berilgan huquqlar.
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s (%s) on %s', r.rolname, p.privilege, a.attname, c.relname) as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) as p(privilege)
       where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
         and not has_table_privilege(r.rolname, c.oid, p.privilege)
         and has_column_privilege(r.rolname, c.oid, a.attnum, p.privilege)
       order by 1`,
    );
    // Tartib ahamiyatsiz (guruhlab yozilgan) — JS'da saralab solishtiriladi.
    expect(rows.map((row) => row.grant).sort()).toEqual([
      // L-3: mashq izohidan (`explanation`) boshqa ustunlar — izoh faqat funksiyalar orqali.
      'authenticated: SELECT (audience) on lg_exercises',
      'authenticated: SELECT (code) on lg_exercises',
      'authenticated: SELECT (created_at) on lg_exercises',
      'authenticated: SELECT (created_by) on lg_exercises',
      'authenticated: SELECT (difficulty) on lg_exercises',
      'authenticated: SELECT (expert_reviewed_at) on lg_exercises',
      'authenticated: SELECT (expert_reviewed_by) on lg_exercises',
      'authenticated: SELECT (first_published_at) on lg_exercises',
      'authenticated: SELECT (id) on lg_exercises',
      'authenticated: SELECT (kind) on lg_exercises',
      'authenticated: SELECT (lecture_id) on lg_exercises',
      'authenticated: SELECT (options) on lg_exercises',
      'authenticated: SELECT (origin) on lg_exercises',
      'authenticated: SELECT (position) on lg_exercises',
      'authenticated: SELECT (prompt) on lg_exercises',
      'authenticated: SELECT (published_at) on lg_exercises',
      'authenticated: SELECT (published_by) on lg_exercises',
      'authenticated: SELECT (revision) on lg_exercises',
      'authenticated: SELECT (script) on lg_exercises',
      'authenticated: SELECT (section) on lg_exercises',
      'authenticated: SELECT (source_ref) on lg_exercises',
      'authenticated: SELECT (source_type) on lg_exercises',
      'authenticated: SELECT (status) on lg_exercises',
      'authenticated: SELECT (updated_at) on lg_exercises',
      'authenticated: SELECT (updated_by) on lg_exercises',
      'authenticated: SELECT (variant_of) on lg_exercises',
      // L-3: sinov javobi va urinish — natija ustunlarisiz (`correct`, `score`, `total`): yashirin natija faqat funksiyalar orqali niqoblanib beriladi.
      'authenticated: SELECT (answer) on lg_test_answers',
      'authenticated: SELECT (attempt_id) on lg_test_answers',
      'authenticated: SELECT (exercise_id) on lg_test_answers',
      'authenticated: SELECT (updated_at) on lg_test_answers',
      'authenticated: SELECT (deadline) on lg_test_attempts',
      'authenticated: SELECT (id) on lg_test_attempts',
      'authenticated: SELECT (started_at) on lg_test_attempts',
      'authenticated: SELECT (status) on lg_test_attempts',
      'authenticated: SELECT (student_id) on lg_test_attempts',
      'authenticated: SELECT (submitted_at) on lg_test_attempts',
      'authenticated: SELECT (test_id) on lg_test_attempts',
      'authenticated: UPDATE (locale) on profiles',
      'authenticated: UPDATE (theme) on profiles',
    ].sort());
  });

  it("anon faqat muassasalar ro'yxatini o'qiydi; service_role ga jadval va ko'rinishlarda hech qanday huquq berilmagan", async () => {
    expect(EXPECTED_TABLE_GRANTS.filter((grant) => grant.startsWith('anon: '))).toEqual(['anon: SELECT on institutions']);
    expect(EXPECTED_TABLE_GRANTS.filter((grant) => grant.startsWith('service_role: '))).toEqual([]);
    expect(EXPECTED_TABLE_GRANTS.filter((grant) => !/^(anon|authenticated|service_role): /.test(grant))).toEqual([]);
  });

  it("API rollariga faqat o'qish huquqi berilgan: yozish amallari funksiyalar orqali (D-46)", async () => {
    expect(EXPECTED_TABLE_GRANTS.filter((grant) => !/^[a-z_]+: SELECT on /.test(grant))).toEqual([]);
  });

  it("API rollarida hech qaysi ketma-ketlikka avtomatik huquq yo'q", async () => {
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s on %s', r.rolname, p.privilege, c.relname) as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) as p(privilege)
       where n.nspname = 'public' and c.relkind = 'S'
         and has_sequence_privilege(r.rolname, c.oid, p.privilege)
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual([]);
  });

  it("API rollari chaqira oladigan public funksiyalar aynan kutilgan ro'yxatga teng", async () => {
    // `public` sxemasidagi funksiya REST API orqali chaqiriladigan manzilga aylanadi (/rest/v1/rpc/<nom>).
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s(%s)', r.rolname, p.proname, oidvectortypes(p.proargtypes)) as grant
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       where n.nspname = 'public' and has_function_privilege(r.rolname, p.oid, 'EXECUTE')
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual(EXPECTED_FUNCTION_GRANTS);
  });

  it("kirmagan foydalanuvchi (anon) faqat salomatlik funksiyasini va Admin portfoliosining ochiq ro'yxatini chaqira oladi", async () => {
    // Ochiq ro'yxat — egasining qarori (2026-12-01): portfolio yutuqlari hammaga ko'rinadi, faqat e'lon qilinganlari.
    expect(EXPECTED_FUNCTION_GRANTS.filter((grant) => grant.startsWith('anon: '))).toEqual(['anon: health()', 'anon: published_portfolio_achievements()']);
  });

  it("private sxemasidagi funksiyalardan API rollari faqat ruxsat tekshiruvchilarini bajara oladi", async () => {
    // Bu ikkisi siyosat va ko'rinishlar ichida so'rov egasi nomidan bajariladi. Qolgan yordamchilar
    // (audit, qulf, Admin sanog'i) faqat SECURITY DEFINER funksiyalar ichidan chaqiriladi.
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s(%s)', r.rolname, p.proname, oidvectortypes(p.proargtypes)) as grant
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       where n.nspname = 'private' and has_function_privilege(r.rolname, p.oid, 'EXECUTE')
         and p.proname not in ('uuidv7', 'set_updated_at', 'forbid_mutation')
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual([
      // Admin portfoliosi rasmlari: e'lon qilinganlik tekshiruvi Storage siyosatida anon nomidan ham bajariladi.
      'anon: portfolio_preview_public(text)',
      'authenticated: can_manage_portfolio()',
      'authenticated: can_review_practice_object(text)',
      'authenticated: ch_can_read(uuid)',
      'authenticated: ch_file_hidden(uuid)',
      'authenticated: ch_is_admin()',
      'authenticated: has_permission(text, permission_scope)',
      // I moduli: ko'rib chiquvchi tekshiruvi RLS siyosatida so'rov egasi nomidan bajariladi.
      'authenticated: il_can_read_object(text)',
      'authenticated: il_can_review(uuid)',
      'authenticated: il_can_see_lesson(uuid)',
      'authenticated: is_active()',
      'authenticated: is_active_mfa()',
      'authenticated: is_assigned_expert(uuid, text)',
      // L moduli: tahrirlovchi tekshiruvi RLS siyosatida so'rov egasi nomidan bajariladi.
      'authenticated: lg_can_edit()',
      'authenticated: lg_can_review_essay(uuid)',
      // L-2 moduli: RLS va Storage siyosatlari ichida so'rov egasi nomidan bajariladi.
      'authenticated: pj_can_moderate()',
      'authenticated: pj_can_read_object(text)',
      // L-2 karta to'lovi: chek faylini o'qish (Storage siyosati) — egasi yoki to'lovlarni ko'radigan Admin.
      'authenticated: pj_can_read_receipt(text)',
      'authenticated: pj_can_see(uuid)',
      'authenticated: pj_can_see_version(uuid)',
      'authenticated: pj_is_member(uuid)',
      'authenticated: pj_object_deletable(text)',
      // P moduli: RLS siyosatlari va Storage siyosatlari ichida so'rov egasi nomidan bajariladi.
      'authenticated: po_archived_lesson_visible(uuid)',
      'authenticated: po_can_edit()',
      'authenticated: po_can_read_observation(uuid)',
      'authenticated: po_can_review(uuid)',
      'authenticated: po_map_in_readable_submission(uuid)',
      'authenticated: po_media_deletable(text)',
      'authenticated: po_media_lesson(text)',
      'authenticated: po_media_readable(text)',
      'authenticated: po_media_writable(text)',
      'authenticated: po_rubric_in_readable_submission(uuid)',
      'authenticated: portfolio_preview_public(text)',
      'authenticated: pp_assessment_confirmed(uuid)',
      'authenticated: pp_can_manage()',
      'authenticated: pp_can_read_object(text)',
      'authenticated: pp_can_review(uuid)',
      'authenticated: pp_can_see(uuid)',
      'authenticated: pp_can_see_file(uuid)',
      'authenticated: pp_can_see_period(uuid)',
      'authenticated: pp_event_visible(uuid, text, text, uuid)',
      'authenticated: pp_is_owner(uuid)',
      'authenticated: pp_is_practice_expert()',
      'authenticated: pp_is_supervisor(uuid)',
      'authenticated: pp_object_deletable(text)',
      'authenticated: pp_report_enrollment(uuid)',
      'authenticated: pp_work_visible(text, uuid)',
      'authenticated: practice_object_unreferenced(text)',
      'authenticated: practice_quota_ok(uuid)',
      'authenticated: practice_uploads_allowed()',
      'authenticated: video_quota_ok(uuid)',
      'authenticated: video_uploads_allowed()',
      'service_role: has_permission(text, permission_scope)',
      'service_role: is_active()',
    ]);
  });

  it("private sxemasidagi jadvallarda API rollarining hech qanday huquqi yo'q", async () => {
    const rows = await db.query<{ grant: string }>(
      `select format('%s: %s on %s', r.rolname, p.privilege, c.relname) as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated', 'service_role')) r
       cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) as p(privilege)
       where n.nspname = 'private' and c.relkind in ('r', 'p', 'v', 'm')
         and has_table_privilege(r.rolname, c.oid, p.privilege)
       order by 1`,
    );
    expect(rows.map((row) => row.grant)).toEqual([]);
    const tables = await db.query<{ table_name: string; rls: boolean }>(
      `select c.relname::text as table_name, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'private' and c.relkind in ('r', 'p') order by 1`,
    );
    expect(tables).toEqual([
      { table_name: 'analytics_activity_days', rls: true },
      { table_name: 'analytics_rollup_state', rls: true },
      { table_name: 'ch_uploads', rls: true },
      { table_name: 'email_tokens', rls: true },
      { table_name: 'il_uploads', rls: true },
      { table_name: 'known_devices', rls: true },
      { table_name: 'lg_media_uploads', rls: true },
      { table_name: 'mfa_recovery_codes', rls: true },
      { table_name: 'pj_card_receipt_purge_failures', rls: true },
      { table_name: 'pj_settings', rls: true },
      { table_name: 'pj_uploads', rls: true },
      { table_name: 'pp_settings', rls: true },
      { table_name: 'pp_uploads', rls: true },
      { table_name: 'practice_document_settings', rls: true },
      { table_name: 'rate_limits', rls: true },
      { table_name: 'recovery_codes', rls: true },
      { table_name: 'security_flags', rls: true },
      { table_name: 'signup_email_codes', rls: true },
      { table_name: 'video_upload_settings', rls: true },
    ]);
  });

  it("API rollari private sxemasiga kira olmaydi: undagi funksiyani nomi bilan chaqirib bo'lmaydi", async () => {
    for (const role of ['anon', 'authenticated', 'service_role'] as const) {
      const failure = await expectFailure(db, () =>
        asRole(db, { role }, () => db.query("select private.has_permission('users.read', 'all')")),
      );
      expect(failure.code, role).toBe(SQLSTATE.insufficientPrivilege);
    }
  });

  it.each(['anon', 'authenticated', 'service_role'] as const)(
    "salomatlik funksiyasini %s roli chaqira oladi va u doim 'ok' qaytaradi",
    async (role) => {
      const rows = await asRole(db, { role }, () => db.query<{ health: string }>('select public.health() as health'));
      expect(rows).toEqual([{ health: 'ok' }]);
    },
  );

  it.each(['anon', 'authenticated'])("%s roli jadvalni tozalay olmaydi (TRUNCATE RLS'ga bo'ysunmaydi)", async (role) => {
    await db.query(`set local role ${role}`);
    for (const table of ['profiles', 'roles', 'permissions', 'role_permissions', 'user_roles', 'institutions', 'registration_reviews', 'security_events', 'sensitive_access_grants', 'expert_assignments', 'school_evaluations']) {
      const failure = await expectFailure(db, () => db.query(`truncate public.${table} cascade`));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    }
  });

  it("anonim so'rov (anon) muassasalar ro'yxatidan boshqa hech qaysi jadval va ko'rinishni o'qiy olmaydi", async () => {
    await createProfile(db);
    await db.query('set local role anon');
    for (const table of [
      'profiles',
      'roles',
      'permissions',
      'role_permissions',
      'user_roles',
      'audit_logs',
      'registration_reviews',
      'my_registration_reviews',
      'profiles_masked',
      'audit_logs_masked',
      'security_events',
      'security_events_masked',
      'sensitive_access_grants',
      'expert_assignments',
      'assigned_students',
      'school_evaluations',
    ]) {
      const failure = await expectFailure(db, () => db.query(`select 1 from public.${table} limit 1`));
      expect(failure.code).toBe(SQLSTATE.insufficientPrivilege);
    }
  });

  it("anonim so'rov profil yarata olmaydi va audit jurnaliga yoza olmaydi", async () => {
    await db.query('set local role anon');
    const profile = await expectFailure(db, () =>
      db.query("insert into public.profiles (id, username, phone) values (gen_random_uuid(), 'begona', '+998901234567')"),
    );
    expect(profile.code).toBe(SQLSTATE.insufficientPrivilege);
    const audit = await expectFailure(db, () => db.query("insert into public.audit_logs (action) values ('auth.login')"));
    expect(audit.code).toBe(SQLSTATE.insufficientPrivilege);
  });
});
