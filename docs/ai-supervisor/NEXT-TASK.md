# NEXT-TASK

**Yangilangan:** 2026-12-03 (+0500)

## Vazifa

Claude uchun faol vazifa yoʻq: yakuniy mustahkamlash bosqichi tugadi ([FINAL-OVERNIGHT-REPORT.md](FINAL-OVERNIGHT-REPORT.md), 2-qism). Egasining qarorlari kutilmoqda.

1. **Egasi:** ekspert paketini yuborish (`docs/modules/pedagogical-observation/expert-review/`).
2. **Egasi:** B-05 huquqiy qaror; O-1…O-9.
3. **Egasi (infratuzilma):** G-1 (Supabase API'ni tashqariga ochmaslik — TD-10), G-2 (IP chegarasi), G-3 (nusxalar soni), TD-1 production yuklash usuli ([gateway-proposal.md](../modules/pedagogical-observation/docs/gateway-proposal.md)).
4. 🔮 **Claude** (ekspert xulosasidan keyin): mazmun tuzatishlari, testlar, yangi Q-1 xeshlari, keyin Q-1 ruxsatini soʻrash.

## Nima uchun muhim

- Ekspert xulosasi mazmun tuzatishlarini va Q-1 ni ochadi.
- Infratuzilma qarorlari production'ga chiqishning texnik toʻsiqlari.

## Testlar

Har qanday kod oʻzgarishidan keyin:
- toʻliq toʻplam sinov stekida (`pilla_iso`);
- migratsiya oʻzgarsa — rollback `psql -1` bilan, keyin qayta qoʻllash;
- CI.

## Kutilayotgan natija

Ekspert xulosasi va infratuzilma qarorlari olinadi, keyin tuzatishlar kiritiladi va Q-1 ruxsati soʻraladi.
