# P moduli — migratsiyalar auditi (Q-1)

Sana: 2026-12-02. Holat: **asosiy lokal bazaga va production'ga qoʻllanmagan** (egasining qarori, 2026-12-02). Audit faqat alohida sinov stekida (`pilla_iso`) va fayllar ustida bajarildi; asosiy bazaga ulanilmagan.

| Fayl | Qatorlar | SHA-256 |
|---|---|---|
| `supabase/migrations/20261202100000_pedagogical_observation.sql` | 1513 | `40b175f3bd38abbbf54fa847a4360b7e6647ba9d5df4d9991b25920f8c366deb` |
| `supabase/migrations/20261202100100_po_seed_content.sql` | 13 | `1143e59c460e95c0b7f5ba2e019a5a5fc413f595277e67050234da1c5d53aaf3` |
| `supabase/rollback/20261202100000_pedagogical_observation.down.sql` | — | `83bae99d9c77453976cbf7e68061bfcb7e03633f870d75e758cb6e138c515a52` |

Xeshlar shu hisobot yozilgan commitdagi fayllarga tegishli. Qoʻllashdan oldin fayl oʻzgarmaganini `shasum -a 256` bilan tekshiring.

## 1. Nima qoʻshiladi

**`20261202100000` — sxema:**
- 7 ta yangi jadval: `po_maps`, `po_rubrics`, `po_lessons`, `po_observations`, `po_notes`, `po_submissions`, `po_reviews`. Hammasi boʻsh yaratiladi.
- 40 ta funksiya: 23 tasi `public` (ilova chaqiradi), 17 tasi `private` (RLS va Storage siyosatlari ichida ishlatiladi).
- Yangi yopiq Storage bucket `observation-media`: chegara 2 GiB; turlar MP4, JPEG, PNG, WebP.
- `storage.objects` jadvalida 3 ta siyosat: `po_media_insert`, `po_media_select`, `po_media_delete`.
- 5 ta `updated_at` triggeri (faqat yangi jadvallarda).

**`20261202100100` — mazmun:** `po_maps` va `po_rubrics` ga bittadan qator — v1 **qoralama** (`status = 'draft'`, `created_by = null`). `on conflict (code, version) do nothing`: qayta qoʻllansa ham takrorlanmaydi.

## 2. Mavjud maʼlumotlarga taʼsiri

| Savol | Javob | Qanday tekshirildi |
|---|---|---|
| Mavjud jadval oʻzgaradimi (`alter table`)? | **Yoʻq** | Faylda mavjud obyektga `alter`, `update`, `delete`, `drop` yoʻq (`grep`) |
| Mavjud qatorlar oʻzgaradimi yoki oʻchadimi? | **Yoʻq** | Faqat yangi jadvallarga `insert` (seed) va `storage.buckets` ga bitta yangi qator |
| Foydalanuvchi hisoblari, rollar, Portfolio? | **Tegilmaydi** | `profiles` va `expert_assignments` faqat oʻqiladi (funksiyalar ichida); `user_roles` ishlatilmaydi |
| Boshqa bucket'lar (Portfolio fayllari)? | **Taʼsir yoʻq** | Har bir yangi Storage siyosati avval `bucket_id = 'observation-media'` ni tekshiradi; permissive siyosatlar boshqa bucket'ga ruxsat bermaydi |
| Bloklash | `create policy … on storage.objects` jadvalni bir lahza (millisoniyalar) qulflaydi; shu vaqtda Storage yozuvlari kutadi | Sinov stekida ikkala fayl **55 ms** da qoʻllandi |
| Tranzaksiya | Supabase CLI har bir faylni bitta tranzaksiyada qoʻllaydi: xato boʻlsa hech narsa qolmaydi | — |

## 3. Bogʻliqliklar (oldin qoʻllangan boʻlishi shart)

Funksiyalar quyidagilarga tayanadi: `private.is_active()`, `private.has_permission()`, `private.audit()`, `private.set_updated_at()`, `private.is_assigned_expert()`, `public.profiles`, `public.expert_assignments`. Hammasi oldingi migratsiyalarda yaratilgan (oxirgisi — `20261201110000_expert_assignments.sql`). TOTP qoidasi `has_permission` orqali amal qiladi (`20261202090000_optional_mfa.sql`).

**Qoʻllashdan oldin (egasi bajaradi):** `supabase migration list` — asosiy bazada `20261202090000` gacha hamma migratsiya qoʻllangan boʻlishi va `20261202100000`, `20261202100100` qoʻllanmagan boʻlishi kerak.

## 4. Xavfsizlik tekshiruvi (sinov bazasidagi haqiqiy holat)

| Talab | Natija |
|---|---|
| RLS barcha yangi jadvallarda | 7/7 yoqilgan |
| Siyosatlar | Har jadvalda faqat `SELECT`; yozish faqat funksiyalar orqali |
| Jadval ruxsatlari | `authenticated` — faqat `SELECT`; `anon` — hech narsa |
| `SECURITY DEFINER` funksiyalar | 37/40 (qolgan 3 tasi — sof tekshiruv funksiyalari); **hammasida `search_path = ''`** |
| `anon` chaqira oladigan funksiya | 0 |
| `public` funksiyalar ruxsati | `revoke all … from public` + `grant execute … to authenticated` (23/23) |
| Avtomatik testlar | `rls-defaults.test.ts`: API rollari chaqira oladigan funksiyalar roʻyxati aynan kutilganiga teng; `pedagogical-observation.test.ts`: 23 test (rollar, holatlar, Storage, B-05, ekspert koʻrigi) |
| Oʻz ishini baholash | Taqiqlangan (`po_can_review`) |
| Audit | Har bir yozuvchi funksiya `private.audit` ga yozadi |

**Bloklar (egasining qarorlari):**
- Xarita yoki rubrikani tasdiqlash uchun ekspert koʻrigi yozuvi majburiy (`expert_review`, 10–2000 belgi). Busiz `22023`.
- Darsni eʼlon qilish uchun quyidagilarning hammasi shart: tasdiqlangan xarita va rubrika, video, Admin tasdiqlagan rozilik va `minors_visible = false`.
  - `minors_visible` — Admin videoda voyaga yetmaganlar koʻrinmasligini aniq belgilaganini bildiradi.
  - Bu shart ham funksiyada, ham jadval cheklovida (`po_lessons_publish_ready`) tekshiriladi.
- «Voyaga yetmaganlar koʻrinadi» deb belgilansa:
  - dars darhol yopiladi;
  - video va muqova talabaga berilmaydi (Storage siyosati);
  - fayl oʻchirilmaydi.

## 5. Orqaga qaytarish strategiyasi

1. **Qoʻllashdan oldin zaxira** (egasi bajaradi):
   - `supabase db dump --local -f ~/PILLA-backups/before-po-<sana>.sql`;
   - maʼlumotlar uchun `--data-only` bilan alohida dump.
   - Avvalgi bosqichlarda ham shunday qilingan (`~/PILLA-backups/`).
2. **Rollback skripti:** `supabase/rollback/20261202100000_pedagogical_observation.down.sql`. U barcha P obyektlarini olib tashlaydi:
   - Storage siyosatlari va bucket;
   - funksiyalar va jadvallar.
3. **Fayllar bilan himoya:** bucket'da fayl boʻlsa skript **toʻxtaydi**, hech narsa oʻchmaydi. Fayllarni avval Storage API orqali olib tashlash kerak. Fayllar oʻchirilmaydi, bu egasining qarori.
4. **Rollbackdan keyin:** `supabase_migrations.schema_migrations` dan ikkala versiyani olib tashlash. Buyruqlar skript sarlavhasida.
5. **Qaytarib boʻlmaydigan qism:** rollback modulning barcha maʼlumotlarini oʻchiradi (darslar, kuzatuvlar, baholar). Shuning uchun 1-qadam majburiy. Audit jurnalidagi yozuvlar qoladi.

**Sinab koʻrilgan (sinov stekida):**
- toʻliq rollback tranzaksiya ichida: 0 jadval, 0 funksiya, 0 bucket, 0 siyosat qoladi;
- rollback → ikkala migratsiyani qayta qoʻllash: toza oʻtadi;
- mazmun qayta qoʻllanganda takrorlanmaydi.

## 6. Xavflar va tavsiyalar

| Xavf | Darajasi | Kamaytirish |
|---|---|---|
| Asosiy bazada kutilmagan holat (masalan, oldingi migratsiya qoʻlda oʻzgartirilgan) | Past | Qoʻllashdan oldin `migration list` va zaxira; xato boʻlsa tranzaksiya bekor boʻladi |
| `storage.objects` qulfi | Juda past | Bir necha millisoniya; foydalanuvchilar faol boʻlmagan vaqtda qoʻllash |
| v1 qoralama mazmuni «tasdiqlangan» deb tushunilishi | Past | Qoralama holatida; ekspert koʻrigi va Admin tasdigʻisiz dars eʼlon qilinmaydi |
| Rollback maʼlumotni oʻchiradi | Oʻrta (faqat rollback qilinsa) | Zaxira majburiy; fayl boʻlsa skript toʻxtaydi |
| Production'ga qoʻllash | — | Alohida qaror va alohida reja (zaxira, texnik xizmat oynasi, Storage chegaralari) |

**Xulosa:** ikkala migratsiya oʻz-oʻzidan yetarli. Ular mavjud jadval va maʼlumotlarni oʻzgartirmaydi, tranzaksiyada qoʻllanadi va rollback qilish mumkin. Asosiy bazaga qoʻllash uchun texnik toʻsiq topilmadi. Qoʻllash faqat egasining alohida ruxsati bilan: avval zaxira, keyin `supabase migration up`, keyin `pnpm test` (haqiqiy Supabase) bilan tekshiriladi.
