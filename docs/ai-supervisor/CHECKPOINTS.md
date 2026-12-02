# CHECKPOINTS — P moduli

Yangilari yuqorida.

## CP-1 — tekshiruvlar tugadi, tuzatishlar boshlandi (2026-12-02 19:50)

- **Holat:** HEAD `f62b1b2` (holat fayllari push qilindi). Commit qilinmagan: hujjatlar va S1–S9 SQL tuzatishlari.
- **Bajarildi:**
  - D-68 hujjati shartli tasdiq bilan yangilandi;
  - TD roʻyxati va resumable upload loyihasi yozildi;
  - Q-1 zaxira va rollback rejasi yozildi;
  - kod va UX tekshiruvlari yakunlandi;
  - imzolangan havola muammosi sinov stekida tasdiqlandi va amal nomlari oʻlchandi.
- **Xatolar va yechimlar:**
  - Q-1 rejasidagi `--local` flag CLI 3.4 da yoʻq (lokal standart) → olib tashlandi;
  - `po_storage_download` ga ortiqcha `grant` → olib tashlandi (eng kam ruxsat).
- **Keyingi bosqich:** PGlite testlari → sinov steki → ilova qismi (S2) → UX.

## CP-0 — 15 soatlik avtonom rejim boshlandi (2026-12-02)

- **Holat:** `55fc31d`, lokal = remote, ishchi papka toza, CI Run 99 muvaffaqiyatli.
- **Bajarildi:** repo auditi; uchta mustaqil tekshiruv fonda ishga tushirildi (kod va xavfsizlik, UX va tarjima, pedagogik manbalar); sinov stekida uzilgan yuklash tajribasi (qisman obyekt qolmaydi).
- **Xatolar:** yoʻq.
- **Keyingi bosqich:** hujjatlarni yangilash (NEXT-TASK.md).

## Oldingi bosqichlar (qisqacha, commitlar boʻyicha)

| Commit | Mazmun |
|---|---|
| `7f20268`, `5b09c7a` | Baza: jadvallar, RLS, Storage, funksiyalar; xavfsizlik tekshiruvi tuzatishlari |
| `356b5f6` | Server qatlami, media yoʻllari, v1 xarita va rubrika qoralamalari |
| `6971528` | Talaba, baholovchi, boshqaruv interfeysi (4 tilda) |
| `0ecb218` | Brauzer testlari va topilgan kamchiliklar |
| `6f0dfa5`, `906a068` | Hujjatlar, hisobot |
| `0f87fc0` | Mustaqil tekshiruv topilmalari tuzatildi |
| `76f3910`, `55fc31d` | Egasining qarorlari (D-69): ekspert koʻrigi majburiy, B-05 bloki, D-68 xavfsizlik auditi, Q-1 auditi |
