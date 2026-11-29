/**
 * Rollar va ruxsatlar (docs/04-rollar-va-ruxsatlar.md §2, §5).
 *
 * Bu fayl ruxsatlar ro'yxatining yagona manbai: bazadagi `roles`, `permissions`
 * va `role_permissions` jadvallari migratsiya orqali shu ro'yxat bilan
 * to'ldiriladi va test ikkalasi bir xilligini tekshiradi.
 */

export const ROLES = ['user', 'mentor', 'admin'] as const;
export type RoleCode = (typeof ROLES)[number];

/** Ruxsat nimaga taalluqli: o'ziniki, biriktirilganlar yoki hammasi. Tartib torroqdan kengroqqa. */
export const PERMISSION_SCOPES = ['own', 'assigned', 'all'] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const PERMISSIONS = [
  'users.read',
  'users.manage',
  'content.manage',
  'assessments.manage',
  'assessments.grade',
  'projects.moderate',
  'practice.review',
  'stages.decide',
  'mentors.assign',
  'messages.admin',
  'notifications.broadcast',
  'payments.read',
  'certificates.manage',
  'research.manage',
  'research.export',
  'audit.read',
  'settings.manage',
] as const;
export type PermissionCode = (typeof PERMISSIONS)[number];

type RoleGrants = Partial<Record<PermissionCode, PermissionScope>>;

const everything = (scope: PermissionScope): RoleGrants =>
  Object.fromEntries(PERMISSIONS.map((permission) => [permission, scope]));

/**
 * Har bir rol qaysi ruxsatga qanday qamrov bilan ega.
 * Oddiy foydalanuvchining o'z ma'lumoti ustidagi amallari ruxsat kodi bilan emas,
 * egalik tekshiruvi bilan boshqariladi, shuning uchun `user` ro'yxati bo'sh.
 */
export const ROLE_PERMISSIONS: Readonly<Record<RoleCode, RoleGrants>> = {
  user: {},
  mentor: {
    'users.read': 'assigned',
    'assessments.grade': 'assigned',
    'practice.review': 'assigned',
    'stages.decide': 'assigned',
  },
  admin: everything('all'),
};

export function isRole(value: unknown): value is RoleCode {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function isPermission(value: unknown): value is PermissionCode {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

/**
 * Berilgan rollar to'plami uchun ruxsatning eng keng qamrovi; ruxsat yo'q bo'lsa `null`.
 * Bir foydalanuvchida bir nechta rol bo'lishi mumkin (masalan, mentor va admin).
 */
export function scopeFor(roles: readonly RoleCode[], permission: PermissionCode): PermissionScope | null {
  let widest = -1;
  for (const role of roles) {
    const scope = ROLE_PERMISSIONS[role][permission];
    if (scope) widest = Math.max(widest, PERMISSION_SCOPES.indexOf(scope));
  }
  return PERMISSION_SCOPES[widest] ?? null;
}
