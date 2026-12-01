# apps/ai — PILLA AI xizmati

Python FastAPI xizmati (D-27). Hozirgi holat: **skelet** — provayder qatlami va salomatlik manzili ([docs/M6_REPORT.md](../../docs/M6_REPORT.md)). Orkestrator, agentlar, RAG va matn yaratish manzillari Phase 4 da qo'shiladi ([docs/AI_MULTI_AGENT_ARCHITECTURE.md](../../docs/AI_MULTI_AGENT_ARCHITECTURE.md)).

Hech qaysi provayder jonli API bilan tekshirilmagan: kalitlar hali yo'q (Q-04). Testlar provayder o'rniga lokal soxta serverlar bilan ishlaydi.

## Tuzilishi

| Fayl | Vazifasi |
|---|---|
| [src/pilla_ai/providers/base.py](src/pilla_ai/providers/base.py) | Barcha provayderlar bajaradigan shartnoma: so'rov, javob, oqim hodisalari, xato turlari |
| [providers/claude.py](src/pilla_ai/providers/claude.py), [openai.py](src/pilla_ai/providers/openai.py), [gemini.py](src/pilla_ai/providers/gemini.py) | Adapterlar (qobiq) |
| [providers/fake.py](src/pilla_ai/providers/fake.py) | Soxta provayder: testlar va kalitsiz lokal ish uchun |
| [gateway.py](src/pilla_ai/gateway.py) | Vaqt chegarasi, cheklangan qayta urinish, zaxira provayder, chaqiruvlar qaydi |
| [config.py](src/pilla_ai/config.py), [registry.py](src/pilla_ai/registry.py) | Sozlamalar va ulardan shlyuzni yig'ish |
| [internal_auth.py](src/pilla_ai/internal_auth.py) | Next.js ↔ AI ichki autentifikatsiyasi (HMAC imzo, vaqt, nonce); shartnoma — shu fayl hujjati |
| [limits.py](src/pilla_ai/limits.py) | Foydalanuvchi bo'yicha tezlik chegarasi, kunlik token/pul budjeti, taxminiy narx; saqlash `UsageStore` interfeysi (hozir xotirada) |
| [generate.py](src/pilla_ai/generate.py) | `POST /ai/generate` va SSE oqimi `POST /ai/generate/stream` (faqat imzolangan so'rov; javobda `official: false`, haqiqiy provayder/model, `fallback_used`) |
| [tasks.py](src/pilla_ai/tasks.py), [prompt_drafts.py](src/pilla_ai/prompt_drafts.py) | Vazifa turlari (8 agent) va versiyali promptlar ro'yxati. Holatlar: `placeholder` → `draft` (AI-07 qoralama: rol, chegara, chiqish formati, Expert uchun `review_note`) → `approved`. Faqat `approved` ishchi chaqiruvda ishlatiladi (`PromptNotApproved`); faktik o'quv mazmuni promptlarda yo'q |
| [pii.py](src/pilla_ai/pii.py) | Shaxsiy ma'lumotni (email, telefon, passport, berilgan ismlar) provayderga yuborishdan oldin almashtirish; standart **o'chiq** (`AI_PII_SCRUB_ENABLED`), to'liq anonimlashtirish emas |
| [main.py](src/pilla_ai/main.py) | FastAPI ilovasi: `GET /ai/health` va yuqoridagi manzillar |

## Ishga tushirish

Talab: Python 3.12.

```bash
cd apps/ai
python3.12 -m venv .venv && . .venv/bin/activate
pip install --no-deps -r requirements-lock.txt

ruff check . && ruff format --check .   # lint va format
pytest                                   # testlar (tarmoq va kalit kerak emas)

PYTHONPATH=src python -m pilla_ai        # http://127.0.0.1:8000/ai/health
```

## Sozlamalar

Muhit o'zgaruvchilari (namuna: repozitoriy ildizidagi `.env.example`). Hech biri berilmasa xizmat ishga tushadi, lekin AI so'rovlariga tayyor emas (`ready: false`). Tanlangan provayder uchun kalit yoki model berilmagan bo'lsa xizmat ishga tushmaydi.

| Nom | Izoh |
|---|---|
| `AI_PRIMARY_PROVIDER`, `AI_FALLBACK_PROVIDER` | `claude`, `openai` yoki `gemini`. Zaxira ixtiyoriy va asosiydan farq qilishi shart |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | Kalitlar. Faqat shu xizmat muhitida; repozitoriyga, jurnalga va javoblarga chiqmaydi |
| `AI_CLAUDE_MODEL` | Standart: `claude-opus-5-5` |
| `AI_OPENAI_MODEL`, `AI_GEMINI_MODEL` | Majburiy (standart qiymat yo'q) |
| `AI_TIMEOUT_SECONDS`, `AI_MAX_RETRIES` | Standart: 60 soniya, 2 marta |
| `AI_HOST`, `AI_PORT` | Standart: `127.0.0.1`, `8000` |
| `AI_INTERNAL_SECRET` | Next.js serveri bilan umumiy sir (kamida 32 belgi). Berilmasa himoyalangan manzillar yopiq (`503`) |
| `AI_RATE_LIMIT_PER_MINUTE`, `AI_DAILY_TOKEN_BUDGET`, `AI_DAILY_COST_BUDGET_USD` | Ixtiyoriy chegaralar (foydalanuvchi bo'yicha). Pul budjeti narxlarsiz ishlamaydi |
| `AI_PRICE_INPUT_PER_MTOK_USD`, `AI_PRICE_OUTPUT_PER_MTOK_USD` | Million token narxi (USD), faqat birga; qiymatni egasi beradi, kodda yo'q. Berilmasa taxminiy narx yo'q |
| `AI_MAX_BODY_BYTES` | So'rov tanasining yuqori chegarasi, standart 1 MiB; oshsa `413` (imzo hisoblanmaydi) |
| `AI_PII_SCRUB_ENABLED` | Standart `false`. Yoqish Q-02 (huquqshunos xulosasi) va B-05 dan keyin |
| `AI_ALLOW_FAKE_PROVIDER` | `true` bo'lsa soxta provayderni tanlash mumkin (faqat test va lokal ish) |

## Ma'lum cheklovlar

- **Uzilgan oqim sarfi hisobga olinmaydi.** SSE oqimi o'rtasida uzilsa yoki mijoz ketsa, provayder qisman qancha token sarflagani shlyuzdan bizga kelmaydi: budjetga hech narsa yozilmaydi (band qilingan miqdor qaytariladi). Urinishning o'zi tezlik chegarasida hisoblanadi. Shlyuz qisman sarfni bersa, shu yerda yoziladi.
- **Budjet band qilish xotirada, bitta jarayon uchun.** Bir nechta nusxa yoki qayta ishga tushish holatida umumiy saqlash (baza) kerak.
- Mijoz oqim boshlanishidan oldin uzilsa band qilingan miqdor qaytmasligi mumkin (kichik istisno; bazaga o'tilganda muddatli band qilish qo'shiladi).

## Qoidalar

1. **Kalitlar faqat serverda.** Kodga, testga va hujjatga haqiqiy kalit yozilmaydi; CI'dagi skaner (`tools/ci/scan-secrets.mjs`) taniqli kalit ko'rinishlarini ushlaydi.
2. **Halollik.** Javobni qaysi provayder va model bergani, zaxira ishlatilgani natijada ko'rsatiladi. Provayder ishlamasa aniq xato qaytadi; javob o'ylab topilmaydi va boshqa model javobi yashirincha berilmaydi.
3. **Zaxiraga faqat provayder ishlamaganda o'tiladi** (vaqt tugashi, nosozlik, tezlik chegarasi, kalit xatosi). Noto'g'ri so'rov va rad javobi zaxiraga o'tishga asos emas. Oqim boshlangach boshqa modelga o'tilmaydi.
4. **Qayta urinishni faqat shlyuz boshqaradi**: adapterlarda va SDK'da qayta urinish o'chiq.
5. **Provayder xato matni foydalanuvchiga chiqmaydi**: faqat umumiy xato turi.
6. **Yangi provayder** — `Provider` shartnomasini bajaradigan adapter va `tests/support/backends.py` dagi "provayder tomoni"; shundan keyin barcha shartnoma testlari unga ham qo'llanadi.
7. Tashqi telemetriya yo'q (D-21).
