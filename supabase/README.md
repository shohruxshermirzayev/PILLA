# supabase/ — baza va lokal Supabase muhiti

PILLA 2-versiyasining ma'lumot qatlami (D-26, D-29). Bu papka baza sxemasining yagona manbai.

| Narsa | Joyi |
|---|---|
| Lokal va CI muhiti sozlamasi | [config.jsonc](config.jsonc) |
| SQL migratsiyalar | [migrations/](migrations) |
| Baza testlari (Vitest) | [tests/](tests) |
| Test yordamchilari va Supabase o'rnini bosuvchi | [tests/support/](tests/support) |

## Lokal ishga tushirish

Talab: Docker (masalan, Colima) va Supabase CLI **3.4.0** (CI'dagi bilan bir xil versiya: [.github/actions/setup-supabase-cli](../.github/actions/setup-supabase-cli/action.yml)).

```bash
colima start                      # Docker serveri
supabase start                    # birinchi marta tasvirlarni yuklaydi
supabase status                   # manzillar va lokal kalitlar
node tools/ci/supabase-stack-check.mjs   # sozlamalar amal qilishini tekshiradi
supabase db reset                 # bazani migratsiyalardan qayta yaratadi
supabase stop                     # to'xtatish (ma'lumot saqlanadi); --no-backup bilan o'chiriladi
```

Yengilroq variant (boshqaruv panelisiz): `supabase start -x studio,imgproxy,postgres-meta`.

| Xizmat | Manzil |
|---|---|
| API (Auth, REST, Storage, Realtime) | http://127.0.0.1:54321 |
| PostgreSQL | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Boshqaruv paneli (Studio) | http://127.0.0.1:54323 |
| Pochta tutqich (xatlar haqiqatan yuborilmaydi) | http://127.0.0.1:54324 |

`supabase status` ko'rsatadigan kalitlar faqat lokal muhit uchun; ular maxfiy emas, lekin ishchi serverda hech qachon ishlatilmaydi. Ishchi server kalitlari repozitoriyga yozilmaydi.

Supabase CLI foydalanish statistikasini tashqi xizmatga yuboradi. Loyihada bu o'chiriladi (D-21): bir marta `supabase telemetry disable` bajaring.

## Testlar

Bitta test to'plami ikki muhitda yuradi (D-32). Har bir test tranzaksiya ichida ishlaydi va oxirida bekor qilinadi, shuning uchun bazada iz qolmaydi.

```bash
pnpm --filter @pilla/shared build      # testlar umumiy paketdagi rollar ro'yxatini ishlatadi

# 1. Tez yo'l: jarayon ichidagi PostgreSQL (PGlite). Docker kerak emas.
pnpm --filter @pilla/supabase test

# 2. To'liq yo'l: ishlab turgan **alohida sinov steki** (asosiy stek portlari lokalda taqiqlangan, pastga qarang).
SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:<sinov-db-port>/postgres pnpm --filter @pilla/supabase test

# 3. To'liq yo'l + REST API orqali haqiqiy tokenlar bilan rol testlari (tests/api). Sinov stekining papkasidan:
eval "$(supabase status --workdir <sinov papkasi> -o env 2> /dev/null | sed 's/^/export /')"
SUPABASE_DB_URL="$DB_URL" SUPABASE_API_URL="$API_URL" SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" SUPABASE_SECRET_KEY="$SECRET_KEY" \
  pnpm --filter @pilla/supabase test
```

Tez yo'lda Supabase yo'q; uning kerakli qismi (API rollari, `auth` sxemasi, `auth.uid()`) [tests/support/supabase-shim.sql](tests/support/supabase-shim.sql) bilan almashtiriladi. Bu almashtirish haqiqiy muhitga mosligi `tests/environment.test.ts` da tekshiriladi. Ba'zi narsalar faqat haqiqiy Supabase'da ko'rinadi (masalan, standart huquqlar), shuning uchun CI har doim ikkala yo'lni yuritadi.

**Testlar asosiy bazada yurmaydi (fail-closed).** `SUPABASE_DB_URL` yoki `SUPABASE_API_URL` asosiy lokal stekning portiga (`config.jsonc`: API, baza, shadow) yoki shu kompyuterdan tashqaridagi serverga qarasa, to'liq yo'l testlari, veb integratsiya testlari va brauzer testlari (Playwright konfiguratsiyasi) bazaga ulanmasdan to'xtaydi: `UnsafeTestTargetError` ([tests/support/target-guard.ts](tests/support/target-guard.ts)). Istisno faqat GitHub Actions (stek har safar toza). O'chirib qo'yadigan o'zgaruvchi yo'q. Sabab: 2026-11-30 da integratsiya testlari asosiy bazada 26 ta test hisobini qoldirgan.

**To'liq yo'l toza bazani talab qiladi.** Testlar bazada foydalanuvchi yo'q deb hisoblaydi (masalan, "yagona Admin" qoidasi va Admin ko'radigan profillar soni). Bazada profil bo'lsa testlar boshlanmaydi va sababini aytadi: `supabase db reset` (lokal ma'lumot o'chadi) yoki tez yo'ldan foydalaning.

`tests/api/` dagi testlar haqiqiy HTTP so'rovlar yuboradi, shuning uchun ularning ma'lumoti bazaga yoziladi. Oxirida sinov hisoblari izsiz o'chiriladi (`removeTestAccounts`): audit jurnali va qarorlar tarixi faqat qo'shiladigan jadvallar bo'lgani uchun himoya triggerlari faqat shu tozalash tranzaksiyasi ichida, jadval egasi nomidan o'chirib qo'yiladi. Ilova bunday qila olmaydi.

Bir vaqtda bajariladigan amallar (ikki Admin bir-birining rolini olib tashlashi) ham `tests/api/` da, ikki alohida ulanish bilan sinaladi: jarayon ichidagi bazada ulanish bitta.

Yangi migratsiya: `migrations/<YYYYMMDDHHMMSS>_<nom>.sql` faylini yarating, test yozing, ikkala yo'lda tekshiring.

## Bir nechta lokal stek (asosiy va sinov)

Bitta kompyuterda ikkita lokal Supabase ishlashi mumkin: asosiy (`project_id: pilla`, 54321–54324) va testlar uchun alohida sinov steki (boshqa `project_id` va portlar). Ular bir-biridan ajratilgan bo'lishi shart:

- **JWT imzo kaliti.** Supabase CLI barcha lokal steklarga bir xil standart kalitni beradi: bir stekning tokeni ikkinchisida ham imzo bo'yicha o'tadi (`getClaims` foydalanuvchi bazada borligini so'ramaydi). Sinov stekiga o'z kaliti beriladi: `supabase gen signing-key --algorithm ES256 --workdir <sinov papkasi>` (natija — kalit massivi, `[ ... ]`), fayl sinov stekining `supabase/signing_keys.json` ga (huquqi 600, repozitoriyga emas) va sinov konfiguratsiyasiga `"auth": { "signing_keys_path": "./signing_keys.json" }`; keyin faqat shu stek `supabase stop --workdir <sinov papkasi>` (ma'lumot saqlanadi; `--no-backup` va `--all` ishlatilmaydi) va `supabase start --workdir <sinov papkasi>`. Tekshirish: ikkala stekning `/auth/v1/.well-known/jwks.json` dagi `kid` farq qiladi. Asosiy stekning kaliti o'zgartirilmaydi.
- **Seans cookie'si.** Bir brauzerda ikkala stek bilan `localhost:3000` orqali ishlaganda sinov muhitining `apps/web/.env.local` iga `SESSION_COOKIE_SCOPE=iso` qo'shiladi: seans `pilla-iso-session` da saqlanadi, asosiy muhitning `pilla-session` cookie'si o'qilmaydi va o'zgartirilmaydi. Asosiy muhitda bu qiymat berilmaydi (cookie nomi va mavjud seanslar o'zgarmaydi).
- **Boshqa muhitdan qolgan seans** (masalan, kalit ajratilishidan oldin berilgan token) hisob sahifasida «Seans eskirgan» deb ko'rsatiladi va «Chiqish va qayta kirish» tugmasi beriladi (`apps/web/src/lib/account.ts`, `resolveMissingProfile`).

## Qoidalar

1. **Ochiq ro'yxatdan o'tish o'chiq.** Hisobni faqat server yaratadi; Admin tasdiqlamaguncha hisob hech qanday ma'lumot ko'rmaydi (D-31).
2. **Har bir jadvalda RLS yoqiladi** va API rollariga aniq `GRANT` beriladi. Yangi jadval avtomatik ochilmaydi (`auto_expose_new_tables: false` va birinchi migratsiya, D-30); test ortiqcha huquq yo'qligini har bir jadval uchun tekshiradi.
3. **API orqali faqat `public` sxemasi ochiladi.** Yordamchi funksiyalar va maxfiy jadvallar `private` sxemasida, tadqiqot ma'lumoti `research` sxemasida.
4. **Qo'llangan migratsiya fayli tahrirlanmaydi:** tuzatish yangi migratsiya bilan kiritiladi.
5. **Maxfiy qiymat bu papkaga yozilmaydi.** Kerak bo'lsa sozlamada `env(NOM)` ishlatiladi.
6. PostgreSQL versiyasi 17: o'rnatilgan `uuidv7()` yo'q, `private.uuidv7()` ishlatiladi (D-38). `updated_at` ni `private.set_updated_at()` triggeri yuritadi (D-39). Faqat qo'shiladigan jadvalga `private.forbid_mutation()` uchun ikki trigger ulanadi (namuna: `audit_logs`).
7. Yangi enum qiymati alohida migratsiyada qo'shiladi: PostgreSQL uni qo'shilgan tranzaksiya ichida ishlatishga ruxsat bermaydi.
8. **Siyosatlar `private.is_active()` va `private.has_permission(ruxsat, qamrov)` ga tayanadi** (faol hisob, faol rol, kerak bo'lsa TOTP'dan o'tgan seans). Yangi jadval uchun: RLS yoqing → kerakli eng kam `GRANT` → siyosat → `tests/rls-defaults.test.ts` dagi huquqlar ro'yxatini yangilang → rol testini yozing.
9. **Imtiyozli yozish (holat, rol, audit) ustun huquqi bilan ochilmaydi:** foydalanuvchi o'z qatorini o'zgartira olgani uchun bunday huquq o'zini faollashtirish yo'lini ochadi. Bunday amallar alohida funksiya orqali, ruxsat tekshiruvi va audit bilan qo'shiladi.
10. **`public` sxemasidagi funksiya — REST API manzili.** Har bir yangi funksiya: `security definer` va `set search_path = ''`; boshida ruxsat tekshiruvi; `revoke all ... from public` va kerakli rolga aniq `grant execute`; `tests/rls-defaults.test.ts` dagi funksiyalar ro'yxatiga qo'shiladi. Xato maxsus kod bilan qaytadi (`PL001`–`PL013`, manba: `packages/shared` dagi `DATABASE_ERRORS`); ruxsat yo'qligi va obyekt yo'qligi bir xil kod (`PL001`) — obyekt mavjudligi oshkor bo'lmaydi. Namuna: [migrations/20261130120000_registration.sql](migrations/20261130120000_registration.sql).
11. **Ko'rinish (view) egasi nomidan o'qiydi**, ya'ni RLS'ni chetlab o'tadi: kirish `WHERE` sharti bilan cheklanadi va `security_barrier = true` qo'yiladi (test tekshiradi). `create or replace view` da sozlama qayta ko'rsatiladi, aks holda u o'chib ketadi.
12. **Tartib vaqtga tayanmaydi.** Bir tranzaksiyada yozilgan qatorlarning vaqti bir xil, `private.uuidv7()` esa millisekund aniqligida. Audit jurnalida yozilish tartibini `seq` ustuni beradi. (Jarayon ichidagi bazaning soati ham millisekundli — vaqtga tayangan test beqaror bo'ladi.)
13. **Admin tarkibini o'zgartiradigan amal** (rol berish va olish, bloklash) `private.authorize_membership_change()` orqali boshlanadi: ruxsat tekshiriladi, navbat qulfi olinadi va ruxsat qayta tekshiriladi. "Kamida bitta faol Admin" qoidasini trigger ta'minlaydi.
