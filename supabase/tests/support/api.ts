import { createHmac } from 'node:crypto';
import type pg from 'pg';
import { assertSafeTestTarget } from './target-guard.js';

/**
 * Ishlab turgan Supabase to'plamiga HTTP so'rovlar (REST API va Auth) — faqat to'liq yo'lda.
 *
 * Sozlama muhitdan olinadi (`supabase status -o env` beradigan qiymatlar). Berilmagan bo'lsa
 * `apiConfig()` `null` qaytaradi va API testlari o'tkazib yuboriladi: jarayon ichidagi bazada
 * REST API yo'q.
 */
export interface ApiConfig {
  url: string;
  /** Brauzerga beriladigan ochiq kalit. */
  publicKey: string;
  /** Faqat serverda turadigan maxfiy kalit. */
  secretKey: string;
}

export function apiConfig(): ApiConfig | null {
  // Asosiy yoki tashqi bazaga yozuvchi testlar boshlanmaydi (fail-closed, target-guard.ts).
  assertSafeTestTarget();
  const url = process.env.SUPABASE_API_URL;
  const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publicKey || !secretKey || !process.env.SUPABASE_DB_URL) return null;
  return { url, publicKey, secretKey };
}

export interface ApiResponse<T = unknown> {
  status: number;
  body: T;
}

export interface RequestOptions {
  method?: string;
  /** `apikey` sarlavhasi; ko'rsatilmasa ochiq kalit. */
  key?: string;
  /** Foydalanuvchi tokeni; ko'rsatilmasa kalitning o'zi yuboriladi (kalit egasi nomidan so'rov). */
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function request<T = unknown>(
  config: ApiConfig,
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const key = options.key ?? config.publicKey;
  const response = await fetch(`${config.url}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${options.token ?? key}`,
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body: body as T };
}

/** RFC 6238 (TOTP, HMAC-SHA1, 30 soniya, 6 raqam): ikki bosqichli kirishdan haqiqatan o'tish uchun. */
export function totp(base32Secret: string, time = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of base32Secret.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  }
  const bytes = (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30_000)));
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

/** Supabase Auth'da foydalanuvchi yaratadi (maxfiy kalit bilan — server bajaradigan ish). Kalitini qaytaradi. */
export async function createAuthAccount(config: ApiConfig, email: string, password: string): Promise<string> {
  const response = await request<{ id?: string; msg?: string }>(config, '/auth/v1/admin/users', {
    method: 'POST',
    key: config.secretKey,
    body: { email, password, email_confirm: true },
  });
  if (response.status !== 200 || !response.body.id) {
    throw new Error(`Auth foydalanuvchisi yaratilmadi (${email}): ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.id;
}

/** Parol bilan kiradi va foydalanuvchi tokenini qaytaradi (aal1). */
export async function signIn(config: ApiConfig, email: string, password: string): Promise<string> {
  const response = await request<{ access_token?: string }>(config, '/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  });
  if (response.status !== 200 || !response.body.access_token) {
    throw new Error(`Kirish muvaffaqiyatsiz (${email}): ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.access_token;
}

/** TOTP omilini qo'shadi va tasdiqlaydi; ikki bosqichli kirishdan o'tgan (aal2) tokenni qaytaradi. */
export async function completeMfa(config: ApiConfig, token: string, label: string): Promise<string> {
  const enrolled = await request<{ id: string; totp: { secret: string } }>(config, '/auth/v1/factors', {
    method: 'POST',
    token,
    body: { factor_type: 'totp', friendly_name: label },
  });
  if (enrolled.status !== 200) throw new Error(`TOTP omili qo'shilmadi: ${enrolled.status} ${JSON.stringify(enrolled.body)}`);
  const challenge = await request<{ id: string }>(config, `/auth/v1/factors/${enrolled.body.id}/challenge`, {
    method: 'POST',
    token,
  });
  if (challenge.status !== 200) throw new Error(`TOTP so'rovi yaratilmadi: ${challenge.status}`);
  const verified = await request<{ access_token: string }>(config, `/auth/v1/factors/${enrolled.body.id}/verify`, {
    method: 'POST',
    token,
    body: { challenge_id: challenge.body.id, code: totp(enrolled.body.totp.secret) },
  });
  if (verified.status !== 200) throw new Error(`TOTP tasdiqlanmadi: ${verified.status} ${JSON.stringify(verified.body)}`);
  return verified.body.access_token;
}

/** Tozalash qadami: SQL va uning parametrlari ($1 — hisoblar ro'yxati). */
export interface CleanupStep {
  /**
   * Jadval (sxema bilan) yoki ustun (`sxema.jadval.ustun` — keyinroq qo'shilgan ustun uchun). Ixtiyoriy jadval yoki
   * ustun mavjud bo'lmasa qadam o'tkazib yuboriladi.
   */
  table: string;
  optional: boolean;
  sql: string;
  /** Faqat qo'shiladigan himoya triggerlari o'chiriladigan `public` jadvali. */
  guarded: boolean;
}

/** A: sinov hisoblariga bog'liq amaliyot biriktirishlari (tozalash va Storage fayllari uchun bitta ta'rif). */
/** Qadam obyekti bazada bormi: jadval (`sxema.jadval`) yoki ustun (`sxema.jadval.ustun`). Parametr: `$1` — `table`. */
export const CLEANUP_TARGET_EXISTS_SQL = `select case
    when split_part($1, '.', 3) = '' then to_regclass($1) is not null
    else exists (
      select 1 from information_schema.columns c
      where c.table_schema = split_part($1, '.', 1) and c.table_name = split_part($1, '.', 2) and c.column_name = split_part($1, '.', 3)
    )
  end as found`;

const CH_TEST_THREADS = `(select t.id from public.ch_threads t where t.owner_id = any($1::uuid[]) or t.created_by = any($1::uuid[]) or t.closed_by = any($1::uuid[]))`;
const PP_TEST_ENROLLMENTS = `(select e.id from public.pp_enrollments e where e.student_id = any($1::uuid[]) or e.created_by = any($1::uuid[]) or e.supervisor_id = any($1::uuid[]) or e.period_id in (select p.id from public.pp_periods p where p.created_by = any($1::uuid[])) or e.place_id in (select pl.id from public.pp_places pl where pl.created_by = any($1::uuid[])))`;

/**
 * Tozalash tartibi. Asosiy jadvallar majburiy; keyingi migratsiyalarda qo'shilgan jadvallar ixtiyoriy:
 * lokal bazada ularning migratsiyasi hali qo'llanmagan bo'lishi mumkin (bo'lmasa tozalash yiqilib, sinov hisoblari qolardi).
 */
export const CLEANUP_STEPS: readonly CleanupStep[] = [
  {
    table: 'public.audit_logs',
    optional: false,
    guarded: true,
    sql: `delete from public.audit_logs where actor_id = any($1::uuid[]) or (entity_type = 'profile' and entity_id = any($1::uuid[]::text[]))`,
  },
  { table: 'public.security_events', optional: true, guarded: true, sql: 'delete from public.security_events where user_id = any($1::uuid[])' },
  {
    table: 'public.sensitive_access_grants',
    optional: true,
    guarded: false,
    sql: 'delete from public.sensitive_access_grants where grantee_id = any($1::uuid[]) or subject_id = any($1::uuid[]) or granted_by = any($1::uuid[]) or revoked_by = any($1::uuid[])',
  },
  { table: 'private.email_tokens', optional: true, guarded: false, sql: 'delete from private.email_tokens where user_id = any($1::uuid[])' },
  { table: 'private.known_devices', optional: true, guarded: false, sql: 'delete from private.known_devices where user_id = any($1::uuid[])' },
  {
    table: 'private.recovery_codes',
    optional: true,
    guarded: false,
    sql: 'delete from private.recovery_codes where user_id = any($1::uuid[]) or created_by = any($1::uuid[])',
  },
  {
    table: 'public.expert_assignments',
    optional: true,
    guarded: false,
    sql: 'delete from public.expert_assignments where expert_id = any($1::uuid[]) or assigned_by = any($1::uuid[]) or revoked_by = any($1::uuid[])',
  },
  // I moduli: talaba rejalari va ko'rib chiquvchi belgisi (profilga bog'langan).
  // Versiyalar rejaga bog'langan (cascade); ko'rib chiquvchi belgisi profilga — avval shu.
  { table: 'public.il_lesson_versions', optional: true, guarded: false, sql: 'delete from public.il_lesson_versions where reviewed_by = any($1::uuid[])' },
  { table: 'public.il_lessons', optional: true, guarded: false, sql: 'delete from public.il_lessons where author_id = any($1::uuid[]) or reviewed_by = any($1::uuid[])' },
  // L moduli, sinovlar (L-2): javoblar → urinishlar → savollar → sinovlar (tashqi kalitlar tartibida).
  {
    table: 'public.lg_test_answers',
    optional: true,
    guarded: false,
    sql: 'delete from public.lg_test_answers where attempt_id in (select a.id from public.lg_test_attempts a where a.student_id = any($1::uuid[]) or a.test_id in (select t.id from public.lg_tests t where t.created_by = any($1::uuid[]) or t.updated_by = any($1::uuid[]) or t.published_by = any($1::uuid[]))) or exercise_id in (select id from public.lg_exercises where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[]))',
  },
  {
    table: 'public.lg_test_attempts',
    optional: true,
    guarded: false,
    sql: 'delete from public.lg_test_attempts where student_id = any($1::uuid[]) or test_id in (select t.id from public.lg_tests t where t.created_by = any($1::uuid[]) or t.updated_by = any($1::uuid[]) or t.published_by = any($1::uuid[]))',
  },
  {
    table: 'public.lg_test_items',
    optional: true,
    guarded: false,
    sql: 'delete from public.lg_test_items where test_id in (select t.id from public.lg_tests t where t.created_by = any($1::uuid[]) or t.updated_by = any($1::uuid[]) or t.published_by = any($1::uuid[])) or exercise_id in (select id from public.lg_exercises where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[]))',
  },
  { table: 'public.lg_tests', optional: true, guarded: false, sql: 'delete from public.lg_tests where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[])' },
  // L-3: o'qish progressi (talaba yoki ma'ruza muallifi bo'yicha).
  // L-1 ekspert ko'rigi belgisi: sinov Experti boshqalarning kontentiga qo'ygan belgi olib tashlanadi (kontent qoladi).
  { table: 'public.lg_lectures.expert_reviewed_by', optional: true, guarded: false, sql: 'update public.lg_lectures set expert_reviewed_by = null, expert_reviewed_at = null where expert_reviewed_by = any($1::uuid[])' },
  { table: 'public.lg_exercises.expert_reviewed_by', optional: true, guarded: false, sql: 'update public.lg_exercises set expert_reviewed_by = null, expert_reviewed_at = null where expert_reviewed_by = any($1::uuid[])' },
  { table: 'public.lg_tests.expert_reviewed_by', optional: true, guarded: false, sql: 'update public.lg_tests set expert_reviewed_by = null, expert_reviewed_at = null where expert_reviewed_by = any($1::uuid[])' },
  { table: 'public.lg_essay_tasks.expert_reviewed_by', optional: true, guarded: false, sql: 'update public.lg_essay_tasks set expert_reviewed_by = null, expert_reviewed_at = null where expert_reviewed_by = any($1::uuid[])' },
  // L-1 yozma javoblar: javoblar (talaba yoki ko'rib chiquvchi sinov hisobi, yoki sinov hisobi yaratgan topshiriqqa) → topshiriqlar.
  {
    table: 'public.lg_essays',
    optional: true,
    guarded: false,
    sql: 'delete from public.lg_essays where student_id = any($1::uuid[]) or reviewer_id = any($1::uuid[]) or task_id in (select t.id from public.lg_essay_tasks t where t.created_by = any($1::uuid[]) or t.updated_by = any($1::uuid[]) or t.published_by = any($1::uuid[]))',
  },
  { table: 'public.lg_essay_tasks', optional: true, guarded: false, sql: 'delete from public.lg_essay_tasks where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[])' },
  { table: 'public.lg_lecture_progress', optional: true, guarded: false, sql: 'delete from public.lg_lecture_progress where student_id = any($1::uuid[]) or lecture_id in (select id from public.lg_lectures where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[]))' },
  // L-1 mavzu materiallari: sinov muharriri yuklagan yoki sinov mavzusidagi materiallar va band qilingan yo'llar (Storage
  // obyektlari undan oldin Storage API orqali o'chiriladi — removeTestAccounts).
  { table: 'public.lg_media', optional: true, guarded: false, sql: 'delete from public.lg_media where uploaded_by = any($1::uuid[]) or lecture_id in (select id from public.lg_lectures where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[]))' },
  { table: 'private.lg_media_uploads', optional: true, guarded: false, sql: 'delete from private.lg_media_uploads where user_id = any($1::uuid[]) or lecture_id in (select id from public.lg_lectures where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[]))' },
  // L moduli: talaba javoblari, so'ng muallif/nashr qilgan profilga bog'langan ma'ruza va mashqlar (kalitlar cascade).
  { table: 'public.lg_attempts', optional: true, guarded: false, sql: 'delete from public.lg_attempts where student_id = any($1::uuid[]) or exercise_id in (select id from public.lg_exercises where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[]))' },
  { table: 'public.lg_exercises', optional: true, guarded: false, sql: 'delete from public.lg_exercises where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[])' },
  { table: 'public.lg_lectures', optional: true, guarded: false, sql: 'delete from public.lg_lectures where created_by = any($1::uuid[]) or updated_by = any($1::uuid[]) or published_by = any($1::uuid[])' },
  // L-1 bo'limlari: sinov Admini yaratgan bo'sh bo'lim o'chadi; boshqa bo'limlarda sinov hisobi izi tozalanadi.
  { table: 'public.lg_sections', optional: true, guarded: false, sql: "delete from public.lg_sections s where s.created_by = any($1::uuid[]) and not exists (select 1 from public.lg_lectures l where l.section = s.code) and not exists (select 1 from public.lg_exercises e where e.section = s.code) and not exists (select 1 from public.lg_tests t where t.section = s.code) and not exists (select 1 from public.lg_essay_tasks t where t.section = s.code)" },
  { table: 'public.lg_sections.created_by', optional: true, guarded: false, sql: 'update public.lg_sections set created_by = null where created_by = any($1::uuid[])' },
  { table: 'public.lg_sections.updated_by', optional: true, guarded: false, sql: 'update public.lg_sections set updated_by = null where updated_by = any($1::uuid[])' },
  // L-2 (Loyihalar): sinov hisoblarining loyihalari va ularga bog'liq hamma narsa (tashqi kalitlar tartibida).
  // Tarix va to'lov jadvallarida faqat qo'shiladigan himoya triggerlari bor — tozalash paytida o'chiriladi (guarded).
  { table: 'public.pj_downloads', optional: true, guarded: true, sql: 'delete from public.pj_downloads where user_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_entitlements', optional: true, guarded: true, sql: 'delete from public.pj_entitlements where user_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  // Karta orqali to'lov cheklari (yozuvni o'chirish triggeri bilan taqiqlangan — tozalashda trigger o'chiriladi).
  { table: 'public.pj_card_receipts', optional: true, guarded: true, sql: 'delete from public.pj_card_receipts where user_id = any($1::uuid[]) or reviewed_by = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[])) or order_id in (select id from public.pj_orders where user_id = any($1::uuid[]))' },
  { table: 'public.pj_payment_events', optional: true, guarded: true, sql: 'delete from public.pj_payment_events where actor_id = any($1::uuid[]) or order_id in (select id from public.pj_orders where user_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[])))' },
  { table: 'public.pj_orders', optional: true, guarded: true, sql: 'delete from public.pj_orders where user_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_competition_entries', optional: true, guarded: true, sql: 'delete from public.pj_competition_entries where entered_by = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[])) or competition_id in (select id from public.pj_competitions where created_by = any($1::uuid[]))' },
  { table: 'public.pj_competitions', optional: true, guarded: true, sql: 'delete from public.pj_competitions where created_by = any($1::uuid[])' },
  { table: 'public.pj_evaluations', optional: true, guarded: true, sql: 'delete from public.pj_evaluations where reviewer_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_version_files', optional: true, guarded: true, sql: 'delete from public.pj_version_files where version_id in (select id from public.pj_versions where project_id in (select id from public.pj_projects where owner_id = any($1::uuid[])))' },
  { table: 'public.pj_version_authors', optional: true, guarded: true, sql: 'delete from public.pj_version_authors where user_id = any($1::uuid[]) or version_id in (select id from public.pj_versions where project_id in (select id from public.pj_projects where owner_id = any($1::uuid[])))' },
  { table: 'public.pj_events', optional: true, guarded: true, sql: 'delete from public.pj_events where actor_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_versions', optional: true, guarded: true, sql: 'delete from public.pj_versions where project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_files', optional: true, guarded: true, sql: 'delete from public.pj_files where uploaded_by = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_license_consents', optional: true, guarded: true, sql: 'delete from public.pj_license_consents where user_id = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_members', optional: true, guarded: true, sql: 'delete from public.pj_members where user_id = any($1::uuid[]) or invited_by = any($1::uuid[]) or project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))' },
  { table: 'public.pj_projects', optional: true, guarded: true, sql: 'delete from public.pj_projects where owner_id = any($1::uuid[])' },
  // A (Amaliyot): sinov hisoblariga bog'liq biriktirishlar (talaba, rahbar, yaratgan Admin, sinov davri yoki joyi) va ularning
  // hamma ishlari (tashqi kalitlar tartibida). Tarix, izoh va ishlarda o'chirishni taqiqlovchi triggerlar bor (guarded).
  { table: 'public.pp_ai_feedback', optional: true, guarded: true, sql: `delete from public.pp_ai_feedback where requested_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_events', optional: true, guarded: true, sql: `delete from public.pp_events where actor_id = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS} or period_id in (select p.id from public.pp_periods p where p.created_by = any($1::uuid[]))` },
  { table: 'public.pp_assessments', optional: true, guarded: true, sql: `delete from public.pp_assessments where assessed_by = any($1::uuid[]) or confirmed_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS} or rubric_id in (select r.id from public.pp_rubrics r where r.created_by = any($1::uuid[]) or r.approved_by = any($1::uuid[]))` },
  { table: 'public.pp_report_versions', optional: true, guarded: true, sql: `delete from public.pp_report_versions where submitted_by = any($1::uuid[]) or decided_by = any($1::uuid[]) or report_id in (select r.id from public.pp_reports r where r.enrollment_id in ${PP_TEST_ENROLLMENTS})` },
  { table: 'public.pp_reports', optional: true, guarded: true, sql: `delete from public.pp_reports where enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_portfolio_items', optional: true, guarded: true, sql: `delete from public.pp_portfolio_items where decided_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_comments', optional: true, guarded: true, sql: `delete from public.pp_comments where author_id = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_attachments', optional: true, guarded: false, sql: `delete from public.pp_attachments where file_id in (select f.id from public.pp_files f where f.uploaded_by = any($1::uuid[]) or f.hidden_by = any($1::uuid[]) or f.removed_by = any($1::uuid[]) or f.enrollment_id in ${PP_TEST_ENROLLMENTS})` },
  { table: 'public.pp_files', optional: true, guarded: true, sql: `delete from public.pp_files where uploaded_by = any($1::uuid[]) or hidden_by = any($1::uuid[]) or removed_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_submissions', optional: true, guarded: true, sql: `delete from public.pp_submissions where decided_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS} or task_id in (select t.id from public.pp_tasks t where t.created_by = any($1::uuid[]) or t.period_id in (select p.id from public.pp_periods p where p.created_by = any($1::uuid[])))` },
  { table: 'public.pp_tasks', optional: true, guarded: false, sql: 'delete from public.pp_tasks where created_by = any($1::uuid[]) or period_id in (select p.id from public.pp_periods p where p.created_by = any($1::uuid[]))' },
  { table: 'public.pp_lessons', optional: true, guarded: true, sql: `delete from public.pp_lessons where decided_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_entries', optional: true, guarded: true, sql: `delete from public.pp_entries where decided_by = any($1::uuid[]) or enrollment_id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_enrollments', optional: true, guarded: true, sql: `delete from public.pp_enrollments where id in ${PP_TEST_ENROLLMENTS}` },
  { table: 'public.pp_periods', optional: true, guarded: true, sql: 'delete from public.pp_periods where created_by = any($1::uuid[])' },
  { table: 'public.pp_places', optional: true, guarded: false, sql: 'delete from public.pp_places where created_by = any($1::uuid[])' },
  { table: 'public.pp_rubrics', optional: true, guarded: true, sql: 'delete from public.pp_rubrics where created_by = any($1::uuid[]) or approved_by = any($1::uuid[])' },
  { table: 'private.pp_uploads', optional: true, guarded: false, sql: 'delete from private.pp_uploads where user_id = any($1::uuid[])' },
  {
    table: 'public.school_evaluations',
    optional: true,
    guarded: true,
    sql: 'delete from public.school_evaluations where student_id = any($1::uuid[]) or reviewed_by = any($1::uuid[])',
  },
  {
    table: 'public.registration_reviews',
    optional: false,
    guarded: true,
    sql: 'delete from public.registration_reviews where profile_id = any($1::uuid[]) or decided_by = any($1::uuid[])',
  },
  {
    table: 'public.user_roles',
    optional: false,
    guarded: true,
    sql: 'delete from public.user_roles where user_id = any($1::uuid[]) or granted_by = any($1::uuid[]) or revoked_by = any($1::uuid[])',
  },
  // P moduli: sinov hisoblarining kuzatuvlari (va ular yaratgan darslardagi barcha ishlar), darslari va versiyalari.
  {
    table: 'public.po_reviews',
    optional: true,
    guarded: false,
    sql: 'delete from public.po_reviews where reviewer_id = any($1::uuid[]) or submission_id in (select s.id from public.po_submissions s where s.observation_id in (select o.id from public.po_observations o join public.po_lessons l on l.id = o.lesson_id where o.student_id = any($1::uuid[]) or l.created_by = any($1::uuid[])))',
  },
  { table: 'public.po_submissions', optional: true, guarded: false, sql: 'delete from public.po_submissions where observation_id in (select o.id from public.po_observations o join public.po_lessons l on l.id = o.lesson_id where o.student_id = any($1::uuid[]) or l.created_by = any($1::uuid[]))' },
  { table: 'public.po_notes', optional: true, guarded: false, sql: 'delete from public.po_notes where observation_id in (select o.id from public.po_observations o join public.po_lessons l on l.id = o.lesson_id where o.student_id = any($1::uuid[]) or l.created_by = any($1::uuid[]))' },
  { table: 'public.po_observations', optional: true, guarded: false, sql: 'delete from public.po_observations where id in (select o.id from public.po_observations o join public.po_lessons l on l.id = o.lesson_id where o.student_id = any($1::uuid[]) or l.created_by = any($1::uuid[]))' },
  { table: 'public.po_lessons', optional: true, guarded: false, sql: 'delete from public.po_lessons where created_by = any($1::uuid[])' },
  {
    table: 'public.po_maps',
    optional: true,
    guarded: false,
    sql: 'delete from public.po_maps m where m.created_by = any($1::uuid[]) and not exists (select 1 from public.po_lessons l where l.map_id = m.id) and not exists (select 1 from public.po_submissions s where s.map_id = m.id)',
  },
  { table: 'public.po_maps', optional: true, guarded: false, sql: 'update public.po_maps set created_by = null where created_by = any($1::uuid[])' },
  { table: 'public.po_maps', optional: true, guarded: false, sql: 'update public.po_maps set approved_by = null where approved_by = any($1::uuid[])' },
  {
    table: 'public.po_rubrics',
    optional: true,
    guarded: false,
    sql: 'delete from public.po_rubrics r where r.created_by = any($1::uuid[]) and not exists (select 1 from public.po_lessons l where l.rubric_id = r.id) and not exists (select 1 from public.po_submissions s where s.rubric_id = r.id)',
  },
  { table: 'public.po_rubrics', optional: true, guarded: false, sql: 'update public.po_rubrics set created_by = null where created_by = any($1::uuid[])' },
  { table: 'public.po_rubrics', optional: true, guarded: false, sql: 'update public.po_rubrics set approved_by = null where approved_by = any($1::uuid[])' },
  // Ichki chat: sinov hisoblari egasi/ochuvchisi bo'lgan suhbatlar butunlay; boshqa suhbatlardagi ularning xabarlari va fayllari.
  { table: 'public.ch_reads', optional: true, guarded: false, sql: `delete from public.ch_reads where user_id = any($1::uuid[]) or thread_id in ${CH_TEST_THREADS}` },
  {
    table: 'public.ch_messages',
    optional: true,
    guarded: false,
    sql: `delete from public.ch_messages where thread_id in ${CH_TEST_THREADS} or author_id = any($1::uuid[]) or hidden_by = any($1::uuid[])`,
  },
  { table: 'public.ch_files', optional: true, guarded: false, sql: `delete from public.ch_files where thread_id in ${CH_TEST_THREADS} or uploaded_by = any($1::uuid[])` },
  { table: 'private.ch_uploads', optional: true, guarded: false, sql: 'delete from private.ch_uploads where user_id = any($1::uuid[])' },
  { table: 'public.ch_threads', optional: true, guarded: false, sql: `delete from public.ch_threads where id in ${CH_TEST_THREADS}` },
  // Bildirishnomalar: sinov hisobiga kelgan va sinov hisobi amalidan yaratilganlar (profil o'chishidan oldin).
  { table: 'public.notifications', optional: true, guarded: false, sql: 'delete from public.notifications where recipient_id = any($1::uuid[]) or actor_id = any($1::uuid[])' },
  { table: 'public.profiles', optional: false, guarded: true, sql: 'delete from public.profiles where id = any($1::uuid[])' },
];

/** Mavjud jadvallar bo'yicha bajariladigan qadamlar (majburiy jadval yo'q bo'lsa — xato). */
export function plannedCleanup(existing: ReadonlySet<string>): CleanupStep[] {
  return CLEANUP_STEPS.filter((step) => {
    if (existing.has(step.table)) return true;
    if (step.optional) return false;
    throw new Error(`Majburiy jadval topilmadi: ${step.table}`);
  });
}

/**
 * Sinov hisoblarini izsiz o'chiradi: audit yozuvlari, qarorlar, rollar, profillar va Auth hisoblari.
 *
 * Audit jurnali va qarorlar tarixi faqat qo'shiladigan jadvallar, "kamida bitta faol Admin" qoidasi esa
 * oxirgi Adminni olib tashlashga yo'l qo'ymaydi. Shuning uchun himoya triggerlari faqat shu tranzaksiya
 * ichida, jadval egasi nomidan o'chirib qo'yiladi va tranzaksiya oxirida qayta yoqiladi (xato bo'lsa
 * tranzaksiya bekor qilinadi — triggerlar yoqilgan holda qoladi). Ilova bunday qila olmaydi: API rollari
 * jadval egasi emas. Tashqi kalit cheklovlari o'chirilmaydi.
 */
export async function removeTestAccounts(database: pg.Client, config: ApiConfig, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const existing = new Set<string>();
  for (const step of CLEANUP_STEPS) {
    const { rows } = await database.query<{ found: boolean }>(CLEANUP_TARGET_EXISTS_SQL, [step.table]);
    if (rows[0]?.found) existing.add(step.table);
  }
  const steps = plannedCleanup(existing);
  // L-2: test loyihalarining Storage fayllari. Ular SQL bilan o'chirilmaydi (Storage `protect_delete`), faqat Storage API
  // orqali — aks holda fayllar yetim qoladi. Bazadagi yozuvlardan oldin, chunki yo'llar loyiha egasi orqali topiladi.
  if (existing.has('public.pj_projects')) {
    const { rows: objects } = await database.query<{ name: string }>(
      "select o.name from storage.objects o where o.bucket_id = 'project-files' and split_part(o.name, '/', 1) in (select id::text from public.pj_projects where owner_id = any($1::uuid[]))",
      [ids],
    );
    for (let index = 0; index < objects.length; index += 100) {
      const removed = await request(config, '/storage/v1/object/project-files', {
        method: 'DELETE',
        key: config.secretKey,
        body: { prefixes: objects.slice(index, index + 100).map((row) => row.name) },
      });
      if (removed.status !== 200) throw new Error(`project-files cleanup failed: ${removed.status}`);
    }
  }
  // Karta orqali to'lov cheklari (yo'l: <foydalanuvchi id>/<buyurtma id>/<id>.<kengaytma>) — Storage API orqali.
  if (existing.has('public.pj_card_receipts')) {
    const { rows: objects } = await database.query<{ name: string }>(
      "select o.name from storage.objects o where o.bucket_id = 'payment-receipts' and (split_part(o.name, '/', 1) = any($1::uuid[]::text[]) or o.name in (select r.object_path from public.pj_card_receipts r where r.project_id in (select id from public.pj_projects where owner_id = any($1::uuid[]))))",
      [ids],
    );
    for (let index = 0; index < objects.length; index += 100) {
      const removed = await request(config, '/storage/v1/object/payment-receipts', {
        method: 'DELETE',
        key: config.secretKey,
        body: { prefixes: objects.slice(index, index + 100).map((row) => row.name) },
      });
      if (removed.status !== 200) throw new Error(`payment-receipts cleanup failed: ${removed.status}`);
    }
  }
  // A: sinov biriktirishlarining Storage fayllari (yo'l: <biriktirish id>/<fayl id>.<kengaytma>) — xuddi L-2 kabi Storage API orqali.
  if (existing.has('public.pp_enrollments')) {
    const { rows: objects } = await database.query<{ name: string }>(
      `select o.name from storage.objects o where o.bucket_id = 'practice-files' and split_part(o.name, '/', 1) in (select t.id::text from ${PP_TEST_ENROLLMENTS} t)`,
      [ids],
    );
    for (let index = 0; index < objects.length; index += 100) {
      const removed = await request(config, '/storage/v1/object/practice-files', {
        method: 'DELETE',
        key: config.secretKey,
        body: { prefixes: objects.slice(index, index + 100).map((row) => row.name) },
      });
      if (removed.status !== 200) throw new Error(`practice-files cleanup failed: ${removed.status}`);
    }
  }
  // Ichki chat fayllari (yo'l: <suhbat id>/<fayl id>.<kengaytma>) — Storage API orqali.
  if (existing.has('public.ch_threads')) {
    const { rows: objects } = await database.query<{ name: string }>(
      `select o.name from storage.objects o where o.bucket_id = 'chat-files' and (split_part(o.name, '/', 1) in (select t.id::text from ${CH_TEST_THREADS} t) or o.name in (select u.object_path from private.ch_uploads u where u.user_id = any($1::uuid[])))`,
      [ids],
    );
    for (let index = 0; index < objects.length; index += 100) {
      const removed = await request(config, '/storage/v1/object/chat-files', {
        method: 'DELETE',
        key: config.secretKey,
        body: { prefixes: objects.slice(index, index + 100).map((row) => row.name) },
      });
      if (removed.status !== 200) throw new Error(`chat-files cleanup failed: ${removed.status}`);
    }
  }
  // L-1 mavzu materiallari (yo'l: <mavzu id>/<fayl id>.<kengaytma>) — Storage API orqali.
  if (existing.has('public.lg_media')) {
    const { rows: objects } = await database.query<{ name: string }>(
      `select o.name from storage.objects o where o.bucket_id = 'lg-media' and (
         o.name in (select m.object_path from public.lg_media m where m.uploaded_by = any($1::uuid[]))
         or split_part(o.name, '/', 1) in (select l.id::text from public.lg_lectures l where l.created_by = any($1::uuid[]) or l.updated_by = any($1::uuid[]) or l.published_by = any($1::uuid[]))
         or o.name in (select u.object_path from private.lg_media_uploads u where u.user_id = any($1::uuid[])))`,
      [ids],
    );
    for (let index = 0; index < objects.length; index += 100) {
      const removed = await request(config, '/storage/v1/object/lg-media', {
        method: 'DELETE',
        key: config.secretKey,
        body: { prefixes: objects.slice(index, index + 100).map((row) => row.name) },
      });
      if (removed.status !== 200) throw new Error(`lg-media cleanup failed: ${removed.status}`);
    }
  }
  await database.query('begin');
  try {
    for (const step of steps.filter((candidate) => candidate.guarded)) await database.query(`alter table ${step.table} disable trigger user`);
    for (const step of steps) await database.query(step.sql, [ids]);
    for (const step of steps.filter((candidate) => candidate.guarded)) await database.query(`alter table ${step.table} enable trigger user`);
    await database.query('commit');
  } catch (error) {
    await database.query('rollback');
    throw error;
  }
  for (const id of ids) {
    await request(config, `/auth/v1/admin/users/${id}`, { method: 'DELETE', key: config.secretKey });
  }
}
