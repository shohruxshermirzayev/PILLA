# P moduli — migratsiyalar auditi (Q-1)

Sana: 2026-12-02 (xeshlar 2026-12-03 da yangilandi). Holat: **asosiy lokal bazaga va production'ga qoʻllanmagan** (egasining qarorlari, 2026-12-02: D-69, D-70). Ekspert koʻrigidan keyin, yakuniy kod va migratsiyalar tekshirilgach, alohida ruxsat soʻrash uchun tayyor holatda saqlanadi (7-boʻlim). Audit faqat alohida sinov stekida (`pilla_iso`) va fayllar ustida bajarildi; asosiy bazaga ulanilmagan.

| Fayl | Qatorlar | SHA-256 |
|---|---|---|
| `supabase/migrations/20261202100000_pedagogical_observation.sql` | 1741 | `49a25f26203b17b43cf4b471142343e5780c48bc37b2ea421ad98a8745183e24` |
| `supabase/migrations/20261202100100_po_seed_content.sql` | 13 | `39e22ee5d030571b1f436e261b05ed051e58925ad845c85589e784c3f6465033` |
| `supabase/rollback/20261202100000_pedagogical_observation.down.sql` | — | `e80674a5e43d42463e396c0a67d6bb2bb4cac1ac75e383012dcb2dc8aa579662` |

Xeshlar 2026-12-03 dagi oxirgi holatga tegishli: sxema — kutilgan dars davomiyligi (TD-5) va yetim fayllar funksiyalari (TD-7) qoʻshilgandan keyin; mazmun — rubrika tavsiflari tuzatilgandan keyin (oʻzgarmagan). Bu **yakuniy emas**: ekspert tuzatishlaridan keyin qayta hisoblanadi (7.1, 5-band). Qoʻllashdan oldin fayl oʻzgarmaganini `shasum -a 256` bilan tekshiring.

**Oʻzgarishlar tarixi (migratsiya hech bir asosiy bazaga qoʻllanmagani uchun faylning oʻzi tahrirlanadi):**

| Sana, commit | Oʻzgarish | Sabab |
|---|---|---|
| 2026-12-02, `55fc31d` | Dastlabki audit (1513 qator) | — |
| 2026-12-02, `3f5fa44` | `po_storage_download()` va `po_media_readable` (talabaga faqat yuklab olish; B-05 videosini faqat Admin oʻqiydi); `answers_revision` va `po_save_observation(…, p_revision)` (eski oyna yangi javoblarni ustidan yozmaydi, javoblar bazada tekshiriladi); rozilik va B-05 belgisi eʼlon qilingan darsni arxivga oʻtkazadi; qoralamada muqova rozilikni tozalaydi; `po.lesson_updated` audit tafsiloti | Mustaqil xavfsizlik tekshiruvi topilmalari ([testlar hisoboti](testing-report.md)) |
| 2026-12-02, unumdorlik | Navbat va sanoq: Admin huquqi bir marta hisoblanadi, `po_observations_review_idx` qisman indeksi (qoida `po_can_review` bilan bir xil) | Mustaqil koʻrib chiquvchi: har qatorda ruxsat funksiyasi |
| 2026-12-02, validatsiya | `po_map_valid` va `po_rubric_valid` ilovadagi Zod sxemasi bilan tenglashtirildi (yangi `private.po_text_ok`: koʻp tilli matn; `group`, sonlar chegarasi) | Bazadan oʻtib, ilovada tushib qoladigan tuzilma dars sahifalarini buzardi (mustaqil xavfsizlik tekshiruvi) |
| 2026-12-02, TD-2 | `po_review_queue(p_kind, p_cursor_at, p_cursor_id, p_limit)` — kursor bilan sahifalash (avval 500 qator bilan cheklangan edi); yangi `po_review_counts()` | 500 dan ortiq ishda eskilari navbatda koʻrinmay qolardi |
| 2026-12-02, mazmun | `20261202100100` qayta yaratildi: rubrikaning 3 ta natija tavsifida bosh harf, «Boshlangʻich» va «Rivojlanayotgan» tavsiflari yakuniy baho bilan ziddiyatsiz qilindi | UX tekshiruvi; mazmun qoralama, ekspert koʻrigiga kiritilgan |
| 2026-12-03, TD-5 | `po_lessons.expected_duration_minutes smallint` (ixtiyoriy, 5–240, check); `po_save_lesson` ga oxirgi parametr `p_expected_minutes integer default null` (imzo 12 parametrli; grant, revoke va rollback yangilandi); auditda `expected_duration`. Sinov steki: rollback (`-1`) → qayta qoʻllash; PGlite 585, haqiqiy Supabase 616 | Video kesilmaganini tekshirish uchun Admin ogohlantirishi (T-1 tavsiyasi) |
| 2026-12-03, TD-7 | `public.po_media_orphans(p_min_age_hours integer default 24)` (faqat Admin, faqat oʻqish: bucket'dagi, hech bir darsning joriy fayli boʻlmagan va 24 soatdan eski fayllar) va `public.po_record_media_cleanup(text[])` (har bir nomni qayta tekshiradi, audit `po.media_cleanup`). Grant, revoke, rollback yangilandi. Sinov steki: rollback (`-1`) → qayta qoʻllash; PGlite 586, haqiqiy Supabase 617 | Yetim fayllarni aniqlash va Admin tugmasi bilan tozalash |

## 1. Nima qoʻshiladi

**`20261202100000` — sxema:**
- 7 ta yangi jadval: `po_maps`, `po_rubrics`, `po_lessons`, `po_observations`, `po_notes`, `po_submissions`, `po_reviews`. Hammasi boʻsh yaratiladi.
- 45 ta funksiya: 26 tasi `public` (ilova chaqiradi), 19 tasi `private` (RLS va Storage siyosatlari ichida ishlatiladi).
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
| `SECURITY DEFINER` funksiyalar | 38/43 (qolgan 5 tasi — sof tekshiruv funksiyalari, jumladan `po_storage_download`, `po_text_ok`); **hammasida `search_path = ''`** (sinov stekida tekshirilgan) |
| `anon` chaqira oladigan funksiya | 0 |
| `public` funksiyalar ruxsati | `revoke all … from public` + `grant execute … to authenticated` (24/24) |
| Avtomatik testlar | `rls-defaults.test.ts`: API rollari chaqira oladigan funksiyalar roʻyxati aynan kutilganiga teng; `pedagogical-observation.test.ts`: 28 test (rollar, holatlar, Storage amallari, B-05, ekspert koʻrigi, reviziya) |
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
   - batafsil buyruqlar — 7.3-boʻlim;
   - maʼlumotlar uchun `--data-only` bilan alohida dump.
   - Avvalgi bosqichlarda ham shunday qilingan (`~/PILLA-backups/`).
2. **Rollback skripti:** `supabase/rollback/20261202100000_pedagogical_observation.down.sql`. **Faqat `psql -v ON_ERROR_STOP=1 -1` bilan** (bitta tranzaksiya; buyruq skript sarlavhasida). `-1` siz `set local` ishlamaydi va skript yarim yoʻlda toʻxtab, oldingi `drop policy` buyruqlari bajarilib qoladi (sinov stekida 2026-12-03 da kuzatilgan, tiklangan; J-17). U barcha P obyektlarini olib tashlaydi:
   - Storage siyosatlari va bucket;
   - funksiyalar va jadvallar.
3. **Fayllar bilan himoya:** bucket'da fayl boʻlsa skript **toʻxtaydi**, hech narsa oʻchmaydi. Fayllarni avval Storage API orqali olib tashlash kerak. Fayllar oʻchirilmaydi, bu egasining qarori.
4. **Rollbackdan keyin:** `supabase_migrations.schema_migrations` dan ikkala versiyani olib tashlash. Buyruqlar skript sarlavhasida.
5. **Qaytarib boʻlmaydigan qism:** rollback modulning barcha maʼlumotlarini oʻchiradi (darslar, kuzatuvlar, baholar). Shuning uchun 1-qadam majburiy. Audit jurnalidagi yozuvlar qoladi.

**Sinab koʻrilgan (sinov stekida):**
- toʻliq rollback tranzaksiya ichida: 0 jadval, 0 funksiya, 0 bucket, 0 siyosat qoladi (`3f5fa44` dagi skript bilan qayta sinaldi);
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

## 7. Qoʻllashga tayyorlik (egasining ruxsati uchun)

Egasining qarori (2026-12-02, D-70): migratsiyalar ekspert koʻrigidan keyin, yakuniy kod va migratsiyalar tekshirilgach qoʻllanadi.

### 7.1. Tayyorlik roʻyxati

| № | Shart | Holat | Kim |
|---|---|---|---|
| 1 | Ekspert xarita va rubrikani koʻrib chiqdi, xulosa yozildi | ⏳ Kutilmoqda | Egasi, ekspert |
| 2 | Ekspert tuzatishlari kiritildi (7.2) | ⏳ 1-banddan keyin | Claude |
| 3 | Yakuniy kod va migratsiyalar mustaqil koʻrib chiqildi | ✅ 2026-12-02: mustaqil tekshiruv topilmalari `3f5fa44` da tuzatildi. Ekspert tuzatishlaridan keyin qayta koʻriladi | Claude |
| 4 | Yakuniy fayllar bilan barcha testlar sinov stekida oʻtdi | ✅ `dc74ab2`: rollback → qayta qoʻllash, PGlite 584, haqiqiy Supabase 615, brauzer 61. Ekspert tuzatishlaridan keyin takrorlanadi | Claude |
| 5 | Yakuniy SHA-256 xeshlar shu hujjatga yozildi | ⏳ | Claude |
| 6 | Zaxira olindi va tekshirildi (7.3) | ⏳ Qoʻllash kuni | Egasi |
| 7 | Egasining aniq yozma ruxsati | ⏳ | Egasi |

### 7.2. Ekspert tuzatishlari migratsiyaga qanday kiradi

- **Qoʻllashdan oldin** (hozirgi holat): migratsiyalar hech bir asosiy bazaga qoʻllanmagan. Shuning uchun ekspert tuzatishlari:
  - JSON manbaga kiritiladi (`supabase/content/pedagogical-observation/*.json`);
  - `20261202100100_po_seed_content.sql` `build-seed.mjs` bilan qayta yaratiladi;
  - v1 qoralama holatida qoladi.
  - Keyin 3–5-bandlar takrorlanadi.
- **Qoʻllangandan keyin:** migratsiya fayllari oʻzgartirilmaydi. Mazmun ilovada yangi versiya (v2) sifatida kiritiladi va Admin ekspert xulosasi bilan tasdiqlaydi.

### 7.3. Zaxira rejasi (qoʻllash kuni, egasi bajaradi)

Supabase CLI 3.x da `db dump`, `migration list` va `migration up` standart boʻyicha joriy papkadagi lokal stekka ulanadi (`--remote` berilmasa). Asosiy lokal stek: konteyner `supabase_db_pilla`, Storage hajmi (Docker volume) `supabase_storage_pilla`.

```bash
cd ~/Dev/PILLA                          # asosiy loyiha papkasi (sinov steki boshqa papkada)
supabase status                      # asosiy stek ekanini tekshiring: DB konteyneri supabase_db_pilla
supabase migration list      # 20261202090000 gacha qoʻllangan, 20261202100000 va 20261202100100 qoʻllanmagan
B="$HOME/PILLA-backups/before-po-$(date +%Y%m%d-%H%M%S)"; mkdir -p "$B"
supabase db dump -f "$B/schema.sql"                 # sxema
supabase db dump --role-only -f "$B/roles.sql"      # rollar
supabase db dump --data-only -f "$B/data.sql"       # maʼlumotlar
docker run --rm -v supabase_storage_pilla:/data:ro -v "$B":/backup alpine \
  tar czf /backup/storage.tgz -C /data .                   # Storage fayllari (Portfolio fayllari ham)
ls -la "$B"                                                 # 4 ta fayl, hech biri 0 bayt emas
grep -c "CREATE TABLE" "$B/schema.sql"                      # 0 dan katta
shasum -a 256 supabase/migrations/20261202100000_pedagogical_observation.sql supabase/migrations/20261202100100_po_seed_content.sql
```

Xeshlar 7.1-roʻyxatning 5-bandidagi qiymatlarga teng boʻlishi shart. Teng boʻlmasa qoʻllanmaydi.

### 7.4. Qoʻllash va tekshirish (egasining ruxsatidan keyin)

```bash
supabase migration up        # faqat qoʻllanmaganlar; db reset ishlatilmaydi
supabase migration list      # ikkala versiya "local" ustunida
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from information_schema.tables where table_schema='public' and table_name like 'po\_%'"   # 7
docker exec supabase_db_pilla psql -U postgres -tAc "select code, version, status from public.po_maps union all select code, version, status from public.po_rubrics"   # 2 qator, draft
```

Shundan keyin ilovada:
- Portfolio va kirish ishlashini tekshirish (regressiya);
- `/observation` ochilishini tekshirish.

### 7.5. Orqaga qaytarish qarori

| Holat | Harakat |
|---|---|
| `migration up` xato berdi | Hech narsa qilinmaydi: tranzaksiya bekor boʻlgan. Xato matni tahlil qilinadi |
| Qoʻllandi, lekin ilovada muammo (P modulida maʼlumot yoʻq) | Rollback skripti (5-boʻlim), keyin `schema_migrations` dan ikki versiya oʻchiriladi |
| Qoʻllandi va P modulida maʼlumot paydo boʻldi | Rollback modul maʼlumotini oʻchiradi. Avval P maʼlumotlarini alohida eksport qilish va egasining qarori kerak |
| Mavjud maʼlumot buzilgani gumon qilinsa (kutilmaydi: migratsiya mavjud jadvallarga tegmaydi) | Ishni toʻxtatish; zaxiradan tiklash faqat egasining qarori bilan |

**Production:** bu reja faqat asosiy **lokal** baza uchun. Production uchun alohida reja kerak: zaxira, texnik xizmat oynasi, Storage chegaralari, tarif, TD-1.
