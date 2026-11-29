-- 1. Faqat qo'shiladigan jadvallar himoyasi (docs/08-malumotlar-bazasi.md §1).
--    Funksiya umumiy: keyingi faqat qo'shiladigan jadvallar (activity_events,
--    attempt_answers, stage_transitions, payment_transactions, downloads) ham
--    shu funksiyaga o'z triggerini ulaydi.
CREATE FUNCTION "pilla_forbid_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'append-only table "%": % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "audit_logs_forbid_change"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "pilla_forbid_mutation"();
--> statement-breakpoint
CREATE TRIGGER "audit_logs_forbid_truncate"
  BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION "pilla_forbid_mutation"();
--> statement-breakpoint

-- 2. Rollar va ruxsatlar (docs/04-rollar-va-ruxsatlar.md §2, §5).
--    Ro'yxat manbai: packages/shared/src/access.ts. Test bazadagi yozuvlar shu
--    ro'yxat bilan bir xilligini tekshiradi; o'zgarish yangi migratsiya bilan kiritiladi.
INSERT INTO "roles" ("code", "description") VALUES
  ('user', 'Ro''yxatdan o''tgan va tasdiqlangan foydalanuvchi'),
  ('mentor', 'Admin tayinlagan mentor: faqat biriktirilgan talabalar bilan ishlaydi'),
  ('admin', 'Asosiy boshqaruvchi');
--> statement-breakpoint
INSERT INTO "permissions" ("code", "description") VALUES
  ('users.read', 'Foydalanuvchilarni ko''rish'),
  ('users.manage', 'Bloklash, faollashtirish, rol berish'),
  ('content.manage', 'Dars va resurslarni boshqarish'),
  ('assessments.manage', 'Test va savollarni boshqarish'),
  ('assessments.grade', 'Qo''lda baholash'),
  ('projects.moderate', 'Loyihalarni moderatsiya qilish'),
  ('practice.review', 'Amaliyot ishlarini ko''rish va baholash'),
  ('stages.decide', 'Bosqichni tasdiqlash'),
  ('mentors.assign', 'Mentor biriktirish'),
  ('messages.admin', 'Barcha suhbatlarni yuritish'),
  ('notifications.broadcast', 'Ommaviy bildirishnoma yuborish'),
  ('payments.read', 'To''lov hisobotlarini ko''rish'),
  ('certificates.manage', 'Sertifikatlarni boshqarish'),
  ('research.manage', 'Tadqiqot guruhlari va ko''rsatkichlarini boshqarish'),
  ('research.export', 'Tadqiqot ma''lumotini eksport qilish'),
  ('audit.read', 'Audit jurnalini ko''rish'),
  ('settings.manage', 'Platforma sozlamalarini boshqarish');
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_code", "permission_code", "scope")
  SELECT 'admin', "code", 'all' FROM "permissions";
--> statement-breakpoint
INSERT INTO "role_permissions" ("role_code", "permission_code", "scope") VALUES
  ('mentor', 'users.read', 'assigned'),
  ('mentor', 'assessments.grade', 'assigned'),
  ('mentor', 'practice.review', 'assigned'),
  ('mentor', 'stages.decide', 'assigned');
