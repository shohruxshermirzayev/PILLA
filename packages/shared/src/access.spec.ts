import { describe, expect, it } from 'vitest';
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, isPermission, isRole, scopeFor } from './access.js';

describe('ROLE_PERMISSIONS', () => {
  it("admin barcha ruxsatlarga to'liq qamrov bilan ega", () => {
    for (const permission of PERMISSIONS) {
      expect(ROLE_PERMISSIONS.admin[permission]).toBe('all');
    }
  });

  it('mentor faqat biriktirilganlar ustida to\'rtta ruxsatga ega', () => {
    expect(ROLE_PERMISSIONS.mentor).toEqual({
      'users.read': 'assigned',
      'assessments.grade': 'assigned',
      'practice.review': 'assigned',
      'stages.decide': 'assigned',
    });
  });

  it("oddiy foydalanuvchida boshqaruv ruxsati yo'q", () => {
    expect(ROLE_PERMISSIONS.user).toEqual({});
  });

  it("har bir rol uchun yozuv bor va faqat ma'lum ruxsatlar ishlatilgan", () => {
    expect(Object.keys(ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) {
      for (const permission of Object.keys(ROLE_PERMISSIONS[role])) {
        expect(isPermission(permission)).toBe(true);
      }
    }
  });

  it('ruxsat kodlari takrorlanmaydi', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });
});

describe('scopeFor', () => {
  it("ruxsat yo'q bo'lsa null qaytaradi", () => {
    expect(scopeFor(['user'], 'users.read')).toBeNull();
    expect(scopeFor(['mentor'], 'research.export')).toBeNull();
    expect(scopeFor([], 'users.read')).toBeNull();
  });

  it('bitta rol uchun shu rolning qamrovini qaytaradi', () => {
    expect(scopeFor(['mentor'], 'practice.review')).toBe('assigned');
    expect(scopeFor(['admin'], 'practice.review')).toBe('all');
  });

  it('bir nechta rolda eng keng qamrovni tanlaydi', () => {
    expect(scopeFor(['user', 'mentor'], 'users.read')).toBe('assigned');
    expect(scopeFor(['mentor', 'admin'], 'users.read')).toBe('all');
    expect(scopeFor(['admin', 'mentor'], 'users.read')).toBe('all');
  });
});

describe('isRole', () => {
  it("faqat ma'lum rollarni taniydi", () => {
    expect(isRole('admin')).toBe(true);
    expect(isRole('superadmin')).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
