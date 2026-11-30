# M6 hisoboti — FastAPI skeleti (AI xizmati)

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m6-fastapi` (asosi: `migration/m5-next-server`) · **Ruxsat:** D-40 · **Qaror:** D-27; talqinlar: D-43 (PROPOSED)

M6 — Python FastAPI xizmatining poydevori: provayder qatlami va salomatlik manzili. Bu **skelet**: orkestrator, agentlar, RAG va matn yaratish manzillari Phase 4 da. Boshqa ilovalar o'zgarmagan, hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan.

**Muhim cheklov:** hech qaysi provayder jonli API bilan tekshirilmagan — kalitlar hali yo'q (Q-04). Testlar provayder o'rnida lokal soxta serverlar bilan ishlaydi. Shu sababli adapterlar "qobiq" deb ataladi va kalit olingach jonli sinovdan o'tkazilishi shart.

## 1. Bajarilgan ishlar

| № | Ish | Fayl |
|---|---|---|
| 1 | Provayderlar uchun bitta shartnoma: `generate`, `stream`, umumiy xato turlari | [providers/base.py](../apps/ai/src/pilla_ai/providers/base.py) |
| 2 | Adapterlar qobig'i: Claude, OpenAI, Gemini | [providers/](../apps/ai/src/pilla_ai/providers) |
| 3 | Soxta provayder (test va kalitsiz lokal ish uchun) | [providers/fake.py](../apps/ai/src/pilla_ai/providers/fake.py) |
| 4 | Shlyuz: vaqt chegarasi, cheklangan qayta urinish, zaxira provayder, chaqiruvlar qaydi | [gateway.py](../apps/ai/src/pilla_ai/gateway.py) |
| 5 | Sozlamalar (muhitdan, ishga tushishda tekshiriladi) | [config.py](../apps/ai/src/pilla_ai/config.py), [registry.py](../apps/ai/src/pilla_ai/registry.py) |
| 6 | `GET /ai/health` | [main.py](../apps/ai/src/pilla_ai/main.py) |
| 7 | 91 ta test (pytest); lint va format (ruff) | [apps/ai/tests/](../apps/ai/tests) |
| 8 | CI: `ai` ishi; maxfiy kalitlar skaneri | [ci.yml](../.github/workflows/ci.yml), [scan-secrets.mjs](../tools/ci/scan-secrets.mjs) |

## 2. Spetsifikatsiya talablari ([AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) §2)

| Talab | Holat |
|---|---|
| Bitta interfeys | ✅ `generate`, `stream`. ⏳ `embed`, `transcribe` (bilim bazasi va ovoz bosqichlarida) |
| Tanlov: asosiy va zaxira provayder | ✅ Muhit sozlamasidan. ⏳ Admin paneli va `ai_model_routes` jadvali |
| Vaqt chegarasi | ✅ Har bir chaqiruvga; oqimda har bir hodisani kutishga |
| Cheklangan qayta urinish | ✅ Faqat vaqtinchalik xatolarda, standart 2 marta, ortib boruvchi kutish bilan. Qayta urinishni faqat shlyuz boshqaradi |
| Zaxiraga faqat xato yoki vaqt tugaganda | ✅ Vaqt tugashi, provayder nosozligi, tezlik chegarasi, kalit xatosi. Noto'g'ri so'rov va rad javobi — yo'q |
| Halollik | ✅ Natijada javobni bergan provayder va model, zaxira ishlatilgani ko'rsatiladi. Hech kim javob bermasa — xato; javob o'ylab topilmaydi. Oqim boshlangach boshqa modelga o'tilmaydi |
| Qayd | ✅ Provayder, model, kirish va chiqish tokenlari, kechikish, natija (interfeys). ⏳ Taxminiy narx; bazaga yozish (`ai_usage`) |
| Kalitlar faqat serverda | ✅ Muhitdan o'qiladi; chop etilganda ko'rinmaydi; javobga va xato matniga chiqmaydi (testlangan) |
| Tezlik chegarasi (o'z tomonimizda), budjet | ⏳ Phase 4 |

## 3. Adapterlar holati

| Provayder | Qanday ulangan | Tekshiruv |
|---|---|---|
| Claude | Rasmiy Anthropic SDK (2.14.0). Standart model: `claude-opus-5-5` | Testlarda haqiqiy SDK lokal serverga ulanadi: so'rov shakli, javob va oqim tahlili, xato turlari SDK orqali sinaladi. Jonli API — yo'q |
| OpenAI | REST, Chat Completions (`/v1/chat/completions`) | So'rov va javob maydonlari 2026-11-30 da rasmiy ma'lumotnomadan tekshirilgan. Jonli API — yo'q. Ma'lumotnoma yangi loyihalarga Responses API'ni tavsiya qiladi (D-43) |
| Gemini | REST, `generateContent` (`v1beta`) | So'rov va javob maydonlari 2026-11-30 da rasmiy ma'lumotnomadan tekshirilgan; server manzili, kalit sarlavhasi va oqim parametri sahifada ko'rinmadi — oldingi bilimga asoslangan. Jonli API — yo'q |

Aniqlangan narsalar:

- **Haqiqiy SDK bilan test foydasi:** SDK 2.x kalitni `x-api-key` emas, `Authorization: Bearer` sarlavhasida yuborar ekan. Test buni birinchi ishga tushirishdayoq ko'rsatdi. Soxta mijoz bilan yozilgan test buni sezmas edi.
- **Joriy Claude modellarida** `temperature` kabi tanlash parametrlari yo'q va fikrlash doim yoqiq. Shu sababli umumiy shartnomada bunday sozlamalar yo'q.
- **Rad javobi** (provayder xavfsizlik sababli javob bermasa) xato emas: alohida tugash sababi sifatida qaytadi va foydalanuvchiga ochiq aytilishi kerak. Anthropic'da rad etilgan so'rovni server tomonida boshqa modelga o'tkazish imkoniyati bor; u **ataylab yoqilmagan**, chunki loyiha qoidasiga ko'ra boshqa model javobi yashirincha berilmaydi. Kerak bo'lsa keyinroq ochiq, qayd etiladigan sozlama sifatida qo'shiladi (D-43).

## 4. `GET /ai/health`

```json
{
  "status": "ok",
  "service": "pilla-ai",
  "time": "2026-11-30T05:09:05.516707Z",
  "ready": false,
  "providers": { "claude": "not_configured", "openai": "not_configured", "gemini": "not_configured" },
  "primary": null,
  "fallback": null
}
```

- `ready` — asosiy provayder sozlangan bo'lsagina `true`. Kalitsiz xizmat ishga tushadi, lekin AI so'rovlariga tayyor emas.
- Provayderlarga so'rov yuborilmaydi (bu pul sarflaydi): faqat sozlangan yoki sozlanmagani ko'rsatiladi.
- Kalitlar va model nomlari javobga chiqmaydi; avtomatik hujjat sahifalari o'chiq; server dasturi nomi sarlavhada yo'q.
- Tanlangan provayder uchun kalit yoki model berilmagan bo'lsa xizmat ishga tushmaydi (chiqish kodi 1, xabarda faqat o'zgaruvchi nomi).

## 5. Dalillar

| Qayerda | Natija |
|---|---|
| Lokal: `ruff check`, `ruff format --check` | Toza |
| Lokal: `pytest` | 91/91, ~9 soniya; tarmoq va kalit kerak emas |
| Shartnoma testlari (52 ta) | To'rtta provayderda bir xil: matn, tugash sababi, tokenlar, oqim, rad javobi, chegara, 5 xil xato turi; so'rov shakli; kalit faqat sarlavhada |
| Shlyuz testlari (19 ta) va ularning o'zi | Qoidalar ataylab buzildi: noto'g'ri so'rovda zaxiraga o'tish, cheksiz qayta urinish, oqim o'rtasida davom etish, zaxirani yashirish, vaqt chegarasini olib tashlash — har birida tegishli testlar yiqildi |
| Lokal: ishga tushirish sinovi | Kalitsiz ishga tushdi (`ready: false`, server nomi oshkor emas); noto'g'ri sozlama bilan ishga tushmadi |
| Maxfiy kalitlar skaneri | 233 ta fayl, kalit topilmadi; namuna kalit qo'yilganda ushladi |
| Eski va yangi tizim testlari | O'zgarmagan (kod o'zgarmagan) |
| CI: run [46357725448](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46357725448) (`67cf8e9`) | Yettita ishning barchasi muvaffaqiyatli. `AI xizmati (Python)`: lint, format, 91/91, ishga tushirish sinovi; kalit skaneri: 233 ta fayl, kalit yo'q; qolgan ishlar o'zgarishsiz yashil |

## 6. Qabul shartlari

| Shart ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) M6) | Holat |
|---|---|
| Python testlari CI'da o'tadi | Bajarildi (run 46357725448, `AI xizmati (Python)` ishi: 91/91) |
| Kalit repozitoriyga tushmaydi | Bajarildi: kalitlar faqat muhitdan; testlarda aniq belgilangan namuna qiymatlar; CI'da skaner |

## 7. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Adapterlarni jonli API bilan sinash | Kalitlar va budjet yo'q (Q-04) | Kalit olingach, Phase 4 boshida |
| Matn yaratish manzillari, orkestrator, agentlar, Auditor, RAG | Bu Phase 4 | Phase 4 |
| Next.js va AI xizmati o'rtasidagi ichki autentifikatsiya | Birinchi haqiqiy manzil bilan birga | Phase 4 |
| Provayderga yuborishdan oldin shaxsiy ma'lumotni olib tashlash (R-03) | Huquqshunos xulosasi kerak (Q-02); matn yaratish manzillari bilan birga | Phase 4 |
| Budjet, tezlik chegarasi, taxminiy narx, chaqiruvlarni bazaga yozish | Phase 4 ning birinchi qadami | Phase 4 |
| `embed`, `transcribe` | Bilim bazasi va ovoz bosqichlari | Phase 4 |
| Konteyner tasviri va ishchi serverda ishga tushirish | Server tanlanmagan (Q-01) | Sinov serveri |
| Python paketlari uchun "yangi versiya kutadi" qoidasi (D-22) va nazorat yig'indilari | pip'da bunday sozlama yo'q; hozir barcha versiyalar `requirements-lock.txt` da qotirilgan (K-12) | Taklif: D-43 |
| Kalit skaneri faqat hozirgi fayllarni va taniqli ko'rinishlarni tekshiradi | Tarixni tekshiruvchi maxsus vosita alohida ish | Phase 1 |
| Pull request ochish | PR'ni egasi ochadi | [`migration/m5-next-server` ← `migration/m6-fastapi`](https://github.com/shohruxshermirzayev/PILLA/compare/migration/m5-next-server...migration/m6-fastapi?expand=1) |

## 8. Talqinlar (D-43, egasining ko'rib chiqishi uchun)

[AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md) da talablar tasdiqlangan, texnik yechimlar esa taklif holatida. Quyidagilar shu tarmoqda amalga oshirilgan Claude talqini; pull request ko'rib chiqilayotganda o'zgartirish mumkin.

| № | Talqin | Asos |
|---|---|---|
| 1 | Zaxiraga o'tishga asos: vaqt tugashi, nosozlik, tezlik chegarasi, kalit xatosi. Noto'g'ri so'rov va rad javobi — asos emas | "Zaxiraga faqat xato yoki vaqt tugaganda o'tiladi"; "boshqa model javobi yashirincha berilmaydi" |
| 2 | Oqim boshlangach boshqa modelga o'tilmaydi; uzilish ochiq xato sifatida qaytadi | Ikki modelning matni bitta javob sifatida ulanmasligi kerak |
| 3 | Anthropic'ning server tomonidagi "rad etilganda boshqa modelga o'tkazish" imkoniyati yoqilmagan | Yuqoridagi halollik qoidasi |
| 4 | OpenAI uchun Chat Completions ishlatilgan | Barqaror va ma'lumotnomada tasdiqlangan; Responses API'ga o'tish jonli sinov bilan birga hal qilinadi |
| 5 | Salomatlik manzili provayderga so'rov yubormaydi | Har bir tekshiruv pul sarflamasligi kerak |
| 6 | Python paketlari `requirements-lock.txt` bilan qotirilgan; keyinroq nazorat yig'indili va "yangi versiya kutadi" qoidali vositaga o'tish taklif qilinadi (K-12) | D-22 ning Python'dagi o'rni |
| 7 | Claude uchun standart model `claude-opus-5-5`; Admin sozlamada o'zgartiradi | Model tanlovi narxga ta'sir qiladi: budjet bilan birga egasi hal qiladi (Q-04) |

## 9. Keyingi bosqich

M7 — paritet hisoboti: eski va yangi tizim taqqoslanadi, lokal ishga tushirish yo'riqnomasi yangi tizimga o'tkaziladi, eski yo'l "eskirgan" deb belgilanadi (o'chirilmaydi). Shundan keyin M8 (eski kodni olib tashlash) uchun egasining alohida tasdig'i so'raladi.
