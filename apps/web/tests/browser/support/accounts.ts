import { apiConfig, type ApiConfig, createAuthAccount, removeTestAccounts, request } from "@pilla/supabase/test-support/api";
import { authIdentifier } from "@pilla/shared";
import { randomBytes } from "node:crypto";
import pg from "pg";

/**
 * Brauzer testlari uchun baza yordamchilari: Admin qarorini taqlid qilish (Admin bo'limi hali yo'q) va
 * sinov hisoblarini tozalash. Admin qarori bazadagi haqiqiy funksiya orqali, Admin nomidan va ikki
 * bosqichli kirishdan o'tgan seans sifatida chaqiriladi — ilova bajaradigan yo'lning aynan o'zi.
 */
export class TestAccounts {
  readonly suffix = randomBytes(4).toString("hex");
  private readonly startedAt = new Date();
  readonly password = `Kitob-${randomBytes(9).toString("base64url")}`;
  private readonly usernames = new Set<string>();
  private readonly extraIds: string[] = [];
  private adminId = "";
  private counter = 0;

  private constructor(
    private readonly api: ApiConfig,
    private readonly database: pg.Client,
  ) {}

  static async connect(): Promise<TestAccounts> {
    const api = apiConfig();
    if (!api) throw new Error("Brauzer testlari uchun Supabase muhit o'zgaruvchilari kerak (supabase/README.md)");
    const database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();
    return new TestAccounts(api, database);
  }

  /** Tekshiruv va tozalash uchun to'g'ridan-to'g'ri SQL (faqat test yaratgan ma'lumotlarga). */
  async query<T extends object>(sql: string, params: unknown[] = []): Promise<T[]> {
    const { rows } = await this.database.query(sql, params);
    return rows as T[];
  }

  /** Testga yangi, takrorlanmaydigan foydalanuvchi nomi. */
  username(label: string): string {
    const username = `br_${label}_${this.suffix}`;
    this.usernames.add(username);
    return username;
  }

  /** Ilova o'zi yaratgan foydalanuvchi nomi (masalan, Admin ochgan hisob): tozalashga qo'shiladi. */
  track(username: string): void {
    this.usernames.add(username);
  }

  /** Takrorlanmaydigan telefon raqami. */
  phone(): string {
    this.counter += 1;
    return `+99899${String(Number.parseInt(this.suffix.slice(0, 5), 16) % 100_000).padStart(5, "0")}${String(this.counter).padStart(2, "0")}`;
  }

  /** Faol Admin hisobi (birinchi chaqiruvda yaratiladi); uning foydalanuvchi nomi qaytadi. */
  async admin(): Promise<string> {
    const username = `br_admin_${this.suffix}`;
    if (this.adminId) return username;
    this.adminId = await createAuthAccount(this.api, authIdentifier(username), this.password);
    this.extraIds.push(this.adminId);
    await this.database.query(
      "insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Sinov', 'Admin')",
      [this.adminId, username, this.phone()],
    );
    await this.database.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [this.adminId]);
    return username;
  }

  /** Faol foydalanuvchi: Auth hisobi va faol profil (ro'yxatdan o'tish va Admin qarori bu testlarning mavzusi emas). */
  async activeUser(label: string): Promise<string> {
    const username = this.username(label);
    const id = await createAuthAccount(this.api, authIdentifier(username), this.password);
    await this.database.query(
      "insert into public.profiles (id, username, phone, status, first_name, last_name) values ($1, $2, $3, 'active', 'Aziza', 'Karimova')",
      [id, username, this.phone()],
    );
    return username;
  }

  /** Profilga tasdiqlangan email yozadi (email orqali tiklash testlari uchun; `email()` manzili bilan). */
  async setVerifiedEmail(username: string, email: string): Promise<void> {
    const userId = await this.userId(username);
    await this.database.query("update public.profiles set email = $2, email_verified_at = now() where id = $1", [userId, email]);
  }

  /**
   * Bazadagi `staff_mfa_required` bayrog'i (butun sinov bazasi uchun umumiy). Testlar ketma-ket ishlaydi (workers: 1);
   * yoqqan test uni albatta qaytarib o'chiradi.
   */
  async setStaffMfaRequired(enabled: boolean): Promise<void> {
    await this.database.query("update private.security_flags set enabled = $1 where name = 'staff_mfa_required'", [enabled]);
  }

  /** Admin nomidan (aal2 seans) parolni tiklash kodi: ilova bajaradigan yo'lning aynan o'zi. */
  async recoveryCode(username: string): Promise<string> {
    await this.admin();
    const userId = await this.userId(username);
    await this.database.query("begin");
    try {
      await this.database.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: this.adminId, role: "authenticated", aal: "aal2" }),
      ]);
      await this.database.query("set local role authenticated");
      const { rows } = await this.database.query<{ code: string }>("select public.create_recovery_code($1::uuid) as code", [userId]);
      await this.database.query("commit");
      return rows[0]!.code;
    } catch (error) {
      await this.database.query("rollback");
      throw error;
    }
  }

  /** Profilsiz Auth hisobi: ro'yxatdan o'tish yarim yo'lda uzilgan holat (ariza yo'q). Foydalanuvchi nomi qaytadi. */
  async authOnly(label: string): Promise<string> {
    const username = this.username(label);
    await createAuthAccount(this.api, authIdentifier(username), this.password);
    return username;
  }

  /**
   * Auth hisobini o'chiradi (faqat profilsiz hisob: profil Auth'ga RESTRICT bilan bog'langan). Brauzerdagi token
   * imzosi hali to'g'ri, lekin Auth foydalanuvchini tanimaydi — boshqa muhitdan qolgan seans bilan bir xil holat.
   */
  async deleteAuthUser(username: string): Promise<void> {
    const id = await this.userId(username);
    const response = await request(this.api, `/auth/v1/admin/users/${id}`, { method: "DELETE", key: this.api.secretKey });
    if (response.status !== 200) throw new Error(`Auth hisobi o'chirilmadi: ${response.status}`);
  }

  async userId(username: string): Promise<string> {
    const { rows } = await this.database.query<{ id: string }>("select id::text from auth.users where email = $1", [
      authIdentifier(username),
    ]);
    if (!rows[0]) throw new Error(`hisob topilmadi: ${username}`);
    return rows[0].id;
  }

  /** Admin qarori: tasdiqlash, rad etish yoki qo'shimcha ma'lumot so'rash. */
  async review(username: string, decision: "approved" | "rejected" | "info_requested", reason?: string): Promise<void> {
    await this.admin();
    const profileId = await this.userId(username);
    await this.database.query("begin");
    try {
      await this.database.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: this.adminId, role: "authenticated", aal: "aal2" }),
      ]);
      await this.database.query("set local role authenticated");
      await this.database.query("select public.review_registration($1::uuid, $2::public.registration_decision, $3)", [
        profileId,
        decision,
        reason ?? null,
      ]);
      await this.database.query("commit");
    } catch (error) {
      await this.database.query("rollback");
      throw error;
    }
  }

  async status(username: string): Promise<string | undefined> {
    const { rows } = await this.database.query<{ status: string }>(
      "select p.status::text from public.profiles p join auth.users u on u.id = p.id where u.email = $1",
      [authIdentifier(username)],
    );
    return rows[0]?.status;
  }

  /** Shu ishga tushirishga xos email (ro'yxatdan o'tish email kodi uchun): `br-<nom>-<qo'shimcha>@pilla.test`. */
  email(label: string): string {
    return `br-${label}-${this.suffix}@pilla.test`;
  }

  /** Profildagi email va u tasdiqlanganmi. */
  async profileEmail(username: string): Promise<{ email: string | null; verified: boolean } | undefined> {
    const rows = await this.query<{ email: string | null; verified: boolean }>(
      "select p.email, p.email_verified_at is not null as verified from public.profiles p join auth.users u on u.id = p.id where u.email = $1",
      [authIdentifier(username)],
    );
    return rows[0];
  }

  /** Testlar yaratgan barcha hisoblarni izsiz o'chiradi. */
  async cleanup(): Promise<void> {
    try {
      const { rows } = await this.database.query<{ id: string }>("select id::text from auth.users where email = any($1::text[])", [
        [...this.usernames].map(authIdentifier),
      ]);
      const ids = [...new Set([...rows.map((row) => row.id), ...this.extraIds])];
      // Tiklash kodlari hisoblarga tashqi kalit bilan bog'langan: avval ular (faqat shu testlar yaratganlari).
      await this.database.query("delete from private.recovery_codes where user_id = any($1::uuid[]) or created_by = any($1::uuid[])", [ids]);
      await removeTestAccounts(this.database, this.api, ids);
      // Shu ishga tushirishning email kodlari (`email()` manzillari).
      await this.database.query("delete from private.signup_email_codes where email like $1", [`%-${this.suffix}@pilla.test`]);
    } finally {
      try {
        // Urinishlar hisoblagichi: shu testlar davomida ochilgan oynalar (eng uzun oyna — bir soat).
        await this.database.query("delete from private.rate_limits where window_start >= $1::timestamptz - interval '1 hour'", [
          this.startedAt.toISOString(),
        ]);
      } finally {
        await this.database.end();
      }
    }
  }
}
