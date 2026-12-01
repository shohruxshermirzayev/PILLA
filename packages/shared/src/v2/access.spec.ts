import { describe, expect, it } from 'vitest';
import {
  grantFor,
  isModuleCode,
  isPermission,
  isRole,
  MODULES,
  PERMISSION_SCOPES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  ROLES,
  ROLES_REQUIRING_MFA,
} from './access.js';

describe('2-versiya rollari va ruxsatlari', () => {
  it("to'rt rol bor: Student, Expert, Technical Administrator, Admin", () => {
    expect([...ROLES].sort()).toEqual(['admin', 'expert', 'student', 'tech_admin']);
  });

  it('ruxsat kodlari takrorlanmaydi va "soha.amal" ko\'rinishida', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
    for (const permission of PERMISSIONS) {
      expect(permission).toMatch(/^[a-z_]+\.[a-z_]+$/);
    }
  });

  it("1-versiyaga xos kodlar yo'q: bosqich va mentor", () => {
    expect(isPermission('stages.decide')).toBe(false);
    expect(isPermission('mentors.assign')).toBe(false);
    expect(isRole('mentor')).toBe(false);
    expect(isRole('user')).toBe(false);
  });

  it('Admin barcha ruxsatlarga to\'liq qamrov bilan ega', () => {
    for (const permission of PERMISSIONS) {
      expect(ROLE_PERMISSIONS.admin[permission]).toBe('all');
    }
  });

  it("Student uchun ruxsat kodi yo'q: o'z ma'lumoti egalik bilan boshqariladi", () => {
    expect(ROLE_PERMISSIONS.student).toEqual({});
  });

  it('Expert faqat biriktirilganlar bilan ishlaydi', () => {
    const scopes = Object.values(ROLE_PERMISSIONS.expert);
    expect(scopes.length).toBeGreaterThan(0);
    expect(scopes.every((scope) => scope === 'assigned')).toBe(true);
  });

  it("Technical Administrator shaxsiy ma'lumotni faqat niqoblangan ko'radi", () => {
    expect(ROLE_PERMISSIONS.tech_admin['users.read']).toBe('masked');
    expect(ROLE_PERMISSIONS.tech_admin['audit.read']).toBe('masked');
    expect(ROLE_PERMISSIONS.tech_admin['infrastructure.read']).toBe('all');
    expect(ROLE_PERMISSIONS.tech_admin['users.manage']).toBeUndefined();
  });

  it("har bir rol ruxsati ro'yxatdagi kod va qamrovdan iborat", () => {
    for (const role of ROLES) {
      for (const [permission, scope] of Object.entries(ROLE_PERMISSIONS[role])) {
        expect(isPermission(permission)).toBe(true);
        expect(PERMISSION_SCOPES).toContain(scope);
      }
    }
  });

  it('ikki bosqichli kirish Admin va Expert uchun majburiy', () => {
    expect([...ROLES_REQUIRING_MFA].sort()).toEqual(['admin', 'expert']);
  });

  describe('grantFor', () => {
    it("ruxsat yo'q bo'lsa: to'liq kirish ham, niqoblangan kirish ham yo'q", () => {
      expect(grantFor(['student'], 'users.read')).toEqual({ full: null, masked: false });
      expect(grantFor([], 'users.read')).toEqual({ full: null, masked: false });
    });

    it('bitta rol: Expert — biriktirilganlar, Admin — hammasi, Tech Admin — niqoblangan', () => {
      expect(grantFor(['expert'], 'users.read')).toEqual({ full: 'assigned', masked: false });
      expect(grantFor(['admin'], 'users.read')).toEqual({ full: 'all', masked: false });
      expect(grantFor(['tech_admin'], 'users.read')).toEqual({ full: null, masked: true });
    });

    it("bir nechta rol: to'liq qamrovning eng kengi olinadi", () => {
      expect(grantFor(['expert', 'admin'], 'users.read')).toEqual({ full: 'all', masked: false });
      expect(grantFor(['student', 'expert'], 'assessments.grade')).toEqual({ full: 'assigned', masked: false });
    });

    it("niqoblangan qamrov to'liq qamrovni kengaytirmaydi, alohida qaytadi", () => {
      expect(grantFor(['expert', 'tech_admin'], 'users.read')).toEqual({ full: 'assigned', masked: true });
      expect(grantFor(['tech_admin'], 'infrastructure.read')).toEqual({ full: 'all', masked: false });
    });
  });

  describe('modullar', () => {
    it('beshta modul, kodlar takrorlanmaydi va kichik harfli snake_case', () => {
      expect(MODULES).toHaveLength(5);
      expect(new Set(MODULES).size).toBe(5);
      for (const code of MODULES) expect(code).toMatch(/^[a-z]+(_[a-z]+)*$/);
    });

    it("isModuleCode faqat ro'yxatdagi kodlarni taniydi", () => {
      expect(isModuleCode('pedagogical_observation')).toBe(true);
      expect(isModuleCode('L')).toBe(false);
      expect(isModuleCode(null)).toBe(false);
    });
  });
});
