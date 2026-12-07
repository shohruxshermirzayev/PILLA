# Email: Gmail SMTP (bepul variant)

> Holat (2026-12-07): kod tayyor va lokal Mailpit bilan oxirigacha sinalgan (`apps/web/tests/integration/email-recovery.integration.test.ts`).
> Haqiqiy Gmail hisobi bilan yuborish **sinalmagan** — App Password'ni egasi server sirlariga o'zi kiritadi.

## PILLA qaysi xatlarni yuboradi

| Xat | Qachon | Ichida |
|---|---|---|
| Ro'yxatdan o'tish kodi | Talaba ro'yxatdan o'tishda email kiritadi | 6 xonali kod (10 daqiqa) |
| «Bu email bilan hisob bor» | Band email bilan ro'yxatdan o'tishga urinish | Kirish sahifasi havolasi |
| Parolni tiklash | «Parolni tiklash» → «Email orqali» | Bir martalik havola (1 soat), foydalanuvchi nomi |

Barcha xatlarni veb-server (`apps/web/src/lib/email/mailer.ts`, nodemailer) yuboradi. **Supabase Auth xat yubormaydi**:
ochiq ro'yxatdan o'tish o'chiq (`enable_signup: false`), hisoblarni server Admin API bilan ochadi, Auth'dagi email —
texnik identifikator (`…@users.pilla.invalid`). Shuning uchun Supabase Auth'ning o'z SMTP sozlamasi kerak emas.

## Sozlash

1. Platforma uchun **alohida** Gmail hisobi oching (masalan `pilla.platforma@gmail.com`). Shaxsiy pochtani ishlatmang.
2. Shu hisobda **2-Step Verification** ni yoqing (App Password faqat shundan keyin chiqadi).
3. Google hisobi → Security → **App passwords** → nom: `PILLA` → 16 harfli parol ko'rsatiladi. Uni faqat bir marta ko'rasiz.
4. Server sirlariga (masalan `/opt/pilla/.env`, huquqi `600`) yozing — **repozitoriyga, chatga yoki tikketga emas**:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=tls
SMTP_USER=pilla.platforma@gmail.com
SMTP_PASSWORD=abcdefghijklmnop        # App Password (bo'sh joylar bilan yozilsa ham bo'ladi)
SMTP_FROM=PILLA <pilla.platforma@gmail.com>
SITE_URL=https://<domen>
```

5. `web` konteynerini qayta ishga tushiring va jurnalni tekshiring: `docker compose ... logs web | grep deploy_check` da
   `MAIL_…` yoki `SMTP_MISSING` bo'lmasligi kerak (chala Gmail sozlamasi bilan ishchi web konteyneri umuman ishga tushmaydi).
   Repo nusxasidan ham tekshirish mumkin: `pnpm --filter @pilla/web check:deploy-env`. So'ng o'z emailingiz bilan
   «Parolni tiklash → Email orqali».

## Himoyalar (kodda)

- Oddiy Gmail paroli rad etiladi: Gmail uchun parol aynan 16 lotin harfi bo'lishi shart, aks holda email butunlay o'chiq
  qoladi va jurnalga faqat o'zgaruvchi nomi yoziladi (`src/lib/email/mail-config.ts`).
- `SMTP_FROM` `SMTP_USER` manzilini o'z ichiga olishi shart; tashqi serverga shifrsiz (`SMTP_SECURE=off`) ulanish rad etiladi.
- Pochta sozlanmagan yoki chala bo'lsa: «Parolni tiklash» sahifasida email yo'li o'rniga «sozlanmagan, Admin'dan kod so'rang»
  matni chiqadi; server ham `EMAIL_UNAVAILABLE` qaytaradi — **«xat yuborildi» degan yolg'on javob yo'q**.
- Parol, manzil, token va xat matni jurnalga yozilmaydi (faqat `auth.email_recovery.mail_failed code=…`).
- Tiklash havolasidagi token URL'ning `#` qismida: serverga, proksi jurnallariga va `Referer` ga tushmaydi; sahifa uni
  manzil satridan darhol olib tashlaydi. Token bazada faqat xesh, 1 soat, bir martalik; yangi so'rov eskisini bekor qiladi.
- So'rov chegaralari (bazada, barcha server nusxalari uchun umumiy): bitta IP — soatiga 10 ta, bitta username/email —
  soatiga 3 ta (hisob bor-yo'qligidan qat'i nazar bir xil, javob ham bir xil).

## Cheklovlar

- Google hujjatiga ko'ra shaxsiy Gmail hisobidan SMTP orqali kuniga taxminan **500** xat (24 soatlik siljuvchi oyna);
  chegara oshsa Gmail `550 5.4.5` qaytaradi va foydalanuvchi «xizmat vaqtincha ishlamayapti» ko'radi. 2 000 talaba uchun
  odatiy yuklama (ro'yxatdan o'tish + kamdan-kam tiklash) shu chegaradan ancha kam, lekin semestr boshida ommaviy
  ro'yxatdan o'tish kunida chegaraga yetish mumkin — bunday kunda Admin ro'yxatni bo'lib-bo'lib ochadi yoki pullik
  pochta xizmatiga o'tiladi (egasi qarori).
- Gmail orqali yuborilgan xat `@gmail.com` manzilidan keladi; o'z domeningizdan (`no-reply@<domen>`) yuborish uchun
  SPF/DKIM/DMARC sozlangan pochta xizmati kerak (DNS bo'limi: [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md)).

Manbalar: [IMAP, POP, and SMTP for Gmail (Google for Developers)](https://developers.google.com/workspace/gmail/imap/imap-smtp),
[Gmail sending limits (Google Workspace Help)](https://support.google.com/a/answer/166852).
