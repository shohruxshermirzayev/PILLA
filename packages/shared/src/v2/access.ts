/**
 * 2-versiya rollari va ruxsatlari (docs/ROLE_PERMISSION_MATRIX.md).
 *
 * Bu fayl 2-versiya ruxsatlar ro'yxatining yagona manbai: Supabase bazasidagi `roles`,
 * `permissions` va `role_permissions` jadvallari migratsiya orqali shu ro'yxat bilan to'ldiriladi
 * (supabase/migrations) va test ikkalasi bir xilligini tekshiradi.
 *
 * 1-versiya ro'yxati (`../access.ts`) eski server (`apps/api`) olib tashlanmaguncha saqlanadi;
 * ikkalasi bir-biriga bog'liq emas.
 *
 * Bu yerda faqat hozirgacha qurilgan qismlar uchun kerakli kodlar bor. Matritsaning qolgan
 * kataklari uchun kodlar tegishli funksiya quriladigan bosqichda, migratsiya bilan birga qo'shiladi.
 */

export const ROLES = ['student', 'expert', 'tech_admin', 'admin'] as const;
export type RoleCode = (typeof ROLES)[number];

/**
 * Ruxsat nimaga taalluqli:
 * - `own` — o'ziniki;
 * - `assigned` — biriktirilganlar;
 * - `all` — hammasi;
 * - `masked` — hammasi, lekin shaxsiy maydonlarsiz (Technical Administrator).
 */
export const PERMISSION_SCOPES = ['own', 'assigned', 'all', 'masked'] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const PERMISSIONS = [
  'users.read',
  'users.manage',
  'registrations.review',
  'content.manage',
  'assessments.manage',
  'assessments.grade',
  'projects.moderate',
  'practice.review',
  'experts.assign',
  'messages.admin',
  'notifications.broadcast',
  'payments.read',
  'certificates.manage',
  'research.manage',
  'research.export',
  'audit.read',
  'infrastructure.read',
  'settings.manage',
] as const;
export type PermissionCode = (typeof PERMISSIONS)[number];

type RoleGrants = Partial<Record<PermissionCode, PermissionScope>>;

const everything = (scope: PermissionScope): RoleGrants =>
  Object.fromEntries(PERMISSIONS.map((permission) => [permission, scope]));

/**
 * Har bir rol qaysi ruxsatga qanday qamrov bilan ega.
 *
 * Talabaning o'z ma'lumoti ustidagi amallari ruxsat kodi bilan emas, egalik tekshiruvi bilan
 * boshqariladi, shuning uchun `student` ro'yxati bo'sh.
 */
export const ROLE_PERMISSIONS: Readonly<Record<RoleCode, RoleGrants>> = {
  student: {},
  expert: {
    'users.read': 'assigned',
    'assessments.grade': 'assigned',
    'practice.review': 'assigned',
  },
  tech_admin: {
    'users.read': 'masked',
    'audit.read': 'masked',
    'infrastructure.read': 'all',
  },
  admin: everything('all'),
};

/** Ikki bosqichli kirish (TOTP) majburiy bo'lgan rollar (docs/ROLE_PERMISSION_MATRIX.md §3). */
export const ROLES_REQUIRING_MFA: readonly RoleCode[] = ['admin', 'expert'];

export function isRole(value: unknown): value is RoleCode {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function isPermission(value: unknown): value is PermissionCode {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

/** To'liq (niqoblanmagan) qamrovlar, torroqdan kengroqqa. */
const FULL_SCOPES = ['own', 'assigned', 'all'] as const;
export type FullScope = (typeof FULL_SCOPES)[number];

export interface PermissionGrant {
  /** Niqoblanmagan kirishning eng keng qamrovi; yo'q bo'lsa `null`. */
  full: FullScope | null;
  /** Barcha yozuvlarga niqoblangan (shaxsiy maydonlarsiz) kirish bormi. */
  masked: boolean;
}

/**
 * Berilgan rollar to'plami uchun ruxsat.
 *
 * Niqoblangan qamrov to'liq qamrovlar bilan bir qatorga tizilmaydi: ekspert biriktirilgan
 * talabalarni to'liq ko'radi, texnik administrator esa hammani niqoblangan ko'radi. Ikkala rolga
 * ega foydalanuvchi ikkalasini ham oladi, shuning uchun natija ikki qismdan iborat.
 */
export function grantFor(roles: readonly RoleCode[], permission: PermissionCode): PermissionGrant {
  let widest = -1;
  let masked = false;
  for (const role of roles) {
    const scope = ROLE_PERMISSIONS[role][permission];
    if (scope === 'masked') masked = true;
    else if (scope) widest = Math.max(widest, FULL_SCOPES.indexOf(scope));
  }
  return { full: FULL_SCOPES[widest] ?? null, masked };
}

/**
 * Beshta modulning barqaror kodlari (docs/GLOSSARY.md tartibi: P, I, birinchi L, ikkinchi L, A). Kodlar texnik qaror:
 * ular bazada saqlanadi (expert_assignments.module_code), o'zgartirilmaydi; interfeys matni esa modulning to'liq nomi bilan
 * ko'rsatiladi (yolg'iz "L" harfi ishlatilmaydi).
 */
export const MODULES = [
  /** Pedagogik kuzatuv (P) */
  'pedagogical_observation',
  /** Innovatsion va integratsion yondashuv asosida amaliy darslar (I) */
  'innovative_lessons',
  /** Lingvistik bilimlarni mustahkamlash (birinchi L) */
  'linguistic_knowledge',
  /** Loyiha asosida mustaqil ta'lim (ikkinchi L) */
  'project_learning',
  /** Amaliyotga joriy qilish (A) */
  'practice_portfolio',
] as const;
export type ModuleCode = (typeof MODULES)[number];

export function isModuleCode(value: unknown): value is ModuleCode {
  return typeof value === 'string' && (MODULES as readonly string[]).includes(value);
}
